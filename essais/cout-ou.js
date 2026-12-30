(async () => {
  const j = window.jeu,
    m = j.rendu.moteur,
    gl = m.getContext(),
    px = new Uint8Array(4),
    med = (l) => +l.sort((a, b) => a - b)[l.length >> 1].toFixed(1);
  j.pause(true);
  const mesure = async () => {
    const c = [],
      t = [];
    for (let k = 0; k < 24; k++) {
      const a = performance.now();
      j.rendu.image(j.ile, 0.016);
      c.push(performance.now() - a);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      t.push(performance.now() - a);
      if (k % 8 === 7) await new Promise((f) => setTimeout(f, 0));
    }
    return { js: med(c), total: med(t) };
  };
  const r = {};
  r.normal = await mesure();
  m.shadowMap.autoUpdate = false;
  r.sansOmbres = await mesure();
  m.shadowMap.autoUpdate = true;
  const rendre = m.render;
  m.render = () => {};
  r.sansDessin = await mesure();
  m.render = rendre;
  const f = j.rendu.finesse;
  j.rendu.finesse = 0.5;
  await mesure();
  r.demiPixels = await mesure();
  j.rendu.finesse = f;
  j.pause(false);
  return JSON.stringify({ ...r, finesse: f, dpr: devicePixelRatio });
})();
