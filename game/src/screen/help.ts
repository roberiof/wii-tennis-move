// Modal "Como jogar" na tela do PC: estado puro (aberto/fechado, abre sozinho uma vez) e a ligação com o DOM.
// Abre e fecha pela tecla H, pelo botão "Como jogar" do celular (mensagem `help`) e sozinho, uma vez por sessão
// da página, quando a tela chega ao menu logo depois da calibração. O jogo segue por baixo do modal.

import type { Phase } from "../shared/messages";

export interface HelpState {
  open: boolean;
  /** O modal já abriu nesta sessão da página (sozinho ou pedido): não abre mais sozinho. */
  seen: boolean;
  /** Última fase do jogo vista; null antes da primeira. */
  phase: Phase | null;
}

export const HELP_INITIAL: HelpState = { open: false, seen: false, phase: null };

export type HelpEvent =
  /** Tecla H. */
  | { type: "toggle" }
  /** Botão do celular, botão Fechar, ESC ou clique fora do painel. */
  | { type: "set"; open: boolean }
  /** Fase atual do jogo (chamado a cada applyState). */
  | { type: "phase"; phase: Phase }
  /** Celular já calibrado chegou (pula a calibração): conta como "acabou de calibrar". */
  | { type: "ready" };

function setOpen(s: HelpState, open: boolean): HelpState {
  if (s.open === open) return s;
  return { ...s, open, seen: s.seen || open };
}

export function reduceHelp(s: HelpState, e: HelpEvent): HelpState {
  switch (e.type) {
    case "toggle":
      return setOpen(s, !s.open);
    case "set":
      return setOpen(s, e.open);
    case "ready":
      return s.phase === "menu" && !s.seen ? setOpen(s, true) : s;
    case "phase": {
      if (e.phase === s.phase) return s;
      const prev = s.phase;
      const next: HelpState = { ...s, phase: e.phase };
      // Calibração: o painel dela precisa ficar à vista. Modo escolhido: a ajuda sai da frente do jogo.
      if (e.phase === "calib" || e.phase === "playing") return setOpen(next, false);
      // Primeira chegada ao menu depois da calibração: abre sozinho, uma vez.
      if (prev === "calib" && !s.seen) return setOpen(next, true);
      return next;
    }
  }
}

export interface Help {
  isOpen(): boolean;
  toggle(): void;
  set(open: boolean): void;
  phase(p: Phase): void;
  /** Celular com perfil salvo chegou ao menu sem passar pela calibração. */
  ready(): void;
}

/**
 * Liga o estado ao modal `root` (o fundo escurecido, com o painel dentro).
 * `onChange` é chamado a cada abertura ou fechamento (ex.: avisar o celular).
 */
export function createHelp(root: HTMLElement, onChange: (open: boolean) => void): Help {
  let s = HELP_INITIAL;

  function apply(e: HelpEvent) {
    const wasOpen = s.open;
    s = reduceHelp(s, e);
    if (s.open === wasOpen) return;
    root.classList.toggle("visible", s.open);
    root.setAttribute("aria-hidden", String(!s.open));
    onChange(s.open);
  }

  // Clique no modal não vira golpe (main.ts trata pointerdown na janela como forehand).
  root.addEventListener("pointerdown", (e) => e.stopPropagation());
  // Clique no fundo, fora do painel, fecha.
  root.addEventListener("click", (e) => {
    if (e.target === root) apply({ type: "set", open: false });
  });
  root.querySelector("[data-help-close]")?.addEventListener("click", () => apply({ type: "set", open: false }));

  return {
    isOpen: () => s.open,
    toggle: () => apply({ type: "toggle" }),
    set: (open) => apply({ type: "set", open }),
    phase: (p) => apply({ type: "phase", phase: p }),
    ready: () => apply({ type: "ready" }),
  };
}
