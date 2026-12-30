// Les gestes sont dans le fichier 3D. Ce module les lit, et décide quand chaque pièce joue le sien.

/** Rend, pour chaque modèle animé, sa durée et la pose de chaque partie à un instant donné. */
export const lireGestes = (gltf) => {
  const fiches = gltf.parser.json.animations ?? [],
    gestes = new Map();
  gltf.animations.forEach((clip, i) => {
    const parties = new Map();
    for (const piste of clip.tracks) {
      const [noeud, voie] = piste.name.split("."),
        nom = noeud.slice(clip.name.length + 1);
      if (!parties.has(nom)) parties.set(nom, {});
      parties.get(nom)[voie] = piste.createInterpolant();
    }
    gestes.set(clip.name, { ...fiches[i].extras, parties });
  });
  return gestes;
};

/** Écrit la pose dans P, Q et K. Une voie absente garde la valeur de repos déjà présente. */
export const poser = (geste, partie, t, P, Q, K) => {
  const voies = geste.parties.get(partie);
  if (!voies) return;
  if (voies.position) P.fromArray(voies.position.evaluate(t));
  if (voies.quaternion) Q.fromArray(voies.quaternion.evaluate(t)).normalize();
  if (voies.scale) K.fromArray(voies.scale.evaluate(t));
};

const voisines = (a, b) =>
  a.x < b.x + b.n + 1 && b.x < a.x + a.n + 1 && a.y < b.y + b.n + 1 && b.y < a.y + a.n + 1;

/**
 * Chaque pièce attend entre 5 et 10 secondes, joue une fois, puis attend de nouveau.
 * Une pièce dont la voisine joue attend la fin de ce geste. `max` borne les gestes simultanés.
 * Pur : le temps et le hasard viennent de l'appelant.
 */
export const creerRythme = ({ hasard = Math.random, attente = [5, 10], max = Infinity } = {}) => {
  const suivi = new Map();
  const tirer = () => attente[0] + hasard() * (attente[1] - attente[0]);
  /** pieces : { id, x, y, n, duree, repos }. Rend le temps écoulé dans le geste de chaque pièce qui joue. */
  return (pieces, temps) => {
    const ici = new Set(pieces.map((p) => p.id)),
      joue = new Map();
    for (const id of suivi.keys()) if (!ici.has(id)) suivi.delete(id);
    for (const p of pieces) {
      let s = suivi.get(p.id);
      // Une usine chargée d'un coup ne doit pas s'animer d'un bloc : le premier départ s'étale depuis zéro.
      if (!s) suivi.set(p.id, (s = { debut: null, depart: temps + hasard() * attente[1] }));
      if (s.debut !== null && temps - s.debut >= p.duree) {
        s.debut = null;
        s.depart = temps + tirer();
      }
      if (s.debut !== null) joue.set(p.id, p);
    }
    for (const p of pieces) {
      const s = suivi.get(p.id);
      if (s.debut !== null || temps < s.depart || p.repos) continue;
      if (joue.size >= max) continue;
      const gene = [...joue.values()].find((q) => voisines(p, q));
      if (gene) {
        s.depart = suivi.get(gene.id).debut + gene.duree + 0.2 + hasard() * 0.6;
        continue;
      }
      s.debut = temps;
      joue.set(p.id, p);
    }
    return new Map([...joue.keys()].map((id) => [id, temps - suivi.get(id).debut]));
  };
};
