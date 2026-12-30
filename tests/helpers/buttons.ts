// Ce qu'un joueur ne pourrait ni lire, ni toucher, ni atteindre, bouton par bouton.

import type { Page } from "@playwright/test";

const SMALLEST = 44,
  LOWEST_CONTRAST = 4.5;

type Channels = ReadonlyArray<number>;

interface Text {
  color: string;
  // Les fonds empilés sous le texte, du plus proche au plus lointain.
  grounds: Array<string>;
  words: string;
}

interface Measure {
  height: number;
  inside: boolean;
  name: string;
  texts: Array<Text>;
  width: number;
}

const channelsOf = (color: string): Channels => {
    return (color.match(/[\d.]+/gu) ?? []).map(Number);
  },
  over = ([red = 0, green = 0, blue = 0, alpha = 1]: Channels, below: Channels): Channels => {
    return [red, green, blue].map((channel, index) => {
      return channel * alpha + (below[index] ?? 0) * (1 - alpha);
    });
  },
  luminance = (color: Channels): number => {
    const [red = 0, green = 0, blue = 0] = color.map((channel) => {
      const unit = channel / 255;

      return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
    });

    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  },
  contrastOf = ({ color, grounds }: Text): number => {
    // Le verre laisse passer l'île : le pire fond possible est le blanc.
    const ground = grounds.reduceRight<Channels>(
        (below, layer) => {
          return over(channelsOf(layer), below);
        },
        [255, 255, 255],
      ),
      text = luminance(over(channelsOf(color), ground)),
      behind = luminance(ground);

    return (Math.max(text, behind) + 0.05) / (Math.min(text, behind) + 0.05);
  },
  // Cette fonction part dans la page : elle ne lit rien hors d'elle-même.
  measure = (buttons: Array<HTMLElement | SVGElement>): Array<Measure> => {
    return buttons
      .filter((button) => {
        return button.checkVisibility();
      })
      .map((button) => {
        const { bottom, height, left, right, top, width } = button.getBoundingClientRect(),
          scrolls = button.closest(".list, .scroller, .content") !== null,
          nodes = [button, ...button.querySelectorAll<HTMLElement>(":not(option)")].filter(
            (node) => {
              return (
                "text" in node.dataset ||
                [...node.childNodes].some((child) => {
                  return child.nodeType === Node.TEXT_NODE && child.textContent?.trim() !== "";
                })
              );
            },
          );

        return {
          height,
          inside:
            scrolls || (left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight),
          name: button.getAttribute("aria-label") ?? button.textContent ?? "",
          texts: nodes.map((node) => {
            const grounds = [];

            for (let step: Element | null = node; step; step = step.parentElement) {
              grounds.push(getComputedStyle(step).backgroundColor);
            }

            return {
              color: getComputedStyle(node).color,
              grounds,
              words: node.dataset.text ?? node.textContent ?? "",
            };
          }),
          width,
        };
      });
  };

export const flawsOf = async (page: Page): Promise<Array<string>> => {
  // Un panneau ouvert rend le reste inerte : seuls ses boutons comptent alors.
  const scope = (await page.locator("dialog").count()) > 0 ? "dialog " : ".game ",
    measures = await page.locator(`${scope}button, ${scope}select`).evaluateAll(measure);

  return measures.flatMap(({ height, inside, name, texts, width }) => {
    const flaws = texts
      .filter((text) => {
        return contrastOf(text) < LOWEST_CONTRAST;
      })
      .map((text) => {
        return `${name}: contrast ${contrastOf(text).toFixed(2)} on ${text.words}`;
      });

    if (name.trim() === "") {
      flaws.push("a button has no name");
    }

    if (height < SMALLEST || width < SMALLEST) {
      flaws.push(`${name}: ${width} × ${height}`);
    }

    if (!inside) {
      flaws.push(`${name}: off screen`);
    }

    return flaws;
  });
};
