import { describe, expect, it } from "vitest";
import { HELP_INITIAL, reduceHelp, type HelpEvent, type HelpState } from "../src/screen/help";
import { hintFor } from "../src/screen/hint-bar";

const run = (events: HelpEvent[], s: HelpState = HELP_INITIAL) => events.reduce(reduceHelp, s);
const phase = (p: "calib" | "menu" | "playing"): HelpEvent => ({ type: "phase", phase: p });

describe("modal Como jogar", () => {
  it("começa fechado e não abre sozinho no menu inicial (sem calibração)", () => {
    expect(HELP_INITIAL.open).toBe(false);
    expect(run([phase("menu")]).open).toBe(false);
  });

  it("H abre e fecha; o celular pede aberto ou fechado", () => {
    const opened = run([phase("menu"), { type: "toggle" }]);
    expect(opened.open).toBe(true);
    expect(reduceHelp(opened, { type: "toggle" }).open).toBe(false);
    expect(reduceHelp(opened, { type: "set", open: false }).open).toBe(false);
    expect(reduceHelp(opened, { type: "set", open: true })).toBe(opened); // pedido repetido não muda nada
  });

  it("abre sozinho na primeira chegada ao menu depois da calibração", () => {
    expect(run([phase("menu"), phase("calib"), phase("menu")]).open).toBe(true);
    expect(run([phase("calib"), phase("menu")]).open).toBe(true);
  });

  it("abre sozinho só uma vez por sessão", () => {
    const first = run([phase("calib"), phase("menu"), { type: "set", open: false }]);
    expect(first.open).toBe(false);
    // Recalibrou e voltou ao menu: não abre de novo.
    expect(run([phase("calib"), phase("menu")], first).open).toBe(false);
  });

  it("quem já abriu pela tecla não recebe a abertura automática", () => {
    const s = run([phase("calib"), { type: "toggle" }, { type: "toggle" }, phase("menu")]);
    expect(s.open).toBe(false);
  });

  it("fecha ao começar um modo ou a calibração; aberto durante o jogo, fica aberto", () => {
    const menuOpen = run([phase("menu"), { type: "toggle" }]);
    expect(reduceHelp(menuOpen, phase("playing")).open).toBe(false);
    expect(reduceHelp(menuOpen, phase("calib")).open).toBe(false);
    const playingOpen = run([phase("menu"), phase("playing"), { type: "toggle" }]);
    expect(reduceHelp(playingOpen, phase("playing")).open).toBe(true); // mesma fase (ex.: recomeçar o modo)
  });

  it("voltar do jogo para o menu não abre sozinho", () => {
    expect(run([phase("menu"), phase("playing"), phase("menu")]).open).toBe(false);
  });
});

describe("modal Como jogar com celular já calibrado", () => {
  it("abre sozinho uma vez quando o celular com perfil chega ao menu", () => {
    let s: HelpState = reduceHelp(HELP_INITIAL, { type: "phase", phase: "menu" });
    s = reduceHelp(s, { type: "ready" });
    expect(s.open).toBe(true);
    s = reduceHelp(s, { type: "set", open: false });
    expect(reduceHelp(s, { type: "ready" }).open).toBe(false);
  });

  it("não abre fora do menu", () => {
    const s = reduceHelp(reduceHelp(HELP_INITIAL, { type: "phase", phase: "playing" }), { type: "ready" });
    expect(s.open).toBe(false);
  });
});

describe("barra de baixo", () => {
  it("na calibração não há barra", () => {
    expect(hintFor({ phase: "calib" })).toBeNull();
  });

  it("no menu: escolher no celular e H para Como jogar", () => {
    const h = hintFor({ phase: "menu" })!;
    expect(h.title).toBe("Escolha o modo no celular ou aqui");
    expect(h.keys).toEqual([{ key: "H", label: "Como jogar" }]);
  });

  it("jogando: nome do modo e ESC, R, H, M", () => {
    const h = hintFor({ phase: "playing", mode: "targets" })!;
    expect(h.title).toBe("Treino com alvos");
    expect(h.keys.map((k) => k.key)).toEqual(["ESC", "R", "H", "M"]);
    expect(hintFor({ phase: "playing", mode: "match" })!.title).toBe("Partida vs CPU");
  });
});
