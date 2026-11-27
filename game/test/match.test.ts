import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { playableShot, TennisBall, type Velocity } from "../src/screen/physics";
import { COURT_LINES, inSingles } from "../src/screen/court";
import type { Point3, ShotResult } from "../src/screen/shot";
import { TUNING } from "../src/screen/tuning";
import type { Character } from "../src/screen/character";
import type { ModeContext } from "../src/screen/modes/mode";
import { cpuErrorChance, cpuReturn, createMatchMode, tossVelocity, type Rng } from "../src/screen/modes/match";
import type { ScoreView } from "../src/screen/score";

/** Simula a 60 Hz: rede, primeiro quique e altura ao cruzar a linha de contato (se cruzar antes de quicar 2 vezes). */
function fly(from: Point3, v: Velocity, hitter: "cpu" | "machine" = "cpu") {
  const ball = new TennisBall();
  ball.launch(from, v, hitter);
  let bounce: { x: number; z: number } | null = null;
  let contactY: number | null = null;
  let net = false;
  for (let i = 0; i < 600 && ball.bounceCount < 2; i++) {
    const prev = { y: ball.y, z: ball.z };
    const step = ball.update(1 / 60);
    if (step.netHit) net = true;
    if (step.bounce && !bounce) bounce = step.bounce;
    if (contactY === null && prev.z < TUNING.contactZ && ball.z >= TUNING.contactZ) {
      contactY = prev.y + ((TUNING.contactZ - prev.z) / (ball.z - prev.z)) * (ball.y - prev.y);
    }
  }
  return { bounce, contactY, net };
}

/** Gerador que devolve os valores dados em ciclo. */
const seq = (...values: number[]): Rng => {
  let i = 0;
  return () => values[i++ % values.length];
};

const shot = (power = 0.5, x = 0): ShotResult => ({ power, sideOk: true, target: { x, z: -8 } }) as ShotResult;

describe("física da partida", () => {
  it("toss: cruza a linha de contato indo para +z, na altura da raquete, sem quicar antes", () => {
    const from = { x: 0.7, y: TUNING.serveTossY, z: TUNING.serveTossZ };
    const r = fly(from, tossVelocity(from), "machine");
    expect(r.contactY).toBeCloseTo(TUNING.wallContactY, 1);
    expect(r.bounce!.z).toBeGreaterThan(TUNING.contactZ);
  });

  it("saque da CPU chega jogável ao jogador", () => {
    for (const x of [-TUNING.cpuReturnMaxX, 0, TUNING.cpuReturnMaxX]) {
      const from = { x: 0.5, y: TUNING.cpuServeY, z: TUNING.cpuServeZ };
      const r = fly(from, playableShot(from, TUNING.cpuServeSpeed, () => x));
      expect(r.net).toBe(false);
      expect(inSingles(r.bounce!, "player")).toBe(true);
      expect(r.contactY!).toBeGreaterThan(0.4);
      expect(r.contactY!).toBeLessThan(1.8);
    }
  });

  const from = { x: 1, y: 1, z: -9 };
  it("volta certa da CPU: passa a rede, quica na quadra do jogador e chega rebatível", () => {
    for (const k of [0, 0.5, 0.99]) {
      const r = fly(from, cpuReturn(from, null, () => k));
      expect(r.net).toBe(false);
      expect(inSingles(r.bounce!, "player")).toBe(true);
      expect(r.contactY!).toBeGreaterThan(0.4);
      expect(r.contactY!).toBeLessThan(1.8);
    }
  });

  it("erros da CPU: rede, longa e na lateral", () => {
    expect(fly(from, cpuReturn(from, "net", () => 0.5)).net).toBe(true);
    const long = fly(from, cpuReturn(from, "long", () => 0.5));
    expect(long.net).toBe(false);
    expect(long.bounce!.z).toBeGreaterThan(COURT_LINES.halfLength);
    const wide = fly(from, cpuReturn(from, "wide", () => 0.5));
    expect(wide.net).toBe(false);
    expect(Math.abs(wide.bounce!.x)).toBeGreaterThan(COURT_LINES.singlesHalfWidth);
    expect(wide.bounce!.z).toBeGreaterThan(0);
  });

  it("chance de erro: base, cresce com força e lateral, com teto", () => {
    expect(cpuErrorChance(0, 0)).toBeCloseTo(TUNING.cpuErrorBase);
    expect(cpuErrorChance(0.8, 0)).toBeGreaterThan(cpuErrorChance(0.3, 0));
    expect(cpuErrorChance(0.5, 1)).toBeGreaterThan(cpuErrorChance(0.5, 0));
    expect(cpuErrorChance(1, 1)).toBeLessThanOrEqual(TUNING.cpuErrorMax);
  });

  it("quadra de simples: linhas contam como dentro", () => {
    expect(inSingles({ x: COURT_LINES.singlesHalfWidth, z: -COURT_LINES.halfLength }, "far")).toBe(true);
    expect(inSingles({ x: 0, z: -COURT_LINES.halfLength - 0.1 }, "far")).toBe(false);
    expect(inSingles({ x: COURT_LINES.singlesHalfWidth + 0.1, z: 5 }, "player")).toBe(false);
    expect(inSingles({ x: 0, z: 5 }, "far")).toBe(false);
  });
});

