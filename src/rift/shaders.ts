// Les trois passes de la faille : la scène par lancer de rayons, les cellules, la composition.

import { GLYPH_COUNT, SHAPE_COUNT, TOKEN_COUNT } from "./glyphs.ts";
import { LOOP } from "./trip.ts";

// La période du tunnel. Toutes les vitesses divisent la durée de la boucle : elle n'a pas de saut.
const PERIOD = 40;

export const SCENE = `
uniform vec2 res; uniform float t, zoom; uniform vec3 cA, cB, cBg, cF; out vec4 o;
#define TAU 6.2831853
const float PER = ${PERIOD}.;
#define LOOP ${LOOP}.
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 path(float z){ float k = TAU / PER; return vec2(sin(z * k) * 1.25 + sin(z * k * 2.) * .35, cos(z * k) * .9); }
float ride(float u){ return (u - .82 / TAU * sin(TAU * (u - .42))) * 8.; }
float cone(vec3 p, float r1, float r2, float h){ float b = (r1 - r2) / h, a = sqrt(1. - b * b); vec2 q = vec2(length(p.xz), p.y); float k = dot(q, vec2(-b, a)); if (k < 0.) return length(q) - r1; if (k > a * h) return length(q - vec2(0., h)) - r2; return dot(q, vec2(a, b)) - r1; }
float caps(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)) - r; }
float box(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
vec2 mn(vec2 a, vec2 b){ return a.x < b.x ? a : b; }
vec2 slime(vec3 p){
  float s = 1. + .07 * sin(TAU * t / LOOP * 5.); vec3 q = p * vec3(s, 1.12 / s, s);
  float d = max(length(q) - .52, -(q.y + .2)); d = max(d, 0.) + min(d, 0.) - .06; vec2 r = vec2(d * .9, 2.);
  vec3 e = vec3(abs(p.x) - .19, p.y - .13, p.z + .5); r = mn(r, vec2(length(e * vec3(1., .62, 1.)) - .08, 4.));
  return mn(r, vec2(length(vec3(abs(p.x) - .175, p.y - .165, p.z + .56)) - .026, 5.));
}
vec2 thing(vec3 p, float k){
  float w = TAU * t / LOOP;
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
  float up = .1 + .8 * h * h * h + .08 * sin(TAU * (t / LOOP * n + h * 7.)); vec2 e = abs(f - .5);
  vec2 r = vec2(2.75 - up + .14 * smoothstep(.4, .5, max(e.x, e.y)) - length(q), 1.);
  float k = mod(floor((p.z - 1.5) / 8.), 5.), base = floor((p.z - 1.5) / PER) * PER; vec3 s = spot(k); s.z += base;
  float far = length(p - s) - 1.25; if (far > .35) { if (far < r.x) r = vec2(far, 1.); return r; } return mn(r, thing(p - s, k));
}
vec3 mat(float m){ return m < 2.5 ? cA : m < 3.5 ? mix(vec3(1., .93, .84), cF, .15) : m < 4.5 ? vec3(.03, .03, .06) : m < 5.5 ? vec3(1.) : cB; }
void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - res) / res.y; vec3 ro, rd, col = vec3(0.); float rain = 0.;
    float z = ride(t); ro = vec3(path(z), z); vec3 w = normalize(vec3(path(z + 3.), z + 3.) - ro), u = normalize(cross(vec3(sin(t * TAU / LOOP) * .35, 1., 0.), w)), v = cross(w, u);
    rd = normalize(uv.x * u + uv.y * v + w * zoom); float d = .05, m = 0.; vec2 h;
    for (int i = 0; i < 120; i++) { h = map(ro + rd * d); if (h.x < .0015 * d) { m = h.y; break; } d += h.x * (h.y < 1.5 ? .5 : .8); if (d > 27.) break; }
    float fog = m > 1.5 ? exp(-d * .035) : exp(-d * d * .012); vec3 p = ro + rd * d, far = mix(cA, vec3(1.), .35);
    if (m > 0.) {
      vec2 e = vec2(.004, -.004); vec3 n = normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x);
      float dif = max(dot(n, -rd), 0.), rim = pow(1. - dif, 3.);
      if (m < 1.5) { vec2 id, f; ring(p, id, f); float lane = floor(f.x * 4.), lf = fract(f.x * 4.), key = id.x * 4. + lane;
        float speed = 1. + floor(hs(vec2(key, 3.)) * 3.), s = fract(p.z / PER * 5. + t / LOOP * speed * 2. + hs(vec2(key, 7.))), on = step(.38, hs(vec2(key, 5.)));
        float thin = smoothstep(.46, .16, abs(lf - .5)) * on, head = smoothstep(.97, .995, s); vec3 light = mix(cB, cA, step(.5, hs(vec2(key, 1.))));
        rain = thin * smoothstep(.5, .75, s); col = mix(cBg, light, .1) * (.1 + dif * .5) + light * pow(s, 7.) * thin * .95 + vec3(1.) * head * thin * 1.1 + rim * light * .1; }
      else { vec3 c = mat(m), l = normalize(vec3(-.5, .7, -.6)); rain = 0.; col = c * (.1 + .95 * max(dot(n, l), 0.) + .3 * dif * dif) + rim * mix(cA, vec3(1.), .3) * .8 + pow(max(dot(reflect(rd, n), l), 0.), 28.) * .6; if (m > 4.5 && m < 5.5) col = vec3(1.); }
    }
    col = mix(far * smoothstep(17., 27., d) * .9 + cBg * .25, col, fog);
  o = vec4(pow(max(col, 0.), vec3(.88)), 1. - rain);
}`;

