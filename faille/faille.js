const LOOP = 5,
  BREAK = 2.1,
  SPAN = 40;
const EGGS = [
  ["1958", "le perceptron, une machine qui apprend"],
  ["1997", "un roi couché par un ordinateur"],
  ["2012", "une machine reconnaît un chat, toute seule"],
  ["2022", "six doigts, comme d'habitude"],
  ["2026", "le slime, déjà sur place"],
];
const SCENE = `
uniform vec2 res; uniform float t, mode, arrive, zoom; uniform vec3 cA, cB, cBg, cF; out vec4 o;
#define TAU 6.2831853
const float PER = ${SPAN}.;
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 path(float z){ float k = TAU / PER; return vec2(sin(z * k) * 1.25 + sin(z * k * 2.) * .35, cos(z * k) * .9); }
float ride(float u){ return (u - .82 / TAU * sin(TAU * (u - .42))) * 8.; }
float cone(vec3 p, float r1, float r2, float h){ float b = (r1 - r2) / h, a = sqrt(1. - b * b); vec2 q = vec2(length(p.xz), p.y); float k = dot(q, vec2(-b, a)); if (k < 0.) return length(q) - r1; if (k > a * h) return length(q - vec2(0., h)) - r2; return dot(q, vec2(a, b)) - r1; }
float caps(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)) - r; }
float box(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
vec2 mn(vec2 a, vec2 b){ return a.x < b.x ? a : b; }
vec2 slime(vec3 p){
  float s = 1. + .07 * sin(TAU * t / 5. * 5.); vec3 q = p * vec3(s, 1.12 / s, s);
  float d = max(length(q) - .52, -(q.y + .2)); d = max(d, 0.) + min(d, 0.) - .06; vec2 r = vec2(d * .9, 2.);
  vec3 e = vec3(abs(p.x) - .19, p.y - .13, p.z + .5); r = mn(r, vec2(length(e * vec3(1., .62, 1.)) - .08, 4.));
  return mn(r, vec2(length(vec3(abs(p.x) - .175, p.y - .165, p.z + .56)) - .026, 5.));
}
vec2 thing(vec3 p, float k){
  float w = TAU * t / 5.;
  if (k < .5) { p.xz *= rot(w); vec2 r = vec2(9., 3.);
    vec3 e = vec3(.62, 0., 0.); r = mn(r, vec2(length(p - e) - .2, 2.));
    for (int i = -1; i <= 1; i++) { vec3 a = vec3(-.6, float(i) * .48, 0.); r = mn(r, vec2(length(p - a) - .15, 3.));
      for (int j = 0; j < 2; j++) { vec3 b = vec3(0., float(j) * .56 - .28, 0.); r = mn(r, vec2(length(p - b) - .16, 6.)); r = mn(r, vec2(caps(p, a, b, .026), 3.)); r = mn(r, vec2(caps(p, b, e, .026), 3.)); } }
    return r; }
  if (k < 1.5) { p.xy *= rot(1.05 + .25 * sin(w)); p.xz *= rot(w); p.y += .55;
    float d = cone(p, .33, .15, .62); d = min(d, max(length(p.xz) - .42, abs(p.y + .04) - .1) - .03); d = min(d, max(length(p.xz) - .27, abs(p.y - .72) - .035) - .02);
    d = min(d, cone(p - vec3(0., .82, 0.), .15, .23, .22)); d = min(d, box(p - vec3(0., 1.36, 0.), vec3(.05, .17, .05), .02)); d = min(d, box(p - vec3(0., 1.38, 0.), vec3(.14, .05, .05), .02)); return vec2(d, 3.); }
  if (k < 2.5) { p.xz *= rot(.5 * sin(w)); p.xy *= rot(.16 * sin(w * 2.));
    vec2 r = vec2(length(p * vec3(.92, 1.05, 1.)) - .52, 3.); vec3 s = vec3(abs(p.x), p.yz);
    vec3 e = s - vec3(.3, .3, 0.); e.xy *= rot(.42); r = mn(r, vec2(cone(e, .2, .03, .4), 3.));
    r = mn(r, vec2(length((s - vec3(.2, .08, -.47)) * vec3(1., 1., 1.2)) - .115, 6.)); r = mn(r, vec2(box(s - vec3(.2, .08, -.59), vec3(.018, .08, .02), .01), 4.));
    r = mn(r, vec2(length(p - vec3(0., -.1, -.54)) - .05, 2.));
    for (int i = -1; i <= 1; i++) r = mn(r, vec2(caps(s, vec3(.16, -.14, -.5), vec3(.78, -.12 + float(i) * .15, -.5), .012), 5.)); return r; }
  if (k < 3.5) { p.xz *= rot(.75 * sin(w)); p.xy *= rot(.22 * sin(w * 2.)); p.y += .28;
    float d = box(p, vec3(.36, .33, .11), .1); d = min(d, caps(p, vec3(0., -.25, 0.), vec3(0., -.75, 0.), .19));
    for (int i = 0; i < 5; i++) { float f = float(i) - 2.; vec3 q = p - vec3(f * .17, .27, 0.); q.xy *= rot(f * .17); q.yz *= rot(.12 * sin(w * 2. + f)); d = min(d, cone(q, .074, .05, .58 - abs(f) * .07)); }
    vec3 q = p - vec3(.33, -.1, 0.); q.xy *= rot(.95); return vec2(min(d, cone(q, .1, .07, .4)), 3.); }
  p.xz *= rot(.55 * sin(w)); return slime(p * .9) * vec2(1. / .9, 1.);
}
vec3 spot(float k){ float z = 5.5 + k * 8., a = k * 2.4 + .6; return vec3(path(z) + vec2(cos(a), sin(a) * .6) * .5, z); }
vec2 ring(vec3 p, out vec2 id, out vec2 f){
  vec2 q = p.xy - path(p.z); float a = (atan(q.y, q.x) + p.z * TAU / PER) / TAU * 20., z = p.z / 1.25;
  id = vec2(mod(floor(a), 20.), mod(floor(z), 32.)); f = vec2(fract(a), fract(z)); return q;
}
vec2 map(vec3 p){
  vec2 id, f, q = ring(p, id, f); float h = hs(id), n = floor(1. + h * 3.);
  float up = .1 + .8 * h * h * h + .08 * sin(TAU * (t / 5. * n + h * 7.)); vec2 e = abs(f - .5);
  vec2 r = vec2(2.75 - up + .14 * smoothstep(.4, .5, max(e.x, e.y)) - length(q), 1.);
  float k = mod(floor((p.z - 1.5) / 8.), 5.), base = floor((p.z - 1.5) / PER) * PER; vec3 s = spot(k); s.z += base;
  float far = length(p - s) - 1.25; if (far > .35) { if (far < r.x) r = vec2(far, 1.); return r; } return mn(r, thing(p - s, k));
}
vec2 tile(vec3 p, vec2 c){
  float far = length(c), h = hs(c + 9.), up = clamp(arrive * 1.5 - far * .16 - h * .25, 0., 1.); up = 1. - pow(1. - up, 3.) * cos(up * 7.);
  if (far > 7.6 - h * 1.6) return vec2(9., 7.);
  float y = -.3 + (up - 1.) * 6. + (far > 1.5 ? floor(h * 3.) * .16 : 0.);
  return vec2(box(vec3(p.x - c.x, p.y - y, p.z - c.y), vec3(.47, .5, .47), .09), h > .86 && far > 2. ? 2. : h < .12 ? 6. : 7.);
}
vec2 island(vec3 p){
  if (p.y > 11.) return vec2(p.y - 10.8, 7.);
  vec2 c = floor(p.xz + .5), g = sign(p.xz - c); vec2 r = mn(mn(tile(p, c), tile(p, c + vec2(g.x, 0.))), mn(tile(p, c + vec2(0., g.y)), tile(p, c + g))); r.x = min(r.x, .9);
  float j = abs(sin(t * 3.)) * .4 * smoothstep(.5, 1., arrive); vec3 q = p - vec3(0., .48 + j + (1. - smoothstep(.2, .7, arrive)) * 9., 0.); q.xz *= rot(-2.356); float far = length(q) - 1.2; if (p.y > 1.6 && far > .3) return vec2(min(max((p.y - 1.3) * 1.15, .3), far), 7.); return mn(r, far > .3 ? vec2(far, 7.) : slime(q / 1.35) * vec2(1.35, 1.));
}
vec3 mat(float m){ return m < 2.5 ? cA : m < 3.5 ? mix(vec3(1., .93, .84), cF, .15) : m < 4.5 ? vec3(.03, .03, .06) : m < 5.5 ? vec3(1.) : m < 6.5 ? cB : mix(cA, vec3(1., .9, .78), .55); }
void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - res) / res.y; vec3 ro, rd, col = vec3(0.); float rain = 0.;
  if (mode < .5) {
    float z = ride(t); ro = vec3(path(z), z); vec3 w = normalize(vec3(path(z + 3.), z + 3.) - ro), u = normalize(cross(vec3(sin(t * TAU / 5.) * .35, 1., 0.), w)), v = cross(w, u);
    rd = normalize(uv.x * u + uv.y * v + w * zoom); float d = .05, m = 0.; vec2 h;
    for (int i = 0; i < 120; i++) { h = map(ro + rd * d); if (h.x < .0015 * d) { m = h.y; break; } d += h.x * (h.y < 1.5 ? .5 : .8); if (d > 27.) break; }
    float fog = m > 1.5 ? exp(-d * .035) : exp(-d * d * .012); vec3 p = ro + rd * d, far = mix(cA, vec3(1.), .35);
    if (m > 0.) {
      vec2 e = vec2(.004, -.004); vec3 n = normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x);
      float dif = max(dot(n, -rd), 0.), rim = pow(1. - dif, 3.);
      if (m < 1.5) { vec2 id, f; ring(p, id, f); float lane = floor(f.x * 4.), lf = fract(f.x * 4.), key = id.x * 4. + lane;
        float speed = 1. + floor(hs(vec2(key, 3.)) * 3.), s = fract(p.z / PER * 5. + t / 5. * speed * 2. + hs(vec2(key, 7.))), on = step(.38, hs(vec2(key, 5.)));
        float thin = smoothstep(.46, .16, abs(lf - .5)) * on, head = smoothstep(.97, .995, s); vec3 light = mix(cB, cA, step(.5, hs(vec2(key, 1.))));
        rain = thin * smoothstep(.5, .75, s); col = mix(cBg, light, .1) * (.1 + dif * .5) + light * pow(s, 7.) * thin * .95 + vec3(1.) * head * thin * 1.1 + rim * light * .1; }
      else { vec3 c = mat(m), l = normalize(vec3(-.5, .7, -.6)); rain = 0.; col = c * (.1 + .95 * max(dot(n, l), 0.) + .3 * dif * dif) + rim * mix(cA, vec3(1.), .3) * .8 + pow(max(dot(reflect(rd, n), l), 0.), 28.) * .6; if (m > 4.5 && m < 5.5) col = vec3(1.); }
    }
    col = mix(far * smoothstep(17., 27., d) * .9 + cBg * .25, col, fog);
  } else {
    vec3 dir = normalize(vec3(1., .82, 1.)), u = normalize(cross(vec3(0., 1., 0.), dir)), v = cross(dir, u); float s = mix(3.2, 5.2, smoothstep(0., 1., arrive));
    ro = dir * 14. + u * uv.x * s + v * (uv.y * s + .3); rd = -dir; float d = 0., m = 0.; vec2 h;
    for (int i = 0; i < 100; i++) { h = island(ro + rd * d); if (h.x < .003) { m = h.y; break; } d += h.x * .85; if (d > 34.) break; }
    vec3 sky = mix(cA, vec3(1., .92, .84), .35 + uv.y * .18); col = sky * .92; vec3 p = ro + rd * d;
    if (m > 0.) { vec2 e = vec2(.004, -.004); vec3 n = normalize(e.xyy * island(p + e.xyy).x + e.yyx * island(p + e.yyx).x + e.yxy * island(p + e.yxy).x + e.xxx * island(p + e.xxx).x), l = normalize(vec3(-.35, .8, .5));
      float sh = 1., q = .06; for (int i = 0; i < 22; i++) { float x = island(p + l * q).x; sh = min(sh, 9. * x / q); q += clamp(x, .03, .3); if (x < .002) break; } sh = clamp(sh, 0., 1.);
      vec3 c = mat(m); col = c * mix(sky * .55, vec3(1.08), .25 + .75 * max(dot(n, l), 0.) * sh); if (m > 4.5 && m < 5.5) col = vec3(1.); }
  }
  o = vec4(pow(max(col, 0.), vec3(.88)), 1. - rain);
}`;
const FINAL = `
uniform sampler2D term, scene, cells, atlas; uniform vec2 res, grid, impact; uniform float crack, asc, flash, show, raw; uniform vec3 cA, cBg; out vec4 o;
float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hs2(vec2 p){ return vec2(hs(p), hs(p + 19.7)); }
vec3 world(vec2 uv){
  vec2 g = uv * grid, c = floor(g), f = fract(g); float th = length((c / grid - .5) * vec2(1., .8)) * 1.05 + hs(c) * .32, k = asc * 1.45 - th;
  vec2 ab = (uv - .5) * .006; vec3 full = vec3(texture(scene, uv + ab).r, texture(scene, uv).g, texture(scene, uv - ab).b);
  vec4 d = texelFetch(cells, ivec2(clamp(c, vec2(0.), grid - 1.)), 0); float ink = textureLod(atlas, vec2((floor(d.a * 255. + .5) + clamp(f.x, .04, .96)) / ${GLYPHS.length}., f.y), max(0., log2(24. * grid.x / res.x))).r;
  vec3 text = mix(cBg * .55, d.rgb * 1.12, ink) + d.rgb * .035;
  vec3 r = mix(full, text, step(0., k) * (1. - raw)); return r + cA * smoothstep(.07, 0., abs(k)) * step(.001, asc) * step(asc, .999) * .8 * (1. - raw);
}
void main(){
  vec2 uv = gl_FragCoord.xy / res; vec3 inner = world(uv), col = inner;
  if (show < .5) {
    vec2 asp = vec2(res.x / res.y, 1.), q = (uv - impact) * asp; float L = length(q); vec2 w = q / (.16 + L * .55) * 2.6, n = floor(w), fr = fract(w), mg, mr; float md = 8.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), r = g + hs2(n + g) * .86 + .07 - fr; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
    float edge = 8.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(i, j), r = g + hs2(n + g) * .86 + .07 - fr; if (dot(mr - r, mr - r) > .00001) edge = min(edge, dot(.5 * (mr + r), normalize(r - mr))); }
    vec2 id = n + mg; float dist = length(id + .5) * .115, line = crack * 1.15 - dist, a = max(crack - 1. - dist * .85 - hs(id) * .16, 0.);
    vec2 fall = vec2(hs(id + 3.) - .5, -.9 * a - .15) * a * 1.5 + normalize(q + .0001) * a * .5; vec2 tuv = uv - fall / asp; float gap = a * .5 + a * a * 1.7, hole = step(edge, gap);
    vec3 glass = texture(term, tuv).rgb; glass += (hs(id + 7.) - .35) * .5 * smoothstep(0., .12, a) * cA * .7 + a * .25;
    float cut = smoothstep(.028, .004, edge) * step(0., line); glass = mix(glass, inner * 1.1 + cA * .35, cut); glass = mix(glass, inner, smoothstep(.3, .75, a)); glass += cA * smoothstep(.12, 0., edge) * smoothstep(.35, 0., line) * step(0., line) * 1.1;
    col = a > .85 ? inner : mix(glass, inner + cA * smoothstep(.09, 0., edge - gap + .09) * .5, hole); if (crack < .001) col = texture(term, uv).rgb;
  }
  o = vec4(mix(col, mix(cA, vec3(1.), .72), flash), 1.);
}`;

