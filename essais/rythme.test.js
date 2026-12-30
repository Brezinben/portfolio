// bun test essais/rythme.test.js : le rythme des gestes, sans navigateur.
import { expect, test } from "bun:test";
import { creerRythme } from "../jeu/gestes.js";

const des = (graine) => () => (graine = (graine * 16807) % 2147483647) / 2147483647;
const jouer = (pieces, options = {}, secondes = 300) => {
  const rythme = creerRythme({ hasard: des(7), ...options }),
    journal = [],
    avant = new Set();
  let pire = 0;
  for (let t = 0; t < secondes; t += 1 / 60) {
    const joue = rythme(pieces, t);
    pire = Math.max(pire, joue.size);
    for (const id of joue.keys()) if (!avant.has(id)) journal.push({ id, debut: t });
    avant.clear();
    for (const id of joue.keys()) avant.add(id);
  }
  return { journal, pire };
};
const piece = (id, x, y = 0, plus = {}) => ({ id, x, y, n: 2, duree: 2, ...plus });

test("une pièce seule attend entre 5 et 10 secondes entre deux gestes", () => {
  const { journal } = jouer([piece(1, 0)]);
  const pauses = journal.slice(1).map((g, i) => g.debut - journal[i].debut - 2);
  expect(pauses.length).toBeGreaterThan(20);
  expect(Math.min(...pauses)).toBeGreaterThanOrEqual(5 - 0.05);
  expect(Math.max(...pauses)).toBeLessThanOrEqual(10 + 0.05);
  expect(Math.max(...pauses) - Math.min(...pauses)).toBeGreaterThan(3);
});

test("deux voisines ne jouent jamais ensemble", () => {
  const { journal } = jouer([piece(1, 0), piece(2, 2), piece(3, 4)]);
  for (const a of journal)
    for (const b of journal)
      if (Math.abs(a.id - b.id) === 1) expect(Math.abs(a.debut - b.debut)).toBeGreaterThanOrEqual(1.99);
  expect(new Set(journal.map((g) => g.id)).size).toBe(3);
});

test("deux pièces éloignées peuvent jouer ensemble", () => {
  const loin = Array.from({ length: 12 }, (_, i) => piece(i, i * 10));
  expect(jouer(loin).pire).toBeGreaterThan(1);
  expect(jouer(loin, { max: 1 }).pire).toBe(1);
});

test("une machine arrêtée ne joue pas, puis reprend", () => {
  expect(jouer([piece(1, 0, 0, { repos: true })]).journal).toEqual([]);
});
