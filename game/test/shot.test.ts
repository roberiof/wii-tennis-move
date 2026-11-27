import { describe, expect, it } from "vitest";
import {
  buildShot, chooseSide, classifyTiming, timingBoundsMs, launchPoint, expectedSide, pickTarget, preferredSide, ShotResolver, shotPower, standX,
  type SwingInput,
} from "../src/screen/shot";
import { TUNING } from "../src/screen/tuning";

const swingAt = (t: number, side: 1 | -1 = 1): SwingInput => ({ t, power: 0.7, side, deviceId: 1, arrivedAt: t + 80 });

describe("classifyTiming", () => {
  it("faixas: adiantado / no tempo / atrasado", () => {
    expect(classifyTiming(-TUNING.earlyMs - 1)).toBe("early");
    expect(classifyTiming(-TUNING.earlyMs)).toBe("on-time");
    expect(classifyTiming(0)).toBe("on-time");
    expect(classifyTiming(TUNING.lateMs)).toBe("on-time");
    expect(classifyTiming(TUNING.lateMs + 1)).toBe("late");
  });
});

describe("lado", () => {
  it("destro: bola à direita do corpo = forehand; canhoto espelha", () => {
    expect(expectedSide(2, 1, "right")).toBe(1);
    expect(expectedSide(0, 1, "right")).toBe(-1);
    expect(expectedSide(2, 1, "left")).toBe(-1);
    expect(expectedSide(0, 1, "left")).toBe(1);
  });

  it("movimento automático: backhand só para bola bem do lado do backhand", () => {
    expect(preferredSide(0, "right")).toBe(1);
    expect(preferredSide(-0.9, "right")).toBe(1);
    expect(preferredSide(-2, "right")).toBe(-1);
    expect(preferredSide(2, "left")).toBe(-1);
  });

  it("standX deixa a bola do lado do golpe planejado", () => {
    for (const hand of ["right", "left"] as const) {
      for (const side of [1, -1] as const) {
        const x = standX(1.2, side, hand);
        expect(expectedSide(1.2, x, hand)).toBe(side);
        expect(Math.abs(1.2 - x)).toBeCloseTo(TUNING.reach);
      }
    }
  });
});

describe("pickTarget", () => {
  it("força define a profundidade", () => {
    expect(pickTarget("on-time", 0, 0, 1, "right").z).toBeCloseTo(-TUNING.depthBase);
    expect(pickTarget("on-time", 1, 0, 1, "right").z).toBeCloseTo(-(TUNING.depthBase + TUNING.depthPerPower));
  });

  it("no tempo vai ao centro", () => {
    expect(pickTarget("on-time", 0.5, 3, 1, "right").x).toBe(0);
  });

  it("adiantado = cruzada (lado oposto ao contato); atrasado = paralela", () => {
    expect(pickTarget("early", 0.5, 3, 1, "right").x).toBe(-TUNING.crossX);
    expect(pickTarget("late", 0.5, 3, 1, "right").x).toBe(TUNING.crossX);
    expect(pickTarget("early", 0.5, -3, -1, "right").x).toBe(TUNING.crossX);
    expect(pickTarget("late", 0.5, -3, -1, "right").x).toBe(-TUNING.crossX);
  });

  it("contato no centro: forehand de destro adiantado puxa para a esquerda", () => {
    expect(pickTarget("early", 0.5, 0.2, 1, "right").x).toBe(-TUNING.crossX);
    expect(pickTarget("early", 0.5, 0.2, -1, "right").x).toBe(TUNING.crossX);
    expect(pickTarget("early", 0.5, 0.2, 1, "left").x).toBe(TUNING.crossX);
  });
});

describe("lado errado (híbrido)", () => {
  it("metade da força e voo mais lento", () => {
    const ok = shotPower(0.8, true);
    const bad = shotPower(0.8, false);
    expect(bad.power).toBeCloseTo(0.8 * TUNING.wrongSidePower);
    expect(bad.hSpeed).toBeCloseTo((TUNING.speedBase + TUNING.speedPerPower * 0.4) / TUNING.wrongSideFlight);
    expect(ok.hSpeed).toBeCloseTo(TUNING.speedBase + TUNING.speedPerPower * 0.8);
  });

  it("buildShot aplica a penalidade no alvo, mas guarda a força recebida", () => {
    const contact = { x: 2, y: 1, z: TUNING.contactZ };
    const wrong = buildShot(0, contact, -1, 0.8, 1, "right"); // bola à direita, mas backhand
    expect(wrong.sideOk).toBe(false);
    expect(wrong.power).toBe(0.8);
    expect(wrong.target.z).toBeCloseTo(-(TUNING.depthBase + TUNING.depthPerPower * 0.4));
    const right = buildShot(0, contact, 1, 0.8, 1, "right");
    expect(right.sideOk).toBe(true);
    expect(right.target.z).toBeCloseTo(-(TUNING.depthBase + TUNING.depthPerPower * 0.8));
  });
});