const canvas = document.getElementById("faille"),
  gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
const program = (body) => {
  const p = gl.createProgram(),
    add = (type, text) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, `#version 300 es\nprecision highp float;precision highp int;\n${text}`);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    };
  add(
    gl.VERTEX_SHADER,
    "void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, 0., 1.); }",
  );
  add(gl.FRAGMENT_SHADER, body);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const at = {};
  return {
    use() {
      gl.useProgram(p);
    },
    loc: (n) => (at[n] ??= gl.getUniformLocation(p, n)),
  };
};
const texture = (filter, mip) => {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter],
    [gl.TEXTURE_MAG_FILTER, filter],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
};
const P = { scene: program(SCENE), cell: program(CELL_GLSL), final: program(FINAL) },
  G = glyphs();
const T = {
  term: texture(gl.LINEAR),
  atlas: texture(gl.LINEAR, true),
  scene: texture(gl.LINEAR, true),
  cells: texture(gl.NEAREST),
};
gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
gl.bindTexture(gl.TEXTURE_2D, T.atlas);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, G.atlas);
gl.generateMipmap(gl.TEXTURE_2D);
const target = (tex) => {
  const f = gl.createFramebuffer();
  return {
    bind() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    },
    size(w, h) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    },
  };
};
const F = { scene: target(T.scene), cells: target(T.cells) },
  page = document.createElement("canvas");
