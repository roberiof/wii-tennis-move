import type { Hand, Side, Timing } from "../shared/messages";
import { TUNING } from "./tuning";

export interface Point2 {
  x: number;
  z: number;
}

export interface Point3 extends Point2 {
  y: number;
}

/** Ponto em que a bola cruzou a linha de contato, com a velocidade dela em z (m/s) nesse instante. */
export interface ContactPoint extends Point3 {
  vz?: number;
}

/** Golpe aceito pela tela (dentro da janela). Swing fora da janela não gera ShotResult. */
export interface ShotResult {
  /** t_swing − t_contato, em ms (negativo = adiantado). */
  offsetMs: number;
  timing: Timing;
  /** Lado recebido do celular. */
  side: Side;
  /** Lado que o jogo pedia (o mostrado na etiqueta acima do jogador). */
  expected: Side;
  /** Lado aceito: recebido == esperado, ou leitura incerta (benefício da dúvida). */
  sideOk: boolean;
  /** Lado recebido era o errado, mas a leitura foi incerta e o golpe não foi punido. */
  sideDoubt: boolean;
  /** Margem de confiança do lado recebida do celular (undefined = teclado ou sem calibração). */
  sideMargin?: number;
  /** Força recebida, 0..1 (antes da penalidade de lado errado). */
  power: number;
  /** Onde a bola cruzou a linha de contato (decide o lado esperado e a cruzada/paralela). */
  contact: ContactPoint;
  /** Onde a bola deve quicar. */
  target: Point2;
}

// --- Resolução do golpe (valores em screen/tuning.ts) ---

/** 1 = destro (forehand do lado +x), -1 = canhoto. */
export function handSign(hand: Hand): Side {
  return hand === "right" ? 1 : -1;
}

/**
 * Offset (ms) → adiantado / no tempo / atrasado. Com `vz` (velocidade da bola em z no contato, m/s), decide pela
 * posição da bola em relação à raquete no instante do golpe (earlyDist / lateDist); sem ela, pelas faixas em ms.
 */
export function classifyTiming(offsetMs: number, vz?: number): Timing {
  if (vz !== undefined && vz > 0) {
    const d = (offsetMs / 1000) * vz; // metros que a bola andou além da linha de contato
    if (d < -TUNING.earlyDist) return "early";
    if (d > TUNING.lateDist) return "late";
    return "on-time";
  }
  if (offsetMs < -TUNING.earlyMs) return "early";
  if (offsetMs > TUNING.lateMs) return "late";
  return "on-time";
}

/** Limites (ms) das faixas para uma bola a `vz` m/s: onde a régua de timing desenha cedo · no tempo · tarde. */
export function timingBoundsMs(vz?: number): { early: number; late: number } {
  if (vz === undefined || vz <= 0) return { early: TUNING.earlyMs, late: TUNING.lateMs };
  return { early: (TUNING.earlyDist / vz) * 1000, late: (TUNING.lateDist / vz) * 1000 };
}

/**
 * Timing que um swing feito agora teria, para a bola em `z` vindo com `vz` (> 0) para o jogador; null = fora da janela.
 * Previsão em linha reta até a linha de contato (um quique no caminho muda vz em 8%: erro pequeno).
 */
export function timingIfSwungNow(z: number, vz: number): Timing | null {
  if (vz <= 0) return null;
  const offsetMs = ((z - TUNING.contactZ) / vz) * 1000;
  if (offsetMs < -TUNING.windowEarlyMs || offsetMs > TUNING.windowLateMs) return null;
  return classifyTiming(offsetMs, vz);
}

/** Golpe que a posição da bola pede: bola do lado da mão = forehand. */
export function expectedSide(ballX: number, playerX: number, hand: Hand): Side {
  return (ballX - playerX) * handSign(hand) >= 0 ? 1 : -1;
}

/** Movimento automático: de que lado o jogador se posiciona para uma bola que chega em `ballX`. */
export function preferredSide(ballX: number, hand: Hand): Side {
  return ballX * handSign(hand) < -TUNING.backhandX ? -1 : 1;
}

/**
 * Golpe pedido para a bola que vem, com histerese: uma vez escolhido, só troca se a previsão passar do limiar
 * (`backhandX`) com folga de `sideHysteresis`. Evita que o lado pedido pisque com pequenas mudanças na previsão.
 */
