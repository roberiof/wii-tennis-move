import { describe, expect, it } from "vitest";
import { barFraction, LEAD_MS, liveZone, offsetLabel } from "../src/screen/timing-bar";
import { TUNING } from "../src/screen/tuning";

describe("régua de timing", () => {
  const start = LEAD_MS + TUNING.windowEarlyMs;
  const total = start + TUNING.windowLateMs;
  it("posição proporcional (trecho de espera + janela), presa nas pontas", () => {
    expect(barFraction(-start)).toBe(0);
    expect(barFraction(-TUNING.windowEarlyMs)).toBeCloseTo(LEAD_MS / total);
    expect(barFraction(0)).toBeCloseTo(start / total);
    expect(barFraction(TUNING.windowLateMs)).toBe(1);
    expect(barFraction(-5000)).toBe(0);
    expect(barFraction(2000)).toBe(1);
  });
  it("ao vivo: antes da janela é espera; dentro, a mesma classificação do golpe", () => {
    const vz = 12;
    expect(liveZone(-TUNING.windowEarlyMs - 1, vz)).toBe("wait");
    expect(liveZone(-(TUNING.earlyDist / vz) * 1000 - 20, vz)).toBe("early");
    expect(liveZone(0, vz)).toBe("on-time");
    expect(liveZone((TUNING.lateDist / vz) * 1000 + 20, vz)).toBe("late");
  });
  it("rótulo com sinal", () => {
    expect(offsetLabel(120.4)).toBe("+120 ms");
    expect(offsetLabel(-40)).toBe("−40 ms");
    expect(offsetLabel(0)).toBe("0 ms");
  });
});