describe("modo Partida vs CPU", () => {
  type Ctx = ModeContext & { feedback: ReturnType<typeof vi.fn>; newBall: ReturnType<typeof vi.fn>; showScore: ReturnType<typeof vi.fn> };
  let ctx: Ctx;
  beforeEach(() => {
    vi.useFakeTimers();
    ctx = {
      scene: new THREE.Scene(),
      ball: new TennisBall(),
      player: {} as Character,
      feedback: vi.fn(),
      setRally: vi.fn(),
      newBall: vi.fn(),
      hand: () => "right",
      showLesson: vi.fn(),
      showScore: vi.fn(),
    };
  });
  afterEach(() => vi.useRealTimers());

  const lastScore = (): ScoreView => ctx.showScore.mock.calls.at(-1)![0];
  const lastFeedback = (): string => ctx.feedback.mock.calls.at(-1)![0];

  /** Do saque até a bola em jogo (rally), seja quem for que saca. */
  function toRally(m: ReturnType<typeof createMatchMode>) {
    vi.advanceTimersByTime(TUNING.servePauseMs);
    if (ctx.ball.lastHitter === "machine") {
      // toss do jogador: golpe aceito e quique dentro do lado de lá
      m.onShot(shot());
      ctx.ball.lastHitter = "player";
      m.onBounce({ x: 0, z: -6, half: "far", count: 1 });
    }
  }

  /** Ponto para `who` (rede de quem perde) e espera o próximo saque. */
  function point(m: ReturnType<typeof createMatchMode>, who: "player" | "cpu") {
    toRally(m);
    ctx.ball.lastHitter = who === "player" ? "cpu" : "player";
    m.onNet();
    vi.advanceTimersByTime(TUNING.pointPauseMs);
  }

  it("start: CPU em cena, placar 0-0 com o jogador sacando; stop remove a CPU e esconde o placar", () => {
    const m = createMatchMode(ctx);
    m.start();
    expect(ctx.scene.children.length).toBe(1);
    expect(lastScore()).toEqual({ games: { player: 0, cpu: 0 }, points: "0-0", server: "player", result: null });
    expect(lastFeedback()).toBe("SEU SAQUE");
    m.stop();
    expect(ctx.scene.children.length).toBe(0);
    expect(ctx.showScore).toHaveBeenLastCalledWith(null);
  });

  it("saque do jogador: pausa, depois toss perto dele indo para a linha de contato", () => {
    const m = createMatchMode(ctx);
    m.start();
    m.update(1 / 60, 0, ctx.ball);
    expect(ctx.ball.vz).toBe(0); // bola na mão durante a pausa
    expect(ctx.newBall).not.toHaveBeenCalled();
    vi.advanceTimersByTime(TUNING.servePauseMs);
    expect(ctx.newBall).toHaveBeenCalledTimes(1);
    expect(ctx.ball.lastHitter).not.toBe("player"); // libera o golpe
    expect(ctx.ball.vz).toBeGreaterThan(0);
    expect(ctx.ball.z).toBeLessThan(TUNING.contactZ);
    expect(ctx.ball.z).toBeGreaterThan(TUNING.contactZ - 2);
  });

  it("saque bom: quique dentro vira rally e a CPU rebate depois do quique, na zona dela", () => {
    const m = createMatchMode(ctx, () => 0.99); // 0,99 > teto: a CPU não erra
    m.start();
    toRally(m);
    ctx.ball.launch({ x: 0, y: 1, z: -7.6 }, { vx: 0, vy: 0, vz: -10 }, "player");
    ctx.ball.bounceCount = 1;
    m.update(1 / 60, 0, ctx.ball);
    expect(ctx.ball.lastHitter).toBe("cpu");
    expect(ctx.ball.vz).toBeGreaterThan(0);
    expect(ctx.newBall).toHaveBeenCalledTimes(2);
    // acerto da CPU: a bola chega jogável ao jogador
    const r = fly(ctx.ball, ctx.ball);
    expect(r.net).toBe(false);
    expect(inSingles(r.bounce!, "player")).toBe(true);
  });

  it("CPU não rebate antes do quique", () => {
    const m = createMatchMode(ctx);
    m.start();
    toRally(m);
    ctx.ball.launch({ x: 0, y: 1, z: -7.6 }, { vx: 0, vy: 0, vz: -10 }, "player");
    m.update(1 / 60, 0, ctx.ball);
    expect(ctx.ball.lastHitter).toBe("player");
  });

  it("CPU erra com rng fixo: bola na rede", () => {
    const m = createMatchMode(ctx, () => 0); // 0 < chance: erro; tipo = primeiro (rede)
    m.start();
    toRally(m);
    ctx.ball.launch({ x: 0, y: 1, z: -8 }, { vx: 0, vy: 0, vz: -10 }, "player");
    ctx.ball.bounceCount = 1;
    m.update(1 / 60, 0, ctx.ball);
    expect(ctx.ball.lastHitter).toBe("cpu");
    expect(fly(ctx.ball, ctx.ball).net).toBe(true);
  });

  it("CPU erra para fora: se o jogador pega no ar, o ponto é dele", () => {
    const m = createMatchMode(ctx, seq(0, 0.5)); // erro; tipo índice 1 (longa)
    m.start();
    toRally(m);
    ctx.ball.launch({ x: 0, y: 1, z: -8 }, { vx: 0, vy: 0, vz: -10 }, "player");
    ctx.ball.bounceCount = 1;
    m.update(1 / 60, 0, ctx.ball);
    expect(ctx.ball.lastHitter).toBe("cpu");
    m.onShot(shot());
    expect(lastFeedback()).toBe("FORA · PONTO SEU");
    expect(lastScore().points).toBe("15-0");
  });

  it("falta e dupla falta: jogador não acerta o toss duas vezes → ponto da CPU", () => {
    const m = createMatchMode(ctx);
    m.start();
    vi.advanceTimersByTime(TUNING.servePauseMs);
    m.update(TUNING.serveTossTime + 1, 0, ctx.ball);
    expect(lastFeedback()).toBe("FALTA");
    vi.advanceTimersByTime(TUNING.pointPauseMs);
    expect(lastFeedback()).toBe("SEGUNDO SAQUE");
    vi.advanceTimersByTime(TUNING.servePauseMs);
    expect(ctx.newBall).toHaveBeenCalledTimes(2);
    m.update(TUNING.serveTossTime + 1, 0, ctx.ball);
    expect(lastFeedback()).toBe("DUPLA FALTA · PONTO DA CPU");
    expect(lastScore().points).toBe("0-15");
  });

  it("saque na rede ou fora é falta; a falta zera no ponto seguinte", () => {
    const m = createMatchMode(ctx);
    m.start();
    vi.advanceTimersByTime(TUNING.servePauseMs);
    m.onShot(shot());
    ctx.ball.lastHitter = "player";
    m.onNet();
    expect(lastFeedback()).toBe("FALTA");
    vi.advanceTimersByTime(TUNING.pointPauseMs + TUNING.servePauseMs);
    m.onShot(shot());
    ctx.ball.lastHitter = "player";
    m.onBounce({ x: 0, z: -COURT_LINES.halfLength - 1, half: "far", count: 1 });
    expect(lastFeedback()).toBe("DUPLA FALTA · PONTO DA CPU");
    vi.advanceTimersByTime(TUNING.pointPauseMs);
    expect(lastFeedback()).toBe("SEU SAQUE"); // primeiro saque de novo
  });

  it("ponto por rede: quem bateu perde", () => {
    const m = createMatchMode(ctx);
    m.start();
    toRally(m);
    ctx.ball.lastHitter = "player";
    m.onNet();
    expect(lastFeedback()).toBe("NA REDE · PONTO DA CPU");
    vi.advanceTimersByTime(TUNING.pointPauseMs);
    toRally(m);
    ctx.ball.lastHitter = "cpu";
    m.onNet();
    expect(lastFeedback()).toBe("NA REDE · PONTO SEU");
    expect(lastScore().points).toBe("15-15");
  });

  it("ponto por fora: primeiro quique fora da quadra de simples do adversário", () => {
    const m = createMatchMode(ctx);
    m.start();
    toRally(m);
    ctx.ball.lastHitter = "player";
    m.onBounce({ x: COURT_LINES.singlesHalfWidth + 0.3, z: -5, half: "far", count: 1 });
    expect(lastFeedback()).toBe("FORA · PONTO DA CPU");
    vi.advanceTimersByTime(TUNING.pointPauseMs);
    toRally(m);
    ctx.ball.lastHitter = "cpu";
    m.onBounce({ x: 0, z: COURT_LINES.halfLength + 0.5, half: "player", count: 1 });
    expect(lastFeedback()).toBe("FORA · PONTO SEU");
  });

  it("ponto por dois quiques: quem deixou quicar duas vezes perde", () => {
    const m = createMatchMode(ctx);
    m.start();
    toRally(m);
    ctx.ball.lastHitter = "cpu";
    m.onBounce({ x: 0, z: 6, half: "player", count: 1 });
    expect(ctx.feedback).toHaveBeenCalledTimes(1); // só o "SEU SAQUE"
    m.onBounce({ x: 0, z: 11, half: "player", count: 2 });
    expect(lastFeedback()).toBe("DOIS QUIQUES · PONTO DA CPU");
    vi.advanceTimersByTime(TUNING.pointPauseMs);
    toRally(m);
    ctx.ball.lastHitter = "player";
    m.onBounce({ x: 0, z: -5, half: "far", count: 2 });
    expect(lastFeedback()).toBe("DOIS QUIQUES · PONTO SEU");
  });

  it("bola da CPU que passou do jogador: ponto da CPU", () => {
    const m = createMatchMode(ctx);
    m.start();
    toRally(m);
    ctx.ball.launch({ x: 0, y: 1, z: 14.5 }, { vx: 0, vy: 0, vz: 10 }, "cpu");
    m.update(1 / 60, 0, ctx.ball);
    expect(lastFeedback()).toBe("PASSOU · PONTO DA CPU");
  });

  it("game: troca o saque; a CPU saca com bola jogável", () => {
    const m = createMatchMode(ctx, () => 0.5);
    m.start();
    for (let i = 0; i < 3; i++) point(m, "player");
    toRally(m);
    ctx.ball.lastHitter = "cpu";
    m.onNet();
    expect(lastFeedback()).toBe("NA REDE · GAME SEU");
    expect(lastScore()).toMatchObject({ games: { player: 1, cpu: 0 }, points: "0-0", server: "cpu" });
    vi.advanceTimersByTime(TUNING.pointPauseMs);
    expect(lastFeedback()).toBe("SAQUE DA CPU");
    vi.advanceTimersByTime(TUNING.servePauseMs);
    expect(ctx.ball.lastHitter).toBe("cpu");
    expect(ctx.ball.vz).toBeGreaterThan(0);
    const r = fly(ctx.ball, ctx.ball);
    expect(r.net).toBe(false);
    expect(inSingles(r.bounce!, "player")).toBe(true);
  });

  it("fim da partida: mostra o vencedor e recomeça depois de alguns segundos", () => {
    const m = createMatchMode(ctx, () => 0.5);
    m.start();
    for (let i = 0; i < 4 * TUNING.matchGames - 1; i++) point(m, "cpu");
    toRally(m);
    ctx.ball.lastHitter = "player";
    m.onNet();
    expect(lastFeedback()).toBe("CPU VENCEU");
    expect(lastScore()).toMatchObject({ games: { player: 0, cpu: TUNING.matchGames }, result: "CPU VENCEU" });
    vi.advanceTimersByTime(TUNING.pointPauseMs); // ainda mostrando o resultado
    expect(lastScore().result).toBe("CPU VENCEU");
    vi.advanceTimersByTime(TUNING.matchOverMs);
    expect(lastScore()).toEqual({ games: { player: 0, cpu: 0 }, points: "0-0", server: "player", result: null });
    expect(lastFeedback()).toBe("SEU SAQUE");
  });

  it("stop cancela o saque agendado", () => {
    const m = createMatchMode(ctx);
    m.start();
    m.stop();
    vi.advanceTimersByTime(TUNING.servePauseMs);
    expect(ctx.newBall).not.toHaveBeenCalled();
  });

  it("depois do ponto, eventos são ignorados", () => {
    const m = createMatchMode(ctx);
    m.start();
    toRally(m);
    ctx.ball.lastHitter = "player";
    m.onNet();
    m.onNet();
    m.onBounce({ x: 0, z: -5, half: "far", count: 2 });
    expect(lastScore().points).toBe("0-15");
  });
});
