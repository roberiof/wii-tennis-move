import { describe, expect, it } from "vitest";
import { createSwingDetector, DEFAULT_PARAMS, type DetectedSwing } from "../src/controller/detector";

// Swing sintético: rampa até o pico e descida, uma amostra a cada `dt` ms.
function feed(detect: (r: { alpha: number; beta: number; gamma: number }, t: number) => void,
  profile: number[], axis: "alpha" | "beta" | "gamma", t0 = 0, dt = 16) {
  profile.forEach((v, i) => detect({ alpha: 0, beta: 0, gamma: 0, [axis]: v }, t0 + i * dt));
}

/** Amostra parada em `t`: libera o swing guardado se a espera (hold) já passou. */
const still = (detect: (r: { alpha: number; beta: number; gamma: number }, t: number) => void, t = 1e6) =>
  detect({ alpha: 0, beta: 0, gamma: 0 }, t);

const SWING = [0, 100, 500, 900, 1200, 800, 300, 100, 0];

describe("createSwingDetector", () => {
  it("carimba t no pico, não na descida", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s));
    feed(detect, SWING, "alpha");
    still(detect);
    expect(out).toHaveLength(1);
    expect(out[0].t).toBe(4 * 16);
    expect(out[0].peak).toBe(1200);
    expect(out[0].power).toBeCloseTo(1200 / 1400);
  });

  it("usa o sinal do eixo dominante para o lado", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s));
    feed(detect, SWING.map((v) => -v), "gamma");
    still(detect);
    expect(out[0].axis).toBe("gamma");
    expect(out[0].side).toBe(-1);
  });

  it("ignora movimentos abaixo do limiar", () => {
    const out: DetectedSwing[] = [];
    feed(createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s)), [0, 150, 350, 150, 0], "beta");
    expect(out).toHaveLength(0);
  });

  it("respeita a pausa entre swings", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s));
    feed(detect, SWING, "alpha", 0);
    feed(detect, SWING, "alpha", 200); // começa logo após o fim: dentro dos 260 ms
    feed(detect, SWING, "alpha", 1000);
    still(detect);
    expect(out).toHaveLength(2);
  });

  it("limita power a 1", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s));
    feed(detect, [0, 3000, 0], "alpha");
    still(detect);
    expect(out[0].power).toBe(1);
  });

  it("finaliza o swing se estourar o timeout mesmo sem descer abaixo do limiar final", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector({ ...DEFAULT_PARAMS, timeout: 200 }, (s) => out.push(s));
    // Começa swing em t=0
    detect({ alpha: 500, beta: 0, gamma: 0 }, 0);
    // Permanece alto sem cair abaixo de end (200) até t=250ms (> timeout de 200ms)
    detect({ alpha: 800, beta: 0, gamma: 0 }, 100);
    detect({ alpha: 300, beta: 0, gamma: 0 }, 250);
    still(detect);
    expect(out).toHaveLength(1);
    expect(out[0].peak).toBe(800);
  });
});

describe("bloqueio da volta do braço", () => {
  it("descarta swing de sentido oposto logo após um swing", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s));
    feed(detect, SWING, "alpha", 0); // termina em t = 112
    feed(detect, SWING.map((v) => -v), "alpha", 400); // começa em t = 432: 320 ms depois do fim
    still(detect);
    expect(out).toHaveLength(1);
    expect(out[0].side).toBe(1);
  });

  it("aceita swing de mesmo sentido após a pausa curta", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s));
    feed(detect, SWING, "alpha", 0);
    feed(detect, SWING, "alpha", 400);
    still(detect);
    expect(out).toHaveLength(2);
  });

  it("aceita swing de sentido oposto depois da janela", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s));
    feed(detect, SWING, "alpha", 0);
    feed(detect, SWING.map((v) => -v), "alpha", 112 + DEFAULT_PARAMS.reverseLockout);
    still(detect);
    expect(out.map((s) => s.side)).toEqual([1, -1]);
  });

  it("a volta descartada não renova a janela", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s));
    feed(detect, SWING, "alpha", 0); // fim em 112
    feed(detect, SWING.map((v) => -v), "alpha", 400); // descartada
    feed(detect, SWING.map((v) => -v), "alpha", 800); // começa em 832: 720 ms após o swing real
    still(detect);
    expect(out.map((s) => s.side)).toEqual([1, -1]);
  });
});

describe("backswing", () => {
  const BACK = [0, 200, 450, 600, 450, 200, 100]; // preparação: mais fraca que o golpe
  it("swing oposto e mais forte logo depois do backswing vira o golpe (t no pico dele)", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s));
    feed(detect, BACK, "alpha", 0); // termina em t = 96
    feed(detect, SWING.map((v) => -v), "alpha", 112); // golpe começa 16 ms depois, dentro da pausa
    still(detect);
    expect(out).toHaveLength(1);
    expect(out[0].side).toBe(-1);
    expect(out[0].peak).toBe(1200);
    expect(out[0].t).toBe(112 + 4 * 16);
  });

  it("volta do braço mais fraca logo depois do golpe é descartada e o golpe sai", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s));
    feed(detect, SWING, "alpha", 0); // termina em t = 112
    feed(detect, BACK.map((v) => -v), "alpha", 128);
    still(detect);
    expect(out.map((s) => s.peak)).toEqual([1200]);
  });

  it("sem nada depois, o golpe sai após a espera", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s));
    feed(detect, SWING, "alpha", 0); // termina em t = 112
    still(detect, 112 + DEFAULT_PARAMS.hold - 16);
    expect(out).toHaveLength(0);
    still(detect, 112 + DEFAULT_PARAMS.hold + 16);
    expect(out).toHaveLength(1);
  });
});

describe("direção do swing", () => {
  it("soma as velocidades de todas as amostras do swing", () => {
    const out: DetectedSwing[] = [];
    const detect = createSwingDetector(DEFAULT_PARAMS, (s) => out.push(s));
    // Duas amostras dentro do swing (acima de `end`) e a de fim (abaixo de `end`, também somada).
    detect({ alpha: 400, beta: 100, gamma: 0 }, 0);
    detect({ alpha: 600, beta: -50, gamma: 20 }, 16);
    detect({ alpha: 100, beta: 0, gamma: 0 }, 32);
    still(detect);
    expect(out[0].dir).toEqual({ alpha: 1100, beta: 50, gamma: 20 });
  });
});
