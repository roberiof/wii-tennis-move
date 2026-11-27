import { describe, expect, it } from "vitest";
import { addPoint, gameEnded, newMatch, other, pointLabel, scoreView, type ScoreState, type Who } from "../src/screen/score";
import { TUNING } from "../src/screen/tuning";

const play = (s: ScoreState, ...winners: Who[]) => winners.reduce(addPoint, s);
const times = (w: Who, n: number): Who[] => Array(n).fill(w);

describe("placar da partida", () => {
  it("começa 0-0, jogador sacando", () => {
    const s = newMatch();
    expect(s).toEqual({ games: { player: 0, cpu: 0 }, points: { player: 0, cpu: 0 }, server: "player", winner: null });
    expect(scoreView(s)).toEqual({ games: { player: 0, cpu: 0 }, points: "0-0", server: "player", result: null });
  });

  it("rótulos 0/15/30/40, do jogador primeiro", () => {
    expect([0, 1, 2, 3].map(pointLabel)).toEqual(["0", "15", "30", "40"]);
    expect(scoreView(play(newMatch(), "player", "cpu", "cpu")).points).toBe("15-30");
    expect(scoreView(play(newMatch(), ...times("player", 3))).points).toBe("40-0");
  });

  it("estado imutável", () => {
    const s = newMatch();
    const t = addPoint(s, "player");
    expect(s.points.player).toBe(0);
    expect(t.points.player).toBe(1);
  });

  it("4º ponto fecha o game: zera os pontos e troca o saque", () => {
    const before = play(newMatch(), ...times("player", 3));
    const after = addPoint(before, "player");
    expect(after.games).toEqual({ player: 1, cpu: 0 });
    expect(after.points).toEqual({ player: 0, cpu: 0 });
    expect(after.server).toBe("cpu");
    expect(gameEnded(before, after)).toBe(true);
    expect(gameEnded(newMatch(), addPoint(newMatch(), "cpu"))).toBe(false);
  });

  it("sem vantagem: em 40-40 o próximo ponto decide o game", () => {
    const deuce = play(newMatch(), "player", "player", "player", "cpu", "cpu", "cpu");
    expect(scoreView(deuce).points).toBe("40-40");
    const s = addPoint(deuce, "cpu");
    expect(s.games).toEqual({ player: 0, cpu: 1 });
    expect(s.points).toEqual({ player: 0, cpu: 0 });
  });

  it("saque alterna a cada game, quem quer que vença", () => {
    let s = newMatch();
    const servers: Who[] = [];
    for (const w of ["cpu", "cpu", "player"] as Who[]) {
      s = play(s, ...times(w, 4));
      servers.push(s.server);
    }
    expect(servers).toEqual(["cpu", "player", "cpu"]);
  });

  it(`primeiro a ${TUNING.matchGames} games vence; depois disso, pontos são ignorados`, () => {
    let s = newMatch();
    s = play(s, ...times("cpu", 4), ...times("player", 4 * TUNING.matchGames));
    expect(s.games).toEqual({ player: TUNING.matchGames, cpu: 1 });
    expect(s.winner).toBe("player");
    expect(scoreView(s).result).toBe("VOCÊ VENCEU!");
    expect(addPoint(s, "cpu")).toBe(s);

    const lost = play(newMatch(), ...times("cpu", 4 * TUNING.matchGames));
    expect(lost.winner).toBe("cpu");
    expect(scoreView(lost).result).toBe("CPU VENCEU");
  });

  it("other", () => {
    expect(other("player")).toBe("cpu");
    expect(other("cpu")).toBe("player");
  });
});
