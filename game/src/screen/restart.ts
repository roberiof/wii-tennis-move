// Confirmação de reinício (tecla R): "Reiniciar <modo>?" com Enter/R para confirmar e Esc para cancelar.
// O jogo segue por baixo enquanto a pergunta está aberta. Usa o estilo .kbd de help.css.

const CSS = `
.restart-modal {
  position: fixed; inset: 0; z-index: 31; display: none; align-items: center; justify-content: center;
  background: rgba(8, 48, 82, 0.28); backdrop-filter: blur(3px);
}
.restart-modal.visible { display: flex; }
.restart-panel {
  min-width: min(92vw, 440px); padding: 26px 32px 22px; border-radius: 26px; text-align: center;
  font-family: "Segoe UI", system-ui, sans-serif; color: #0c4d72;
  background: linear-gradient(180deg, rgba(255,255,255,0.97), rgba(226,244,255,0.94));
  border: 2px solid #fff; box-shadow: 0 18px 50px rgba(0, 50, 90, 0.35), inset 0 1px 0 #fff;
}
.restart-panel h2 { margin: 0 0 6px; font-size: 30px; font-weight: 900; color: #064065; }
.restart-panel p { margin: 0 0 20px; font-size: 17px; }
.restart-actions { display: flex; gap: 12px; justify-content: center; }
.restart-actions button {
  display: inline-flex; align-items: center; gap: 8px; padding: 10px 18px; border-radius: 999px;
  font: 800 17px "Segoe UI", system-ui, sans-serif; cursor: pointer;
  border: 1px solid #b9dcf3; background: #fff; color: #0c4d72;
}
.restart-actions button.primary { background: linear-gradient(180deg, #2fb8ff, #0084d6); color: #fff; border-color: #0077c2; }
.restart-actions button.primary .kbd { color: #0366a6; }
`;

export interface RestartConfirm {
  isOpen(): boolean;
  /** Abre perguntando por `modeName`. */
  open(modeName: string): void;
  close(): void;
  /** Confirma (se aberta): fecha e chama onConfirm. */
  confirm(): void;
}

export function createRestartConfirm(onConfirm: () => void): RestartConfirm {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.className = "restart-modal";
  root.innerHTML = `
    <div class="restart-panel" role="dialog" aria-modal="true" aria-labelledby="restart-title">
      <h2 id="restart-title">Reiniciar?</h2>
      <p data-restart-text></p>
      <div class="restart-actions">
        <button type="button" data-restart-cancel>Cancelar <kbd class="kbd">Esc</kbd></button>
        <button type="button" class="primary" data-restart-ok>Reiniciar <kbd class="kbd">Enter</kbd></button>
      </div>
    </div>`;
  document.body.appendChild(root);
  const text = root.querySelector<HTMLElement>("[data-restart-text]")!;
  let opened = false;

  const api: RestartConfirm = {
    isOpen: () => opened,
    open(modeName) {
      opened = true;
      text.textContent = `${modeName} recomeça do zero.`;
      root.classList.add("visible");
    },
    close() {
      opened = false;
      root.classList.remove("visible");
    },
    confirm() {
      if (!opened) return;
      api.close();
      onConfirm();
    },
  };

  // Clique no modal não vira golpe (main.ts trata pointerdown na janela como forehand).
  root.addEventListener("pointerdown", (e) => e.stopPropagation());
  root.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("[data-restart-ok]")) api.confirm();
    else if (t.closest("[data-restart-cancel]") || t === root) api.close();
  });
  return api;
}
