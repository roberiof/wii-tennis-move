// Etiqueta acima do jogador com o golpe pedido para a bola que vem ("FOREHAND →" / "← BACKHAND").
// O lado é escolhido pelo movimento automático (screen/shot.ts, chooseSide); sem a etiqueta, o jogador não tinha
// como saber qual golpe o jogo esperava. Translúcida enquanto o lado ainda pode mudar; cheia depois de travado.

import * as THREE from "three";
import type { Hand, Side } from "../shared/messages";
import { handSign } from "./shot";

const CSS = `
.side-cue {
  position: fixed; left: 0; top: 0; z-index: 5; pointer-events: none;
  padding: 6px 16px; border-radius: 999px;
  font: 800 22px/1 "Segoe UI", system-ui, sans-serif; letter-spacing: 0.06em; color: #fff;
  background: linear-gradient(180deg, rgba(255,255,255,0.35), rgba(255,255,255,0) 60%), var(--cue);
  border: 2px solid rgba(255,255,255,0.85);
  box-shadow: 0 6px 18px rgba(0, 40, 80, 0.3), inset 0 1px 0 rgba(255,255,255,0.7);
  text-shadow: 0 1px 2px rgba(0,0,0,0.35);
  transition: opacity 120ms ease, transform 120ms ease;
  white-space: nowrap;
}
.side-cue.forehand { --cue: #00a8f0; }
.side-cue.backhand { --cue: #e8459a; }
`;

/** Altura (m) acima dos pés do jogador onde a etiqueta fica. */
const ANCHOR_Y = 3.0;

export function createSideCue(parent: HTMLElement) {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const el = document.createElement("div");
  el.className = "side-cue";
  el.style.opacity = "0";
  parent.appendChild(el);

  const v = new THREE.Vector3();
  let shown: string | null = null;

  return {
    /** `side` null esconde. `at` = posição do jogador no mundo. */
    update(side: Side | null, locked: boolean, hand: Hand, at: THREE.Vector3, camera: THREE.Camera) {
      if (side === null) {
        el.style.opacity = "0";
        shown = null;
        return;
      }
      const key = `${side}${hand}`;
      if (key !== shown) {
        shown = key;
        const toRight = side * handSign(hand) > 0; // lado do mundo em que a bola vai passar
        const name = side > 0 ? "FOREHAND" : "BACKHAND";
        el.textContent = toRight ? `${name} →` : `← ${name}`;
        el.classList.toggle("forehand", side > 0);
        el.classList.toggle("backhand", side < 0);
      }
      v.set(at.x, at.y + ANCHOR_Y, at.z).project(camera);
      const x = ((v.x + 1) / 2) * window.innerWidth;
      const y = ((1 - v.y) / 2) * window.innerHeight;
      el.style.opacity = locked ? "1" : "0.55";
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${locked ? 1 : 0.9})`;
    },
  };
}
