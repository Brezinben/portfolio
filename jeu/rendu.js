import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { MACHINES } from "./donnees.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { creerRythme, lireGestes, poser } from "./gestes.js";
import { SENS, chercher, cibleGrue } from "./moteur.js";

const CONTOUR = "#0a1040",
  EPAISSEUR = 0.026;
// Le fond et l'île suivent le thème choisi dans le terminal. Les machines gardent leurs couleurs pour rester lisibles.
export const TERRES = {
  dark: ["#2c4fd0", "#5f86ea"],
  light: ["#6fa0f2", "#c4daff"],
  noctis: ["#0d8a86", "#6be0c0"],
  azureus: ["#1a7cc2", "#7fcdf8"],
  uva: ["#6450d6", "#b6a8ff"],
  bordo: ["#a63c66", "#f3a2bb"],
  lux: ["#2d9a98", "#f3e2b2"],
  hibernus: ["#58a9c8", "#e6f5f9"],
};
const HAUT = 0.22;
const MAX = 700;

const melange = (a, b, t) => a + (b - a) * t;
const ressort = (t) => (t <= 0 ? 0 : t > 1.4 ? 1 : 1 - Math.exp(-7 * t) * Math.cos(9 * t));
const alea = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// `adresse` rend l'URL d'une finesse : leger, moyen ou fin.
export const creerRendu = async (toile, adresse, finesse3d = "moyen") => {
  const moteur = new THREE.WebGLRenderer({
    canvas: toile,
    antialias: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: false,
  });
  moteur.shadowMap.enabled = true;
  moteur.shadowMap.type = THREE.PCFSoftShadowMap;
  moteur.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 220);
  const vue = { x: 17.5, z: 17.5, large: 24, vx: 17.5, vz: 17.5, vl: 24, secousse: 0 };
  // La palette vit dans le fichier 3D : une matière, une couleur, et une force si elle éclaire.
  let gltf = await new GLTFLoader().loadAsync(adresse(finesse3d));
  const FICHES = gltf.parser.json.materials,
    MATIERES = FICHES.map((m) => m.name),
    PALETTE = FICHES.map((m) => new THREE.Color().fromArray(m.pbrMetallicRoughness.baseColorFactor));
  const couleurDe = (nom) => PALETTE[MATIERES.indexOf(nom)];
  const uni = {
    pal: { value: PALETTE },
    force: { value: FICHES.map((m) => m.extras?.lueur ?? 0) },
    nuit: { value: 0 },
    temps: { value: 0 },
  };

  const habiller = (mat, sol) => {
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uni);
      s.vertexShader = s.vertexShader
        .replace(
          "#include <common>",
          `#include <common>\n${sol ? "" : `attribute float aMat; attribute float aAo; uniform float force[${MATIERES.length}];`} uniform vec3 pal[${MATIERES.length}]; varying vec3 vPate; varying vec3 vObj; varying float vLum;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>\nvObj = position; ${sol ? "vPate = vec3(1.); vLum = 0.;" : "vPate = pal[int(aMat + .5)] * mix(vec3(.50, .52, .80), vec3(1.), smoothstep(.0, .92, aAo)); vLum = force[int(aMat + .5)];"}`,
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>\nuniform float nuit; varying vec3 vPate; varying vec3 vObj; varying float vLum;`,
        )
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\ndiffuseColor.rgb *= vPate;",
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          { float bord = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.); totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1., .95, .85), vec3(.45, .6, 1.), nuit) * bord * mix(.16, .3, nuit) + diffuseColor.rgb * vLum * mix(.3, 1.15, nuit); }`,
        );
    };
    return mat;
  };
  const matiere = () =>
    new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.25 });
  const pate = habiller(matiere());
  // Le contour est la même pièce, gonflée et vue par l'intérieur : il sépare deux machines qui se touchent.
  const bordure = new THREE.MeshBasicMaterial({
    color: CONTOUR,
    side: THREE.BackSide,
    toneMapped: false,
  });
  bordure.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>\ntransformed += normal * ${EPAISSEUR};`,
    );
  };
  // Le contour, vu par l'intérieur, donne au verre son fond sombre. Le verre n'ajoute qu'un reflet et une teinte.
  const verre = new THREE.MeshPhysicalMaterial({
    color: couleurDe("verre"),
    roughness: 0.08,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  scene.environment = new THREE.PMREMGenerator(moteur).fromScene(
    new RoomEnvironment(),
    0.04,
  ).texture;
  scene.environmentIntensity = 0.25;
  const fantomeOk = habiller(
    new THREE.MeshStandardMaterial({
      roughness: 0.8,
      transparent: true,
      opacity: 0.72,
      emissive: "#1fae7a",
      emissiveIntensity: 0.35,
    }),
  );
  const fantomeNon = habiller(
    new THREE.MeshStandardMaterial({
      roughness: 0.8,
      transparent: true,
      opacity: 0.6,
      emissive: "#ff2d1f",
      emissiveIntensity: 0.75,
    }),
  );

  // ─ modèles ─
  let modeles = {},
    gestes = new Map();
  const fiche = (o) => gltf.parser.associations.get(o)?.nodes,
    estNoeud = (o) => fiche(o) !== undefined;
  const fondre = (noeud) => {
    const morceaux = noeud.isMesh
      ? [noeud]
      : noeud.children.filter((c) => c.isMesh && !estNoeud(c));
    const pos = [],
      nor = [],
      mat = [],
      ao = [],
      idx = [];
    for (const m of morceaux) {
      const g = m.geometry,
        n = pos.length / 3,
        c = g.attributes.color,
        k = MATIERES.indexOf(m.material.name);
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
      for (let i = 0; i < g.attributes.position.count; i++) {
        mat.push(k);
        ao.push(c.getX(i));
      }
      for (const i of g.index.array) idx.push(i + n);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("aMat", new THREE.Float32BufferAttribute(mat, 1));
    g.setAttribute("aAo", new THREE.Float32BufferAttribute(ao, 1));
    g.setIndex(idx);
    return g;
  };
  const nomDe = (o) => gltf.parser.json.nodes[fiche(o)].name;
  const lister = (racine) => {
    const debut = nomDe(racine).length + 1,
      parties = [],
      voir = (o, parent) => {
        const partie = {
          nom: nomDe(o).slice(debut),
          geo: fondre(o),
          verre: nomDe(o) === "projecteur-verre",
          pos: parent === null ? new THREE.Vector3() : o.position.clone(),
          parent,
        };
        if (partie.geo.index.count) parties.push(partie);
        const ici = partie.geo.index.count ? parties.length - 1 : parent;
        for (const c of o.children) if (estNoeud(c)) voir(c, ici);
      };
    voir(racine, null);
    return parties;
  };
  const lire = () => {
    modeles = Object.fromEntries(gltf.scene.children.map((o) => [nomDe(o), lister(o)]));
    gestes = lireGestes(gltf);
  };
  lire();

  const lots = new Map();
  const lot = (modele, i) => {
    const cle = `${modele}/${i}`;
    let l = lots.get(cle);
    if (!l) {
      const mesh = new THREE.InstancedMesh(
        modeles[modele][i].geo,
        modeles[modele][i].verre ? verre : pate,
        MAX,
      );
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color("#fff"));
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = mesh.receiveShadow = !modeles[modele][i].verre;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      l = { mesh, n: 0, modele, i };
      lots.set(cle, l);
      {
        l.bord = new THREE.InstancedMesh(mesh.geometry, bordure, 1);
        l.bord.instanceMatrix = mesh.instanceMatrix;
        l.bord.frustumCulled = false;
        scene.add(l.bord);
      }
    }
    return l;
  };
  const M = new THREE.Matrix4(),
    M2 = new THREE.Matrix4(),
    P = new THREE.Vector3(),
    Q = new THREE.Quaternion(),
    E = new THREE.Euler(),
    K = new THREE.Vector3(),
    BLANC = new THREE.Color("#fff"),
    ROUGE = new THREE.Color("#ff5a4a");
  const mats = Array.from({ length: 16 }, () => new THREE.Matrix4());
  // Le geste vient du fichier 3D. `bouger(nom)` ajoute ce qui suit l'état du moteur : la grue et le poids allumé.
  const dessiner = (modele, x, y, z, ry, sx, sy, bouger, teinte = BLANC, instant = null) => {
    const parties = modeles[modele],
      geste = instant === null ? null : gestes.get(modele);
    for (let i = 0; i < parties.length; i++) {
      const p = parties[i];
      if (p.nom === "fleches" && !api.fleches) continue;
      if (p.parent === null) {
        M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), K.set(sx, sy, sx));
        if (geste && p.nom) {
          M2.copy(M);
          poser(geste, p.nom, instant, P.set(0, 0, 0), Q.identity(), K.set(1, 1, 1));
          M.compose(P, Q, K).premultiply(M2);
        }
      } else {
        const b = bouger?.(p.nom);
        P.copy(p.pos);
        Q.identity();
        K.set(1, 1, 1);
        if (geste) poser(geste, p.nom, instant, P, Q, K);
        if (b?.ry) Q.setFromEuler(E.set(0, b.ry, 0));
        if (b?.pos) P.set(...b.pos);
        M.multiplyMatrices(
          mats[b?.dans ? parties.findIndex((q) => q.nom === b.dans) : p.parent],
          M2.compose(P, Q, K),
        );
      }
      mats[i].copy(M);
      const l = lot(modele, i);
      if (l.n < MAX) {
        l.mesh.setMatrixAt(l.n, M);
        l.mesh.setColorAt(l.n, teinte);
        l.n++;
      }
    }
  };
  const dureeDe = (modele) => gestes.get(modele)?.duree;
  const rythme = creerRythme(),
    rythmeDecor = creerRythme({ attente: [8, 20], max: 2 });
  let instants = new Map(),
    instantsDecor = new Map(),
    signes = [],
    force = null;

  // ─ lumières ─
  const soleil = new THREE.DirectionalLight("#fff", 3),
    ciel = new THREE.HemisphereLight("#fff", "#88f", 1.2);
  soleil.castShadow = true;
  soleil.shadow.mapSize.set(2048, 2048);
  soleil.shadow.bias = -0.0004;
  soleil.shadow.normalBias = 0.03;
  soleil.shadow.radius = 3;
  const lanternes = Array.from({ length: 5 }, () => new THREE.PointLight("#ffc266", 0, 11, 1.6));
  scene.add(soleil, soleil.target, ciel, ...lanternes);

  // ─ sol ─
  const matSol = habiller(new THREE.MeshStandardMaterial({ roughness: 0.85 }), true),
    matMer = habiller(new THREE.MeshStandardMaterial({ roughness: 0.7 }), true);
  const compiler = matSol.onBeforeCompile;
  const grille = { value: new THREE.Vector4() },
    vis = { value: 0 };
  matSol.onBeforeCompile = (s) => {
    compiler(s);
    Object.assign(s.uniforms, { grille, vis });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMonde;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvMonde = (modelMatrix * vec4(position, 1.)).xyz;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform vec4 grille; uniform float vis; varying vec3 vMonde;",
      )
      .replace(
        "diffuseColor.rgb *= vPate;",
        `if (vMonde.y > -.05) {
        vec2 p = vMonde.xz; bool dans = p.x > grille.x && p.y > grille.y && p.x < grille.z && p.y < grille.w;
        if (dans) { vec2 c = floor(p), q = abs(fract(p) - .5); float d = mod(c.x + c.y, 2.); diffuseColor.rgb *= 1. + (d - .5) * .05;
          float r = length(max(q - .3, 0.)) ; diffuseColor.rgb *= 1. - vis * .16 * smoothstep(.13, .17, r); }
        else diffuseColor.rgb *= .93; }`,
      );
  };
  const rives = [0, 1].map(() => {
    const m = new THREE.Mesh(
      new THREE.BufferGeometry(),
      habiller(new THREE.MeshStandardMaterial({ roughness: 0.9 }), true),
    );
    m.receiveShadow = true;
    scene.add(m);
    return m;
  });
  let ile = null,
    ileNee = 0,
    terrain = null;
  const mer = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), matMer);
  mer.rotation.x = -Math.PI / 2;
  mer.position.y = -1.5;
  mer.receiveShadow = true;
  scene.add(mer);
  const galet = (l, h, marge, bosse, epais = 1.1, haut = 0) => {
    const f = new THREE.Shape(),
      n = 96,
      pts = [],
      bis = Math.min(0.35, epais / 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a),
        e = 0.32,
        k = 1 + bosse * (Math.sin(a * 3 + 1) * 0.5 + Math.sin(a * 5 + 2) * 0.5);
      pts.push(
        new THREE.Vector2(
          Math.sign(c) * Math.abs(c) ** e * (l / 2 + marge) * k,
          Math.sign(s) * Math.abs(s) ** e * (h / 2 + marge) * k,
        ),
      );
    }
    f.setFromPoints(pts);
    const g = new THREE.ExtrudeGeometry(f, {
      depth: epais,
      bevelEnabled: true,
      bevelThickness: bis,
      bevelSize: bis,
      bevelSegments: 6,
      curveSegments: 4,
    });
    g.rotateX(-Math.PI / 2);
    g.translate(0, haut - epais - bis, 0);
    return g;
  };
  const placerSol = (t) => {
    const [x0, z0, x1, z1] = t.cadre,
      l = x1 - x0,
      h = z1 - z0;
    ile?.geometry.dispose();
    if (ile) scene.remove(ile);
    ile = new THREE.Mesh(galet(l, h, t.marge, t.marge > 1 ? 0.03 : 0.004), matSol);
    for (const [k, m] of rives.entries()) {
      m.geometry.dispose();
      m.geometry = galet(l, h, t.marge + 1.2 + k * 1.7, 0.03, 0.12, -1.24 - k * 0.12);
      m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    }
    ile.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    ile.receiveShadow = ile.castShadow = true;
    scene.add(ile);
    grille.value.set(x0, z0, x1, z1);
    ileNee = temps;
    decor = [];
    lampes = [];
    for (const l of lanternes) l.intensity = 0;
    if (t.marge < 2) return;
    for (let k = 0, n = Math.round(l * 2.6); k < n; k++) {
      const cote = k % 4,
        a = alea(k + 1),
        u = melange(-0.4, l + 0.4, alea(k * 3 + 2)),
        v = 0.7 + a * (t.marge - 1.6);
      const [x, z] = [
          [u, -v],
          [u, h + v],
          [-v, u],
          [l + v, u],
        ][cote],
        c = alea(k * 7 + 5);
      const sorte = c < 0.3 ? "arbre" : c < 0.52 ? "buisson" : c < 0.66 ? "rocher" : "fleur";
      if (decor.some((d) => Math.hypot(d.x - x0 - x, d.z - z0 - z) < 1.15)) continue;
      decor.push({
        sorte,
        x: x0 + x,
        z: z0 + z,
        r: alea(k + 40) * 6.28,
        s: 0.85 + a * 0.4,
        ph: a * 6,
      });
    }
    // Rien ne doit cacher une case : les arbres du bord avant deviennent des fleurs.
    for (const d of decor) if (d.sorte === "arbre" && (d.x > x1 || d.z > z1)) d.sorte = "fleur";
    lampes = [
      [x0 - 1.1, z0 - 1.1],
      [x1 + 1.2, z0 - 1],
      [x0 - 1, z1 + 1.2],
      [x1 + 1, z1 + 1],
    ];
    for (const [x, z] of lampes) {
      decor = decor.filter((d) => Math.hypot(d.x - x, d.z - z) > 1.3);
      decor.push({ sorte: "lampadaire", x, z, r: 0.8, s: 1.15, ph: 0 });
    }
    decor = decor.filter((d) => Math.hypot(d.x - x0 + 1.4, d.z - (z0 + z1) / 2) > 1.6);
    decor.push({ sorte: "velo", x: x0 - 1.4, z: (z0 + z1) / 2, r: 2.2, s: 1.5, ph: 0 });
  };
  let decor = [],
    lampes = [],
    temps = 0,
    nuit = 0,
    nuitVoulue = 0,
    mouvement = 1,
    fantomes = [],
    halo = null;

  // ─ miettes ─
  const miettes = [],
    boule = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 2),
      new THREE.MeshStandardMaterial({ roughness: 0.7 }),
      500,
    );
  boule.castShadow = true;
  boule.frustumCulled = false;
  boule.setColorAt(0, BLANC);
  scene.add(boule);
  const eclater = (x, y, z, couleur, n = 10, force = 1) => {
    if (mouvement === 0) return;
    for (let k = 0; k < n * 0.45 * mouvement && miettes.length < 500; k++) {
      const a = Math.random() * 6.283,
        v = (0.6 + Math.random() * 1.6) * force;
      miettes.push({
        x,
        y,
        z,
        vx: Math.cos(a) * v,
        vz: Math.sin(a) * v,
        vy: (1.8 + Math.random() * 2.6) * force,
        t: 0,
        d: 0.5 + Math.random() * 0.5,
        s: 0.05 + Math.random() * 0.08,
        c: couleurDe(couleur) ?? new THREE.Color(couleur),
      });
    }
  };

  const vies = new WeakMap();
  const vie = (o) => {
    let v = vies.get(o);
    if (!v) vies.set(o, (v = { nee: temps, coup: -9 }));
    return v;
  };
  const secouer = (c) => {
    vie(c).coup = temps;
  };

  const PIERRE = new THREE.Color("#b4c0f4");
  // Deux machines identiques qui se touchent alternent leur teinte.
  const jumelle = (b, c) =>
    SENS.some(([dx, dy]) => chercher(b, c.x + dx * c.n, c.y + dy * c.n)?.sorte === c.sorte) &&
    ((Math.floor(c.x / c.n) + Math.floor(c.y / c.n)) & 1) === 1;
  const COULEUR = {
    puits: "bleu",
    decoupeur: "menthe",
    boussole: "ambre",
    projecteur: "violet",
    cerveau: "corail",
    agent: "bleu",
    maquette: "menthe",
    oeil: "violet",
    grue: "ambre",
  };
  const DUREE = {
    decoupeur: 1,
    boussole: 1,
    projecteur: 3,
    cerveau: 2,
    agent: 4,
    maquette: 8,
    puits: 2,
  };
  const forme = (b, c) => {
    if (c.sorte !== "tapis") return c.sorte;
    const entre = (r) => {
      const [dx, dy] = SENS[r],
        v = chercher(b, c.x - dx, c.y - dy);
      if (!v) return false;
      if (["separateur", "trieur", "copieur"].includes(v.sorte)) return r !== (v.r + 2) % 4;
      if (v.sorte === "pont") return true;
      return v.r === r && !["cible", "coeur"].includes(v.sorte);
    };
    if (entre(c.r)) return "tapis";
    const g = entre((c.r + 3) % 4),
      d = entre((c.r + 1) % 4);
    return g === d ? "tapis" : g ? "virage-g" : "virage-d";
  };
  const chemin = (c, de, r, p) => {
    const [ax, az] = SENS[de],
      [bx, bz] = SENS[r],
      x = c.x + 0.5,
      z = c.y + 0.5,
      q = Math.min(1, Math.max(0, p));
    const u = 1 - q;
    return [x - ax * 0.5 * u * u + bx * 0.5 * q * q, z - az * 0.5 * u * u + bz * 0.5 * q * q];
  };
  const objet = (o, x, y, z, ry, i) => {
    const v = vie(o),
      a = mouvement ? 1 : 1,
      s = o.t === "bit" ? 1.15 : 1.05;
    const tremble = !o.v && o.t !== "bit" && mouvement ? 0 : 0;
    dessiner(
      o.t === "bit" ? (o.v ? "vrai" : "faux") : o.t,
      x + tremble * 0.3,
      y,
      z,
      ry + (o.t === "vecteur" ? 0 : i * 0.7),
      s * a,
      s,
      null,
      !o.v && o.t !== "bit" ? ROUGE : BLANC,
    );
    if (!o.v && o.t !== "bit")
      dessiner("faux", x, y + 0.5 + Math.sin(temps * 5 + i) * 0.04, z, 0.785, 0.62, 0.62);
  };

  // Le cube du Modèle a 27 cellules : 19 se voient sur les trois faces tournées vers la caméra.
  const PAS = 0.58,
    UN = [-1, 0, 1],
    VISIBLES = UN.flatMap((i) => UN.flatMap((j) => UN.map((k) => [i, j, k]))).filter(
      (v) => Math.max(...v) === 1,
    );
  const PRODUCTRICES = new Set(Object.keys(DUREE));
  const machine = (b, c, f) => {
    const v = vie(c),
      a = mouvement ? ressort((temps - v.nee) * 1.5) : 1,
      t = temps - v.coup,
      e = mouvement && t < 0.7 ? Math.exp(-9 * t) * Math.sin(t * 20) * 0.05 : 0;
    const sx = a * (1 - e * 0.6),
      sy = (2 - a) * a * (1 + e),
      x = c.x + c.n / 2,
      z = c.y + c.n / 2;
    dessiner(
      f,
      x,
      0,
      z,
      (c.r * Math.PI) / 2,
      sx,
      sy,
      (nom) => {
        if (nom === "fleche") {
          const q = c.phase ?? 0,
            w = q < 0.5 ? q * 2 : (1 - q) * 2,
            s = w * w * (3 - 2 * w);
          return {
            ry:
              Math.PI * (1 - s) +
              s * Math.atan2(c.r % 2 ? 0.5 : -0.5, 5.5) * (c.r === 1 || c.r === 0 ? -1 : 1),
          };
        }
        if (nom === "poids") {
          // Le poids allumé change de cellule à chaque bouchée, et suit l'étage qui le porte.
          const [i, j, k] = VISIBLES[Math.floor(alea(c.recus ?? 0) * VISIBLES.length)];
          return { dans: `etage-${j + 2}`, pos: [i * PAS, 0, k * PAS] };
        }
        return null;
      },
      PRODUCTRICES.has(c.sorte) && jumelle(b, c) ? PIERRE : BLANC,
      instants.get(c.id) ?? null,
    );
    if (c.sorte === "grue" && c.charge.length) {
      const q = c.phase * 2,
        s = Math.min(1, q) ** 2 * (3 - 2 * Math.min(1, q)),
        [gx, gz] = cibleGrue(c),
        ang = (c.r * Math.PI) / 2 + Math.PI * (1 - s),
        cx = x + Math.sin(ang) * 5.5,
        cz = z + Math.cos(ang) * 5.5;
      objet(c.charge[0], melange(cx, gx + 0.5, s), 0.9, melange(cz, gz + 0.5, s), ang, c.id);
    }
  };

  const orienter = () => {
    const h = moteur.domElement.clientHeight || 1,
      r = (moteur.domElement.clientWidth || 1) / h,
      l = vue.large;
    camera.left = (-l * Math.min(r, 1.9)) / 2;
    camera.right = -camera.left;
    camera.top = camera.right / r;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    const s = vue.secousse * mouvement,
      ox = Math.sin(temps * 71) * s,
      oz = Math.cos(temps * 83) * s;
    camera.position.set(vue.x + 60 + ox, 62, vue.z + 60 + oz);
    camera.lookAt(vue.x + ox, 0, vue.z + oz);
    const d = Math.min(26, l * 0.72);
    soleil.position.set(vue.x - 14, 34, vue.z + 16);
    soleil.target.position.set(vue.x, 0, vue.z);
    const o = soleil.shadow.camera;
    if (o.right !== d) {
      o.left = o.bottom = -d;
      o.right = o.top = d;
      o.near = 1;
      o.far = 90;
      o.updateProjectionMatrix();
    }
  };

  const composer = new EffectComposer(
    moteur,
    new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }),
  );
  const lueur = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.14, 0.35, 0.92);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(lueur);
  composer.addPass(new OutputPass());

  const teinter = (theme) => {
    const [m, i] = TERRES[theme] ?? TERRES.dark;
    matMer.color.set(m);
    matSol.color.set(i);
    rives.forEach((r, k) => r.material.color.set(i).lerp(new THREE.Color(m), 0.5 + k * 0.28));
    scene.background = new THREE.Color(m);
    ciel.groundColor.set(i);
    sols = [matMer, matSol, ...rives.map((r) => r.material)].map((x) => [x.color, x.color.clone()]);
  };
  let sols = [];
  const eclairer = () => {
    const n = nuit;
    uni.nuit.value = n;
    for (const [c, jour] of sols) c.copy(jour).multiplyScalar(melange(1, 0.5, n));
    if (sols.length) scene.background.copy(sols[0][0]);
    soleil.color.set("#ffe9c4").lerp(new THREE.Color("#86a4ff"), n);
    soleil.intensity = melange(2.9, 1.5, n);
    ciel.color.set("#ffffff").lerp(new THREE.Color("#8f9cff"), n);
    ciel.intensity = melange(1.15, 1.25, n);
    moteur.toneMappingExposure = melange(0.98, 1.05, n);
    lampes.forEach(([x, z], k) => {
      lanternes[k].position.set(x + 0.3, 2.2, z + 0.3);
      lanternes[k].intensity = n * 9;
    });
    if (terrain && lampes.length) {
      lanternes[4].position.set(
        (terrain.cadre[0] + terrain.cadre[2]) / 2 + 2,
        3.4,
        (terrain.cadre[1] + terrain.cadre[3]) / 2 + 2,
      );
      lanternes[4].intensity = n * 5;
    }
  };

  const mesurer = () => {
    const l = toile.clientWidth,
      h = toile.clientHeight,
      d = Math.min(devicePixelRatio, api.finesse);
    if (toile.width !== Math.floor(l * d) || toile.height !== Math.floor(h * d)) {
      moteur.setPixelRatio(d);
      moteur.setSize(l, h, false);
      composer.setPixelRatio(d);
      composer.setSize(l, h);
    }
  };

  const image = (b, dt) => {
    temps += dt;
    uni.temps.value = temps;
    const lisse = 1 - Math.exp(-dt * 9);
    vue.x += (vue.vx - vue.x) * lisse;
    vue.z += (vue.vz - vue.z) * lisse;
    vue.large += (vue.vl - vue.large) * lisse;
    vue.secousse *= Math.exp(-dt * 8);
    if (nuit !== nuitVoulue) {
      nuit += (nuitVoulue - nuit) * (mouvement ? 1 - Math.exp(-dt * 3) : 1);
      if (Math.abs(nuit - nuitVoulue) < 0.004) nuit = nuitVoulue;
    }
    eclairer();
    mesurer();
    orienter();
    for (const l of lots.values()) l.n = 0;
    if (ile) {
      const k = mouvement ? ressort((temps - ileNee) * 0.9 + 0.1) : 1;
      ile.scale.set(melange(0.86, 1, k), melange(1.5, 1, k), melange(0.86, 1, k));
    }

    // Une machine arrêtée reste immobile : le mouvement dit qui travaille.
    const animees = mouvement
      ? [...b.choses.values()]
          .filter((c) => dureeDe(c.sorte))
          .map((c) => ({
            id: c.id,
            x: c.x,
            y: c.y,
            n: c.n,
            duree: dureeDe(c.sorte),
            repos: PRODUCTRICES.has(c.sorte) && c.etat !== "travaille",
          }))
      : [];
    instants = force ? new Map([force]) : rythme(animees, temps);
    instantsDecor = rythmeDecor(
      mouvement
        ? decor.flatMap((d, id) =>
            dureeDe(d.sorte) ? [{ id, x: d.x, y: d.z, n: 1, duree: dureeDe(d.sorte) }] : [],
          )
        : [],
      temps,
    );
    for (const c of b.choses.values()) {
      machine(b, c, forme(b, c));
      const ry = (c.r * Math.PI) / 2;
      if (
        c.objet &&
        ["tapis", "separateur", "trieur", "copieur", "non", "memoire", "nand", "source"].includes(
          c.sorte,
        )
      ) {
        const [x, z] = chemin(
          c,
          c.sorte === "tapis" || c.sorte === "separateur" || c.sorte === "trieur" ? c.de : c.r,
          c.r,
          c.p,
        );
        objet(
          c.objet,
          x,
          HAUT,
          z,
          c.sorte === "tapis"
            ? (melange(c.de, c.de + (((c.r - c.de + 6) % 4) - 2), Math.min(1, c.p)) * Math.PI) / 2
            : ry,
          c.objet.v ? 0 : 1,
        );
      }
      if (c.voies)
        for (const v of c.voies)
          if (v) {
            const [x, z] = chemin(c, v.r, v.r, v.p);
            objet(v.o, x, HAUT, z, (v.r * Math.PI) / 2, 0);
          }
    }
    for (const [id, d] of decor.entries())
      dessiner(d.sorte, d.x, 0, d.z, d.r, d.s, d.s, null, BLANC, instantsDecor.get(id) ?? null);
    for (const { modele, x, z, ry, s } of signes)
      dessiner(modele, x, 0, z, ry, s, s, null, BLANC, mouvement ? temps % dureeDe(modele) : 0);
    if (terrain?.marge > 2) {
      const [x0, z0, x1, z1] = terrain.cadre,
        cote = x1 - x0;
      for (let k = 0; k < 2; k++)
        dessiner(
          "nuage",
          x0 - 8 + ((temps * 0.12 * (mouvement ? 1 : 0) + k * 17) % (cote + 16)),
          0.4 - 1.5,
          k % 2 ? z1 + 5.5 + k : z0 - 5 - k,
          k,
          2.3,
          2,
        );
    }
    for (const f of fantomes) dessiner(f.modele, f.x, f.y ?? 0, f.z, f.ry, f.s ?? 1, f.s ?? 1);

    for (let k = miettes.length - 1; k >= 0; k--) {
      const m = miettes[k];
      m.t += dt;
      if (m.t > m.d) {
        miettes.splice(k, 1);
        continue;
      }
      m.vy -= 9.5 * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.z += m.vz * dt;
      if (m.y < 0.06) {
        m.y = 0.06;
        m.vy *= -0.35;
        m.vx *= 0.6;
        m.vz *= 0.6;
      }
    }
    boule.count = miettes.length;
    miettes.forEach((m, k) => {
      const s = m.s * (1 - (m.t / m.d) ** 3);
      M.makeScale(s, s * (m.y < 0.08 ? 0.6 : 1), s);
      M.setPosition(m.x, m.y, m.z);
      boule.setMatrixAt(k, M);
      boule.setColorAt(k, m.c);
    });
    boule.instanceMatrix.needsUpdate = true;
    if (boule.instanceColor) boule.instanceColor.needsUpdate = true;
    for (const l of lots.values()) {
      l.mesh.count = l.n;
      l.mesh.visible = l.n > 0;
      l.bord.count = l.n;
      l.bord.visible = l.n > 0;
      if (l.n) {
        l.mesh.instanceMatrix.needsUpdate = true;
        l.mesh.instanceColor.needsUpdate = true;
      }
    }
    if (nuit > 0.02 && api.lueur) {
      lueur.strength = 0.55 * nuit;
      composer.render(dt);
    } else moteur.render(scene, camera);
  };

  // ─ ports ─ : quatre modèles posés sur le bord de la machine, face vers l'extérieur.
  const montrerPorts = (liste) => {
    signes = liste.map((q) => {
      const s = q.entree ? 0.5 : -0.5,
        [dx, dz] = SENS[q.r];
      return {
        modele: q.ferme ? "port-ferme" : q.entree ? "port-entree" : q.rejet ? "port-rejet" : "port-sortie",
        x: q.x + 0.5 + dx * s,
        z: q.y + 0.5 + dz * s,
        ry: ((q.entree ? q.r + 2 : q.r) * Math.PI) / 2,
        s: q.petit ? 0.75 : 1,
      };
    });
  };

  // ─ fantôme de pose ─
  let calque = new THREE.Group();
  scene.add(calque);
  const montrerPose = (liste) => {
    calque.clear();
    for (const { modele, x, y, r, n, ok } of liste) {
      const g = new THREE.Group(),
        refs = [];
      modeles[modele].forEach((p, i) => {
        const m = new THREE.Mesh(p.geo, ok ? fantomeOk : fantomeNon);
        m.position.copy(p.pos);
        m.visible = !p.verre;
        refs[i] = m;
        (p.parent === null ? g : refs[p.parent]).add(m);
      });
      g.position.set(x + n / 2, 0.04, y + n / 2);
      g.rotation.y = (r * Math.PI) / 2;
      calque.add(g);
    }
    calque.position.y = 0;
  };

  const rayon = new THREE.Raycaster(),
    plan = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
    V = new THREE.Vector3();
  const caseSous = (px, py) => {
    const r = toile.getBoundingClientRect();
    rayon.setFromCamera(
      new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, 1 - ((py - r.top) / r.height) * 2),
      camera,
    );
    return rayon.ray.intersectPlane(plan, V) ? [V.x, V.z] : null;
  };
  const ecran = (x, y, z) => {
    const r = toile.getBoundingClientRect();
    V.set(x, y, z).project(camera);
    return [r.left + ((V.x + 1) / 2) * r.width, r.top + ((1 - V.y) / 2) * r.height];
  };

  // Portraits des pièces pour les boutons de l'interface : le même modèle que sur l'île.
  const portraits = (noms, cote = 160) => {
    const cible = new THREE.WebGLRenderTarget(cote, cote, {
        samples: 4,
        colorSpace: THREE.SRGBColorSpace,
      }),
      s = new THREE.Scene(),
      cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60),
      sorties = {};
    const l1 = new THREE.DirectionalLight("#fff4e2", 3.4),
      l2 = new THREE.HemisphereLight("#fff", "#9db8ff", 1.9);
    l1.position.set(-3, 8, 6);
    s.add(l1, l2);
    const avant = uni.nuit.value;
    uni.nuit.value = 0;
    const ton = moteur.toneMapping;
    const lu = new Uint8Array(cote * cote * 4),
      c2 = document.createElement("canvas");
    c2.width = c2.height = cote;
    const g2 = c2.getContext("2d");
    for (const nom of noms) {
      const g = new THREE.Group(),
        refs = [];
      modeles[nom].forEach((p, i) => {
        const m = new THREE.Mesh(p.geo, p.verre ? verre : pateIcone);
        m.add(new THREE.Mesh(p.geo, bordure));
        m.position.copy(p.pos);
        if (p.nom === "fleche") m.rotation.y = -0.4;
        if (nom === "vecteur") g.rotation.y = 1.9;
        refs[i] = m;
        (p.parent === null ? g : refs[p.parent]).add(m);
      });
      s.add(g);
      const boite = new THREE.Box3().setFromObject(g),
        c = boite.getCenter(new THREE.Vector3()),
        t = boite.getSize(new THREE.Vector3()),
        k = Math.max(t.x * 0.72 + t.z * 0.72, t.y * 0.82 + (t.x + t.z) * 0.41) * 0.53;
      cam.left = cam.bottom = -k;
      cam.right = cam.top = k;
      cam.updateProjectionMatrix();
      cam.position.set(c.x + 20, c.y + 17, c.z + 20);
      cam.lookAt(c);
      moteur.setRenderTarget(cible);
      moteur.setClearColor(0, 0);
      moteur.clear();
      moteur.render(s, cam);
      moteur.readRenderTargetPixels(cible, 0, 0, cote, cote, lu);
      const img = g2.createImageData(cote, cote);
      for (let y = 0; y < cote; y++)
        for (let x = 0; x < cote; x++) {
          const a = ((cote - 1 - y) * cote + x) * 4,
            d = (y * cote + x) * 4;
          for (let q = 0; q < 3; q++)
            img.data[d + q] = 255 * Math.min(1, (lu[a + q] / 255) * 1.08) ** (1 / 2.2);
          img.data[d + 3] = lu[a + 3];
        }
      g2.putImageData(img, 0, 0);
      sorties[nom] = c2.toDataURL();
      s.remove(g);
    }
    moteur.setRenderTarget(null);
    moteur.toneMapping = ton;
    uni.nuit.value = avant;
    cible.dispose();
    return sorties;
  };
  const pateIcone = habiller(matiere());

  // Même squelette dans les trois fichiers : changer de finesse remplace les géométries, rien d'autre.
  const changerFinesse = async (nom) => {
    gltf = await new GLTFLoader().loadAsync(adresse(nom));
    lire();
    for (const l of lots.values()) {
      l.mesh.geometry.dispose();
      l.mesh.geometry = l.bord.geometry = modeles[l.modele][l.i].geo;
    }
  };

  const api = {
    fleches: false,
    vue,
    finesse: 1.75,
    lueur: true,
    get modeles() {
      return modeles;
    },
    changerFinesse,
    dureeGeste: dureeDe,
    // Pour les essais : tient une pièce à un instant précis de son geste.
    forcer: (id, instant) => {
      force = id === null ? null : [id, instant];
    },
    info: moteur.info,
    moteur,
    image,
    teinter,
    portraits,
    caseSous,
    ecran,
    eclater,
    secouer,
    montrerPose,
    montrerPorts,
    couleurDe: (s) => COULEUR[s] ?? "creme",
    dureeDe: DUREE,
    terrain: (t) => {
      terrain = t;
      placerSol(t);
    },
    nuit: (n, sec) => {
      nuitVoulue = n ? 1 : 0;
      if (sec) nuit = nuitVoulue;
    },
    grille: (v) => {
      vis.value = v;
    },
    mouvement: (m) => {
      mouvement = m;
    },
    fantomes: (f) => {
      fantomes = f;
    },
    taille: (s) => MACHINES[s].n,
  };
  teinter("dark");
  return api;
};