export function chooseSide(ballX: number, hand: Hand, current: Side | null): Side {
  const fresh = preferredSide(ballX, hand);
  if (current === null || fresh === current) return fresh;
  const distToThreshold = Math.abs(ballX * handSign(hand) + TUNING.backhandX);
  return distToThreshold > TUNING.sideHysteresis ? fresh : current;
}

/** x em que o jogador fica para a bola passar a `reach` do corpo, do lado do golpe `side`. */
export function standX(ballX: number, side: Side, hand: Hand): number {
  return ballX - handSign(hand) * side * TUNING.reach;
}

/**
 * Onde a bola deve quicar.
 * Força → profundidade. Timing → lateral: no tempo = centro; adiantado = cruzada (lado oposto ao do contato);
 * atrasado = paralela (mesmo lado). Contato no centro: o lado do contato é o do golpe (forehand de destro = +x).
 */
export function pickTarget(timing: Timing, power: number, contactX: number, side: Side, hand: Hand): Point2 {
  const z = -(TUNING.depthBase + TUNING.depthPerPower * power);
  if (timing === "on-time") return { x: 0, z };
  const contactSide = Math.abs(contactX) >= TUNING.centerContactX ? Math.sign(contactX) : handSign(hand) * side;
  return { x: (timing === "early" ? -1 : 1) * contactSide * TUNING.crossX, z };
}

/**
 * De onde a bola rebatida sai. Num golpe atrasado ela já passou da linha de contato; se saísse de onde está,
 * apareceria atrás do jogador. Sai no máximo da altura do corpo (`contactZ + standBehind`), na raquete.
 */
export function launchPoint(ball: Point3): Point3 {
  return {
    x: ball.x,
    y: Math.max(ball.y, 0.6),
    z: Math.min(ball.z, TUNING.contactZ + TUNING.standBehind),
  };
}

/** Força efetiva e velocidade horizontal, com a penalidade de lado errado. */
export function shotPower(power: number, sideOk: boolean): { power: number; hSpeed: number } {
  const p = sideOk ? power : power * TUNING.wrongSidePower;
  const hSpeed = TUNING.speedBase + TUNING.speedPerPower * p;
  return { power: p, hSpeed: sideOk ? hSpeed : hSpeed / TUNING.wrongSideFlight };
}

/** Leitura do lado incerta demais para punir (teclado e celular sem calibração são sempre "certos"). */
export function sideInDoubt(sideMargin: number | undefined): boolean {
  return sideMargin !== undefined && Math.abs(sideMargin) < TUNING.sideDoubtMargin;
}

/**
 * Monta o ShotResult de um acerto. `planned` = lado pedido ao jogador (etiqueta na tela); sem ele, o esperado
 * sai da posição da bola em relação ao jogador no contato.
 */
export function buildShot(
  offsetMs: number, contact: ContactPoint, side: Side, power: number, playerX: number, hand: Hand, sideMargin?: number,
  planned?: Side,
): ShotResult {
  const timing = classifyTiming(offsetMs, contact.vz);
  const expected = planned ?? expectedSide(contact.x, playerX, hand);
  const matches = side === expected;
  const sideDoubt = !matches && sideInDoubt(sideMargin);
  const sideOk = matches || sideDoubt;
  // Na dúvida, a bola sai como golpe do lado certo (cruzada/paralela pelo lado esperado).
  const effectiveSide = sideDoubt ? ((-side) as Side) : side;
  const target = pickTarget(timing, shotPower(power, sideOk).power, contact.x, effectiveSide, hand);
  return { offsetMs, timing, side, expected, sideOk, sideDoubt, sideMargin, power, contact, target };
}

export interface SwingInput {
  /** Instante do pico, no relógio do jogo (screen/clock). */
  t: number;
  power: number;
  side: Side;
  /** null = teclado/mouse. */
  deviceId: number | null;
  /** Quando chegou à tela, no mesmo relógio (para medir a latência). */
  arrivedAt: number;
  /** Confiança do lado, vinda do celular calibrado (undefined = teclado ou sem calibração). */
  sideMargin?: number;
  /** Início e fim do movimento relativos ao pico (ms), quando vem do celular. Só depuração. */
  startMs?: number;
  endMs?: number;
}

