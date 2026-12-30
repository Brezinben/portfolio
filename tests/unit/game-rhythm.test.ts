import { describe, it } from "node:test";
import { type Performer, Rhythm } from "../../src/game/screen/scene/rhythm.ts";
import assert from "node:assert/strict";

const FRAME = 1 / 60,
  PLAY = 2;

interface Start {
  at: number;
  id: number;
}

interface Watched {
  most: number;
  starts: Array<Start>;
}

// Un hasard toujours le même.
const dice = (seed: number): (() => number) => {
    let state = seed;

    return () => {
      state = (state * 16_807) % 2_147_483_647;

      return state / 2_147_483_647;
    };
  },
  performer = (id: number, x: number): Performer => {
    return { id, idle: false, seconds: PLAY, size: 2, x, y: 0 };
  },
  watch = (performers: ReadonlyArray<Performer>, options: { most?: number } = {}): Watched => {
    const rhythm = new Rhythm({ random: dice(7), rest: [5, 10], ...options }),
      starts: Array<Start> = [];
    let before = new Set<number>(),
      most = 0;

    for (let at = 0; at < 300; at += FRAME) {
      const playing = new Set(rhythm.at(performers, at).keys());

      most = Math.max(most, playing.size);

      for (const id of playing) {
        if (!before.has(id)) {
          starts.push({ at, id });
        }
      }

      before = playing;
    }

    return { most, starts };
  };

describe("the rhythm of the machines", () => {
  it("should rest from five to ten seconds between two moves", () => {
    const { starts } = watch([performer(1, 0)]),
      rests = starts.slice(1).map(({ at }, index) => {
        return at - (starts[index]?.at ?? 0) - PLAY;
      });

    assert.ok(rests.length > 20);
    assert.ok(Math.min(...rests) >= 5 - 0.05);
    assert.ok(Math.max(...rests) <= 10 + 0.05);
    assert.ok(Math.max(...rests) - Math.min(...rests) > 3);
  });

  it("should never move two neighbours together", () => {
    const { starts } = watch([performer(1, 0), performer(2, 2), performer(3, 4)]),
      clashes = starts.filter(({ at, id }) => {
        return starts.some((other) => {
          return Math.abs(other.id - id) === 1 && Math.abs(other.at - at) < PLAY - FRAME;
        });
      }),
      movers = new Set(
        starts.map(({ id }) => {
          return id;
        }),
      );

    assert.deepEqual(clashes, []);
    assert.equal(movers.size, 3);
  });

  it("should let distant machines move together, up to the limit", () => {
    const distant = Array.from({ length: 12 }, (_, index) => {
      return performer(index, index * 10);
    });

    assert.ok(watch(distant).most > 1);
    assert.equal(watch(distant, { most: 1 }).most, 1);
  });

  it("should keep a stopped machine still", () => {
    assert.deepEqual(watch([{ ...performer(1, 0), idle: true }]).starts, []);
  });

  it("should tell how long each move has been going", () => {
    const rhythm = new Rhythm({
        random: () => {
          return 0;
        },
        rest: [5, 10],
      }),
      machine = performer(1, 0);

    assert.equal(rhythm.at([machine], 10).get(1), 0);
    assert.equal(rhythm.at([machine], 11.5).get(1), 1.5);
    assert.equal(rhythm.at([machine], 12).get(1), undefined);
  });

  it("should forget a machine that left", () => {
    const rhythm = new Rhythm({
        random: () => {
          return 0;
        },
        rest: [5, 10],
      }),
      machine = performer(1, 0);

    rhythm.at([machine], 0);
    rhythm.at([], 1);

    assert.equal(rhythm.at([machine], 2).get(1), 0);
  });
});
