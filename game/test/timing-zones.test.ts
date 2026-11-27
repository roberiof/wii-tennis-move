import { describe, expect, it } from "vitest";
import { zoneBounds } from "../src/screen/timing-zones";
import { classifyTiming } from "../src/screen/shot";
import { TUNING } from "../src/screen/tuning";

describe("faixas de timing no chão", () => {
  it("são contíguas e batem com o julgamento do golpe", () => {
    const vz = 12;
    const b = zoneBounds(vz);
    expect(b.early[1]).toBe(b["on-time"][0]);
    expect(b["on-time"][1]).toBe(b.late[0]);
    // Bola no meio de cada faixa: o golpe feito ali recebe aquele timing.
    for (const t of ["early", "on-time", "late"] as const) {
      const z = (b[t][0] + b[t][1]) / 2;
      const offsetMs = ((z - TUNING.contactZ) / vz) * 1000;
      expect(classifyTiming(offsetMs, vz)).toBe(t);
    }
  });

  it("começam e terminam nas pontas da janela", () => {
    const vz = 10;
    const b = zoneBounds(vz);
    expect(b.early[0]).toBeCloseTo(TUNING.contactZ - (vz * TUNING.windowEarlyMs) / 1000);
    expect(b.late[1]).toBeCloseTo(TUNING.contactZ + (vz * TUNING.windowLateMs) / 1000);
  });
});