// Une cellule prend le caractère dont la forme est la plus proche : une diagonale donne « / ».
export const CELLS = `
uniform sampler2D src; uniform vec2 grid; uniform vec4 ga[${SHAPE_COUNT}]; uniform vec4 gb[${SHAPE_COUNT}];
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
  for (int g = 0; g < ${SHAPE_COUNT}; g++) { vec4 x = A - ga[g], y = B - gb[g]; float d = dot(x, x) + dot(y, y); if (d < best) { best = d; id = float(g); } }
  if (rain < 4. && mx > .16) id = ${SHAPE_COUNT}. + floor(hs(c + floor(time * 9. + hs(c) * 9.)) * ${TOKEN_COUNT}.);
  float peak = max(max(col.r, col.g), max(col.b, .001));
  o = vec4(col / peak * clamp(pow(peak * gain, .55), 0., 1.), id / 255.);
}`;

// Un éclat au repos est transparent : le visiteur voit encore la vraie page dessous.
export const FINAL = `
uniform sampler2D term, scene, cells, atlas; uniform vec2 res, grid, impact; uniform float crack, asc, flash, show, lens; uniform vec3 cA, cBg; out vec4 o;
float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hs2(vec2 p){ return vec2(hs(p), hs(p + 19.7)); }
vec3 world(vec2 uv){
  vec2 g = uv * grid, c = floor(g), f = fract(g); float th = length((c / grid - .5) * vec2(1., .8)) * 1.05 + hs(c) * .32, k = asc * 1.45 - th;
  vec2 ab = (uv - .5) * .006 * lens; vec3 full = vec3(texture(scene, uv + ab).r, texture(scene, uv).g, texture(scene, uv - ab).b);
  vec4 d = texelFetch(cells, ivec2(clamp(c, vec2(0.), grid - 1.)), 0); float ink = textureLod(atlas, vec2((floor(d.a * 255. + .5) + clamp(f.x, .04, .96)) / ${GLYPH_COUNT}., f.y), max(0., log2(24. * grid.x / res.x))).r;
  vec3 text = mix(cBg * .55, d.rgb * 1.12, ink) + d.rgb * .035;
  vec3 r = mix(full, text, step(0., k)); return r + cA * smoothstep(.07, 0., abs(k)) * step(.001, asc) * step(asc, .999) * .8;
}
void main(){
  vec2 uv = gl_FragCoord.xy / res; vec4 inner = vec4(world(uv), 1.), col = inner;
  if (show < .5) {
    vec2 asp = vec2(res.x / res.y, 1.), q = (uv - impact) * asp; float L = length(q); vec2 w = q / (.16 + L * .55) * 2.6, n = floor(w), fr = fract(w), mg, mr; float md = 8.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), r = g + hs2(n + g) * .86 + .07 - fr; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
    float edge = 8.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(i, j), r = g + hs2(n + g) * .86 + .07 - fr; if (dot(mr - r, mr - r) > .00001) edge = min(edge, dot(.5 * (mr + r), normalize(r - mr))); }
    vec2 id = n + mg; float dist = length(id + .5) * .115, line = crack * 1.15 - dist, a = max(crack - 1. - dist * .85 - hs(id) * .16, 0.);
    vec2 fall = vec2(hs(id + 3.) - .5, -.9 * a - .15) * a * 1.5 + normalize(q + .0001) * a * .5; vec2 tuv = uv - fall / asp; float gap = a * .5 + a * a * 1.7, hole = step(edge, gap);
    vec4 glass = vec4(texture(term, tuv).rgb, 1.) * step(.00001, a); glass.rgb += (hs(id + 7.) - .35) * .5 * smoothstep(0., .12, a) * cA * .7 + a * .25;
    float cut = smoothstep(.028, .004, edge) * step(0., line); glass = mix(glass, vec4(inner.rgb * 1.1 + cA * .35, 1.), cut); glass = mix(glass, inner, smoothstep(.3, .75, a)); glass.rgb += cA * smoothstep(.12, 0., edge) * smoothstep(.35, 0., line) * step(0., line) * 1.1;
    col = a > .85 ? inner : mix(glass, vec4(inner.rgb + cA * smoothstep(.09, 0., edge - gap + .09) * .5, 1.), hole);
  }
  o = mix(col, vec4(mix(cA, vec3(1.), .72), 1.), flash);
}`;
