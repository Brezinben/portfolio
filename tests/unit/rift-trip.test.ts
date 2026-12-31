import { describe, it } from "node:test";
import { LEAD, LOOP, endOf, eraAt, isLate } from "../../src/rift/trip.ts";
import { assert as check, double, option, property } from "fast-check";
import assert from "node:assert/strict";

describe("the trip through the rift", () => {
  it("should go on while the game is not ready", () => {
    assert.equal(endOf({ known: false }), undefined);
    assert.equal(endOf({ known: true, skip: 1 }), undefined);
  });

  it("should last one full loop on the first visit", () => {
    assert.equal(endOf({ known: false, ready: -1 }), 5);
    assert.equal(endOf({ known: false, ready: 0.2 }), 5);
  });

  it("should end with the loop that sees the game ready", () => {
    assert.equal(endOf({ known: false, ready: 6 }), 10);
    assert.equal(endOf({ known: false, ready: 12 }), 15);
  });

  it("should take one more loop when the loop has no time left to speed up", () => {
    assert.equal(endOf({ known: false, ready: 4.8 }), 10);
  });

  it("should end right after a skip once the game is ready", () => {
    assert.equal(endOf({ known: false, ready: 1, skip: 2 }), 2 + LEAD);
    assert.equal(endOf({ known: false, ready: 3, skip: 2 }), 3 + LEAD);
  });

  it("should wait for the glass to break before it obeys a skip", () => {
    assert.equal(endOf({ known: false, ready: -1, skip: -0.5 }), LEAD);
  });

  it("should not wait for the end of the loop when the player already has a game", () => {
    assert.equal(endOf({ known: true, ready: 0 }), 2.5 + LEAD);
    assert.equal(endOf({ known: true, ready: 7 }), 7 + LEAD);
  });

  it("should always leave the time to speed up before the end", () => {
    const isLongEnough = property(
      double({ max: 60, min: -1.2, noNaN: true }),
      option(double({ max: 60, min: -1.2, noNaN: true }), { nil: undefined }),
      (ready, skip) => {
        const end = endOf({ known: false, ready, skip }) ?? 0;

        assert.ok(end - ready >= LEAD - 1e-9);
        assert.ok(end - Math.max(ready, skip ?? ready) <= LOOP * 2);
      },
    );

    check(isLongEnough);
  });

  it("should show one era a second, then start again", () => {
    assert.deepEqual(
      [0, 1.5, 2.5, 3.5, 4.9].map((run) => {
        return eraAt(run)?.year;
      }),
      ["1958", "1997", "2012", "2022", "2026"],
    );
    assert.equal(eraAt(5)?.year, "1958");
    assert.equal(eraAt(-0.1), undefined);
  });

  it("should say it is late after four loops without the game", () => {
    assert.equal(isLate({ known: false }, 19.9), false);
    assert.equal(isLate({ known: false }, 20), true);
    assert.equal(isLate({ known: false, ready: 19 }, 21), false);
  });
});
