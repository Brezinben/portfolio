// Ce qui entoure l'île : le compteur, les deux tiroirs et la barre du bas.

import { type OfferButton, choiceGroup, offerButton } from "./buttons.ts";
import { type Portraits, el, gear, picture, renewal, write } from "./elements.ts";
import {
  type BuildKind,
  CHAIN,
  type ChainKind,
  ISLANDS,
  ITEMS,
  PIECES,
  TRIALS,
  TRIAL_IDS,
  RESEARCH_IDS,
} from "../data.ts";
import { ITEM_MODELS, MODELS } from "./scene/palette.ts";
import {
  growIsland,
  isPriced,
  levelPrice,
  pendingWeights,
  raiseLevel,
  researchState,
  short,
} from "../economy.ts";
import type { Play } from "./play.ts";
import { countOf } from "../engine.ts";
import { isTrialOpen } from "../trials.ts";

const SHOP: ReadonlyArray<readonly [string, ReadonlyArray<BuildKind>]> = [
    ["Machines", [...CHAIN, "eye"]],
    ["Flux", ["belt", "splitter", "bridge", "filter", "crane"]],
  ],
  // Au-delà, un nombre lu chiffre par chiffre ne dit plus rien.
  SPOKEN_LIMIT = 1e6,
  FIRST_TRIAL_AT = 500;

export type PanelName = "options" | "research" | "retrain" | "trials";

export interface HudHooks {
  islandGrew: () => void;
  open: (panel: PanelName) => void;
}

const spoken = (value: number): string => {
    return `${value < SPOKEN_LIMIT ? value.toLocaleString("fr-FR") : short(value)} tokens`;
  },
  spokenOffer = (name: string, price: number, status: string | undefined): string => {
    return `${name}, ${status ? status.toLowerCase() : spoken(price)}`;
  },
  itemOf = (kind: ChainKind): string => {
    return {
      agent: ITEMS.action.name,
      chip: ITEMS.vector.name,
      computer: ITEMS.chunk.name,
      gpu: ITEMS.answer.name,
      lavaLamp: ITEMS.thought.name,
      modem: ITEMS.sample.name,
      worldServer: ITEMS.world.name,
    }[kind];
  },
  itemModel = (kind: ChainKind): string => {
    return {
      agent: ITEM_MODELS.action,
      chip: ITEM_MODELS.vector,
      computer: ITEM_MODELS.chunk,
      gpu: ITEM_MODELS.answer,
      lavaLamp: ITEM_MODELS.thought,
      modem: ITEM_MODELS.sample,
      worldServer: ITEM_MODELS.world,
    }[kind];
  };

export class Hud {
  readonly elements: ReadonlyArray<HTMLElement>;
  readonly #erase: OfferButton;
  readonly #hooks: HudHooks;
  readonly #island: OfferButton;
  readonly #levels = new Map<ChainKind, OfferButton>();
  readonly #levelsList = el("div", { class: "list" });
  readonly #options: OfferButton;
  readonly #play: Play;
  readonly #portraits: Portraits;
  readonly #rate = el("span", { class: "rate" });
  readonly #research: OfferButton;
  readonly #retrain: OfferButton;
  readonly #shop = new Map<BuildKind, OfferButton>();
  readonly #shopList = el("div", { class: "list" });
  readonly #total = el("strong", { class: "total" });
  readonly #trust = el("span", { class: "trust", hidden: "" }, el("i"), el("b"));
  // Ce qui décide du contenu des tiroirs : les pièces débloquées, ou l'épreuve ouverte.
  #stock = "";
  readonly #trials: OfferButton;

