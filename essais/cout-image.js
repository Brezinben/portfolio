(async () => {
  const j = window.jeu,
    gl = j.rendu.moteur.getContext(),
    px = new Uint8Array(4),
    med = (l) => l.sort((a, b) => a - b)[l.length >> 1].toFixed(1);
  j.pause(true);
  const r = {};
  for (const nuit of [false, true]) {
    j.reglages.nuit = nuit;
    j.appliquer();
    j.image(3);
    const cpu = [],
      tout = [];
    for (let k = 0; k < 24; k++) {
      const a = performance.now();
      j.rendu.image(j.ile, 0.016);
      const b = performance.now();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      cpu.push(b - a);
      tout.push(performance.now() - a);
      if (k % 6 === 5) await new Promise((f) => setTimeout(f, 0));
    }
    const info = j.rendu.moteur.info.render;
    r[nuit ? "nuit" : "jour"] = {
      js: med(cpu),
      total: med(tout),
      appels: info.calls,
      triangles: info.triangles,
    };
  }
  j.reglages.nuit = false;
  j.appliquer();
  j.pause(false);
  return JSON.stringify({ ...r, vue: [gl.drawingBufferWidth, gl.drawingBufferHeight] });
})();
