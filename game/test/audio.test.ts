import { describe, expect, it } from "vitest";
import { createSfx, sfx, type SfxContext } from "../src/screen/audio";

/** AudioContext falso: registra os ganhos de pico e quantos osciladores tocaram. */
function fakeContext(state = "running") {
  const peaks: number[] = [];
  let started = 0;
  let resumes = 0;
  const param = (onRamp?: (v: number) => void) => ({
    setValueAtTime: () => {},
    exponentialRampToValueAtTime: (v: number) => onRamp?.(v),
  });
  const node = () => ({ connect: () => {} });
  const ctx = {
    state,
    currentTime: 0,
    destination: node(),
    resume: () => { resumes++; return Promise.resolve(); },
    createOscillator: () => ({ ...node(), type: "", frequency: param(), start: () => { started++; }, stop: () => {} }),
    createGain: () => ({ ...node(), gain: param((v) => peaks.push(v)) }),
    createBiquadFilter: () => ({ ...node(), type: "", frequency: param() }),
  };
  return {
    ctx: ctx as unknown as SfxContext,
    peaks,
    started: () => started,
    resumes: () => resumes,
  };
}

const all = (s: ReturnType<typeof createSfx>) => {
  s.unlock(); s.hit(0.7); s.bounce(5); s.net(); s.timingMiss(); s.point(true); s.point(false); s.cheer();
};

describe("efeitos sonoros", () => {
  it("sem contexto (ou fábrica que lança) não lança erro", () => {
    expect(() => all(createSfx(() => null))).not.toThrow();
    expect(() => all(createSfx(() => { throw new Error("sem Web Audio"); }))).not.toThrow();
    expect(() => all(sfx)).not.toThrow(); // instância do jogo, fora do navegador
  });

  it("contexto que quebra no meio não lança erro", () => {
    const broken = { state: "running", currentTime: 0, createOscillator: () => { throw new Error("x"); } };
    expect(() => all(createSfx(() => broken as unknown as SfxContext))).not.toThrow();
  });

  it("toca com contexto rodando", () => {
    const f = fakeContext();
    all(createSfx(() => f.ctx));
    expect(f.started()).toBeGreaterThan(0);
  });

  it("contexto suspenso: tenta resume e fica em silêncio", () => {
    const f = fakeContext("suspended");
    const s = createSfx(() => f.ctx);
    s.hit(1);
    expect(f.started()).toBe(0);
    expect(f.resumes()).toBe(1);
  });

  it("mudo silencia", () => {
    const f = fakeContext();
    const s = createSfx(() => f.ctx);
    s.toggleMute();
    s.hit(1); s.bounce(); s.net(); s.timingMiss(); s.point(true); s.cheer();
    expect(f.started()).toBe(0);
  });

  it("força maior dá ganho maior", () => {
    const peak = (force: number) => {
      const f = fakeContext();
      createSfx(() => f.ctx).hit(force);
      return Math.max(...f.peaks);
    };
    expect(peak(1)).toBeGreaterThan(peak(0.2));
    expect(peak(5)).toBe(peak(1)); // força fora de 0..1 é presa
  });

  it("tecla de mudo alterna", () => {
    const s = createSfx(() => null);
    expect(s.isMuted()).toBe(false);
    expect(s.toggleMute()).toBe(true);
    expect(s.isMuted()).toBe(true);
    expect(s.toggleMute()).toBe(false);
  });
});