describe("ShotResolver com backswing", () => {
  const cz = TUNING.contactZ;
  const before = { x: 1, y: 1, z: cz - 0.1, t: 1000 };
  const after = { x: 1, y: 1, z: cz + 0.1, t: 1016 }; // cruza em t = 1008
  const later = (t: number) => ({ x: 1, y: 1, z: cz + 2, t });
  const back = (t: number): SwingInput => ({ t, power: 0.3, side: -1, deviceId: 1, arrivedAt: t + 80 });

  it("backswing antes da bola e golpe do lado pedido depois dela: vale o golpe (atrasado)", () => {
    const r = new ShotResolver();
    r.swing(back(850), true, 1); // preparação: lado oposto ao forehand pedido
    expect(r.frame(before, after, true, 1)).toBeNull(); // não julga o backswing na hora
    expect(r.swing(swingAt(1150), true, 1)).toMatchObject({ kind: "hit", offsetMs: 142 });
  });

  it("só veio o lado oposto: julga depois da espera", () => {
    const r = new ShotResolver();
    r.swing(back(950), true, 1);
    expect(r.frame(before, after, true, 1)).toBeNull();
    const deadline = 1008 + TUNING.windowLateMs + TUNING.backswingGraceMs;
    expect(r.frame(after, later(deadline - 1), true, 1)).toBeNull();
    expect(r.frame(after, later(deadline), true, 1)).toMatchObject({ kind: "hit", offsetMs: -58 });
  });

  it("golpe do lado pedido resolve na hora", () => {
    const r = new ShotResolver();
    r.swing(swingAt(1000), true, 1);
    expect(r.frame(before, after, true, 1)).toMatchObject({ kind: "hit" });
  });
});

describe("ShotResolver", () => {
  const cz = TUNING.contactZ;
  // Bola cruza a linha de contato entre t = 1000 e t = 1016, exatamente na metade (t = 1008).
  const before = { x: 1, y: 1, z: cz - 0.1, t: 1000 };
  const after = { x: 1.2, y: 0.8, z: cz + 0.1, t: 1016 };

  it("swing antes do cruzamento fica pendente e é avaliado no cruzamento", () => {
    const r = new ShotResolver();
    expect(r.swing(swingAt(900), true)).toBeNull();
    const res = r.frame(before, after, true);
    expect(res).toMatchObject({ kind: "hit", offsetMs: 900 - 1008 });
    if (res?.kind === "hit") {
      expect(res.contact.x).toBeCloseTo(1.1);
      expect(res.contact.z).toBe(cz);
    }
  });

  it("swing depois do cruzamento é avaliado na chegada", () => {
    const r = new ShotResolver();
    expect(r.frame(before, after, true)).toBeNull();
    expect(r.swing(swingAt(1100), true)).toMatchObject({ kind: "hit", offsetMs: 92 });
  });

  it("cedo ou tarde demais é erro, e a bola continua valendo", () => {
    const r = new ShotResolver();
    r.swing(swingAt(1008 - TUNING.windowEarlyMs - 1), true);
    expect(r.frame(before, after, true)).toMatchObject({ kind: "miss", reason: "early" });
    expect(r.swing(swingAt(1008 + TUNING.windowLateMs + 1), true)).toMatchObject({ kind: "miss", reason: "late" });
    expect(r.swing(swingAt(1050), true)).toMatchObject({ kind: "hit" });
  });

  it("o swing pendente mais recente é o que vale", () => {
    const r = new ShotResolver();
    r.swing(swingAt(500), true);
    r.swing(swingAt(950), true);
    expect(r.frame(before, after, true)).toMatchObject({ kind: "hit", offsetMs: -58 });
  });

  it("um acerto por bola; newBall libera a próxima", () => {
    const r = new ShotResolver();
    r.frame(before, after, true);
    expect(r.swing(swingAt(1000), true)?.kind).toBe("hit");
    expect(r.swing(swingAt(1010), true)).toBeNull();
    r.newBall();
    expect(r.swing(swingAt(2000), true)).toBeNull(); // pendente da nova bola
  });

  it("bola indo embora não aceita swing nem registra cruzamento", () => {
    const r = new ShotResolver();
    expect(r.swing(swingAt(1000), false)).toBeNull();
    expect(r.frame(before, after, false)).toBeNull();
    expect(r.swing(swingAt(1000), true)).toBeNull(); // ainda sem cruzamento: pendente
  });
});

describe("benefício da dúvida no lado", () => {
  const contact = { x: 2, y: 1, z: TUNING.contactZ }; // bola à direita do jogador destro (x = 1): forehand
  it("lado errado com margem pequena não é punido e sai como golpe do lado certo", () => {
    const s = buildShot(-200, contact, -1, 0.8, 1, "right", -(TUNING.sideDoubtMargin - 0.01));
    expect(s).toMatchObject({ sideOk: true, sideDoubt: true });
    expect(s.target).toEqual(buildShot(-200, contact, 1, 0.8, 1, "right").target);
  });

  it("lado errado com margem grande é punido", () => {
    expect(buildShot(0, contact, -1, 0.8, 1, "right", -0.9)).toMatchObject({ sideOk: false, sideDoubt: false });
  });

  it("sem margem (teclado ou sem calibração) vale o lado recebido", () => {
    expect(buildShot(0, contact, -1, 0.8, 1, "right")).toMatchObject({ sideOk: false, sideDoubt: false });
  });

  it("lado certo nunca é marcado como dúvida", () => {
    expect(buildShot(0, contact, 1, 0.8, 1, "right", 0.05)).toMatchObject({ sideOk: true, sideDoubt: false });
  });
});