export type Resolution =
  | { kind: "hit"; swing: SwingInput; offsetMs: number; contact: ContactPoint }
  | { kind: "miss"; swing: SwingInput; offsetMs: number; reason: "early" | "late" };

interface Sample extends Point3 {
  t: number;
}

/**
 * Decide se um swing acerta a bola que vem para o jogador, comparando o `t` do swing com o instante
 * em que a bola cruza a linha de contato. Uma resolução de acerto por bola.
 * - Swing antes do cruzamento: fica pendente (o mais recente vale) e é avaliado no cruzamento.
 * - Swing depois do cruzamento: avaliado na chegada.
 * - Erro (cedo ou tarde demais) não encerra a bola: outro swing ainda pode acertar.
 */
export class ShotResolver {
  private contact: { t: number; point: ContactPoint } | null = null;
  private pending: SwingInput | null = null;
  /** Swing do lado oposto ao pedido: pode ser o backswing. Espera até `deadline` por um do lado certo. */
  private suspect: { s: SwingInput; deadline: number } | null = null;
  private done = false;

  constructor(private readonly contactZ = TUNING.contactZ) {}

  /** Nova bola vindo para o jogador (saque ou golpe do outro lado). */
  newBall(): void {
    this.contact = null;
    this.pending = null;
    this.suspect = null;
    this.done = false;
  }

  /**
   * A cada frame, com a posição antes e depois do passo de física. `incoming` = bola vem para o jogador.
   * `expected` = golpe pedido (etiqueta acima do jogador); null = qualquer um.
   */
  frame(prev: Sample, cur: Sample, incoming: boolean, expected: Side | null = null): Resolution | null {
    if (!incoming || this.done) return null;
    if (this.contact) {
      if (!this.suspect || cur.t < this.suspect.deadline) return null;
      const s = this.suspect.s; // nenhum golpe do lado certo veio: vale o que chegou
      this.suspect = null;
      return this.evaluate(s);
    }
    if (!(prev.z < this.contactZ && cur.z >= this.contactZ)) return null;
    const f = (this.contactZ - prev.z) / (cur.z - prev.z);
    const lerp = (a: number, b: number) => a + f * (b - a);
    const dt = (cur.t - prev.t) / 1000;
    const vz = dt > 0 ? (cur.z - prev.z) / dt : undefined;
    this.contact = { t: lerp(prev.t, cur.t), point: { x: lerp(prev.x, cur.x), y: lerp(prev.y, cur.y), z: this.contactZ, vz } };
    const p = this.pending;
    this.pending = null;
    return p ? this.consider(p, expected) : null;
  }

  /** Swing recebido. Retorna null se ficou pendente ou se não há bola vindo. */
  swing(s: SwingInput, incoming: boolean, expected: Side | null = null): Resolution | null {
    if (!incoming || this.done) return null;
    if (!this.contact) {
      this.pending = s; // antes da bola chegar, vale o último (o golpe vem depois da preparação)
      return null;
    }
    return this.consider(s, expected);
  }

  /**
   * Golpe do lado pedido resolve na hora. Do lado oposto, pode ser o backswing de um golpe que ainda vai chegar
   * (o golpe de verdade vem logo depois, no sentido oposto): espera um pouco antes de julgá-lo.
   */
  private consider(s: SwingInput, expected: Side | null): Resolution | null {
    if (expected === null || s.side === expected) {
      this.suspect = null;
      return this.evaluate(s);
    }
    if (!this.suspect || s.power >= this.suspect.s.power) {
      this.suspect = { s, deadline: this.contact!.t + TUNING.windowLateMs + TUNING.backswingGraceMs };
    }
    return null;
  }

  private evaluate(s: SwingInput): Resolution {
    const c = this.contact!;
    const offsetMs = s.t - c.t;
    if (offsetMs < -TUNING.windowEarlyMs) return { kind: "miss", swing: s, offsetMs, reason: "early" };
    if (offsetMs > TUNING.windowLateMs) return { kind: "miss", swing: s, offsetMs, reason: "late" };
    this.done = true;
    return { kind: "hit", swing: s, offsetMs, contact: c.point };
  }
}