  constructor(play: Play, portraits: Portraits, hooks: HudHooks) {
    this.#play = play;
    this.#portraits = portraits;
    this.#hooks = hooks;
    this.#erase = offerButton(picture(portraits, "faux"), () => {
      play.pick("erase");
    });
    this.#research = offerButton(
      picture(portraits, ITEM_MODELS.thought),
      () => {
        hooks.open("research");
      },
      "upright",
    );
    this.#trials = offerButton(
      picture(portraits, MODELS.transistor),
      () => {
        hooks.open("trials");
      },
      "upright",
    );
    this.#retrain = offerButton(
      renewal(),
      () => {
        hooks.open("retrain");
      },
      "upright",
    );
    this.#island = offerButton(
      picture(portraits, "arbre"),
      () => {
        this.#grow();
      },
      "upright",
    );
    this.#options = offerButton(
      gear(),
      () => {
        hooks.open("options");
      },
      "upright",
    );

    const shop = el(
        "section",
        { "aria-label": "Construire", class: "glass drawer shop" },
        el("h2", {}, "Construire"),
        this.#shopList,
        el("div", { class: "foot" }, this.#erase.element),
      ),
      levels = el(
        "section",
        { "aria-label": "Améliorer", class: "glass drawer levels" },
        el("h2", {}, "Améliorer"),
        this.#levelsList,
      ),
      tabs = choiceGroup({
        choose: (tab) => {
          shop.toggleAttribute("data-away", tab === "levels");
          levels.toggleAttribute("data-away", tab === "shop");
        },
        label: "Tiroir",
        options: [
          ["shop", "Construire"],
          ["levels", "Améliorer"],
        ],
        value: "shop",
      });

    levels.toggleAttribute("data-away", true);
    tabs.classList.add("tabs");
    this.elements = [
      el(
        "section",
        { "aria-label": "Réserve", class: "glass counter" },
        this.#total,
        el("span", { class: "unit" }, "tokens"),
        this.#rate,
        this.#trust,
      ),
      tabs,
      shop,
      levels,
      el(
        "nav",
        { "aria-label": "Menus", class: "glass bar" },
        this.#research.element,
        this.#trials.element,
        this.#retrain.element,
        this.#island.element,
        this.#options.element,
      ),
    ];
  }

  refresh(): void {
    const { session } = this.#play,
      { effects, game, income } = session,
      trust = Math.round(game.trust * 100);

    const stock = this.#play.trial?.id ?? String(effects.unlocked.size);

    if (this.#stock !== stock) {
      this.#stock = stock;
      this.#fillDrawers();
    }

    write(this.#total, short(game.tokens));
    write(this.#rate, `${short(income)} par seconde`);
    this.#trust.hidden = !effects.unlocked.has("gpu");
    this.#trust.style.setProperty("--part", String(game.trust));
    this.#trust.lastElementChild?.replaceChildren(`${trust} % vrai`);
    this.#showShop();
    this.#showLevels();
    this.#showBar();
  }

  #fillDrawers(): void {
    const { session, trial } = this.#play,
      { unlocked } = session.effects,
      shelves: typeof SHOP = trial ? [["Pièces", TRIALS[trial.id].pieces]] : SHOP;

    this.#shop.clear();
    this.#levels.clear();
    this.#shopList.replaceChildren();

    for (const [title, kinds] of shelves) {
      const rows = this.#shopRows(
        kinds.filter((kind) => {
          return trial !== undefined || (isPriced(kind) && unlocked.has(kind));
        }),
      );

      if (rows.length > 0) {
        this.#shopList.append(el("h3", {}, title), ...rows);
      }
    }

    this.#levelsList.replaceChildren(
      ...CHAIN.filter((kind) => {
        return unlocked.has(kind);
      }).map((kind) => {
        return this.#levelRow(kind);
      }),
    );
  }

  #shopRows(kinds: ReadonlyArray<BuildKind>): Array<HTMLElement> {
    return kinds.map((kind) => {
      const row = offerButton(picture(this.#portraits, MODELS[kind]), () => {
        this.#play.pick(kind);
        this.refresh();
      });

      this.#shop.set(kind, row);

      return row.element;
    });
  }

  #levelRow(kind: ChainKind): HTMLElement {
    const row = offerButton(picture(this.#portraits, itemModel(kind)), () => {
      const { game } = this.#play.session,
        missing = levelPrice(game, kind) - game.tokens;

      if (raiseLevel(game, kind)) {
        this.#play.sound.plop({ pitch: 420 });
      } else {
        this.#play.lack(missing);
      }

      this.refresh();
    });

    this.#levels.set(kind, row);

    return row.element;
  }

  #showShop(): void {
    const { hand, session, trial } = this.#play,
      { tokens } = session.game;

    for (const [kind, row] of this.#shop) {
      const { name, purpose } = PIECES[kind],
        price = this.#play.priceOf(kind),
        only = kind === "eye" && countOf(session.board, "eye") > 0,
        gift = trial ? "Gratuit" : undefined,
        status = only ? "Déjà là" : gift;

      row.show({
        name,
        pressed: hand.tool === kind,
        price: only ? 0 : price,
        spoken: spokenOffer(name, price, status),
        tokens,
        ...(status && { status }),
      });
      row.element.title = purpose;
    }

    this.#erase.show({
      name: "Retirer",
      pressed: hand.tool === "erase",
      spoken: trial ? "Retirer une pièce" : "Retirer une pièce, elle rend tous ses tokens",
      status: trial ? "Libère la case" : "Rend les tokens",
      tokens,
    });
  }

  #showLevels(): void {
    const { game } = this.#play.session;

    for (const [kind, row] of this.#levels) {
      const name = itemOf(kind),
        level = game.levels[kind],
        price = levelPrice(game, kind);

      row.show({
        level,
        name,
        price,
        spoken: `${name}, niveau ${level}, monter pour ${spoken(price)}`,
        tokens: game.tokens,
      });
    }
  }

  #showBar(): void {
    const { game } = this.#play.session,
      ready = RESEARCH_IDS.filter((id) => {
        return researchState(game, id) === "ready";
      }).length,
      weights = pendingWeights(game),
      next = ISLANDS[game.island + 1];

    this.#showTrials();
    // Un bouton sans effet au premier jour n'apprend rien : il arrive avec le premier poids.
    this.#retrain.element.hidden = weights === 0 && game.retrains === 0;
    this.#retrain.show({
      name: "Réentraîner",
      spoken: `Réentraîner, ${short(weights)} poids à gagner`,
      status: `+${short(weights)} poids`,
      tokens: game.tokens,
    });
    this.#research.show({
      badge: ready,
      name: "Recherche",
      spoken: ready > 0 ? `Recherche, ${ready} à prendre` : "Recherche",
      tokens: game.tokens,
    });
    this.#options.show({ name: "Options", spoken: "Options", tokens: game.tokens });
    this.#island.show({
      name: "Agrandir",
      price: next?.price ?? 0,
      spoken: next ? `Agrandir l'île, ${spoken(next.price)}` : "Agrandir l'île, déjà au plus grand",
      tokens: game.tokens,
      ...(!next && { status: "Maximum" }),
    });
  }

  #showTrials(): void {
    const { game } = this.#play.session,
      waiting = TRIAL_IDS.filter((id) => {
        return isTrialOpen(game, id) && !game.trials.has(id);
      }).length;

    // Une première usine passe avant les circuits.
    this.#trials.element.hidden = game.lifetime < FIRST_TRIAL_AT;
    this.#trials.show({
      badge: waiting,
      name: "Épreuves",
      spoken: waiting > 0 ? `Épreuves, ${waiting} à essayer` : "Épreuves",
      tokens: game.tokens,
    });
  }

  #grow(): void {
    const { game } = this.#play.session,
      next = ISLANDS[game.island + 1];

    if (!next) {
      this.#play.voice.say("L'île ne peut plus grandir.");
    } else if (growIsland(game)) {
      this.#play.sound.plop({ pitch: 120, seconds: 0.4 });
      this.#hooks.islandGrew();
    } else {
      this.#play.lack(next.price - game.tokens);
    }
  }
}
