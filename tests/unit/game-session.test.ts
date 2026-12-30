import {
  type PricedKind,
  RESEARCH_IDS,
  type Session,
  TRIAL_IDS,
  advance,
  advice,
  clickCore,
  ghostsAshore,
  lackText,
  newSession,
  place,
  research,
} from "../../src/game.ts";
import assert from "node:assert/strict";
import { it } from "node:test";

const MACHINES_IN_ORDER = [
  "modem",
  "computer",
  "chip",
  "lavaLamp",
  "gpu",
  "agent",
  "worldServer",
  "eye",
] as const;

// Une Box qui verse droit dans le Modèle : il occupe les cases 16 à 18.
const feedCore = (session: Session): void => {
    assert.ok(place(session.board, { kind: "modem", turn: 1, x: 12, y: 16 }));
    assert.ok(place(session.board, { kind: "belt", turn: 1, x: 14, y: 17 }));
    assert.ok(place(session.board, { kind: "belt", turn: 1, x: 15, y: 17 }));
  },
  run = (session: Session, seconds: number) => {
    return Array.from({ length: seconds * 10 }, () => {
      return advance(session, 0.1);
    }).flat();
  };

it("should start with the core alone in the middle of the island", () => {
  const { board } = newSession();

  assert.deepEqual(
    [...board.pieces.values()].map(({ kind, x, y }) => {
      return { kind, x, y };
    }),
    [{ kind: "core", x: 16, y: 16 }],
  );
});

it("should give one token for the first click", () => {
  const session = newSession();

  assert.equal(clickCore(session), 1);
  assert.equal(session.game.tokens, 1);
  assert.equal(session.game.clicks, 1);
});

it("should pay each item the core eats", () => {
  const session = newSession();

  feedCore(session);

  const meals = run(session, 20);

  assert.ok(meals.length >= 7, `${meals.length} meals`);
  assert.deepEqual(meals[0], { gain: 1.5, item: { kind: "sample", truth: true }, type: "fed" });
  assert.equal(session.game.tokens, meals.length * 1.5);
});

it("should measure the income over the last seconds", () => {
  const session = newSession();

  feedCore(session);
  run(session, 60);

  // Une donnée toutes les deux secondes, à 1,5 token.
  assert.ok(Math.abs(session.income - 0.75) < 0.13, `${session.income} tokens per second`);
});

it("should not run a long sleep in one go", () => {
  const session = newSession();

  advance(session, 3600);

  assert.ok(session.game.seconds <= 0.5);
});

it("should open the bought research at once", () => {
  const session = newSession();

  session.game.tokens = 1000;

  assert.equal(research(session, "computer"), false, "its parent comes first");
  assert.equal(research(session, "fingers"), true);
  assert.equal(research(session, "computer"), true);
  assert.ok(session.effects.unlocked.has("computer" satisfies PricedKind));
  assert.equal(clickCore(session), 3);
});

it("should always name the next step", () => {
  const session = newSession(),
    steps = [advice(session)];

  session.game.tokens = 15;
  steps.push(advice(session));
  assert.ok(place(session.board, { kind: "modem", turn: 1, x: 12, y: 16 }));
  steps.push(advice(session));
  assert.ok(place(session.board, { kind: "belt", turn: 1, x: 14, y: 17 }));
  assert.ok(place(session.board, { kind: "belt", turn: 1, x: 15, y: 17 }));
  run(session, 10);
  steps.push(advice(session));
  session.game.tokens = 1000;
  research(session, "fingers");
  steps.push(advice(session));
  research(session, "computer");
  steps.push(advice(session));

  assert.deepEqual(steps, [
    "Clique sur le Modèle, le grand cube. Chaque clic te donne un token.",
    "Achète une Box internet, puis pose-la sur l'île.",
    "Tire un tapis depuis la sortie de la Box, jusqu'au Modèle.",
    "Prochaine recherche : Dix doigts, 30 tokens.",
    "Prochaine recherche : Couper les mots, 260 tokens.",
    "Le Petit PC coupe tes données en jetons. Relie une Box à son entrée, puis sa sortie au Modèle.",
  ]);
});

// Prend toute recherche ouverte, puis fait tourner une machine de chaque sorte débloquée.
const progress = (session: Session): void => {
  session.game.tokens = 1e40;

  for (const _ of RESEARCH_IDS) {
    for (const id of RESEARCH_IDS) {
      research(session, id);
    }
  }

  for (const [index, kind] of MACHINES_IN_ORDER.entries()) {
    if (session.effects.unlocked.has(kind) || kind === "modem") {
      const piece = place(session.board, {
        kind,
        turn: 1,
        x: 11 + (index % 4) * 3,
        y: index < 4 ? 11 : 21,
      });

      if (piece && "made" in piece) {
        piece.made = 1;
      }
    }
  }
};

it("should name the trial that locks the next machine, then run out of advice", () => {
  const session = newSession();

  progress(session);

  assert.match(advice(session), /^Réussis l'épreuve « .+ » pour débloquer : .+\.$/u);

  for (const id of TRIAL_IDS) {
    session.game.trials.add(id);
  }

  progress(session);

  assert.equal(advice(session), "Nourris l'Œil. Ou pas.");
});

it("should say « token » in the singular for a single one", () => {
  assert.equal(lackText(0.2), "Il te manque 1 token.");
  assert.equal(lackText(1), "Il te manque 1 token.");
  assert.equal(lackText(2), "Il te manque 2 tokens.");
});

it("should keep naming a machine until it has made something", () => {
  const session = newSession();

  feedCore(session);
  run(session, 20);
  assert.ok(
    research(Object.assign(session, { game: { ...session.game, tokens: 1e6 } }), "fingers"),
  );
  assert.ok(research(session, "computer"));

  const before = advice(session);

  assert.ok(place(session.board, { kind: "computer", turn: 0, x: 20, y: 12 }));
  assert.match(before, /Petit PC/u);
  assert.equal(advice(session), before);
});

it("should count the pieces that wait to come back", () => {
  const session = newSession(),
    ghost = { keep: undefined, kind: "belt", turn: 0, x: 0, y: 0 } as const;

  session.ghosts = [ghost, ghost];
  assert.equal(advice(session), "Ton usine se rebâtit. Encore 2 pièces.");
  session.ghosts = [ghost];
  assert.equal(advice(session), "Ton usine se rebâtit. Encore 1 pièce.");
  assert.deepEqual(ghostsAshore(session), [], "the sea shows no ghost");
});

it("should click alone at the pace of the helper", () => {
  const session = newSession();

  session.effects = { ...session.effects, autoClicks: 2 };
  run(session, 10);

  // Vingt clics d'un token, à un clic près : le dernier tombe sur le bord du pas.
  assert.ok(Math.abs(session.game.tokens - 20) <= 1, `${session.game.tokens} tokens`);
  assert.equal(session.game.clicks, 0, "only the player's own clicks count");
});

const ghostAt = (x: number, y: number) => {
  return { keep: undefined, kind: "modem", turn: 0, x, y } as const;
};

it("should show a ghost only where the whole piece fits on the island", () => {
  const session = newSession(),
    side = 15,
    first = (35 - side) / 2,
    last = first + side - 1,
    inside = ghostAt(last - 1, first);

  // La Box occupe quatre cases : son coin suffit à la sortir de l'île.
  session.ghosts = [inside, ghostAt(last, first), ghostAt(last - 1, last), ghostAt(first - 1, 15)];

  assert.deepEqual(ghostsAshore(session), [inside]);
});
