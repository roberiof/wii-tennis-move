// Modo Parede (Paredão com recorde): o jogador bate contra uma parede atrás da quadra adversária e a bola volta,
// cada vez mais rápida conforme o rally cresce. O melhor rally fica salvo no localStorage da tela do PC.
// Fim do rally: dois quiques do lado do jogador, bola na rede, por cima/fora da parede ou bola parada.

import * as THREE from "three";
import { BALL_RADIUS, wallCrossing, wallReturn, WALL_CONTACT_Z, type TennisBall } from "../physics";
import { TUNING } from "../tuning";
import { sfx } from "../audio";
import type { Mode, ModeContext } from "./mode";

/** Pausa entre o fim de um rally e a próxima bola (ms). */
export const NEXT_BALL_MS = 1300;
/** Velocidade de chegada simulada para a bola nova: sai da parede com a volta mais lenta. */
const FEED_VZ = -TUNING.wallMinSpeed / TUNING.wallRestitution;

/** Aceleração: a volta da parede sai com vz × (1 + WALL_SPEEDUP_PER_HIT × rally), até WALL_SPEEDUP_MAX. */
export const WALL_SPEEDUP_PER_HIT = 0.04;
/** Teto da aceleração (rally 13 em diante). 16 m/s × 1,5 = 24 m/s ainda chega jogável (ver wall.test.ts). */
export const WALL_SPEEDUP_MAX = 1.5;

export function wallSpeedScale(rally: number): number {
  return Math.min(WALL_SPEEDUP_MAX, 1 + WALL_SPEEDUP_PER_HIT * Math.max(0, rally));
}

/** Chave do recorde no localStorage. */
export const RECORD_KEY = "wii-tennis-move:paredao-recorde";

/** Onde o recorde fica: memória + storage. Se o storage falhar (ou não existir), vale só a memória. */
export interface RecordStore {
  load(): number;
  save(n: number): void;
}

type KeyValue = Pick<Storage, "getItem" | "setItem">;

export function createRecordStore(
  storage: () => KeyValue | null = () => (typeof window !== "undefined" ? window.localStorage : null),
): RecordStore {
  let mem = 0;
  return {
    load() {
      try {
        const n = Number.parseInt(storage()?.getItem(RECORD_KEY) ?? "", 10);
        if (Number.isFinite(n) && n > mem) mem = n;
      } catch {
        // storage bloqueado ou indisponível: segue com o da memória
      }
      return mem;
    },
    save(n) {
      mem = Math.max(mem, n);
      try {
        storage()?.setItem(RECORD_KEY, String(mem));
      } catch {
        // idem: o recorde fica só em memória
      }
    },
  };
}

/** Um só para a tela: o modo é recriado a cada escolha, e a memória precisa sobreviver se o storage falhar. */
const defaultRecords = createRecordStore();

/** "RECORDE: N" logo abaixo do placar do rally, no estilo do HUD. Null fora do navegador (testes). */
function createRecordHud() {
  if (typeof document === "undefined") return null;
  const el = document.createElement("div");
  Object.assign(el.style, {
    position: "fixed", top: "116px", left: "50%", zIndex: "11", pointerEvents: "none",
    padding: "4px 16px", borderRadius: "16px", fontSize: "13px", fontWeight: "800", letterSpacing: "2px",
    border: "1px solid rgba(255, 255, 255, 0.9)", backdropFilter: "blur(14px)",
    boxShadow: "0 6px 20px rgba(0, 100, 180, 0.12)", transition: "transform 0.2s ease, background 0.3s ease",
  });
  document.body.appendChild(el);
  return {
    set(n: number, hot: boolean) {
      el.textContent = `RECORDE: ${n}`;
      el.style.color = hot ? "#5a3a00" : "#1a6b98";
      el.style.background = hot ? "linear-gradient(180deg, #fff1a8, #ffb020)" : "rgba(255, 255, 255, 0.6)";
      el.style.transform = hot ? "translateX(-50%) scale(1.15)" : "translateX(-50%)";
    },
    remove() {
      el.remove();
    },
  };
}

