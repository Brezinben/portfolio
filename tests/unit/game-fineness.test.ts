import { FinenessWatch, LIGHT_LEVEL, finenessOf } from "../../src/game/screen/scene/fineness.ts";
import { describe, it } from "node:test";
import { array, assert as check, double, property } from "fast-check";
import assert from "node:assert/strict";

const FAST = 1 / 60,
  SLOW = 1 / 30,
  // Deux fenêtres de mesure.
  LONG = 180,
  feed = (watch: FinenessWatch, seconds: number, frames = LONG): void => {
    for (let index = 0; index < frames; index += 1) {
      watch.feed(seconds);
    }
  };

describe("the automatic fineness", () => {
  it("should keep the full picture on a card that follows", () => {
    const watch = new FinenessWatch();

    feed(watch, FAST, LONG * 20);

    assert.equal(watch.level, 0);
    assert.equal(watch.isProven, true);
  });

  it("should not trust a card before it has measured it", () => {
    const watch = new FinenessWatch();

    feed(watch, FAST, 60);

    assert.equal(watch.isProven, false);
  });

  it("should step down once when two windows in a row are slow", () => {
    const watch = new FinenessWatch();

    feed(watch, SLOW);

    assert.equal(watch.level, 1);
    assert.equal(watch.isProven, false);
  });

  it("should forgive one slow window", () => {
    const watch = new FinenessWatch();

    for (let index = 0; index < 5; index += 1) {
      feed(watch, SLOW, LONG / 2);
      feed(watch, FAST, LONG / 2);
    }

    assert.equal(watch.level, 0);
  });

  it("should ignore a frame that a hidden tab or a download held back", () => {
    const watch = new FinenessWatch();

    for (let index = 0; index < LONG; index += 1) {
      watch.feed(FAST);
      watch.feed(3);
    }

    assert.equal(watch.level, 0);
  });

  it("should stop at the lightest picture", () => {
    const watch = new FinenessWatch();

    feed(watch, SLOW, LONG * 20);

    assert.equal(watch.level, 3);
  });

  it("should measure again from the start when the player asks for the full picture", () => {
    const watch = new FinenessWatch();

    feed(watch, SLOW, LONG * 2);
    feed(watch, SLOW, LONG / 2);
    watch.reset();

    assert.equal(watch.level, 0);
    feed(watch, SLOW, LONG / 2);
    assert.equal(watch.level, 0);
  });

  it("should trust only a card that holds the full picture", () => {
    const watch = new FinenessWatch();

    feed(watch, SLOW);
    feed(watch, FAST);
    assert.equal(watch.isProven, false);

    watch.reset();
    feed(watch, FAST);
    assert.equal(watch.isProven, true);

    watch.reset();
    assert.equal(watch.isProven, false);
  });

  it("should never go back up by itself", () => {
    const staysDown = property(
      array(double({ max: 0.2, min: 0.001, noNaN: true }), { maxLength: 900 }),
      (frames) => {
        const watch = new FinenessWatch();
        let last = 0;

        for (const seconds of frames) {
          watch.feed(seconds);
          assert.ok(watch.level >= last);
          last = watch.level;
        }
      },
    );

    check(staysDown);
  });

  it("should give up pixels first, then the halo and live shadows, then the outlines", () => {
    assert.deepEqual(finenessOf(0), { halo: true, outlines: true, pixels: 1, shadowEvery: 1 });
    assert.deepEqual(finenessOf(1), { halo: true, outlines: true, pixels: 0.75, shadowEvery: 1 });
    assert.deepEqual(finenessOf(2), { halo: false, outlines: true, pixels: 0.75, shadowEvery: 8 });
    assert.deepEqual(finenessOf(3), { halo: false, outlines: false, pixels: 0.6, shadowEvery: 8 });
  });

  it("should draw the light picture without the halo", () => {
    assert.equal(finenessOf(LIGHT_LEVEL).halo, false);
    assert.equal(finenessOf(LIGHT_LEVEL).outlines, true);
  });
});
