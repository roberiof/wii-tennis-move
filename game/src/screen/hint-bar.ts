// Barra de baixo da tela do PC: curta e de acordo com a fase. Os atalhos de depuração ficam no modal "Como jogar".

import type { GameMode } from "../shared/messages";
import type { GameState } from "./game";

export const MODE_NAME: Record<GameMode, string> = {
  wall: "Parede",
  targets: "Treino com alvos",
  match: "Partida vs CPU",
  "cpu-demo": "Rally CPU (demo)",
};

export interface HintKey {
  key: string;
  label: string;
}

export interface Hint {
  /** Texto principal: o que fazer agora (menu) ou o modo em jogo. */
  title: string;
  /** No menu, o título fala do celular (ganha o ícone dele). */
  phone: boolean;
  keys: HintKey[];
}

/** O que a barra mostra em cada fase; null = sem barra (calibração: o painel central já diz tudo). */
export function hintFor(s: GameState): Hint | null {
  switch (s.phase) {
    case "calib":
      return null;
    case "menu":
      return { title: "Escolha o modo no celular ou aqui", phone: true, keys: [{ key: "H", label: "Como jogar" }] };
    case "playing":
      return {
        title: MODE_NAME[s.mode],
        phone: false,
        keys: [{ key: "ESC", label: "Menu" }, { key: "R", label: "Reiniciar" }, { key: "H", label: "Ajuda" }, { key: "M", label: "Som" }],
      };
  }
}

const PHONE_ICON =
  '<svg viewBox="0 0 16 24" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="21" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><rect x="5.5" y="18" width="5" height="1.8" rx=".9" fill="currentColor"/></svg>';

/** Devolve `setHint(state)`, para chamar a cada mudança de estado (applyState). */
export function createHintBar(el: HTMLElement): (s: GameState) => void {
  return (s) => {
    const hint = hintFor(s);
    el.classList.toggle("visible", hint !== null);
    el.replaceChildren();
    if (!hint) return;

    const title = document.createElement("span");
    title.className = hint.phone ? "hb-title hb-phone" : "hb-title hb-mode";
    if (hint.phone) title.insertAdjacentHTML("afterbegin", PHONE_ICON);
    title.append(hint.title);
    el.append(title);

    for (const k of hint.keys) {
      const item = document.createElement("span");
      item.className = "hb-key";
      const kbd = document.createElement("kbd");
      kbd.className = "kbd";
      kbd.textContent = k.key;
      item.append(kbd, k.label);
      el.append(item);
    }
  };
}
