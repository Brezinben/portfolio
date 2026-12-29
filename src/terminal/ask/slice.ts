// La question posée à « ask » et l'idée envoyée par « /propose » : ce qui part
// du navigateur, vers le modèle local ou vers la mesure d'audience.

import { type Shell, slice } from "../shell.ts";
import { ASK_MS } from "../settings.ts";
import type { Line } from "../../interpret.ts";

// Ce que la question et l'idée gardent dans l'état du composant.
export interface AskState {
  // La question en vol. L'annuler coupe le modèle au lieu d'attendre sa réponse.
  asker: AbortController | undefined;
  feedback: Record<string, string>;
  // L'idée qui attend son oui.
  pending: string | undefined;
  // Le modèle cherche, et rien n'est encore affiché : sa réponse remplacera l'attente.
  thinking: boolean;
}

export interface AskApi {
  answerWithModel(query: string, candidateIds: Array<string>, lexical?: Array<Line>): Promise<void>;
  askPrompt(query: string, candidateIds: Array<string>): string;
  learnModel(): Promise<void>;
  refuseOffline(what: string, instead: string): void;
  send(text: string): Promise<void>;
  showAskChoice(id: string, lexical: Array<Line>, asker: AbortController): void;
}

// « responseConstraint » fait rendre du JSON : l'identifiant sort entre guillemets. Sans le
// retrait des guillemets, l'identifiant ne trouverait aucun passage. Un identifiant n'a pas
// d'échappement : retirer la paire suffit. Un texte brut, hors contrainte, reste utilisable.
const readChoice = (raw: string) => {
  const trimmed = raw.trim();

  return trimmed.startsWith('"') && trimmed.endsWith('"') ? trimmed.slice(1, -1) : trimmed;
};

// « create » paie le chargement du modèle : une session de base sert toutes les questions, et
// chacune travaille sur un clone. Elle vit hors de l'état, que le proxy d'Alpine rendrait
// inutilisable. Sans signal : la première question coupée détruirait la session partagée.
interface BaseSession {
  session: Promise<LanguageModel> | undefined;
}

const base: BaseSession = { session: undefined };

const baseSession = async () => {
  // « topK », « temperature » et « samplingMode » restent absents : ces options sont propres à
  // Chrome, ou en essai d'origine.
  base.session ??= LanguageModel.create({
    // La question et les passages sont en français. Le déclarer laisse le navigateur
    // refuser tout de suite plutôt que de répondre depuis un modèle d'une autre langue.
    expectedInputs: [{ languages: ["fr"], type: "text" }],
  });

  const started = base.session;

  try {
    return await started;
  } catch (error) {
    // Un échec ne s'installe pas : la question suivante retente la création.
    if (base.session === started) {
      base.session = undefined;
    }

    throw error;
  }
};

