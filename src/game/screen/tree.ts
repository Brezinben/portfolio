// Un arbre de nœuds à acheter : les recherches, et les améliorations gardées pour toujours.

import type { Cell } from "../pieces.ts";
import type { NodeState } from "../economy.ts";
import type { TreeNode } from "../data.ts";
import { type Action, actionButton } from "./buttons.ts";
import { el, svg } from "./elements.ts";
import { short } from "../economy.ts";

const COLUMN = 158,
  ROW = 138,
  SIDE = 90,
  TOP = 60;

export interface TreeEntry<Id extends string> extends Pick<
  TreeNode<Id>,
  "after" | "column" | "name" | "price" | "row" | "text" | "year"
> {
  id: Id;
  image: Element;
  state: NodeState;
  // La phrase qui nomme l'épreuve demandée, ajoutée au texte du détail.
  wait: string;
}

export interface TreeNeeds<Id extends string> {
  entries: ReadonlyArray<TreeEntry<Id>>;
  take: (entry: TreeEntry<Id>) => void;
  unit: string;
  // Mène à l'épreuve qui retient ce nœud.
  visit?: (entry: TreeEntry<Id>) => void;
}

export interface Tree<Id extends string> {
  // Répond dans le pied du panneau, là où le joueur vient de cliquer.
  answer: (text: string) => void;
  element: HTMLElement;
  select: (id: Id) => void;
}

const STATUS: Record<Exclude<NodeState, "dear" | "ready">, string> = {
    hidden: "",
    taken: "Acquis",
    trial: "Épreuve",
  },
  captionOf = ({ price, state }: { price: number; state: NodeState }): string => {
    return state === "dear" || state === "ready" ? short(price) : STATUS[state];
  };

export const treeOf = <Id extends string>({
  entries,
  take,
  unit,
  visit,
}: TreeNeeds<Id>): Tree<Id> => {
  const columns = entries.map(({ column }) => {
      return column;
    }),
    left = Math.min(...columns),
    width = (Math.max(...columns) - left) * COLUMN + SIDE * 2,
    height =
      Math.max(
        ...entries.map(({ row }) => {
          return row;
        }),
      ) *
        ROW +
      TOP +
      90,
    placeOf = ({ column, row }: Pick<TreeNode<Id>, "column" | "row">): Cell => {
      return { x: (column - left) * COLUMN + SIDE, y: row * ROW + TOP };
    },
    byId = new Map(
      entries.map((entry) => {
        return [entry.id, entry] as const;
      }),
    ),
    links = entries.flatMap((entry) => {
      return entry.after.flatMap((id) => {
        const parent = byId.get(id);

        if (!parent) {
          return [];
        }

        const from = placeOf(parent),
          to = placeOf(entry),
          middle = (from.y + to.y) / 2;

        return [
          svg("path", {
            class: "link",
            d: `M${from.x} ${from.y}C${from.x} ${middle} ${to.x} ${middle} ${to.x} ${to.y}`,
            "data-state": entry.state,
          }),
        ];
      });
    }),
    detail = el("div", { "aria-live": "polite", class: "detail" }),
    buttons = new Map<Id, HTMLButtonElement>(),
    scroller = el("div", { class: "scroller" }),
    describe = (entry: TreeEntry<Id>): void => {
      const { name, price, state, text, wait, year } = entry,
        hidden = state === "hidden",
        action: Action = {
          label: `Prendre : ${short(price)} ${unit}`,
          press: () => {
            take(entry);
          },
          tone: state === "ready" ? "main" : "plain",
        };

      const title = hidden ? "Encore cachée" : [name, year].filter(Boolean).join(", "),
        body = hidden ? "Prends d'abord celle du dessus." : `${text} ${wait}`.trim(),
        words = el("div", {}, el("h3", {}, title), el("p", {}, body));

      detail.replaceChildren(words);

      if (state === "ready" || state === "dear") {
        detail.append(actionButton(action));
      } else if (state === "trial" && visit) {
        detail.append(
          actionButton({
            label: "Aller à l'épreuve",
            press: () => {
              visit(entry);
            },
            tone: "main",
          }),
        );
      }
    },
    select = (id: Id): void => {
      const entry = byId.get(id),
        button = buttons.get(id);

      if (!entry || !button) {
        return;
      }

      for (const [other, node] of buttons) {
        node.setAttribute("aria-pressed", String(other === id));
      }

      describe(entry);
      scroller.scrollTo({
        left: button.offsetLeft - scroller.clientWidth / 2,
        top: button.offsetTop - scroller.clientHeight / 2,
      });
    };

  for (const entry of entries) {
    const { x, y } = placeOf(entry),
      hidden = entry.state === "hidden",
      price = captionOf(entry),
      button = el(
        "button",
        {
          "aria-label": hidden ? "Encore cachée" : `${entry.name}, ${price}`,
          "aria-pressed": "false",
          class: "node",
          "data-state": entry.state,
          style: `left:${x}px;top:${y}px`,
          type: "button",
        },
        hidden
          ? el("span", { class: "disc", "data-text": "?" })
          : el("span", { class: "disc" }, entry.image),
        el("b", {}, hidden ? "" : entry.name),
        el("small", { "data-text": price }),
      );

    button.addEventListener("click", () => {
      select(entry.id);
    });
    buttons.set(entry.id, button);
  }

  const drawing = svg(
    "svg",
    { "aria-hidden": "true", height: String(height), width: String(width) },
    ...links,
  );

  scroller.append(
    el(
      "div",
      { class: "tree", style: `width:${width}px;height:${height}px` },
      drawing,
      ...buttons.values(),
    ),
  );

  return {
    answer: (text) => {
      detail.querySelector("p")?.replaceChildren(text);
    },
    element: el("div", { class: "forest" }, scroller, detail),
    select,
  };
};