let full = [0, 0],
  W = 0,
  H = 0,
  sw = 0,
  sh = 0,
  cols = 0,
  rows = 0,
  theme = "dark",
  loops = 2,
  raw = false,
  clock = -1,
  last = 0,
  typed = -1,
  frames = [];
const fit = () => {
  const css = canvas.parentElement.clientWidth,
    dpr = Math.min(devicePixelRatio || 1, 2),
    high = Math.round(css * 0.56);
  canvas.style.height = `${high}px`;
  W = canvas.width = Math.round(css * dpr);
  H = canvas.height = Math.round(high * dpr);
  cols = Math.min(200, Math.max(64, Math.round(css / 6)));
  rows = Math.round((high / css) * cols * 0.5);
  const scale = Math.min(1, 640 / css);
  sw = Math.round(css * scale);
  sh = Math.round(high * scale);
  full = [sw, sh];
  F.scene.size(sw, sh);
  F.cells.size(cols, rows);
  page.width = W;
  page.height = H;
  typed = -1;
};
const terminal = (command) => {
  const c = THEMES[theme],
    g = page.getContext("2d"),
    u = W / 124,
    x = (n) => n * u,
    y = (n) => n * u * 1.95;
  g.fillStyle = c.bg;
  g.fillRect(0, 0, W, H);
  g.font = `${u / 0.602}px ${MONO}`;
  g.textBaseline = "middle";
  const say = (a, b, s, color = c.fg) => {
      g.fillStyle = color;
      g.fillText(s, x(a), y(b));
    },
    tall = H / (u * 1.95);
  const zone = (a, b, w, h, name) => {
    g.fillStyle = c.panel;
    g.strokeStyle = `${c.fg2}55`;
    g.lineWidth = Math.max(1, u * 0.1);
    g.beginPath();
    g.roundRect(x(a), y(b), x(w), y(h), u * 0.6);
    g.fill();
    g.stroke();
    say(a + 1.6, b + 1.2, name, c.fg2);
  };
  zone(1.5, 0.8, 20, 17.5, "sections");
  zone(1.5, 18.9, 20, tall - 21.4, "missions");
  zone(22.8, 0.8, 68, tall - 3.3, "bd whoami --verbose");
  zone(92, 0.8, 30.5, tall - 3.3, "système");
  [
    ["whoami", "identité"],
    ["parcours", "6 expériences"],
    ["stack", "5 domaines"],
    ["impact", "numérique responsable"],
    ["cursus", "formations"],
    ["contact", "opportunités"],
  ].forEach(([a, b], i) => {
    g.fillStyle = i ? c.ok : c.acc;
    g.fillRect(x(3), y(3.4 + i * 2.45), u * 0.9, u * 0.9);
    say(5, 3.6 + i * 2.45, a);
    say(5, 4.7 + i * 2.45, b, c.fg2);
  });
  ["kereis", "assist'engare", "run d4b"].forEach((a, i) => {
    if (22 + i * 1.7 < tall - 4) {
      g.fillStyle = c.ok;
      g.fillRect(x(3), y(21.4 + i * 1.7), u * 0.9, u * 0.9);
      say(5, 21.6 + i * 1.7, a);
    }
  });
  g.font = `700 ${u * 4.6}px ${MONO}`;
  say(25, 5.2, "BENJAMIN", c.acc);
  say(25, 8.2, "DAVID", c.acc);
  g.font = `${u / 0.602}px ${MONO}`;
  say(25, 11, "IA Engineer · Nantes", c.acc);
  [
    "Je construis des applications qui rendent les outils internes",
    "vraiment utilisables, par les humains comme par les agents.",
    "",
    "Je conçois, j'orchestre, je livre.",
  ].forEach((l, i) => say(25, 13 + i * 1.3, l));
  [
    ["poste", "IA Engineer"],
    ["base", "Nantes, France"],
    ["statut", "ouvert aux opportunités"],
  ].forEach(([a, b], i) => {
    say(93.6, 3.8 + i * 1.5, a, c.fg2);
    say(101, 3.8 + i * 1.5, b);
  });
  const line = tall - 4.6;
  g.strokeStyle = `${c.fg2}44`;
  g.beginPath();
  g.moveTo(x(24), y(line - 1.3));
  g.lineTo(x(89.5), y(line - 1.3));
  g.stroke();
  say(25, line, "›", c.acc);
  say(27, line, command || "help", command ? c.fg : `${c.fg2}88`);
  if (command) {
    g.fillStyle = c.acc;
    g.fillRect(x(27.4 + command.length), y(line) - u * 0.85, u * 0.85, u * 1.7);
  }
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.bindTexture(gl.TEXTURE_2D, T.term);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page);
  return [x(33) / W, 1 - y(line) / H];
};
const smooth = (a, b, v) => {
  const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const label = document.getElementById("an"),
  fine = document.getElementById("quoi"),
  load = document.getElementById("charge"),
  live = document.getElementById("etat");
let impact = [0.27, 0.1],
  told = "";
const COMMAND = "/surprise-me";
const render = (s) => {
  const c = THEMES[theme],
    n = s < 0 ? 0 : Math.min(COMMAND.length, Math.floor(s * 14));
  if (n !== typed) {
    typed = n;
    impact = terminal(COMMAND.slice(0, n));
  }
  const run = Math.max(0, s - BREAK),
    end = loops * LOOP,
    there = run >= end,
    land = run - end,
    k = there ? 1 : Math.min(1, run / end);
  const u = (p, name, ...v) => gl[`uniform${v.length}f`](p.loc(name), ...v),
    bind = (p, name, slot, tex) => {
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(p.loc(name), slot);
    };
  const dawn = c.clair ? rgb("#1b1c2a") : rgb(c.bg);
  if (s > 1) {
    const text = !raw && !there && run > 2.7,
      size = text ? [Math.min(full[0], cols * 2), Math.min(full[1], rows * 4)] : full;
    if (sw !== size[0]) {
      [sw, sh] = size;
      F.scene.size(sw, sh);
    }
    F.scene.bind();
    gl.viewport(0, 0, sw, sh);
    P.scene.use();
    u(P.scene, "res", sw, sh);
    u(P.scene, "t", there ? land : run % LOOP);
    u(P.scene, "mode", there ? 1 : 0);
    u(P.scene, "arrive", Math.min(1, land / 2.6));
    u(P.scene, "zoom", 0.62 + 0.55 * smooth(0, 1.6, run) - 0.5 * smooth(end - 0.7, end, run));
    u(P.scene, "cA", ...rgb(c.acc));
    u(P.scene, "cB", ...rgb(c.ok));
    u(P.scene, "cBg", ...dawn);
    u(P.scene, "cF", ...rgb(c.clair ? "#fff6f6" : c.fg));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, T.scene);
    gl.generateMipmap(gl.TEXTURE_2D);
    F.cells.bind();
    gl.viewport(0, 0, cols, rows);
    P.cell.use();
    bind(P.cell, "src", 0, T.scene);
    u(P.cell, "grid", cols, rows);
    u(P.cell, "time", s);
    u(P.cell, "gain", there ? 1 : 1.3);
    u(P.cell, "contrast", 1.7);
    u(P.cell, "lod", Math.max(0, Math.log2(sw / cols / 2)));
    gl.uniform4fv(P.cell.loc("ga"), G.a);
    gl.uniform4fv(P.cell.loc("gb"), G.b);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, W, H);
  P.final.use();
  bind(P.final, "term", 0, T.term);
  bind(P.final, "scene", 1, T.scene);
  bind(P.final, "cells", 2, T.cells);
  bind(P.final, "atlas", 3, T.atlas);
  u(P.final, "res", W, H);
  u(P.final, "grid", cols, rows);
  u(P.final, "impact", ...impact);
  u(P.final, "crack", Math.max(0, (s - 1.05) / 1.05));
  u(P.final, "asc", there ? 1 - smooth(1.4, 3.2, land) : smooth(1.3, 2.6, run));
  u(P.final, "raw", raw ? 1 : 0);
  u(P.final, "flash", there ? 1 - smooth(0, 0.7, land) : smooth(end - 0.35, end, run));
  u(P.final, "show", run > 3.4 ? 1 : 0);
  u(P.final, "cA", ...rgb(c.acc));
  u(P.final, "cBg", ...dawn);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const egg = EGGS[Math.floor(((run % LOOP) / LOOP) * 5)],
    on = run > 0.15 && !there;
  label.textContent = on ? egg[0] : land > 2 ? "Un token à la fois" : "";
  fine.textContent = on ? egg[1] : land > 2 ? "le jeu prend le relais ici" : "";
  load.textContent =
    s < 0
      ? ""
      : there
        ? "jeu prêt"
        : `jeu.js ${"▇".repeat(Math.floor(k * 12)).padEnd(12, "·")}  boucle ${Math.min(loops, Math.floor(run / LOOP) + 1)}/${loops}`;
  const now =
    s < 0 ? "" : on ? "Voyage dans l'histoire de l'IA." : there ? "Arrivée sur l'île." : "";
  if (now !== told) live.textContent = told = now;
};
const start = () => {
  clock = 0;
  typed = -1;
};
const tick = (now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (clock >= 0) {
    clock += dt;
    frames.push(dt);
    if (frames.length > 90) frames.shift();
  }
  render(clock);
  requestAnimationFrame(tick);
};
document.getElementById("lancer").addEventListener("click", start);
document.getElementById("brut").addEventListener("click", (e) => {
  raw = !raw;
  e.currentTarget.setAttribute("aria-pressed", raw);
});
document.getElementById("reseau").addEventListener("change", (e) => {
  loops = Number(e.target.value);
  start();
});
document.getElementById("theme").addEventListener("change", (e) => {
  theme = e.target.value;
  paint(theme);
  typed = -1;
});
paint(theme);
fit();
new ResizeObserver(fit).observe(canvas.parentElement);
window.croquis = {
  seek: (s) => {
    clock = -9;
    fit();
    render(s);
  },
  frames: () => frames,
  theme: (n) => {
    theme = n;
    paint(n);
    typed = -1;
  },
};
if (!new URLSearchParams(location.search).has("fixe")) {
  requestAnimationFrame(tick);
  if (!calm) setTimeout(start, 1400);
}
