// Les sons du jeu : un « plop » par action, fabriqué sur place. Coupés au départ.

import type { Settings } from "../save.ts";

interface Plop {
  // En hertz. Grave pour ce qui part, aigu pour ce qui se gagne.
  pitch?: number;
  seconds?: number;
  volume?: number;
}

export class Sound {
  #context: AudioContext | undefined;
  readonly #settings: Pick<Settings, "sound">;

  constructor(settings: Pick<Settings, "sound">) {
    this.#settings = settings;
  }

  plop({ pitch = 320, seconds = 0.11, volume = 0.12 }: Plop = {}): void {
    if (!this.#settings.sound) {
      return;
    }

    // Le navigateur refuse un contexte né avant la première action du joueur.
    this.#context ??= new AudioContext();

    const { currentTime, destination } = this.#context,
      oscillator = this.#context.createOscillator(),
      gain = this.#context.createGain(),
      end = currentTime + seconds;

    oscillator.frequency.setValueAtTime(pitch * (0.94 + Math.random() * 0.12), currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(pitch * 2.1, end);
    gain.gain.setValueAtTime(volume, currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, end);
    oscillator.connect(gain).connect(destination);
    oscillator.start();
    oscillator.stop(end);
  }

  async close(): Promise<void> {
    await this.#context?.close();
  }
}
