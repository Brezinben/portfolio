// Relève chaque bouton de chaque écran : nom accessible, taille, police, couleurs, contraste.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const { chromium } = createRequire(`${process.cwd()}/package.json`)("@playwright/test");
const scenes = process.argv.slice(2);
const b = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const tout = await Promise.all(
  scenes.map(async (scene) => {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } }),
      erreurs = [];
    p.setDefaultTimeout(50000);
    p.on("pageerror", (e) => erreurs.push(e.message.slice(0, 200)));
    await p.goto(
      `${process.env.CROQUIS ?? "http://127.0.0.1:4491"}/jeu/index.html?fixe&scene=${scene}`,
    );
    await p.waitForFunction(() => window.jeuPret || window.jeuErreur, null, { timeout: 50000 });
    await p.evaluate(() => {
      const j = window.jeu;
      j.rendu.moteur.render = () => {};
      j.pause(true);
    });
    await p.waitForTimeout(1100);
    await p.evaluate(() =>
      document.getAnimations().forEach((a) => {
        try {
          a.finish();
        } catch {}
      }),
    );
    const lus = await p.evaluate(() => {
      const toile = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const rgba = (c) => {
        toile.clearRect(0, 0, 1, 1);
        toile.fillStyle = c;
        toile.fillRect(0, 0, 1, 1);
        const d = toile.getImageData(0, 0, 1, 1).data;
        return [d[0], d[1], d[2], d[3] / 255];
      };
      const sur = (a, f) => [0, 1, 2].map((i) => a[i] * a[3] + f[i] * (1 - a[3]));
      const lum = (c) => {
        const [r, g, b] = c.map((v) => {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const fond = (n) => {
        const pile = [];
        for (let e = n; e; e = e.parentElement)
          for (const pseudo of ["::before", null]) {
            const s = getComputedStyle(e, pseudo);
            if (!pseudo || s.content !== "none") pile.push(rgba(s.backgroundColor));
          }
        let c = [30, 60, 180];
        for (const f of pile.reverse()) c = sur(f, c);
        return c;
      };
      const opacite = (n) => {
        let o = 1;
        for (let e = n; e; e = e.parentElement) o *= +getComputedStyle(e).opacity;
        return o;
      };
      return [...document.querySelectorAll("button, a[href], select, input, [role=button]")]
        .filter((n) => n.checkVisibility())
        .map((n) => {
          const r = n.getBoundingClientRect(),
            s = getComputedStyle(n),
            textes = [n, ...n.querySelectorAll("*")].filter((e) =>
              [...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim()),
            );
          const pire = textes
            .map((e) => {
              const f = fond(e),
                o = opacite(e),
                t = rgba(getComputedStyle(e).color);
              t[3] *= o;
              const x = lum(sur(t, f)),
                y = lum(f);
              return {
                t: e.textContent.trim().slice(0, 22),
                px: +parseFloat(getComputedStyle(e).fontSize).toFixed(1),
                c: +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(1),
              };
            })
            .sort((a, b) => a.c - b.c)[0];
          return {
            nom: (n.getAttribute("aria-label") || n.innerText || n.title || "")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 40),
            zone: n.closest("[id]")?.id,
            classe: n.className,
            tag: n.tagName.toLowerCase(),
            l: Math.round(r.width),
            h: Math.round(r.height),
            rayon: s.borderRadius,
            police: s.fontSize,
            graisse: s.fontWeight,
            curseur: s.cursor,
            off: n.disabled || n.getAttribute("aria-disabled"),
            presse: n.getAttribute("aria-pressed"),
            pire,
            hors: r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight,
          };
        });
    });
    await p.close();
    return { scene, erreurs, lus };
  }),
);
await b.close();
writeFileSync("/tmp/audit-boutons.json", JSON.stringify(tout));
for (const { scene, erreurs, lus } of tout) {
  console.log(`\n== ${scene} (${lus.length}) ${erreurs.join(" | ")}`);
  for (const n of lus)
    console.log(
      [
        n.zone,
        n.tag,
        n.classe,
        `« ${n.nom} »`,
        `${n.l}×${n.h}`,
        `r${n.rayon}`,
        `${n.police}/${n.graisse}`,
        n.curseur,
        n.off ? "OFF" : "",
        n.pire ? `contraste ${n.pire.c} (${n.pire.px}px « ${n.pire.t} »)` : "",
        n.hors ? "HORS ÉCRAN" : "",
      ].join(" · "),
    );
}
