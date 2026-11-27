// Partida vs CPU: um set curto (primeiro a TUNING.matchGames games), sem vantagem, com saque e placar.
// Saque do jogador: a bola é lançada perto dele e cruza a linha de contato; o golpe normal (ShotResolver) rebate.
// Duas tentativas: rede, quique fora da quadra de simples adversária ou bola não rebatida = falta.
// Sem caixa de saque: vale quicar em qualquer lugar da quadra de simples do outro lado.
// Ponto: rede → quem bateu perde; 1º quique fora → quem bateu perde; 2 quiques de um lado → esse lado perde;
// bola passou do jogador (fundo) ou parou → jogador perde. A CPU corre até a bola e erra com chance que cresce
// com a força e a lateral do golpe do jogador.

import { Character } from "../character";
import { COURT_LINES, inSingles } from "../court";
import { aimShot, BALL_RADIUS, GRAVITY, NET_HEIGHT, playableShot, type TennisBall, type Velocity } from "../physics";
import { handSign, shotPower, type Point3, type ShotResult } from "../shot";
import { addPoint, gameEnded, newMatch, other, scoreView, type ScoreState, type Who } from "../score";
import { TUNING } from "../tuning";
import { sfx } from "../audio";
import type { Mode, ModeContext } from "./mode";

export type Rng = () => number;

type Phase =
  /** Pausa antes do saque; a bola fica na mão de quem saca. */
  | "pre-serve"
  /** Toss do jogador no ar, esperando o golpe. */
  | "toss"
  /** Saque do jogador no ar, antes do primeiro quique (rede ou fora = falta). */
  | "serve"
  | "rally"
  /** Ponto decidido; esperando o próximo saque. */
  | "over";

export type CpuError = "net" | "long" | "wide";

const OK_COLOR = "#00f0ff";
const BAD_COLOR = "#ff7a45";
/** Bola além disto (m) em abs(z) ou abs(x): saiu de jogo. Em z, depois do fim da janela de golpe atrasado. */
const OUT_Z = 14;
const OUT_X = 9;
/** Folga (s) depois da janela de golpe atrasado para declarar que o jogador não acertou o toss. */
const TOSS_GRACE_S = 0.2;

/** Velocidade do toss: sai de `from` e cruza a linha de contato serveTossTime s depois, na altura da raquete. */
export function tossVelocity(from: Point3): Velocity {
  const T = TUNING.serveTossTime;
  return {
    vx: 0,
    vy: (TUNING.wallContactY - from.y - 0.5 * GRAVITY * T * T) / T,
    vz: (TUNING.contactZ - from.z) / T,
  };
}

/** Chance de a CPU errar a volta: cresce com a força (0..1) e a lateral (0..1) do golpe do jogador, com teto. */
export function cpuErrorChance(power: number, lateral: number): number {
  const c = TUNING.cpuErrorBase + TUNING.cpuErrorPower * power + TUNING.cpuErrorSide * lateral;
  return Math.max(0, Math.min(TUNING.cpuErrorMax, c));
}

/** Bola que bate na rede: cruza z = 0 na metade da altura da rede. */
function netShot(from: Point3, x: number, vz: number): Velocity {
  const T = Math.abs(from.z) / vz;
  return { vx: (x - from.x) / T, vy: (NET_HEIGHT / 2 - from.y - 0.5 * GRAVITY * T * T) / T, vz };
}

const between = (rng: Rng, lo: number, hi: number) => lo + rng() * (hi - lo);

/** Volta da CPU saindo de `from`: jogável para o jogador ou um erro (rede, longa, na lateral). */
export function cpuReturn(from: Point3, error: CpuError | null, rng: Rng): Velocity {
  const vz = between(rng, TUNING.cpuMinSpeed, TUNING.cpuMaxSpeed);
  const x = between(rng, -TUNING.cpuReturnMaxX, TUNING.cpuReturnMaxX);
  if (error === "net") return netShot(from, x, vz);
  if (error === "long") return aimShot(from, { x, z: COURT_LINES.halfLength + between(rng, 0.8, 2) }, vz, TUNING.netClearance);
  if (error === "wide") {
    const wideX = (x >= 0 ? 1 : -1) * (COURT_LINES.singlesHalfWidth + between(rng, 0.8, 1.8));
    return aimShot(from, { x: wideX, z: between(rng, 5, 8) }, vz, TUNING.netClearance);
  }
  return playableShot(from, vz, () => x);
}

