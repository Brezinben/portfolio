// Quand chaque modèle joue son geste. Le temps et le hasard viennent de l'appelant.

export interface Performer {
  id: number;
  // Vrai : la machine est à l'arrêt, et ne commence aucun geste.
  idle: boolean;
  // La durée de son geste.
  seconds: number;
  size: number;
  x: number;
  y: number;
}

interface Turn {
  next: number;
  since: number | undefined;
}

interface RhythmOptions {
  // Le plus de gestes à la fois.
  most?: number;
  random?: () => number;
  // Le repos entre deux gestes, du plus court au plus long, en secondes.
  rest: readonly [number, number];
}

const areNeighbours = (one: Performer, other: Performer): boolean => {
  return (
    one.x < other.x + other.size + 1 &&
    other.x < one.x + one.size + 1 &&
    one.y < other.y + other.size + 1 &&
    other.y < one.y + one.size + 1
  );
};

export class Rhythm {
  readonly #most: number;
  readonly #random: () => number;
  readonly #rest: readonly [number, number];
  readonly #turns = new Map<number, Turn>();

  constructor({ most = Infinity, random = Math.random, rest }: RhythmOptions) {
    this.#most = most;
    this.#random = random;
    this.#rest = rest;
  }

  // Le temps écoulé dans le geste de chaque modèle qui joue.
  at(performers: ReadonlyArray<Performer>, now: number): ReadonlyMap<number, number> {
    const playing = this.#stillPlaying(performers, now),
      times = new Map<number, number>();

    for (const performer of performers) {
      const turn = this.#turnOf(performer, now),
        isDue = turn.since === undefined && now >= turn.next && !performer.idle;

      if (isDue && playing.length < this.#most) {
        this.#start(performer, playing, now);
      }

      if (turn.since !== undefined) {
        times.set(performer.id, now - turn.since);
      }
    }

    return times;
  }

  #stillPlaying(performers: ReadonlyArray<Performer>, now: number): Array<Performer> {
    const here = new Set(
      performers.map(({ id }) => {
        return id;
      }),
    );

    for (const id of this.#turns.keys()) {
      if (!here.has(id)) {
        this.#turns.delete(id);
      }
    }

    return performers.filter((performer) => {
      const turn = this.#turnOf(performer, now);

      if (turn.since !== undefined && now - turn.since >= performer.seconds) {
        turn.since = undefined;
        turn.next = now + this.#pause();
      }

      return turn.since !== undefined;
    });
  }

  #start(performer: Performer, playing: Array<Performer>, now: number): void {
    const turn = this.#turnOf(performer, now),
      busy = playing.find((other) => {
        return areNeighbours(performer, other);
      });

    if (busy) {
      const { since = now } = this.#turnOf(busy, now);

      turn.next = since + busy.seconds + 0.2 + this.#random() * 0.6;

      return;
    }

    turn.since = now;
    playing.push(performer);
  }

  // Une usine chargée d'un coup ne s'anime pas d'un bloc : le premier départ s'étale depuis zéro.
  #turnOf({ id }: Performer, now: number): Turn {
    const known = this.#turns.get(id);

    if (known) {
      return known;
    }

    const turn = { next: now + this.#random() * this.#rest[1], since: undefined };

    this.#turns.set(id, turn);

    return turn;
  }

  #pause(): number {
    const [shortest, longest] = this.#rest;

    return shortest + this.#random() * (longest - shortest);
  }
}
