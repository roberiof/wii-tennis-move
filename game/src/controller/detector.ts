// Portado de pocs/poc-01-sensores/src/controller/detector.ts; padrões = parâmetros usados no jogo na S2.

import type { Side } from "../shared/messages";
import type { Rotation } from "./rotation";

export type Axis = "alpha" | "beta" | "gamma";

export interface DetectorParams {
  /** Magnitude (°/s) que inicia o swing. */
  start: number;
  /** Magnitude (°/s) abaixo da qual o swing termina. */
  end: number;
  /** Pausa mínima (ms) entre swings. */
  refractory: number;
  /** Magnitude que corresponde a power = 1 (sem calibração). */
  maxPeak: number;
  /** Duração máxima (ms) de um swing antes de forçar o término (evita travar em inSwing). */
  timeout: number;
  /**
   * Janela (ms) após o fim de um swing em que um swing de sentido oposto é descartado:
   * a volta do braço. Inferência (não medida): a volta gira no sentido contrário ao golpe.
   */
  reverseLockout: number;
  /**
   * Espera (ms) depois do fim de um swing antes de enviá-lo. Se nesse meio-tempo começar um swing de sentido
   * oposto e mais forte, o primeiro era o backswing (preparação) e é trocado pelo segundo.
   */
  hold: number;
  /** Tempo máximo (ms) que o swing seguinte tem para ficar mais forte que o guardado; depois disso, o guardado sai. */
  supersedeCap: number;
}

export const DEFAULT_PARAMS: DetectorParams = {
  start: 380,
  end: 180,
  refractory: 260,
  maxPeak: 1400,
  timeout: 550,
  reverseLockout: 600,
  hold: 120,
  supersedeCap: 160,
};

export interface DetectedSwing {
  /** peak / maxPeak, limitado a 1. Com calibração, a força vem de calibration.powerFor. */
  power: number;
  /** Sinal bruto do eixo dominante no pico. */
  side: Side;
  /**
   * Soma das velocidades de rotação (°/s) de todas as amostras do swing: aponta para o eixo e o sentido
   * em que o celular girou. Usada para classificar forehand/backhand pelos golpes calibrados.
   */
  dir: Rotation;
  peak: number;
  axis: Axis;
  /** Instante do pico, no relógio de `now` (performance.now() no celular). */
  t: number;
  /** Início e fim do movimento, no mesmo relógio (só depuração: onde a régua estava em cada ponto). */
  startT: number;
  endT: number;
}

const AXES: Axis[] = ["alpha", "beta", "gamma"];

/**
 * Detector de pico de rotação: `t` é o instante do pico; `side` é o sinal do eixo dominante no pico.
 * Swing de sentido oposto ao anterior, começando até `reverseLockout` ms depois dele, é descartado (volta do braço).
 *
 * Backswing: levar a raquete para trás também passa do limiar e vinha sendo enviado como golpe, enquanto o golpe
 * de verdade, logo depois e no sentido oposto, caía na pausa ou era descartado como volta. Por isso cada swing
 * espera `hold` ms antes de sair: se outro de sentido oposto começar nesse tempo e ficar mais forte, ele vence.
 */
export function createSwingDetector(params: DetectorParams, onSwing: (s: DetectedSwing) => void) {
  let inSwing = false;
  let swingStart = 0;
  let peak = 0;
  let peakT = 0;
  let peakAxis: Axis = "alpha";
  let peakSign: Side = 1;
  let lastEnd = -Infinity;
  let lastSide: Side | null = null;
  let dir: Rotation = { alpha: 0, beta: 0, gamma: 0 };
  /** Swing terminado, esperando para ver se era backswing. */
  let held: DetectedSwing | null = null;
  let heldEnd = 0;
  /** O swing em curso começou durante a espera de `held` (pode substituí-lo). */
  let challenger = false;

  function release(): void {
    if (!held) return;
    onSwing(held);
    lastEnd = heldEnd;
    lastSide = held.side;
    held = null;
  }

  return (r: Rotation, now: number): void => {
    const mag = Math.hypot(r.alpha, r.beta, r.gamma);

    if (!inSwing) {
      if (held && now - heldEnd > params.hold) release();
      const canStart = held ? true : now - lastEnd > params.refractory;
      if (mag > params.start && canStart) {
        inSwing = true;
        challenger = held !== null;
        swingStart = now;
        peak = 0;
        dir = { alpha: 0, beta: 0, gamma: 0 };
      } else {
        return;
      }
    }

    dir.alpha += r.alpha;
    dir.beta += r.beta;
    dir.gamma += r.gamma;

    if (mag > peak) {
      peak = mag;
      peakT = now;
      peakAxis = AXES.reduce((best, a) => (Math.abs(r[a]) > Math.abs(r[best]) ? a : best));
      peakSign = r[peakAxis] >= 0 ? 1 : -1;
    }

    if (challenger && held) {
      if (peakSign !== held.side && peak > held.peak) {
        held = null; // era o backswing: o swing em curso é o golpe
        challenger = false;
      } else if (now - swingStart > params.supersedeCap) {
        release(); // não superou a tempo: o guardado era o golpe
      }
    }

    if (mag < params.end || now - swingStart > params.timeout) {
      inSwing = false;
      if (challenger) {
        // Começou na espera e não superou o guardado: volta do braço ou repetição dentro da pausa.
        challenger = false;
        release();
        return;
      }
      const isReturn = lastSide !== null && peakSign !== lastSide && swingStart - lastEnd < params.reverseLockout;
      if (isReturn) return; // não conta como swing nem renova as janelas
      held = {
        power: Math.min(peak / params.maxPeak, 1), side: peakSign, dir, peak, axis: peakAxis, t: peakT,
        startT: swingStart, endT: now,
      };
      heldEnd = now;
    }
  };
}