function stopped(ball: TennisBall): boolean {
  return ball.y <= BALL_RADIUS + 0.01 && Math.abs(ball.vy) < 0.2 && Math.hypot(ball.vx, ball.vz) < 1;
}

export function createMatchMode(ctx: ModeContext, rng: Rng = Math.random): Mode {
  const { ball } = ctx;
  const cpu = new Character({ color: 0x72d600, isCpu: true }); // verde clássico do MSN Messenger
  cpu.group.position.set(0, 0, -9.5);
  cpu.group.rotation.y = Math.PI; // de frente para o jogador

  let score: ScoreState = newMatch();
  let phase: Phase = "pre-serve";
  /** Faltas no ponto atual (0 ou 1). */
  let faults = 0;
  let rally = 0;
  /** Bola parada na mão de quem saca, durante a pausa. */
  let hold: Point3 = { x: 0, y: 1, z: 0 };
  let holdHitter: "machine" | "cpu" = "machine";
  let tossTime = 0;
  /** A CPU já rebateu a bola atual do jogador. */
  let cpuHit = false;
  /** A última volta da CPU foi longa ou na lateral: se o jogador pegar no ar, o ponto é dele assim mesmo. */
  let cpuMissOut = false;
  /** Força efetiva e lateral (0..1) do último golpe do jogador. */
  let lastShot = { power: 0, lateral: 0 };
  let timer: ReturnType<typeof setTimeout> | null = null;

  function later(ms: number, fn: () => void) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn();
    }, ms);
  }

  const showScore = () => ctx.showScore?.(scoreView(score));

  function holdBall() {
    ball.launch(hold, { vx: 0, vy: 0, vz: 0 }, holdHitter);
  }

  /** Começa um ponto (ou o segundo saque): pausa com a bola na mão de quem saca. */
  function startPoint() {
    phase = "pre-serve";
    rally = 0;
    ctx.setRally(0);
    cpuHit = false;
    cpuMissOut = false;
    showScore();
    if (score.server === "player") {
      hold = { x: handSign(ctx.hand()) * TUNING.reach, y: TUNING.serveTossY, z: TUNING.serveTossZ };
      holdHitter = "machine"; // ninguém bateu: qualquer valor diferente de "player" libera o golpe
      ctx.feedback(faults === 0 ? "SEU SAQUE" : "SEGUNDO SAQUE", OK_COLOR);
      later(TUNING.servePauseMs, toss);
    } else {
      hold = { x: between(rng, -1, 1), y: TUNING.cpuServeY, z: TUNING.cpuServeZ };
      holdHitter = "cpu";
      ctx.feedback("SAQUE DA CPU", "#72ff00");
      later(TUNING.servePauseMs, cpuServe);
    }
    holdBall();
  }

  function toss() {
    ball.launch(hold, tossVelocity(hold), "machine");
    ctx.newBall();
    tossTime = 0;
    phase = "toss";
  }

  function cpuServe() {
    const x = between(rng, -TUNING.cpuReturnMaxX, TUNING.cpuReturnMaxX);
    cpu.triggerSwing(1);
    ball.launch(hold, playableShot(hold, TUNING.cpuServeSpeed, () => x), "cpu");
    sfx.hit(0.6);
    ctx.newBall();
    phase = "rally";
  }

  function cpuSwing() {
    cpuHit = true;
    const chance = cpuErrorChance(lastShot.power, lastShot.lateral);
    const kinds: CpuError[] = ["net", "long", "wide"];
    const error = rng() < chance ? kinds[Math.min(kinds.length - 1, Math.floor(rng() * kinds.length))] : null;
    const from = { x: ball.x, y: ball.y, z: ball.z };
    cpu.triggerSwing(ball.x >= cpu.group.position.x ? -1 : 1); // CPU de frente: o lado dela é o oposto
    ball.launch(from, cpuReturn(from, error, rng), "cpu");
    sfx.hit(0.5);
    cpuMissOut = error === "long" || error === "wide";
    ctx.newBall();
  }

  /** Falta no saque do jogador: segunda tentativa ou dupla falta (ponto da CPU). */
  function fault() {
    phase = "over";
    faults++;
    if (faults >= 2) return pointTo("cpu", "DUPLA FALTA");
    ctx.feedback("FALTA", BAD_COLOR);
    sfx.point(false);
    later(TUNING.pointPauseMs, startPoint);
  }

  function pointTo(winner: Who, reason: string) {
    phase = "over";
    faults = 0;
    const before = score;
    score = addPoint(score, winner);
    showScore();
    const mine = winner === "player";
    if (score.winner && mine) sfx.cheer();
    else sfx.point(mine);
    if (score.winner) {
      ctx.feedback(scoreView(score).result!, mine ? OK_COLOR : BAD_COLOR);
      later(TUNING.matchOverMs, () => {
        score = newMatch();
        startPoint();
      });
      return;
    }
    const text = gameEnded(before, score) ? (mine ? "GAME SEU" : "GAME DA CPU") : mine ? "PONTO SEU" : "PONTO DA CPU";
    ctx.feedback(`${reason} · ${text}`, mine ? OK_COLOR : BAD_COLOR);
    later(TUNING.pointPauseMs, startPoint);
  }

  /** Quem bateu a bola em jogo agora (null = toss ou bola parada). */
  const hitter = (): Who | null => (ball.lastHitter === "player" || ball.lastHitter === "cpu" ? ball.lastHitter : null);

  return {
    id: "match",
    start() {
      ctx.scene.add(cpu.group);
      score = newMatch();
      faults = 0;
      startPoint();
    },
    update(dt) {
      // CPU corre até onde a bola vai chegar no campo dela
      if (ball.vz < 0 && phase !== "pre-serve") {
        const t = Math.max(0.05, (ball.z - -9.0) / Math.max(1, -ball.vz));
        cpu.setTargetPosition(Math.max(-4.8, Math.min(4.8, ball.x + ball.vx * t)), -9.2);
      } else {
        cpu.setTargetPosition(0, -9.5);
      }
      cpu.update(dt);

      if (phase === "pre-serve") return holdBall();
      if (phase === "toss") {
        tossTime += dt;
        if (tossTime > TUNING.serveTossTime + TUNING.windowLateMs / 1000 + TOSS_GRACE_S) fault();
        return;
      }
      if (phase !== "serve" && phase !== "rally") return;

      // CPU rebate depois do quique, quando a bola chega na zona dela
      if (phase === "rally" && hitter() === "player" && !cpuHit && ball.bounceCount === 1 &&
        ((ball.z <= TUNING.cpuHitZ && ball.y < TUNING.cpuReachY) || ball.z <= TUNING.cpuLastZ)) {
        return cpuSwing();
      }

      // Saiu de jogo ou parou sem quique decisivo: bola da CPU que passou do jogador → ponto da CPU
      const out = Math.abs(ball.x) > OUT_X || Math.abs(ball.z) > OUT_Z;
      if (out || stopped(ball)) {
        const h = hitter();
        if (h === "cpu") return pointTo("cpu", out ? "PASSOU" : "BOLA PAROU");
        if (phase === "serve") return fault();
        // Bola do jogador: fora sem quicar = erro dele; depois de quicar dentro, a CPU não devolveu.
        return pointTo(ball.bounceCount === 0 ? "cpu" : "player", "FORA");
      }
    },
    onShot(r: ShotResult) {
      if (phase === "toss") phase = "serve";
      else if (phase !== "rally") return;
      else if (cpuMissOut && ball.bounceCount === 0) return pointTo("player", "FORA"); // ia sair: pegou no ar
      cpuHit = false;
      cpuMissOut = false;
      const p = shotPower(r.power, r.sideOk).power;
      lastShot = { power: p, lateral: Math.min(1, Math.abs(r.target.x) / TUNING.crossX) };
      rally++;
      ctx.setRally(rally);
    },
    onBounce(b) {
      if (phase !== "serve" && phase !== "rally") return;
      const h = hitter();
      if (!h) return;
      if (b.count >= 2) {
        const loser: Who = b.half === "player" ? "player" : "cpu";
        return pointTo(other(loser), "DOIS QUIQUES");
      }
      if (b.count !== 1) return;
      const targetHalf = h === "player" ? "far" : "player";
      if (!inSingles(b, targetHalf)) return phase === "serve" ? fault() : pointTo(other(h), "FORA");
      if (phase === "serve") phase = "rally";
    },
    onNet() {
      if (phase === "serve") return fault();
      const h = hitter();
      if (phase === "rally" && h) pointTo(other(h), "NA REDE");
    },
    stop() {
      if (timer) clearTimeout(timer);
      timer = null;
      ctx.scene.remove(cpu.group);
      ctx.showScore?.(null);
    },
  };
}