describe("lado pedido (chooseSide) e lado planejado no golpe", () => {
  it("escolhe como preferredSide quando não há lado ainda", () => {
    expect(chooseSide(0, "right", null)).toBe(1);
    expect(chooseSide(-2, "right", null)).toBe(-1);
  });

  it("não pisca perto do limiar: só troca com folga", () => {
    const edge = -TUNING.backhandX;
    expect(chooseSide(edge - 0.1, "right", 1)).toBe(1); // passou do limiar, mas dentro da folga
    expect(chooseSide(edge - TUNING.sideHysteresis - 0.1, "right", 1)).toBe(-1);
    expect(chooseSide(edge + 0.1, "right", -1)).toBe(-1);
    expect(chooseSide(edge + TUNING.sideHysteresis + 0.1, "right", -1)).toBe(1);
  });

  it("canhoto: espelhado", () => {
    expect(chooseSide(2, "left", null)).toBe(-1);
    expect(chooseSide(TUNING.backhandX + 0.1, "left", 1)).toBe(1);
  });

  it("buildShot usa o lado planejado, não a posição do jogador no contato", () => {
    const contact = { x: 1, y: 1, z: TUNING.contactZ };
    // Jogador ainda não chegou (à direita da bola): pela posição seria backhand; o pedido era forehand.
    const s = buildShot(0, contact, 1, 0.8, 2, "right", undefined, 1);
    expect(s.expected).toBe(1);
    expect(s.sideOk).toBe(true);
    const wrong = buildShot(0, contact, -1, 0.8, 2, "right", undefined, 1);
    expect(wrong.sideOk).toBe(false);
    expect(wrong.expected).toBe(1);
  });
});

describe("launchPoint (golpe atrasado sai da raquete)", () => {
  it("bola antes do corpo sai de onde está", () => {
    const p = { x: 1, y: 1, z: TUNING.contactZ };
    expect(launchPoint(p)).toEqual(p);
  });

  it("bola que já passou do corpo volta para a altura do corpo", () => {
    const p = launchPoint({ x: 1, y: 0.2, z: TUNING.contactZ + 3 });
    expect(p.z).toBe(TUNING.contactZ + TUNING.standBehind);
    expect(p.y).toBe(0.6);
    expect(p.x).toBe(1);
  });
});

describe("timing pela posição da bola (com vz)", () => {
  it("bola que passou da raquete é atrasada, em qualquer velocidade", () => {
    for (const vz of [12, 16, 24]) {
      const justPast = ((TUNING.lateDist + 0.05) / vz) * 1000;
      const justBefore = ((TUNING.lateDist - 0.05) / vz) * 1000;
      expect(classifyTiming(justPast, vz)).toBe("late");
      expect(classifyTiming(justBefore, vz)).toBe("on-time");
    }
  });

  it("bola ainda longe da raquete é adiantada", () => {
    expect(classifyTiming(-((TUNING.earlyDist + 0.1) / 13) * 1000, 13)).toBe("early");
    expect(classifyTiming(-((TUNING.earlyDist - 0.1) / 13) * 1000, 13)).toBe("on-time");
  });

  it("bola mais rápida estreita a faixa em ms", () => {
    expect(timingBoundsMs(24).late).toBeLessThan(timingBoundsMs(12).late);
    expect(timingBoundsMs(undefined)).toEqual({ early: TUNING.earlyMs, late: TUNING.lateMs });
  });

  it("o ShotResolver guarda a velocidade da bola no contato", () => {
    const r = new ShotResolver();
    r.newBall();
    const z0 = TUNING.contactZ - 0.2;
    r.swing({ t: 1000 + ((TUNING.lateDist + 0.3) / 12) * 1000, power: 0.5, side: 1, deviceId: null, arrivedAt: 0 }, true);
    // bola a 12 m/s cruzando a linha de contato entre t=1000 e t=1100 (onde exatamente, pouco importa aqui)
    const res = r.frame({ x: 0, y: 1, z: z0, t: 1000 - (0.2 / 12) * 1000 }, { x: 0, y: 1, z: z0 + 1.2, t: 1000 + (1.0 / 12) * 1000 }, true);
    expect(res?.kind).toBe("hit");
    if (res?.kind === "hit") {
      expect(res.contact.vz).toBeCloseTo(12, 5);
      expect(classifyTiming(res.offsetMs, res.contact.vz)).toBe("late");
    }
  });
});
