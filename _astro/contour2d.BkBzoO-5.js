import{t as e}from"./gl.BVhHmrXF.js";var t=`#version 300 es
precision highp float;

out vec4 fragColor;

uniform vec2 uRes;
uniform float uDpr;
uniform float uTime;
uniform vec3 uPointer;   // pixels physiques, intensité
uniform vec2 uPan;       // déplacement du point de vue, unités de carte
uniform float uZoom;
uniform float uRisk;     // 0..1 : mise en évidence d'une courbe « budget de risque »
uniform float uFocus;    // 0..1 : intensité générale (survol du volet)
uniform vec3 uBg;
uniform vec3 uLine;
uniform vec3 uGlow;

vec2 grad(vec2 i) {
  // Hachage entier stable : pas de sin() géant, donc pas d'écart entre GPU.
  uvec2 q = uvec2(ivec2(i) + 32768);
  q = q * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  float a = float(n >> 8) * (6.28318530718 / 16777216.0);
  return vec2(cos(a), sin(a));
}

float gnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(grad(i), f);
  float b = dot(grad(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(grad(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(grad(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float s = 0.0;
  float amp = 0.55;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += amp * gnoise(p);
    p = rot * p * 2.03 + 11.7;
    amp *= 0.5;
  }
  return s;
}

float height(vec2 p) {
  // Déformation du domaine : des crêtes et des vallées organiques plutôt
  // qu'une nappe de bosses régulières.
  vec2 w = vec2(fbm(p + vec2(0.0, uTime * 0.006)), fbm(p + vec2(5.2, 1.3) - uTime * 0.005));
  return fbm(p + 0.85 * w);
}

float contour(float t, float w) {
  float fw = max(fwidth(t), 1e-4);
  float d = abs(fract(t + 0.5) - 0.5);
  return 1.0 - smoothstep(0.5 * w * fw - 0.5 * fw, 0.5 * w * fw + 0.5 * fw, d);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float scale = uZoom / min(uRes.x, uRes.y);
  vec2 p = (frag - 0.5 * uRes) * scale + uPan;

  float h = height(p);
  float e = scale * 1.5;
  float hx = height(p + vec2(e, 0.0));
  float hy = height(p + vec2(0.0, e));
  vec3 n = normalize(vec3((h - hx) / e, (h - hy) / e, 3.2));

  // Lumière rasante : venue du pointeur quand il est là, du nord-ouest sinon.
  vec2 pp = (uPointer.xy - 0.5 * uRes) * scale + uPan;
  vec3 lightDir = normalize(mix(vec3(-0.6, 0.7, 0.55), vec3(pp - p, 0.45), uPointer.z * 0.85));
  float shade = clamp(dot(n, lightDir), 0.0, 1.0);

  float levels = 13.0;
  float t = h * levels;
  float minor = contour(t, 1.0 * uDpr);
  float major = contour(t / 5.0, 1.6 * uDpr);

  vec3 col = uBg + vec3(0.035, 0.018, 0.03) * (h + 0.6) + vec3(0.05, 0.03, 0.045) * shade;

  float dist = length(frag - uPointer.xy) / (uDpr * 260.0);
  float torch = uPointer.z * exp(-dist * dist * 2.2);
  float lineA = minor * (0.22 + 0.25 * shade) + major * (0.45 + 0.3 * shade);
  lineA *= 0.75 + 0.25 * uFocus;
  col = mix(col, uLine, clamp(lineA * (1.0 + torch * 1.6), 0.0, 1.0));

  // Courbe du budget de risque : une seule altitude, soulignée.
  float riskLine = contour((h - 0.18) * 60.0, 2.4 * uDpr) * step(abs(h - 0.18), 0.03);
  col = mix(col, uGlow, riskLine * uRisk);
  // Au-dessus du seuil, le relief s'efface : on n'y va pas.
  col = mix(col, uBg, smoothstep(0.18, 0.24, h) * uRisk * 0.55);

  // Vignette douce : le regard reste au centre du volet.
  vec2 uv = frag / uRes;
  col *= 0.82 + 0.18 * smoothstep(1.1, 0.25, length(uv - 0.5) * 1.6);

  fragColor = vec4(col, 1.0);
}`;function n(e){let t=parseInt(e.replace(`#`,``),16);return[(t>>16&255)/255,(t>>8&255)/255,(t&255)/255]}var r={bg:n(`#0b0910`),line:n(`#d7a0c1`),glow:n(`#f4d6e6`)},i=class n{surface;pointer={x:0,y:0,strength:0,target:0};time=0;pan=[.3,.2];zoom=1.75;risk=0;focus=0;constructor(e){this.surface=e}static create(r,i=1.5){let a=e.create(r,t,{maxDpr:i,alpha:!1});return a?(a.observe(),new n(a)):null}get canvas(){return this.surface.canvas}setPointer(e,t,n){let r=this.surface.canvas.getBoundingClientRect(),i=this.surface.dpr;this.pointer.x=(e-r.left)*i,this.pointer.y=(r.bottom-t)*i,this.pointer.target=+!!n}render(e){let t=this.surface,n=1-.002**e;this.pointer.strength+=(this.pointer.target-this.pointer.strength)*n,t.uniform(`uRes`,[t.width,t.height]),t.uniform(`uDpr`,t.dpr),t.uniform(`uTime`,this.time),t.uniform(`uPointer`,[this.pointer.x,this.pointer.y,this.pointer.strength]),t.uniform(`uPan`,this.pan),t.uniform(`uZoom`,this.zoom),t.uniform(`uRisk`,this.risk),t.uniform(`uFocus`,this.focus),t.uniform(`uBg`,r.bg),t.uniform(`uLine`,r.line),t.uniform(`uGlow`,r.glow),t.draw()}dispose(){this.surface.dispose()}};export{i as t};