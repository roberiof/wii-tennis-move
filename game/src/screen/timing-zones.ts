// Faixas de timing pintadas no chão da quadra, perto do jogador: onde a bola precisa estar no golpe para sair
// adiantado (azul), no tempo (verde) ou atrasado (laranja). Aparecem só com bola vindo; a faixa em que a bola
// está fica mais forte. Mesmas fronteiras do julgamento (shot.ts, classifyTiming: timing pela posição).

import * as THREE from "three";
import type { Timing } from "../shared/messages";
import { COURT_LINES } from "./court";
import { TUNING } from "./tuning";

export const TIMING_COLOR: Record<Timing, number> = { early: 0x2f8cff, "on-time": 0x00d66b, late: 0xff7a1a };

const IDLE_OPACITY = 0.32;
const CURRENT_OPACITY = 0.7;
/** Linha na borda de trás de cada faixa (onde ela começa, do ponto de vista da bola que vem). */
const EDGE_DEPTH = 0.08;

/** Início e fim (z) de cada faixa para uma bola vindo a `vz` m/s. */
export function zoneBounds(vz: number): Record<Timing, [number, number]> {
  const c = TUNING.contactZ;
  const earlyStart = c - (vz * TUNING.windowEarlyMs) / 1000;
  const lateEnd = c + (vz * TUNING.windowLateMs) / 1000;
  const onStart = Math.max(earlyStart, c - TUNING.earlyDist);
  const onEnd = Math.min(lateEnd, c + TUNING.lateDist);
  return { early: [earlyStart, onStart], "on-time": [onStart, onEnd], late: [onEnd, lateEnd] };
}

export function createTimingZones(scene: THREE.Scene) {
  const group = new THREE.Group();
  const width = COURT_LINES.doublesHalfWidth * 2;
  const bands = {} as Record<Timing, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>;
  const edges = {} as Record<Timing, THREE.Mesh>;
  for (const t of ["early", "on-time", "late"] as Timing[]) {
    const mat = new THREE.MeshBasicMaterial({ color: TIMING_COLOR[t], transparent: true, opacity: IDLE_OPACITY, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, 1), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.012; // acima do piso e das linhas, abaixo da sombra da bola
    group.add(mesh);
    bands[t] = mesh;
    const edge = new THREE.Mesh(
      new THREE.PlaneGeometry(width, EDGE_DEPTH),
      new THREE.MeshBasicMaterial({ color: TIMING_COLOR[t], transparent: true, opacity: 0.95, depthWrite: false }),
    );
    edge.rotation.x = -Math.PI / 2;
    edge.position.y = 0.013;
    group.add(edge);
    edges[t] = edge;
  }
  group.visible = false;
  scene.add(group);

  return {
    /** `vz` > 0 = bola vindo; `current` = faixa em que a bola está agora (null = fora). Sem bola: `hide()`. */
    update(vz: number, current: Timing | null) {
      group.visible = true;
      const b = zoneBounds(vz);
      for (const t of Object.keys(bands) as Timing[]) {
        const [z0, z1] = b[t];
        const mesh = bands[t];
        const depth = Math.max(0.01, z1 - z0);
        mesh.scale.y = depth; // o plano foi deitado: o eixo y local vira o z do mundo
        mesh.position.z = (z0 + z1) / 2;
        mesh.material.opacity = t === current ? CURRENT_OPACITY : IDLE_OPACITY;
        edges[t].position.z = z0 + EDGE_DEPTH / 2;
      }
    },
    hide() {
      group.visible = false;
    },
  };
}
