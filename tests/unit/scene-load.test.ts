import assert from "node:assert/strict";
import { it } from "node:test";
import { openScene } from "../../src/terminal/scene/load.ts";

// Un module écrit à la main : une page de mémoire, et « add » qui rend la somme de deux entiers.
const EMPTY = "0061736d01000000",
  ADD = [
    EMPTY,
    "01070160027f7f017f",
    "03020100",
    "0503010001",
    "071002066d656d6f72790200036164640000",
    "0a09010700200020016a0b",
  ].join(""),
  answer = (module: string, status = 200) => {
    return new Response(Buffer.from(module, "hex"), { status });
  };

it("should call a function that the module exports", async () => {
  const scene = await openScene(answer(ADD));

  assert.equal(scene.call("add", 2, 40), 42);
});

it("should name the function that the module does not export", async () => {
  const scene = await openScene(answer(ADD));

  assert.throws(() => {
    scene.call("draw");
  }, /draw/u);
});

it("should share the memory of the module instead of a copy", async () => {
  const scene = await openScene(answer(ADD));

  scene.view(8, 2).set([7, 9]);

  assert.deepEqual([...scene.view(8, 2)], [7, 9]);
});

it("should refuse a module that exports no memory", async () => {
  await assert.rejects(openScene(answer(EMPTY)), /mémoire/u);
});

it("should refuse an answer that is not a success", async () => {
  await assert.rejects(openScene(answer("", 404)), /404/u);
});
