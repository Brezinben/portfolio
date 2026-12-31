// Le rythme du voyage. Le temps se compte en secondes, depuis l'instant où le verre cède.

export interface Trip {
  // Vrai : le visiteur a déjà une partie. Il connaît le voyage.
  known: boolean;
  // L'instant où le jeu est devenu prêt.
  ready?: number | undefined;
  // L'instant où le visiteur a demandé à passer.
  skip?: number | undefined;
}

interface Era {
  text: string;
  year: string;
}

export const LOOP = 5,
  // L'image accélère et blanchit avant la fin : ce temps ne se coupe pas.
  LEAD = 0.7;

const LATE_LOOPS = 4,
  // Le verre est tombé et l'image est en caractères : une visite suivante peut s'arrêter là.
  SHORT_STAY = 2.5,
  ERAS: ReadonlyArray<Era> = [
    { text: "le perceptron, une machine qui apprend", year: "1958" },
    { text: "un roi couché par un ordinateur", year: "1997" },
    { text: "une machine reconnaît un chat, toute seule", year: "2012" },
    { text: "six doigts, comme d'habitude", year: "2022" },
    { text: "le slime, déjà sur place", year: "2026" },
  ];

export const endOf = ({ known, ready, skip }: Trip): number | undefined => {
    if (ready === undefined) {
      return undefined;
    }

    if (skip !== undefined) {
      return Math.max(ready, skip, 0) + LEAD;
    }

    return known
      ? Math.max(ready, SHORT_STAY) + LEAD
      : Math.max(1, Math.ceil((ready + LEAD) / LOOP)) * LOOP;
  },
  eraAt = (run: number): Era | undefined => {
    return ERAS[Math.floor(((run % LOOP) / LOOP) * ERAS.length)];
  },
  isLate = ({ ready }: Trip, run: number): boolean => {
    return ready === undefined && run >= LATE_LOOPS * LOOP;
  };