// La création partagée ne porte pas le signal, mais l'attente de la question reste bornée.
const until = async <T>(work: Promise<T>, signal: AbortSignal) => {
  signal.throwIfAborted();

  const { promise, reject } = Promise.withResolvers<never>(),
    onAbort = () => {
      reject(signal.reason);
    };

  signal.addEventListener("abort", onAbort, { once: true });

  try {
    return await Promise.race([work, promise]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
};

// L'attente dépassée et le refus ne se réparent pas de la même façon : l'une demande de
// patienter, l'autre de regarder l'état du modèle.
const askFailure = (cause: unknown) => {
  return cause instanceof DOMException && cause.name === "TimeoutError"
    ? `le modèle local n'a pas répondu en ${ASK_MS / 1000} s.`
    : "le modèle local a refusé de répondre.";
};

export const askSlice = () => {
  return slice<AskApi>({
    // Le modèle choisit un identifiant dans une liste fermée. Ainsi, le modèle n'invente rien
    // sur Benjamin, et rattrape un passage reformulé. « lexical » est la réponse du corpus :
    // l'interpréteur la garde, et « lexical » sort si le modèle échoue, refuse ou tarde.
    async answerWithModel(query: string, candidateIds: Array<string>, lexical?: Array<Line>) {
      if (lexical === undefined || !("LanguageModel" in globalThis)) {
        return;
      }

      const asker = new AbortController();

      this.asker = asker;
      this.thinking = true;

      // Une session fermée de travers ne doit pas faire repasser la question par le repli :
      // la réponse est déjà affichée, elle sortirait deux fois.
      let answered = false;

      try {
        const signal = AbortSignal.any([asker.signal, AbortSignal.timeout(ASK_MS)]),
          model = await until(baseSession(), signal),
          session = await model.clone({ signal });

        try {
          const choice = await session.prompt(this.askPrompt(query, candidateIds), {
            responseConstraint: { enum: candidateIds, type: "string" },
            signal,
          });

          this.showAskChoice(readChoice(choice), lexical, asker);
          answered = true;
        } finally {
          session.destroy();
        }
      } catch (error) {
        // Si le modèle échoue, la réponse du corpus sort, sauf si une autre question a pris sa
        // place. Sans le message d'échec, « rien ne répond » et « le modèle a lâché » se liraient
        // pareil, et le défaut se chercherait du mauvais côté.
        if (!answered && this.asker === asker) {
          this.journal = [
            ...this.journal,
            { c: "warn", m: "✗", mc: "warn", t: askFailure(error) } satisfies Line,
            ...lexical,
          ];
        }
      } finally {
        // La question coupée n'éteint pas l'attente de celle qui l'a remplacée.
        if (this.asker === asker) {
          this.thinking = false;
        }
      }
    },

    // « m-transway » ne dit rien de ce que la mission couvre. Sans le texte en face, le
    // modèle choisit sur la forme de l'identifiant, et perd l'avantage qu'il avait sur le
    // recouvrement de mots. La contrainte de réponse, elle, reste sur les identifiants.
    askPrompt(this: Shell, query: string, candidateIds: Array<string>) {
      const corpus = [...this.sections, ...this.details],
        topics = candidateIds.map((id) => {
          const found = corpus.find((entry) => {
            return entry.id === id;
          });

          return `${id} : ${found?.label ?? id} — ${found?.ask ?? ""}`;
        });

      return [
        `Question : « ${query} ».`,
        "Voici les sujets de ce portfolio, chacun précédé de son identifiant.",
        ...topics,
        "Réponds uniquement par l'identifiant du sujet qui répond le mieux.",
      ].join("\n");
    },

    // « availability » est asynchrone, l'interpréteur ne l'est pas : sans cette lecture au
    // démarrage, la première question partirait en croyant qu'aucun modèle n'est la.
    async learnModel(this: Shell) {
      // L'API Prompt n'existe que dans Chrome, derrière un contexte sécurisé : son absence est
      // le cas majoritaire. « @types/dom-chromium-ai » déclare « LanguageModel » toujours
      // présent : seul « in globalThis » détecte l'absence.
      if (!("LanguageModel" in globalThis)) {
        return;
      }

      try {
        this.modelState = await LanguageModel.availability();
        // Le vocabulaire porte « ask » ou « ask✨ », jamais les deux. L'index se refait, sinon
        // la recherche globale garderait le nom d'avant la détection.
        this.reindexGlobal();
      } catch {
        // Un refus au démarrage laisse « unknown » : « ask » répond alors sans modèle,
        // ce qui est le comportement sans API.
      }
    },

    // Le site entier tient en mémoire une fois chargé : seules les commandes qui partent
    // ailleurs cassent. Le refus les nomme, et il nomme ce qui marche encore.
    refuseOffline(this: Shell, what: string, instead: string) {
      this.journal = [
        ...this.journal,
        { c: "warn", m: "✗", mc: "warn", t: `${what} demande le réseau, et il est coupé.` },
        { c: "fg2", m: "·", mc: "fg2", t: instead },
      ];
    },

    // Trois chemins dans l'ordre : marquage GoatCounter, puis appel direct, puis
    // mailto. Le texte est le nom de l'événement : GoatCounter ne transporte aucune
    // donnée libre.
    async send(this: Shell, text: string) {
      this.pending = undefined;

      const feedback = this.feedback ?? {};

      if (globalThis.goatcounter?.count) {
        this.track(text);
        this.journal = [...this.journal, { c: "ok", m: "✓", mc: "ok", t: "idée envoyée. merci." }];

        return;
      }

      try {
        const response = await fetch(`${feedback.host}/count?p=${encodeURIComponent(text)}&e=true`);

        if (!response.ok) {
          throw new Error(String(response.status));
        }

        this.journal = [...this.journal, { c: "ok", m: "✓", mc: "ok", t: "idée envoyée. merci." }];
      } catch {
        globalThis.open(
          `mailto:${feedback.fallbackEmail}?subject=Id%C3%A9e&body=${encodeURIComponent(text)}`,
        );
        this.journal = [
          ...this.journal,
          {
            c: "fg2",
            m: "·",
            mc: "fg2",
            t: "envoi direct impossible — votre client de courrier prend le relais.",
          },
        ];
      }
    },

    // Le choix du modèle désigne un passage du corpus, et c'est ce passage qui s'affiche.
    // Un identifiant inconnu ne désigne rien : la réponse du corpus reprend la main.
    showAskChoice(id: string, lexical: Array<Line>, asker: AbortController) {
      if (this.asker !== asker) {
        return;
      }

      const found = [...this.sections, ...this.details].find((entry) => {
        return entry.id === id;
      });

      this.journal =
        !found || (found.ask ?? "") === ""
          ? [...this.journal, ...lexical]
          : [
              ...this.journal,
              { c: "fg", m: "✓", mc: "ok", t: found.label } satisfies Line,
              { c: "fg", m: " ", mc: "fg2", t: found.ask ?? "" } satisfies Line,
            ];
    },
  });
};
