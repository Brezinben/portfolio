// La finesse de l'image. Le jeu mesure ses propres images et renonce seul à ce que la carte graphique ne tient pas.

export interface Fineness {
  halo: boolean;
  outlines: boolean;
  // La part des pixels de l'écran, sur chaque côté.
  pixels: number;
  // Les ombres se redessinent une image sur ce nombre.
  shadowEvery: number;
}

// L'ordre vient de mesures sur une carte graphique intégrée : les pixels rendent le plus, puis le halo.
// Les ombres rendent peu : elles partent avec le halo. Les contours partent en dernier, car ils portent le style.
const FULL: Fineness = { halo: true, outlines: true, pixels: 1, shadowEvery: 1 },
  FEWER_PIXELS: Fineness = { ...FULL, pixels: 0.75 },
  NO_HALO: Fineness = { ...FEWER_PIXELS, halo: false, shadowEvery: 8 },
  NO_OUTLINES: Fineness = { ...NO_HALO, outlines: false, pixels: 0.6 },
  LEVELS = [FULL, FEWER_PIXELS, NO_HALO, NO_OUTLINES],
  WINDOW = 90,
  // Un écran à 60 images par seconde laisse 16,7 ms. Au-delà de 20 ms, il en saute.
  SLOW = 1 / 50,
  // Une image plus longue vient d'un onglet caché ou d'un chargement, pas du dessin.
  HELD = 0.1;

// Le réglage « Légère » du joueur.
export const LIGHT_LEVEL = LEVELS.indexOf(NO_HALO),
  finenessOf = (level: number): Fineness => {
    return LEVELS[level] ?? FULL;
  };

// Sous la synchronisation de l'écran, une image rapide ne dit pas s'il reste de la marge :
// la finesse descend seule, et ne remonte que si le joueur la redemande.
export class FinenessWatch {
  isProven = false;
  level = 0;
  #frames = 0;
  #seconds = 0;
  #wasSlow = false;

  feed(seconds: number): void {
    if (seconds > HELD) {
      return;
    }

    this.#frames += 1;
    this.#seconds += seconds;

    if (this.#frames === WINDOW) {
      this.#judge(this.#seconds / WINDOW > SLOW);
      this.#frames = 0;
      this.#seconds = 0;
    }
  }

  reset(): void {
    this.isProven = false;
    this.level = 0;
    this.#frames = 0;
    this.#seconds = 0;
    this.#wasSlow = false;
  }

  // Une seule fenêtre lente ne prouve rien : un autre programme a pu prendre la carte.
  #judge(isSlow: boolean): void {
    if (isSlow && this.#wasSlow) {
      this.level = Math.min(LEVELS.length - 1, this.level + 1);
      this.#wasSlow = false;
    } else {
      this.#wasSlow = isSlow;
    }

    this.isProven = !isSlow && this.level === 0;
  }
}
