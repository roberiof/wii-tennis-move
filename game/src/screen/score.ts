// Placar da Partida vs CPU: um set curto, sem vantagem. Funções puras sobre estado imutável.
// Pontos: 0/15/30/40; o 4º ponto fecha o game (em 40-40, o próximo ponto decide). Quem saca alterna a cada game.

import { TUNING } from "./tuning";

export type Who = "player" | "cpu";

export interface ScoreState {
  /** Games no set. */
  games: Record<Who, number>;
  /** Pontos no game atual (0 a 3; o 4º fecha o game). */
  points: Record<Who, number>;
  server: Who;
  /** Quem venceu a partida (null = em andamento). */
  winner: Who | null;
}

/** O que a tela desenha no placar. */
export interface ScoreView {
  games: Record<Who, number>;
  /** Pontos do game atual, do jogador primeiro (ex.: "15-30"). */
  points: string;
  server: Who;
  /** Fim da partida: "VOCÊ VENCEU!" ou "CPU VENCEU" (null = em andamento). */
  result: string | null;
}

const POINT_LABEL = ["0", "15", "30", "40"];
/** Pontos para fechar um game. */
const POINTS_TO_GAME = 4;

export const other = (w: Who): Who => (w === "player" ? "cpu" : "player");

export function newMatch(server: Who = "player"): ScoreState {
  return { games: { player: 0, cpu: 0 }, points: { player: 0, cpu: 0 }, server, winner: null };
}

/** Ponto para `winner`. Fecha o game (zera os pontos, troca o saque) e a partida (`winner`) quando for o caso. */
export function addPoint(s: ScoreState, winner: Who): ScoreState {
  if (s.winner) return s;
  const points = { ...s.points, [winner]: s.points[winner] + 1 };
  if (points[winner] < POINTS_TO_GAME) return { ...s, points };
  const games = { ...s.games, [winner]: s.games[winner] + 1 };
  return {
    games,
    points: { player: 0, cpu: 0 },
    server: other(s.server),
    winner: games[winner] >= TUNING.matchGames ? winner : null,
  };
}

/** Pontos de um lado no game atual: "0", "15", "30" ou "40". */
export const pointLabel = (n: number): string => POINT_LABEL[Math.min(n, POINT_LABEL.length - 1)];

/** O ponto que levou de `before` a `after` fechou um game (ou a partida). */
export const gameEnded = (before: ScoreState, after: ScoreState): boolean =>
  after.games.player + after.games.cpu > before.games.player + before.games.cpu;

export function scoreView(s: ScoreState): ScoreView {
  return {
    games: { ...s.games },
    points: `${pointLabel(s.points.player)}-${pointLabel(s.points.cpu)}`,
    server: s.server,
    result: s.winner === null ? null : s.winner === "player" ? "VOCÊ VENCEU!" : "CPU VENCEU",
  };
}
