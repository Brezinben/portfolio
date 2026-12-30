const THEMES = {
  dark: {
    bg: "#1c1d2b",
    panel: "#242538",
    fg: "#fff6f6",
    fg2: "#9b9db8",
    acc: "#f5b83b",
    ok: "#7fd1b9",
    warn: "#e2914c",
  },
  light: {
    bg: "#f3ecec",
    panel: "#fff6f6",
    fg: "#242538",
    fg2: "#5a5a70",
    acc: "#e6a000",
    ok: "#1f7a63",
    warn: "#a05a12",
    clair: true,
  },
  noctis: {
    bg: "#04252a",
    panel: "#052c33",
    fg: "#d3e5e8",
    fg2: "#7ea0a6",
    acc: "#49e9a6",
    ok: "#49d6e9",
    warn: "#e4b781",
  },
  azureus: {
    bg: "#061f2c",
    panel: "#07273b",
    fg: "#cfdce4",
    fg2: "#7d9bb0",
    acc: "#49ace9",
    ok: "#5fc9a0",
    warn: "#e4b781",
  },
  uva: {
    bg: "#191634",
    panel: "#211d40",
    fg: "#ded9f2",
    fg2: "#9490bd",
    acc: "#a29bfe",
    ok: "#6fd3b0",
    warn: "#e4a06a",
  },
  bordo: {
    bg: "#23151d",
    panel: "#2d1b26",
    fg: "#ecd9e2",
    fg2: "#a8869a",
    acc: "#e0728c",
    ok: "#79c9a4",
    warn: "#e0a35c",
  },
  lux: {
    bg: "#f2ecdd",
    panel: "#fdf6e7",
    fg: "#004d57",
    fg2: "#4a5952",
    acc: "#0c6d7a",
    ok: "#1f7a63",
    warn: "#9a6218",
    clair: true,
  },
  hibernus: {
    bg: "#eaf1f3",
    panel: "#f7fbfc",
    fg: "#004d57",
    fg2: "#475e66",
    acc: "#00707f",
    ok: "#1f7a63",
    warn: "#9a6218",
    clair: true,
  },
};
const MONO =
  'ui-monospace, "JetBrains Mono", "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const paint = (name) => {
  const root = document.querySelector(".scene");
  for (const [key, value] of Object.entries(THEMES[name]))
    if (key !== "clair") root.style.setProperty(`--${key}`, value);
  root.style.colorScheme = THEMES[name].clair ? "light" : "dark";
};

// Chaque glyphe devient huit densités (2 colonnes × 4 rangées). Une cellule prend le glyphe dont la forme est la plus
// proche : une diagonale donne « / », un bord bas donne « _ ». La luminosité seule donnerait des contours flous.
const SHAPES = " .'`,:;-_~=+*^\"!|/\\()<>[]{}?irclvtzxsaeno7JLTYUVXCZOQ0#%&@$MWB8N";
const TOKENS = "0123456789abcdef+=<>{}[]";
const GLYPHS = [...SHAPES, ...TOKENS];
const glyphs = () => {
  const w = 24,
    h = 48,
    atlas = document.createElement("canvas");
  atlas.width = w * GLYPHS.length;
  atlas.height = h;
  const g = atlas.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#000";
  g.fillRect(0, 0, atlas.width, h);
  g.fillStyle = "#fff";
  g.font = `600 ${w / 0.602}px ${MONO}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  GLYPHS.forEach((c, i) => g.fillText(c, (i + 0.5) * w, h * 0.53));
  const pixels = g.getImageData(0, 0, atlas.width, h).data,
    raw = [];
  for (let i = 0; i < SHAPES.length; i++)
    for (let row = 3; row >= 0; row--)
      for (let col = 0; col < 2; col++) {
        let sum = 0;
        for (let y = 0; y < 12; y++)
          for (let x = 0; x < 12; x++)
            sum += pixels[((row * 12 + y) * atlas.width + i * w + col * 12 + x) * 4];
        raw.push(sum / (144 * 255));
      }
  const top = Array.from({ length: 8 }, (_, k) => Math.max(...raw.filter((_, i) => i % 8 === k)));
  const vec = raw.map((v, i) => v / top[i % 8]);
  const half = (from) =>
    Float32Array.from(
      { length: SHAPES.length * 4 },
      (_, i) => vec[Math.floor(i / 4) * 8 + from + (i % 4)],
    );
  return { atlas, a: half(0), b: half(4) };
};
const CELL_GLSL = `
uniform sampler2D src; uniform vec2 grid; uniform vec4 ga[${SHAPES.length}]; uniform vec4 gb[${SHAPES.length}];
uniform float time, gain, contrast, lod; out vec4 o;
float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 c = floor(gl_FragCoord.xy); float v[8]; vec3 col = vec3(0.); float mx = 0., tw = 0., rain = 0.;
  for (int i = 0; i < 8; i++) {
    vec4 s = textureLod(src, (c + vec2((float(i % 2) + .5) / 2., (float(i / 2) + .5) / 4.)) / grid, lod);
    float l = clamp(dot(s.rgb, vec3(.3, .55, .15)) * gain - .06, 0., 1.); v[i] = l; mx = max(mx, l); col += s.rgb * (l + .02); tw += l + .02; rain += s.a;
  }
  col /= tw; vec4 A, B;
  for (int i = 0; i < 8; i++) { float q = mx > .001 ? pow(v[i] / mx, contrast) * mx : 0.; if (i < 4) A[i] = q; else B[i - 4] = q; }
  float best = 9., id = 0.;
  for (int g = 0; g < ${SHAPES.length}; g++) { vec4 x = A - ga[g], y = B - gb[g]; float d = dot(x, x) + dot(y, y); if (d < best) { best = d; id = float(g); } }
  if (rain < 4. && mx > .16) id = ${SHAPES.length}. + floor(hs(c + floor(time * 9. + hs(c) * 9.)) * ${TOKENS.length}.);
  float peak = max(max(col.r, col.g), max(col.b, .001));
  o = vec4(col / peak * clamp(pow(peak * gain, .55), 0., 1.), id / 255.);
}`;