function createWallMesh() {
  const group = new THREE.Group();
  const w = TUNING.wallHalfWidth * 2;
  const h = TUNING.wallHeight;
  const depth = 0.3;
  const z = TUNING.wallZ - depth / 2;

  const material = new THREE.MeshStandardMaterial({
    color: 0xe9f7ff, roughness: 0.4, metalness: 0.05, emissive: 0x00c3ff, emissiveIntensity: 0,
  });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), material);
  wall.position.set(0, h / 2, z);
  wall.castShadow = true;
  wall.receiveShadow = true;
  group.add(wall);

  // Faixa no topo, para o limite "por cima" ficar visível
  const band = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.1, 0.12, depth + 0.05),
    new THREE.MeshStandardMaterial({ color: 0x00a8e8, roughness: 0.3 }),
  );
  band.position.set(0, h, z);
  group.add(band);
  return { group, material };
}

function stopped(ball: TennisBall): boolean {
  return ball.y <= BALL_RADIUS + 0.01 && Math.abs(ball.vy) < 0.2 && Math.hypot(ball.vx, ball.vz) < 1;
}

export function createWallMode(ctx: ModeContext, records: RecordStore = defaultRecords): Mode {
  const { ball } = ctx;
  const mesh = createWallMesh();
  let rally = 0;
  let best = 0;
  /** Recorde no início do rally: passar dele é "NOVO RECORDE!" (uma vez por rally; não vale contra 0). */
  let toBeat = 0;
  let celebrated = false;
  let hud: ReturnType<typeof createRecordHud> = null;
  let ending: ReturnType<typeof setTimeout> | null = null;
  let flash = 0;

  /** Bola nova: sai da parede em direção ao jogador. */
  function feed() {
    const from = { x: (Math.random() - 0.5) * 3, y: 1.2, z: WALL_CONTACT_Z };
    ball.launch(from, wallReturn(from, { vx: 0, vy: 0, vz: FEED_VZ }), "wall");
    ctx.newBall();
  }

  function newRally() {
    rally = 0;
    toBeat = best;
    celebrated = false;
    ctx.setRally(0);
    hud?.set(best, false);
  }

  function end(text: string) {
    if (ending) return;
    ctx.feedback(rally > 0 ? `${text} · RALLY ${rally} · RECORDE ${best}` : text, "#ff7a45");
    ending = setTimeout(() => {
      ending = null;
      newRally();
      feed();
    }, NEXT_BALL_MS);
  }

  return {
    id: "wall",
    start() {
      ctx.scene.add(mesh.group);
      best = records.load();
      hud?.remove();
      hud = createRecordHud();
      newRally();
      feed();
    },
    update(dt, _now, prev) {
      flash = Math.max(0, flash - dt * 3);
      mesh.material.emissiveIntensity = flash * 0.6;
      if (ending) return;

      const hit = wallCrossing(prev, ball);
      if (hit) {
        if (!hit.inside) return end(hit.point.y > TUNING.wallHeight ? "POR CIMA DA PAREDE" : "FORA");
        ball.launch(hit.point, wallReturn(hit.point, ball, wallSpeedScale(rally)), "wall");
        ctx.newBall();
        flash = 1;
        sfx.hit(0.3); // batida na parede
        // Anuncia na volta da parede: no golpe, o feedback do próprio golpe (main.ts) cobriria o texto.
        if (!celebrated && toBeat > 0 && rally > toBeat) {
          celebrated = true;
          ctx.feedback("NOVO RECORDE!", "#ffb020");
          sfx.cheer();
          hud?.set(best, true);
        }
        return;
      }
      if (Math.abs(ball.x) > 8 || ball.z > 15) return end("FORA");
      if (stopped(ball)) end("BOLA PAROU");
    },
    onShot() {
      if (ending) return;
      rally++;
      ctx.setRally(rally);
      if (rally > best) {
        best = rally;
        records.save(best);
        hud?.set(best, celebrated);
      }
    },
    onBounce(b) {
      if (b.half === "player" && b.count >= 2 && ball.lastHitter === "wall") end("DOIS QUIQUES");
    },
    onNet() {
      end("NA REDE");
    },
    stop() {
      if (ending) clearTimeout(ending);
      ending = null;
      ctx.scene.remove(mesh.group);
      hud?.remove();
      hud = null;
    },
  };
}
