// Régua de timing. Ao vivo: enquanto a bola vem, o marcador anda junto com ela e mostra o que um golpe feito
// agora seria (longe · adiantado · no tempo · atrasado). Depois do golpe: congela onde ele caiu.

import type { Timing } from "../shared/messages";
import { classifyTiming, timingBoundsMs } from "./shot";
import { TUNING } from "./tuning";

/** Trecho cinza antes da janela (ms): o marcador entra nele antes de chegar no azul, para dar tempo de se preparar. */
export const LEAD_MS = 450;
/** Depois do golpe, o resultado fica parado pelo menos isto antes de a régua voltar a acompanhar a bola. */
const RESULT_HOLD_MS = 900;
/** Sem bola vindo, o resultado some depois disto. */
const VISIBLE_MS = 2500;

/** Posição (0..1) do offset na régua, que vai de −(LEAD_MS + windowEarlyMs) a +windowLateMs; fora fica na ponta. */
export function barFraction(offsetMs: number): number {
  const start = LEAD_MS + TUNING.windowEarlyMs;
  const f = (offsetMs + start) / (start + TUNING.windowLateMs);
  return Math.min(1, Math.max(0, f));
}

/** "+120 ms" / "−40 ms" / "0 ms". */
export function offsetLabel(offsetMs: number): string {
  const ms = Math.round(offsetMs);
  return `${ms > 0 ? "+" : ms < 0 ? "−" : ""}${Math.abs(ms)} ms`;
}

export type LiveZone = "wait" | Timing;

const LIVE_TEXT: Record<LiveZone, string> = {
  wait: "AGUARDE",
  early: "ADIANTADO · cruzada",
  "on-time": "NO TEMPO · centro",
  late: "ATRASADO · paralela",
};

/** O que um golpe feito agora daria, com a bola a `offsetMs` da linha de contato (negativo = ainda não chegou). */
export function liveZone(offsetMs: number, vz: number): LiveZone {
  if (offsetMs < -TUNING.windowEarlyMs) return "wait";
  return classifyTiming(offsetMs, vz);
}

export function liveText(zone: LiveZone): string {
  return LIVE_TEXT[zone];
}

export function createTimingBar(root: HTMLElement) {
  const [wait, early, onTime, late] = Array.from(root.querySelectorAll<HTMLElement>(".tb-band"));
  const bandOf: Record<LiveZone, HTMLElement> = { wait, early, "on-time": onTime, late };
  let lastVz: number | undefined = -1;
  /** Larguras proporcionais às faixas reais, que dependem da velocidade da bola (timing pela posição). */
  function bands(vz?: number) {
    if (vz === lastVz || (vz !== undefined && lastVz !== undefined && Math.abs(vz - lastVz) < 0.2)) return;
    lastVz = vz;
    const b = timingBoundsMs(vz);
    const e = Math.min(b.early, TUNING.windowEarlyMs);
    const l = Math.min(b.late, TUNING.windowLateMs);
    wait.style.flexGrow = String(LEAD_MS);
    early.style.flexGrow = String(TUNING.windowEarlyMs - e);
    onTime.style.flexGrow = String(e + l);
    late.style.flexGrow = String(TUNING.windowLateMs - l);
  }
  bands(undefined);
  const marker = root.querySelector<HTMLElement>(".tb-marker")!;
  const label = root.querySelector<HTMLElement>(".tb-label")!;
  let holdUntil = 0;
  let hideAt = 0;

  function highlight(zone: LiveZone | null) {
    for (const [z, el] of Object.entries(bandOf)) el.classList.toggle("tb-current", z === zone);
  }

  return {
    /** Resultado do golpe. `miss`: fora da janela (a bola não foi rebatida). `vz`: velocidade da bola no contato. */
    show(offsetMs: number, miss: "early" | "late" | null, vz?: number) {
      bands(vz);
      root.classList.remove("live");
      highlight(null);
      marker.style.left = `${barFraction(offsetMs) * 100}%`;
      marker.classList.toggle("miss", miss !== null);
      label.textContent = miss === "early" ? `cedo demais (${offsetLabel(offsetMs)})`
        : miss === "late" ? `tarde demais (${offsetLabel(offsetMs)})` : offsetLabel(offsetMs);
      root.classList.add("visible");
      const now = performance.now();
      holdUntil = now + RESULT_HOLD_MS;
      hideAt = now + VISIBLE_MS;
    },
    /** Bola vindo: chamar a cada frame com a distância em tempo até a linha de contato. */
    live(offsetMs: number, vz: number) {
      const now = performance.now();
      if (now < holdUntil) return;
      // Bola já passou da janela: nada mais a rebater.
      if (offsetMs > TUNING.windowLateMs) return this.idle();
      // Resultado ainda na tela e a bola nova ainda fora da régua: deixa o resultado.
      if (now < hideAt && barFraction(offsetMs) === 0) return;
      hideAt = 0;
      bands(vz);
      const zone = liveZone(offsetMs, vz);
      root.classList.add("visible", "live");
      marker.classList.remove("miss");
      marker.style.left = `${barFraction(offsetMs) * 100}%`;
      highlight(zone);
      label.textContent = liveText(zone);
    },
    /** Nenhuma bola vindo: some quando o resultado do último golpe já ficou o bastante. */
    idle() {
      if (performance.now() < hideAt) return;
      root.classList.remove("visible", "live");
      highlight(null);
    },
  };
}
