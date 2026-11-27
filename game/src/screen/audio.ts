/**
 * Efeitos sonoros sintetizados com a Web Audio API (sem arquivos de áudio).
 *
 * Robustez: o AudioContext é criado só quando preciso; se não existir ou continuar suspenso
 * (política de autoplay do navegador), os sons simplesmente não tocam. Nenhuma função lança erro.
 *
 * Anúncios do AirConsole: o `airconsole.d.ts` não declara callbacks de anúncio, então
 * silenciar durante o anúncio fica [a definir] (o plano cita `onAdShow`; conferir na documentação).
 */

/** O que o módulo usa do AudioContext (injetável, para testar sem DOM). */
export type SfxContext = Pick<
  AudioContext,
  "state" | "currentTime" | "destination" | "resume" | "createOscillator" | "createGain" | "createBiquadFilter"
>;

interface Tone {
  type: OscillatorType;
  freq: number;
  /** Frequência final (desliza exponencialmente até ela). */
  freqEnd?: number;
  /** Duração em segundos. */
  dur: number;
  /** Ganho de pico. */
  vol: number;
  /** Atraso em segundos a partir de agora. */
  at?: number;
  /** Corte do passa-baixa em Hz (sem ele, som cru). */
  cutoff?: number;
}

const clamp01 = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);
const SILENCE = 0.0001; // rampas exponenciais não chegam a zero

export function createSfx(factory: () => SfxContext | null) {
  let ctx: SfxContext | null = null;
  let tried = false;
  let muted = false;

  function context(): SfxContext | null {
    if (!tried) {
      tried = true;
      try {
        ctx = factory();
      } catch {
        ctx = null;
      }
    }
    return ctx;
  }

  function resume(c: SfxContext) {
    try {
      c.resume().catch(() => {});
    } catch {
      /* navegador sem resume: ignora */
    }
  }

  /** Contexto pronto para tocar, ou null (mudo, sem suporte ou ainda suspenso). */
  function ready(): SfxContext | null {
    if (muted) return null;
    const c = context();
    if (!c) return null;
    if (c.state !== "running") {
      resume(c);
      return null;
    }
    return c;
  }

  function tone(c: SfxContext, s: Tone) {
    const t = c.currentTime + (s.at ?? 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = s.type;
    osc.frequency.setValueAtTime(s.freq, t);
    if (s.freqEnd) osc.frequency.exponentialRampToValueAtTime(s.freqEnd, t + s.dur);
    gain.gain.setValueAtTime(SILENCE, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(SILENCE, s.vol), t + 0.005);
    gain.gain.exponentialRampToValueAtTime(SILENCE, t + s.dur);
    if (s.cutoff) {
      const filter = c.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(s.cutoff, t);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + s.dur + 0.02);
  }

  /** Toca uma sequência de tons; qualquer falha vira silêncio. */
  function play(tones: Tone[]) {
    try {
      const c = ready();
      if (c) for (const s of tones) tone(c, s);
    } catch {
      /* som nunca quebra o jogo */
    }
  }

  return {
    /** Tenta liberar o áudio (chamar num gesto do usuário: tecla ou clique). */
    unlock() {
      try {
        const c = context();
        if (c && c.state !== "running") resume(c);
      } catch {
        /* ignora */
      }
    },
    /** Golpe da raquete: "pock" curto; volume e brilho crescem com a força (0..1). */
    hit(force: number) {
      const f = clamp01(force);
      play([
        { type: "triangle", freq: 520, freqEnd: 180, dur: 0.09, vol: 0.25 + 0.5 * f, cutoff: 900 + 3500 * f },
        { type: "square", freq: 1800, dur: 0.025, vol: 0.04 + 0.12 * f, cutoff: 1200 + 4000 * f },
      ]);
    },
    /** Quique da bola; `vy` = velocidade vertical em m/s (volume cresce até ~8 m/s). */
    bounce(vy = 4) {
      const v = clamp01(Math.abs(vy) / 8);
      play([{ type: "sine", freq: 300, freqEnd: 140, dur: 0.07, vol: 0.05 + 0.2 * v, cutoff: 1200 }]);
    },
    /** Bola na rede: som grave e abafado. */
    net() {
      play([{ type: "triangle", freq: 140, freqEnd: 70, dur: 0.18, vol: 0.3, cutoff: 400 }]);
    },
    /** Erro de timing (cedo/tarde demais): curto, discreto, descendente. */
    timingMiss() {
      play([{ type: "sine", freq: 520, freqEnd: 300, dur: 0.16, vol: 0.12 }]);
    },
    /** Fim de ponto: jingle curto subindo (ganhou) ou descendo (perdeu). */
    point(won: boolean) {
      const notes = won ? [523.25, 659.25, 783.99] : [392, 329.63, 261.63];
      play(notes.map((freq, i) => ({ type: "triangle" as const, freq, dur: 0.14, vol: 0.18, at: i * 0.11 })));
    },
    /** Recorde ou vitória: arpejo alegre. */
    cheer() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      play(notes.map((freq, i) => ({
        type: "triangle" as const, freq, dur: i === notes.length - 1 ? 0.35 : 0.12, vol: 0.18, at: i * 0.07,
      })));
    },
    /** Alterna mudo; devolve true se ficou mudo. */
    toggleMute(): boolean {
      muted = !muted;
      return muted;
    },
    isMuted: () => muted,
  };
}

export type Sfx = ReturnType<typeof createSfx>;

/** Fábrica do navegador; sem Web Audio (ou fora do navegador), null. */
function browserContext(): SfxContext | null {
  const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

/** Instância única do jogo (os modos importam esta). */
export const sfx = createSfx(browserContext);

// Autoplay: o navegador só deixa o áudio rodar depois de um gesto do usuário.
if (typeof window !== "undefined") {
  window.addEventListener("keydown", () => sfx.unlock());
  window.addEventListener("pointerdown", () => sfx.unlock());
}
