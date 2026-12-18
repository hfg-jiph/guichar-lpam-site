import{n as e,r as t,t as n}from"./core.DiMcB0-9.js";var r=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`,i=`#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,a=`
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm3(vec2 p) {
  float s = 0.5 * vnoise(p);
  p = p * 2.03 + vec2(17.1, 3.7);
  s += 0.25 * vnoise(p);
  p = p * 2.01 + vec2(-9.3, 11.2);
  s += 0.125 * vnoise(p);
  return s / 0.875;
}

// Bruit à gradient entrelacé (Jimenez) : une rotation différente par pixel,
// qui change les motifs réguliers d'un échantillonnage en grain fin.
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
`,o=`${r}
${a}
uniform sampler2D uColA;
uniform sampler2D uDepA;
uniform sampler2D uColB;
uniform sampler2D uDepB;
uniform sampler2D uGroundB;

uniform vec2 uRes;
uniform vec4 uWinA;        // origine (xy) et taille (zw) de la fenêtre, en uv image
uniform vec4 uWinB;
uniform vec2 uShiftA;      // décalage uv par unité de profondeur (parallaxe latérale)
uniform vec2 uShiftB;
uniform float uDolly;      // parallaxe radiale
uniform vec2 uCenter;      // point focal (uv), centre du travelling
uniform float uPivot;
uniform int uSteps;
uniform vec2 uRangeA;      // profondeurs extrêmes du plan (bornes du raymarch)
uniform vec2 uRangeB;
uniform float uAspectB;
uniform float uHMaxB;

uniform int uMode;         // 0 : plan A seul ; 1 : A et B
uniform int uTrans;        // 0 fade, 1 rise, 2 depth-near, 3 depth-far, 4 iris
uniform float uMix;
uniform float uSoft;
uniform float uNoiseScale;
uniform float uNoiseAmt;
uniform vec2 uIris;
uniform float uGlow;
uniform vec3 uGlowColor;

uniform vec3 uFogColor;
uniform float uFog;
uniform float uFogStart;
uniform float uFogEnd;
uniform float uFogNoise;
uniform float uTime;

uniform float uFlash;
uniform vec3 uFlashColor;
uniform vec2 uFlashPos;

// v7 : vidéo en matière (masque de mouvement), tracé peint, lumières.
uniform sampler2D uVidA;
uniform sampler2D uMaskA;
uniform sampler2D uVidB;
uniform sampler2D uMaskB;
uniform vec2 uVidOn;
uniform vec2 uRoute[16];
uniform vec3 uRouteN;      // nombre de points, sur A, sur B
uniform vec4 uRouteP;      // avancement, opacité, demi-largeur
uniform vec3 uRouteColor;
uniform float uAspectA;
uniform vec4 uLights[4];
uniform vec2 uLightOn;
uniform sampler2D uFlowMaskA;
uniform sampler2D uFlowMaskB;
uniform vec4 uFlowA;      // direction x amplitude (uv par cycle), période (s), quantité
uniform vec4 uFlowB;

// v7 r3 : parallaxe par plans (trois couches et leurs profondeurs), courbes de niveau,
// coucher de soleil calculé, lumière rasante qui balaie.
uniform sampler2D uLay0;
uniform sampler2D uLay1;
uniform sampler2D uLay2;
uniform sampler2D uLayD;   // r, g, b : profondeur propre de chaque couche (prolongée sous ce qu'elle cache)
uniform float uLayOn;
uniform sampler2D uAlt;    // r : altitude apparente (demi-flottant), g : poids du terrain
uniform vec4 uAltP;        // front du balayage (0..1 en altitude), opacité, nombre de courbes, impulsion
uniform vec4 uSun;         // soleil : u, v, rayon (largeur d'image), intensité
uniform vec4 uDusk;        // or -> rose, rose -> bleu, étoiles, ligne d'horizon (v)
uniform vec4 uSweep;       // lumière rasante : position (u), demi-largeur, force, profondeur minimale

out vec4 fragColor;

// Distance au tracé (en uv corrigés du rapport), et abscisse 0..1 du point le plus proche.
vec2 routeDist(vec2 uv, float asp) {
  int n = int(uRouteN.x);
  float best = 1e9;
  float bestS = 0.0;
  float acc = 0.0;
  float total = 0.0;
  for (int i = 0; i < 15; i++) {
    if (i >= n - 1) break;
    total += length((uRoute[i + 1] - uRoute[i]) * vec2(asp, 1.0));
  }
  for (int i = 0; i < 15; i++) {
    if (i >= n - 1) break;
    vec2 a = uRoute[i] * vec2(asp, 1.0);
    vec2 b = uRoute[i + 1] * vec2(asp, 1.0);
    vec2 ab = b - a;
    float L = length(ab);
    float h = clamp(dot(uv * vec2(asp, 1.0) - a, ab) / max(L * L, 1e-8), 0.0, 1.0);
    float dd = length(uv * vec2(asp, 1.0) - a - ab * h);
    if (dd < best) { best = dd; bestS = (acc + h * L) / max(total, 1e-6); }
    acc += L;
  }
  return vec2(best, bestS);
}

vec3 paintRoute(vec3 col, vec2 uv, float asp, float w) {
  if (w <= 0.0 || uRouteP.y <= 0.0) return col;
  vec2 rd = routeDist(uv, asp);
  float on = step(rd.y, uRouteP.x) * w * uRouteP.y;
  float core = 1.0 - smoothstep(uRouteP.z * 0.55, uRouteP.z, rd.x);
  float halo = exp(-rd.x * rd.x / (uRouteP.z * uRouteP.z * 22.0)) * 0.28;
  // Tête du tracé : un point plus vif qui avance.
  float head = exp(-pow((rd.y - uRouteP.x) * 46.0, 2.0)) * exp(-rd.x * rd.x / (uRouteP.z * uRouteP.z * 60.0)) * step(0.004, uRouteP.x) * (1.0 - smoothstep(0.96, 1.0, uRouteP.x));
  col = mix(col, uRouteColor * 1.25, core * on * 0.92);
  col += uRouteColor * (halo * on + head * w * uRouteP.y * 1.6);
  return col;
}

// Matière qui coule : la photo est advectée le long du vent, en deux phases
// décalées d'un demi-cycle et fondues l'une dans l'autre (jamais de saut).
vec3 flowSample(sampler2D colT, sampler2D mk, vec2 uv, vec2 gx, vec2 gy, vec4 F) {
  float m = F.w > 0.0 ? textureLod(mk, uv, 0.0).r * F.w : 0.0;
  if (m < 0.004) return textureGrad(colT, uv, gx, gy).rgb;
  float n = fbm3(uv * vec2(5.0, 8.0) + 3.7);
  vec2 fl = F.xy * (0.5 + n);
  fl += vec2(-F.y, F.x) * (n - 0.45) * 0.7 + vec2(0.0, -abs(F.x) * 0.12 * (fbm3(uv * 11.0 - 1.3) - 0.4));
  fl *= m;
  float t = uTime / max(F.z, 0.5) + n * 0.6;
  float p0 = fract(t);
  float p1 = fract(t + 0.5);
  vec3 c0 = textureGrad(colT, uv - fl * (p0 - 0.5), gx, gy).rgb;
  vec3 c1 = textureGrad(colT, uv - fl * (p1 - 0.5), gx, gy).rgb;
  return mix(c0, c1, abs(2.0 * p0 - 1.0));
}

vec3 warmLights(vec3 col, vec2 uv, float asp, float w) {
  if (w <= 0.0) return col;
  for (int i = 0; i < 4; i++) {
    vec4 L = uLights[i];
    if (L.w <= 0.0) continue;
    vec2 dl = (uv - L.xy) * vec2(asp, 1.0);
    float rz = abs(L.z);
    float g = exp(-dot(dl, dl) / (rz * rz));
    if (L.z < 0.0) {
      // Frontale : un point blanc et son halo dans l'air froid, même sur une image sombre.
      float core = exp(-dot(dl, dl) / (rz * rz * 0.04));
      col += (col * 1.2 + 0.05) * vec3(0.8, 0.9, 1.0) * (g * L.w * w) + vec3(0.9, 0.95, 1.0) * (core * L.w * w * 1.4);
    } else {
      col += (col * 2.4 + 0.02) * vec3(1.0, 0.55, 0.22) * (g * L.w * w);
    }
  }
  return col;
}

struct Hit {
  vec2 uv;
  float d;
};

// Point de l'image qui, posé à la profondeur t, se projette en p.
// Déplacement : (t - pivot) * (T + dolly * (q - c)), résolu pour q.
vec2 unproject(vec2 p, float t, vec2 T) {
  float k = t - uPivot;
  return (p - k * (T - uDolly * uCenter)) / (1.0 + uDolly * k);
}

// Raymarch façon parallax occlusion mapping : on descend du plus proche au
// plus lointain ; la première surface rencontrée (profondeur lue ≥ profondeur
// supposée) est celle qu'on voit. Le proche occulte donc le lointain, et les
// bords découverts s'étirent en « épaisseur » au lieu de se déchirer.
Hit march(sampler2D dep, vec2 p, vec2 T, vec2 range, float jit) {
  Hit h;
  if (dot(T, T) < 1e-12 && abs(uDolly) < 1e-6) {
    h.uv = p;
    h.d = textureLod(dep, p, 0.0).r;
    return h;
  }
  float hi = range.y;
  float dt = (range.y - range.x) / float(uSteps);
  // Départ décalé d'une fraction de pas par pixel : les marches du
  // raymarch deviennent un grain invisible au lieu de lignes.
  float t = hi - dt * jit;
  vec2 q = unproject(p, t, T);
  float d = textureLod(dep, q, 0.0).r;
  float tPrev = hi;
  for (int i = 0; i < 48; i++) {
    if (i >= uSteps || d >= t) break;
    tPrev = t;
    t -= dt;
    q = unproject(p, t, T);
    d = textureLod(dep, q, 0.0).r;
  }
  // Affinage binaire entre le dernier pas au-dessus de la surface et le
  // premier en dessous.
  float a = t;
  float b = tPrev;
  for (int j = 0; j < 5; j++) {
    float m = 0.5 * (a + b);
    vec2 qm = unproject(p, m, T);
    float dm = textureLod(dep, qm, 0.0).r;
    if (dm >= m) {
      a = m;
      q = qm;
      d = dm;
    } else {
      b = m;
    }
  }
  h.uv = q;
  h.d = d;
  return h;
}

// --- Parallaxe par plans ------------------------------------------------------
// Chaque couche est un calque photographique ; un point d'écran p voit, sur la
// couche k, le point q tel que q projeté à SA profondeur tombe en p. La profondeur
// d'une couche est continue (prolongée sous ce qu'elle cache) : trois itérations
// de point fixe suffisent. Les couches se superposent de la plus lointaine à la
// plus proche ; ce qu'une couche proche découvre en glissant, la couche du dessous
// l'a (plaque nettoyée, ciel prolongé) : ni étirement, ni déchirure.
vec2 layerUV(vec2 p, vec2 T, int k, out float z) {
  z = k == 1 ? 0.3 : 0.6;
  vec2 q = p;
  for (int i = 0; i < 3; i++) {
    q = unproject(p, z, T);
    vec3 dd = textureLod(uLayD, q, 0.0).rgb;
    z = k == 1 ? dd.g : dd.b;
  }
  return unproject(p, z, T);
}

vec3 layered(vec2 p, vec2 T, vec2 gx, vec2 gy, out vec2 uvTop, out float dTop) {
  vec2 q0 = unproject(p, 0.0, T);
  vec3 col = textureGrad(uLay0, q0, gx, gy).rgb;
  dTop = 0.0;
  uvTop = q0;
  float z1;
  vec2 q1 = layerUV(p, T, 1, z1);
  vec4 c1 = textureGrad(uLay1, q1, gx, gy);
  // La matière qui coule (mer de nuages) vit dans la couche du décor.
  vec3 f1 = flowSample(uLay1, uFlowMaskA, q1, gx, gy, uFlowA);
  col = mix(col, f1, c1.a);
  dTop = mix(dTop, z1, c1.a);
  if (c1.a > 0.5) uvTop = q1;
  float z2;
  vec2 q2 = layerUV(p, T, 2, z2);
  vec4 c2 = textureGrad(uLay2, q2, gx, gy);
  col = mix(col, c2.rgb, c2.a);
  dTop = mix(dTop, z2, c2.a);
  if (c2.a > 0.5) uvTop = q2;
  return col;
}

// --- Courbes de niveau --------------------------------------------------------
// Altitude apparente reconstruite depuis la profondeur (hors ligne) ; les lignes
// sont tracées à l'écran (épaisseur constante en pixels, antialiasées) et collent
// à l'image : elles suivent la parallaxe. Un front monte du pied au sommet, les
// courbes s'allument derrière lui ; puis une impulsion lente remonte la face.
vec3 contours(vec3 col, vec2 uv, vec2 gx, vec2 gy) {
  if (uAltP.y <= 0.0) return col;
  vec2 a = textureLod(uAlt, uv, 0.0).rg;
  float H = a.r;
  float wgt = a.g;
  if (wgt < 0.01) return col;
  float t = H * uAltP.z;
  // Largeur d'un pixel en altitude : gradient de l'altitude dans l'image, projeté sur la
  // dérivée du cadrage (continue), et non dFdx du point trouvé par le raymarch (bruité).
  vec2 ts = 1.5 / vec2(textureSize(uAlt, 0));
  vec2 gH = vec2(textureLod(uAlt, uv + vec2(ts.x, 0.0), 0.0).r - textureLod(uAlt, uv - vec2(ts.x, 0.0), 0.0).r,
                 textureLod(uAlt, uv + vec2(0.0, ts.y), 0.0).r - textureLod(uAlt, uv - vec2(0.0, ts.y), 0.0).r) / (2.0 * ts);
  float fw = max((abs(dot(gH, gx)) + abs(dot(gH, gy))) * uAltP.z, 1e-4);
  float dd = abs(fract(t + 0.5) - 0.5);
  float line = 1.0 - smoothstep(0.7 * fw, 1.7 * fw, dd);
  // Une courbe maîtresse sur cinq, plus épaisse.
  float t5 = t / 5.0;
  float fw5 = fw / 5.0;
  float d5 = abs(fract(t5 + 0.5) - 0.5);
  float major = 1.0 - smoothstep(1.3 * fw5, 2.6 * fw5, d5);
  // Trop serrées (pente vue de face) : elles s'effacent plutôt que de griser.
  float dense = 1.0 - smoothstep(0.18, 0.4, fw);
  float shown = smoothstep(H - 0.002, H + 0.06, uAltP.x * 1.08);
  float front = exp(-pow((H - uAltP.x) * 26.0, 2.0)) * step(0.001, uAltP.x) * (1.0 - smoothstep(0.97, 1.0, uAltP.x));
  float pulse = exp(-pow((H - uAltP.w) * 14.0, 2.0)) * step(0.0, uAltP.w);
  float k = max(line * 0.7, major) * dense * wgt;
  // Encre bleu glacier qui assombrit la neige, plus une lueur au front et dans l'impulsion.
  // Trait sombre sur la neige, clair sur le rocher : il reste lisible partout.
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 ink = mix(vec3(0.5, 0.78, 1.0) * (0.25 + lum * 2.0), col * 0.22 + vec3(0.02, 0.07, 0.13), smoothstep(0.06, 0.25, lum));
  col = mix(col, ink, k * shown * uAltP.y * 0.85);
  // Les courbes maîtresses brillent un peu : le relief se lit même dans les ombres.
  col += vec3(0.3, 0.62, 0.95) * major * dense * wgt * shown * uAltP.y * 0.12;
  col += vec3(0.35, 0.75, 1.0) * k * uAltP.y * (front * 1.6 + pulse * 0.5 * shown);
  // Le relief s'éclaire en bande sous le front, comme un scanner.
  col += col * vec3(0.2, 0.45, 0.7) * front * wgt * uAltP.y * 0.5;
  return col;
}

// --- Coucher de soleil --------------------------------------------------------
float starField(vec2 uv, float asp) {
  vec2 g = uv * vec2(asp, 1.0) * 140.0;
  vec2 c = floor(g);
  float h = hash12(c);
  if (h < 0.86) return 0.0;
  vec2 o = vec2(hash12(c + 7.1), hash12(c + 3.3));
  float r = length(g - c - o);
  float tw = 0.65 + 0.35 * sin(uTime * (1.3 + h * 3.0) + h * 40.0);
  return exp(-r * r * 14.0) * (h - 0.86) * 7.0 * tw;
}

vec3 dusk(vec3 col, vec2 uv, float d, float asp) {
  if (uSun.w <= 0.0 && uDusk.x + uDusk.y + uDusk.z <= 0.0) return col;
  float sky = 1.0 - smoothstep(0.03, 0.07, d);
  float hz = uDusk.w;
  float above = clamp((hz - uv.y) / hz, 0.0, 1.0);          // 0 à l'horizon, 1 en haut
  float below = clamp((uv.y - hz) / (1.0 - hz), 0.0, 1.0);
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float g = uDusk.x;
  float b = uDusk.y;
  // Or -> rose : le ciel haut vire au mauve, la bande d'horizon rougit, la mer de nuages prend le rose.
  vec3 pink = lum * mix(vec3(1.5, 0.62, 0.48), vec3(1.05, 0.62, 0.95), smoothstep(0.0, 0.7, above));
  float cloud = (1.0 - sky) * (1.0 - smoothstep(0.12, 0.3, d)) * (1.0 - below * 0.6);
  col = mix(col, pink, g * (sky * 0.75 + cloud * 0.55 + (1.0 - sky) * (1.0 - cloud) * 0.3));
  col *= 1.0 - 0.32 * g;
  // Rose -> bleu : l'heure bleue, une lueur d'horizon qui s'éteint en dernier.
  float glowBand = exp(-pow(above * 5.0, 2.0)) * sky;
  vec3 blue = lum * mix(vec3(0.32, 0.42, 0.85), vec3(0.18, 0.26, 0.62), above) * 0.75;
  blue += vec3(0.55, 0.22, 0.18) * glowBand * 0.08 * (1.0 - smoothstep(0.6, 1.0, b));
  col = mix(col, blue, b * 0.88);
  col *= 1.0 - 0.25 * b;
  // Étoiles : dans le ciel seulement, de plus en plus nombreuses vers le haut.
  if (uDusk.z > 0.0) col += vec3(0.85, 0.9, 1.0) * starField(uv, asp) * sky * uDusk.z * smoothstep(0.05, 0.5, above) * 0.9;
  // Le soleil : disque aplati par la réfraction près de l'horizon, caché par tout ce qui n'est pas le ciel.
  if (uSun.w > 0.0) {
    vec2 sp = (uv - uSun.xy) * vec2(asp, 1.0);
    float squash = 1.0 + 0.25 * (1.0 - clamp((hz - uSun.y) / (uSun.z * 4.0), 0.0, 1.0));
    sp.y *= squash;
    float r = length(sp) / (uSun.z * asp);
    float disc = 1.0 - smoothstep(0.92, 1.0, r);
    float vis = (1.0 - smoothstep(hz - 0.0015, hz + 0.0015, uv.y)) * sky;
    float low = clamp((uSun.y - (hz - uSun.z * 6.0)) / (uSun.z * 6.0), 0.0, 1.0);
    vec3 sc = mix(vec3(1.0, 0.82, 0.55), vec3(1.0, 0.42, 0.16), low);
    col = mix(col, sc * 9.0 * uSun.w, disc * vis);
    // Halo : large dans le ciel, couché sur l'horizon et la mer de nuages.
    vec2 hp = (uv - uSun.xy) * vec2(asp, 1.0);
    float halo = exp(-length(hp * vec2(0.55, 1.6)) / (uSun.z * asp * 3.2));
    float wide = exp(-length(hp * vec2(0.4, 1.4)) / (uSun.z * asp * 14.0));
    col += sc * (halo * 1.0 + wide * 0.22) * uSun.w * (0.35 + 0.65 * sky);
  }
  return col;
}

// --- Lumière rasante ------------------------------------------------------------
vec3 sweepLight(vec3 col, vec2 uv, float d, vec3 n) {
  if (uSweep.z <= 0.0) return col;
  float band = exp(-pow((uv.x - uSweep.x) / uSweep.y, 2.0));
  float lam = max(dot(n, normalize(vec3(-0.85, -0.25, 0.45))), 0.0);
  float on = smoothstep(uSweep.w, uSweep.w + 0.08, d);
  col += (col * 2.2 + 0.015) * vec3(1.0, 0.62, 0.3) * band * (0.25 + lam) * on * uSweep.z;
  return col;
}

// Hauteur d'un point au-dessus du sol, pour le plan B : la profondeur moins
// celle du sol sur la même ligne de l'image (profil précalculé).
float heightB(vec2 uv, float d) {
  float g = textureLod(uGroundB, vec2(0.5, uv.y), 0.0).r;
  return clamp((d - g) / max(uHMaxB, 1e-3), 0.0, 1.0);
}

// Part du plan B en ce pixel (0..1), selon la transition. « fresh » : ce qui
// vient d'apparaître (bande juste derrière le front), pour la lueur.
float revealAmount(vec2 s, Hit hA, Hit hB, out float fresh) {
  fresh = 0.0;
  if (uTrans == 0) return uMix;
  float key;
  if (uTrans == 1) {
    // « rise » : B monte du pied vers le sommet de chaque structure, par
    // assises de pierres deux fois plus larges que hautes, en quinconce,
    // dans le repère de l'image (elles restent collées aux murs quand la
    // caméra bouge). La clé mêle la hauteur du pixel (front continu) et
    // celle du centre de sa pierre (pose pierre par pierre).
    vec2 cells = vec2(uNoiseScale * uAspectB * 0.5, uNoiseScale);
    vec2 gc = hB.uv * cells;
    float row = floor(gc.y);
    float bond = 0.5 * mod(row, 2.0);
    vec2 cell = floor(vec2(gc.x + bond, gc.y));
    vec2 cc = (cell + vec2(0.5 - bond, 0.5)) / cells;
    float dc = textureLod(uDepB, cc, 0.0).r;
    float h = heightB(hB.uv, hB.d);
    float hc = heightB(cc, dc);
    key = mix(h, hc, 0.5) * 0.86 + (1.0 - s.y) * 0.14;
    key += (hash12(cell) - 0.5) * uNoiseAmt;
    key += (vnoise(hB.uv * cells * 0.37) - 0.5) * uNoiseAmt * 0.5;
  } else if (uTrans == 2 || uTrans == 3) {
    key = uTrans == 2 ? 1.0 - hB.d : hB.d;
    key += (fbm3(hB.uv * vec2(uAspectB, 1.0) * uNoiseScale * 0.25) - 0.5) * uNoiseAmt;
  } else {
    float asp = uRes.x / uRes.y;
    vec2 far = max(uIris, 1.0 - uIris);
    key = length((s - uIris) * vec2(asp, 1.0)) / length(far * vec2(asp, 1.0));
    key += (fbm3(s * vec2(asp, 1.0) * uNoiseScale * 0.25) - 0.5) * uNoiseAmt;
  }
  key = clamp(key, 0.0, 1.0);
  float x = uMix * (1.0 + uSoft) - key;
  float r = smoothstep(0.0, max(uSoft, 1e-4), x);
  // Pas de lueur résiduelle aux extrémités : la transition finie est propre.
  fresh = r * (1.0 - smoothstep(uSoft, uSoft + 0.12, x)) * (1.0 - smoothstep(0.92, 1.0, uMix));
  return r;
}

// Normale grossière tirée de la pente de la profondeur : assez pour qu'un
// éclair modèle les volumes.
vec3 relief(sampler2D dep, vec2 uv) {
  vec2 ts = 2.0 / vec2(textureSize(dep, 0));
  float dx = textureLod(dep, uv + vec2(ts.x, 0.0), 0.0).r - textureLod(dep, uv - vec2(ts.x, 0.0), 0.0).r;
  float dy = textureLod(dep, uv + vec2(0.0, ts.y), 0.0).r - textureLod(dep, uv - vec2(0.0, ts.y), 0.0).r;
  vec2 g = vec2(dx, dy) / (2.0 * ts) * 0.035;
  return normalize(vec3(-g, 1.0));
}

void main() {
  vec2 s = vec2(gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y);
  float jit = ign(gl_FragCoord.xy);

  vec2 pA = uWinA.xy + s * uWinA.zw;
  vec2 pB = uWinB.xy + s * uWinB.zw;
  // Dérivées prises sur le cadrage (continu), pas sur le point trouvé par le
  // raymarch (discontinu aux bords des objets) : la mipmap reste juste.
  vec2 gxA = dFdx(pA);
  vec2 gyA = dFdy(pA);
  vec2 gxB = dFdx(pB);
  vec2 gyB = dFdy(pB);

  Hit hA;
  vec3 col;
  if (uLayOn > 0.5) {
    col = layered(pA, uShiftA, gxA, gyA, hA.uv, hA.d);
  } else {
    hA = march(uDepA, pA, uShiftA, uRangeA, jit);
    // La matière coule là où le clip ne la remplace pas (le masque du clip et celui du flux sont disjoints).
    col = flowSample(uColA, uFlowMaskA, hA.uv, gxA, gyA, uFlowA);
  }
  if (uVidOn.x > 0.0) col = mix(col, texture(uVidA, hA.uv).rgb, texture(uMaskA, hA.uv).r * uVidOn.x);
  col = contours(col, hA.uv, gxA, gyA);
  col = dusk(col, hA.uv, hA.d, uAspectA);
  if (uSweep.z > 0.0) col = sweepLight(col, hA.uv, hA.d, relief(uDepA, hA.uv));
  col = paintRoute(col, hA.uv, uAspectA, uRouteN.y);
  col = warmLights(col, hA.uv, uAspectA, uLightOn.x);
  float d = hA.d;
  float r = 0.0;
  Hit hB = hA;

  if (uMode == 1) {
    hB = march(uDepB, pB, uShiftB, uRangeB, jit);
    vec3 cB = flowSample(uColB, uFlowMaskB, hB.uv, gxB, gyB, uFlowB);
    if (uVidOn.y > 0.0) cB = mix(cB, texture(uVidB, hB.uv).rgb, texture(uMaskB, hB.uv).r * uVidOn.y);
    if (uSweep.z > 0.0) cB = sweepLight(cB, hB.uv, hB.d, relief(uDepB, hB.uv));
    cB = paintRoute(cB, hB.uv, uAspectB, uRouteN.z);
    cB = warmLights(cB, hB.uv, uAspectB, uLightOn.y);
    float fresh;
    r = revealAmount(s, hA, hB, fresh);
    col = mix(col, cB, r);
    d = mix(hA.d, hB.d, r);
    // Lueur du front : une lumière qui prend la texture (pierre chaude,
    // mortier frais), pas un aplat posé dessus.
    if (uGlow > 0.0) col += uGlowColor * (0.04 + col * 1.6) * (uGlow * fresh);
  }
  vec2 uvDom = r > 0.5 ? hB.uv : hA.uv;

  if (uFlash > 0.0) {
    vec3 n = r > 0.5 ? relief(uDepB, hB.uv) : relief(uDepA, hA.uv);
    vec3 L = normalize(vec3(uFlashPos - s, 0.45));
    float lam = max(dot(n, L), 0.0);
    float near = 0.25 + 0.75 * d * d;
    col += (col * 1.6 + 0.012) * uFlashColor * (uFlash * near * (0.3 + 0.95 * lam));
  }

  if (uFog > 0.0) {
    float den = uFogEnd - uFogStart;
    den = abs(den) < 1e-4 ? 1e-4 : den;
    float f = clamp((d - uFogStart) / den, 0.0, 1.0);
    f = f * f * (3.0 - 2.0 * f);
    if (uFogNoise > 0.0) {
      // Bancs de brume accrochés à l'image (ils suivent la parallaxe) et
      // qui dérivent lentement.
      vec2 fp = uvDom * vec2(3.2 * uAspectB, 3.2) + vec2(uTime * 0.035, uTime * 0.012);
      float n = fbm3(fp + 0.35 * vec2(fbm3(fp * 0.5 - uTime * 0.02), 0.0));
      f *= mix(1.0, smoothstep(0.2, 0.8, n) * 1.7, uFogNoise);
    }
    f = clamp(f * uFog, 0.0, 1.0);
    vec3 fogC = uFogColor + uFlashColor * (uFlash * 0.4);
    col = mix(col, fogC, f);
  }

  fragColor = vec4(col, d);
}
`,s=`${r}
uniform sampler2D uScene;
uniform vec2 uSceneSize;
uniform vec2 uDstSize;
uniform float uBokeh;

uniform float uFocus;
uniform float uBand;
uniform float uCocScale;
uniform float uCocMax;
float coc(float d) {
  float x = d - uFocus;
  return sign(x) * min(max(abs(x) - uBand, 0.0) * uCocScale, uCocMax);
}

out vec4 fragColor;

void main() {
  // Quatre prises bilinéaires aux quarts de l'empreinte du pixel : une
  // boîte correcte pour une réduction de 2 à 4.
  vec2 ratio = uSceneSize / uDstSize;
  vec2 c = gl_FragCoord.xy * ratio;
  vec2 o = 0.25 * ratio;
  vec4 s0 = texture(uScene, (c + vec2(-o.x, -o.y)) / uSceneSize);
  vec4 s1 = texture(uScene, (c + vec2(o.x, -o.y)) / uSceneSize);
  vec4 s2 = texture(uScene, (c + vec2(-o.x, o.y)) / uSceneSize);
  vec4 s3 = texture(uScene, (c + vec2(o.x, o.y)) / uSceneSize);
  // Le pixel réduit prend la profondeur du plus proche, et seules les
  // prises de même profondeur donnent leur couleur : un sujet net ne bave
  // pas dans le fond flou qui l'entoure (pas de halo).
  float dn = max(max(s0.a, s1.a), max(s2.a, s3.a));
  vec4 w = vec4(1.0) - smoothstep(vec4(0.015), vec4(0.05), vec4(dn) - vec4(s0.a, s1.a, s2.a, s3.a));
  vec3 col = (s0.rgb * w.x + s1.rgb * w.y + s2.rgb * w.z + s3.rgb * w.w) / max(dot(w, vec4(1.0)), 1e-4);
  float k = coc(dn);
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float boost = 1.0 + uBokeh * 4.0 * smoothstep(0.5, 1.3, lum) * smoothstep(1.0, 4.0, abs(k));
  fragColor = vec4(col * boost, k);
}
`,c=`${r}
uniform sampler2D uHalf;
uniform ivec2 uHalfSize;
out vec4 fragColor;

void main() {
  ivec2 base = ivec2(gl_FragCoord.xy) * 8;
  ivec2 last = uHalfSize - 1;
  float m = 0.0;
  for (int y = 0; y < 8; y++) {
    for (int x = 0; x < 8; x++) {
      m = max(m, texelFetch(uHalf, min(base + ivec2(x, y), last), 0).a);
    }
  }
  fragColor = vec4(m, 0.0, 0.0, 1.0);
}
`,l=`${r}
uniform sampler2D uTiles;
uniform ivec2 uTileCount;
uniform int uRadius;
out vec4 fragColor;

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float m = 0.0;
  for (int y = -4; y <= 4; y++) {
    for (int x = -4; x <= 4; x++) {
      int r = max(abs(x), abs(y));
      if (r > uRadius) continue;
      float v = texelFetch(uTiles, clamp(c + ivec2(x, y), ivec2(0), uTileCount - 1), 0).r;
      // Une tuile voisine ne compte que si son flou atteint celle-ci.
      if (v > float(max(r - 1, 0)) * 8.0) m = max(m, v);
    }
  }
  fragColor = vec4(m, 0.0, 0.0, 1.0);
}
`,u=`${r}
${a}
uniform sampler2D uHalf;
uniform sampler2D uTiles;
uniform vec2 uHalfSize;
uniform vec2 uTileUv;     // passage pixel demi-résolution → uv des tuiles
uniform int uSamples;
uniform float uCocMax;
out vec4 fragColor;

const float GOLDEN = 2.39996323;

void main() {
  vec2 texel = 1.0 / uHalfSize;
  vec2 uv = gl_FragCoord.xy * texel;
  vec4 c0 = texelFetch(uHalf, ivec2(gl_FragCoord.xy), 0);
  float cc = c0.a;
  float ac = abs(cc);
  // Noyau à la taille du plus grand flou qui peut atteindre ce pixel : le
  // sien, ou celui d'un objet proche et flou dans les tuiles voisines.
  float R = min(max(ac, texture(uTiles, gl_FragCoord.xy * uTileUv).r), uCocMax);
  if (R < 0.5) {
    fragColor = vec4(c0.rgb, 0.0);
    return;
  }

  float n = float(uSamples);
  float ring = 0.5 * R / sqrt(n);
  float rot = ign(gl_FragCoord.xy) * 6.2831853;
  vec3 acc = c0.rgb;
  float tot = 1.0;
  float nearHits = 0.0;

  for (int i = 0; i < 64; i++) {
    if (i >= uSamples) break;
    float fi = float(i);
    float r = R * sqrt((fi + 0.5) / n);
    float a = fi * GOLDEN + rot;
    vec4 s = textureLod(uHalf, uv + vec2(cos(a), sin(a)) * r * texel, 0.0);
    float cs = s.a;
    float acs = abs(cs);
    // Scatter-as-gather : un échantillon compte si son propre disque de
    // flou couvre ce pixel. Plus LOIN que le centre, il ne s'étend jamais
    // au-delà du flou du centre : un fond flou ne bave pas sur un sujet net
    // posé devant lui. Plus PROCHE, il bave librement (c'est la bonne
    // physique : l'objet flou du premier plan voile ce qui est derrière).
    float eff = cs < cc ? min(acs, ac * 2.0) : acs;
    float m = smoothstep(r - ring, r + ring, eff);
    // Les échantillons qui ne comptent pas rendent la moyenne courante : ils
    // ne diluent pas le résultat (Gustafsson).
    acc += mix(acc / tot, s.rgb, m);
    tot += 1.0;
    if (cs > cc + 0.5 && cs > 0.0) nearHits += m;
  }
  // Alpha : part du premier plan flou qui déborde ici ; la composition s'en
  // sert pour quitter l'image nette même là où le pixel lui-même est net.
  fragColor = vec4(acc / tot, clamp(nearHits / n * 3.0, 0.0, 1.0));
}
`,d=`${r}
uniform sampler2D uSrc;
uniform vec2 uSrcSize;
uniform vec2 uDstSize;
uniform float uThreshold;   // < 0 : pas de seuil
out vec4 fragColor;

void main() {
  vec2 ratio = uSrcSize / uDstSize;
  vec2 c = gl_FragCoord.xy * ratio / uSrcSize;
  vec2 o = 0.5 * ratio / uSrcSize;
  vec3 s = texture(uSrc, c).rgb * 4.0;
  s += texture(uSrc, c + vec2(-o.x, -o.y)).rgb;
  s += texture(uSrc, c + vec2(o.x, -o.y)).rgb;
  s += texture(uSrc, c + vec2(-o.x, o.y)).rgb;
  s += texture(uSrc, c + vec2(o.x, o.y)).rgb;
  s *= 0.125;
  if (uThreshold >= 0.0) {
    float l = max(max(s.r, s.g), s.b);
    s *= smoothstep(uThreshold, uThreshold + 0.45, l);
  }
  fragColor = vec4(s, 1.0);
}
`,f=`${r}
uniform sampler2D uSrc;     // niveau inférieur (plus petit)
uniform sampler2D uBase;    // niveau courant
uniform vec2 uSrcSize;
uniform vec2 uDstSize;
out vec4 fragColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uDstSize;
  vec2 o = 1.0 / uSrcSize;
  // Tente 3×3 : un agrandissement sans marches.
  vec3 s = texture(uSrc, uv).rgb * 4.0;
  s += (texture(uSrc, uv + vec2(o.x, 0.0)).rgb + texture(uSrc, uv - vec2(o.x, 0.0)).rgb
      + texture(uSrc, uv + vec2(0.0, o.y)).rgb + texture(uSrc, uv - vec2(0.0, o.y)).rgb) * 2.0;
  s += texture(uSrc, uv + o).rgb + texture(uSrc, uv - o).rgb
     + texture(uSrc, uv + vec2(o.x, -o.y)).rgb + texture(uSrc, uv + vec2(-o.x, o.y)).rgb;
  fragColor = vec4(texture(uBase, uv).rgb + s / 16.0, 1.0);
}
`,p=`${r}
${a}
uniform sampler2D uScene;
uniform sampler2D uBlur;
uniform sampler2D uBloom;
uniform vec2 uRes;
uniform vec2 uBlurSize;
uniform int uDofOn;
uniform float uFocus;
uniform float uBand;
uniform float uCocFull;     // px pleine résolution par unité de profondeur
uniform float uHalation;
uniform vec3 uHalationColor;

uniform float uExposure;
uniform vec3 uWhite;        // gains de balance des blancs (température, teinte)
uniform float uContrast;
uniform float uSaturation;
uniform vec3 uShadows;
uniform vec3 uHighlights;
uniform vec3 uLift;
uniform float uVignette;
uniform float uGrain;
uniform float uGrainScale;  // px physiques par grain
uniform float uGrainSeed;
out vec4 fragColor;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

// Épaule douce au-dessus de 0,9 : l'éclair et les halos dépassent 1 sans
// se couper net ; en dessous, l'image générée reste intacte.
vec3 shoulder(vec3 c) {
  vec3 k = vec3(0.9);
  vec3 e = max(c - k, 0.0);
  return min(c, k) + (1.0 - k) * (1.0 - exp(-e / (1.0 - k)));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec4 sc = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0);
  vec3 col = sc.rgb;

  if (uDofOn == 1) {
    // Tente de quatre prises sur le flou : lisse la spirale de collecte.
    vec2 bt = 1.0 / uBlurSize;
    vec4 b = 0.25 * (texture(uBlur, uv + vec2(-0.6, -0.6) * bt) + texture(uBlur, uv + vec2(0.6, -0.6) * bt)
                   + texture(uBlur, uv + vec2(-0.6, 0.6) * bt) + texture(uBlur, uv + vec2(0.6, 0.6) * bt));
    float k = max(abs(sc.a - uFocus) - uBand, 0.0) * uCocFull;
    float t = max(smoothstep(0.6, 2.2, k), b.a);
    col = mix(col, b.rgb, t);
  }

  if (uHalation > 0.0) {
    col += texture(uBloom, uv).rgb * uHalationColor * (uHalation * 0.35);
  }

  // Étalonnage, en lumière linéaire.
  col *= exp2(uExposure) * uWhite;
  float Y = max(luma(col), 1e-5);
  col *= 0.18 * pow(Y / 0.18, uContrast) / Y;
  Y = luma(col);
  col = max(mix(vec3(Y), col, uSaturation), 0.0);
  float Yp = sqrt(clamp(Y, 0.0, 1.0));
  col *= mix(vec3(1.0), uShadows, 1.0 - smoothstep(0.0, 0.5, Yp));
  col *= mix(vec3(1.0), uHighlights, smoothstep(0.45, 1.0, Yp));
  vec2 vq = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  col *= 1.0 - uVignette * smoothstep(0.25, 1.05, length(vq) * 1.15);
  col = shoulder(col);

  vec3 s = toSrgb(col);
  s += uLift * (1.0 - s);

  if (uGrain > 0.0) {
    // Grain en grumeaux d'environ un pixel CSS, plus fort dans les tons
    // moyens (comme une émulsion), renouvelé 24 fois par seconde.
    vec2 gp = gl_FragCoord.xy / uGrainScale + vec2(uGrainSeed * 37.13, uGrainSeed * 91.71);
    float g = vnoise(gp) + vnoise(gp * 1.93 + 11.7) * 0.5 - 0.75;
    float ys = dot(s, vec3(0.2126, 0.7152, 0.0722));
    float mask = sqrt(clamp(4.0 * ys * (1.0 - ys), 0.0, 1.0)) * 0.8 + 0.2;
    s += g * uGrain * 0.16 * mask;
  }

  // Tramage triangulaire d'un demi-niveau : les ciels générés ont des aplats
  // en escalier que la quantification sur 8 bits aggraverait.
  float n1 = hash12(gl_FragCoord.xy + 0.37);
  float n2 = hash12(gl_FragCoord.xy * 1.31 + 71.9);
  s += (n1 + n2 - 1.0) / 255.0;

  fragColor = vec4(s, 1.0);
}
`,m=`
uniform sampler2D uPlateDepth;
uniform vec2 uPlateSize;
uniform vec4 uPlateFocus;   // focus, demi-bande nette, px par unité, rayon max
float plateDepth(vec2 fragCoord) {
  return texture(uPlateDepth, fragCoord / uPlateSize).a;
}
float plateVisibility(vec2 fragCoord, float z, float softness) {
  return smoothstep(-softness, softness, z - plateDepth(fragCoord));
}
float plateCoc(float z) {
  return min(max(abs(z - uPlateFocus.x) - uPlateFocus.y, 0.0) * uPlateFocus.z, uPlateFocus.w);
}
`,h=class{gl;handle;loc=new Map;constructor(e,t){this.gl=e,this.handle=t}at(e){let t=this.loc.get(e);return t===void 0&&(t=this.gl.getUniformLocation(this.handle,e),this.loc.set(e,t)),t}use(){return this.gl.useProgram(this.handle),this}f(e,t,n,r,i){let a=this.at(e);if(a===null)return this;let o=this.gl;return n===void 0?o.uniform1f(a,t):r===void 0?o.uniform2f(a,t,n):i===void 0?o.uniform3f(a,t,n,r):o.uniform4f(a,t,n,r,i),this}v3(e,t){let n=this.at(e);return n!==null&&this.gl.uniform3f(n,t[0],t[1],t[2]),this}i(e,t,n){let r=this.at(e);return r===null||(n===void 0?this.gl.uniform1i(r,t):this.gl.uniform2i(r,t,n)),this}tex(e,t,n){let r=this.gl;r.activeTexture(r.TEXTURE0+t),r.bindTexture(r.TEXTURE_2D,n);let i=this.at(e);return i!==null&&r.uniform1i(i,t),this}dispose(){this.gl.deleteProgram(this.handle)}};function g(e,t,n){let r=(t,r)=>{let i=e.createShader(t);return i?(e.shaderSource(i,r),e.compileShader(i),!e.getShaderParameter(i,e.COMPILE_STATUS)&&!e.isContextLost()?(console.error(`[plate] compilation (${n}) :`,e.getShaderInfoLog(i)),e.deleteShader(i),null):i):null},a=r(e.VERTEX_SHADER,i),o=r(e.FRAGMENT_SHADER,t);if(!a||!o)return null;let s=e.createProgram();return s?(e.attachShader(s,a),e.attachShader(s,o),e.linkProgram(s),e.deleteShader(a),e.deleteShader(o),!e.getProgramParameter(s,e.LINK_STATUS)&&!e.isContextLost()?(console.error(`[plate] édition de liens (${n}) :`,e.getProgramInfoLog(s)),e.deleteProgram(s),null):new h(e,s)):null}function _(e,t,n,r){let i=e.createTexture(),a=e.createFramebuffer();if(!i||!a)return null;e.bindTexture(e.TEXTURE_2D,i),e.texStorage2D(e.TEXTURE_2D,1,r===`rgba16f`?e.RGBA16F:e.R16F,t,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.bindFramebuffer(e.FRAMEBUFFER,a),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,i,0);let o=e.checkFramebufferStatus(e.FRAMEBUFFER)===e.FRAMEBUFFER_COMPLETE;return e.bindFramebuffer(e.FRAMEBUFFER,null),o?{fbo:a,tex:i,w:t,h:n,format:r}:(e.deleteFramebuffer(a),e.deleteTexture(i),null)}function v(e,t){t&&(e.deleteFramebuffer(t.fbo),e.deleteTexture(t.tex))}function y(e,t,n){let r=e.createTexture();if(!r)return null;let i=Math.floor(Math.log2(Math.max(t.width,t.height)))+1;return e.bindTexture(e.TEXTURE_2D,r),w(e),e.texStorage2D(e.TEXTURE_2D,i,e.SRGB8_ALPHA8,t.width,t.height),e.texSubImage2D(e.TEXTURE_2D,0,0,0,e.RGBA,e.UNSIGNED_BYTE,t),e.generateMipmap(e.TEXTURE_2D),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),n>1&&e.texParameterf(e.TEXTURE_2D,34046,n),r}function ee(e,t){let n=e.createTexture();return n?(e.bindTexture(e.TEXTURE_2D,n),w(e),e.texImage2D(e.TEXTURE_2D,0,e.R8,e.RED,e.UNSIGNED_BYTE,t),C(e),n):null}function b(e,t,n,r){let i=e.createTexture();if(!i)return null;let a=new Uint16Array(r.length);for(let e=0;e<r.length;e++)a[e]=oe(r[e]);return e.bindTexture(e.TEXTURE_2D,i),w(e),e.pixelStorei(e.UNPACK_ALIGNMENT,2),e.texImage2D(e.TEXTURE_2D,0,e.R16F,t,n,0,e.RED,e.HALF_FLOAT,a),e.pixelStorei(e.UNPACK_ALIGNMENT,4),C(e),i}function te(e,t){let n=e.createTexture();return n?(e.bindTexture(e.TEXTURE_2D,n),w(e),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,e.RGBA,e.UNSIGNED_BYTE,t),C(e),n):null}function ne(e,t,n,r){let i=e.createTexture();return i?(e.bindTexture(e.TEXTURE_2D,i),w(e),e.pixelStorei(e.UNPACK_ALIGNMENT,2),e.texImage2D(e.TEXTURE_2D,0,e.RG16F,t,n,0,e.RG,e.HALF_FLOAT,r),e.pixelStorei(e.UNPACK_ALIGNMENT,4),C(e),i):null}function x(e){return oe(e)}function re(e,t,n,r){let i=e.createTexture();return i?(e.bindTexture(e.TEXTURE_2D,i),w(e),e.pixelStorei(e.UNPACK_ALIGNMENT,1),e.texImage2D(e.TEXTURE_2D,0,e.R8,t,n,0,e.RED,e.UNSIGNED_BYTE,r),e.pixelStorei(e.UNPACK_ALIGNMENT,4),C(e),i):null}function S(e,t){let n=e.createTexture();return n?(e.bindTexture(e.TEXTURE_2D,n),w(e),e.texImage2D(e.TEXTURE_2D,0,e.SRGB8_ALPHA8,1,1,0,e.RGBA,e.UNSIGNED_BYTE,t),C(e),n):null}function C(e){e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE)}function w(e){e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!1),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.NONE)}var ie=new Float32Array(1),ae=new Uint32Array(ie.buffer);function oe(e){ie[0]=e;let t=ae[0],n=t>>>16&32768,r=(t>>>23&255)-127+15,i=t&8388607;return r<=0?r<-10?n:(i=(i|8388608)>>1-r,n|i+4096>>13):r>=31||(i+=4096,i&8388608&&(i=0,r+=1,r>=31))?n|31744:n|r<<10|i>>13}var se=256;async function ce(e,t){let n=async e=>{let n=await fetch(e,{signal:t});if(!n.ok)throw Error(`${e} : HTTP ${n.status}`);return n.blob()},[r,i]=await Promise.all([n(e.color),e.depth?n(e.depth):Promise.resolve(null)]);return{color:r,depth:i}}async function le(e,t){try{return await createImageBitmap(e,{premultiplyAlpha:`none`,colorSpaceConversion:t?`none`:`default`,imageOrientation:`none`})}catch(t){if(t instanceof TypeError)return createImageBitmap(e);throw t}}function ue(e,t){if(typeof OffscreenCanvas<`u`){let n=new OffscreenCanvas(e,t).getContext(`2d`,{willReadFrequently:!0});if(n)return n}let n=document.createElement(`canvas`);n.width=e,n.height=t;let r=n.getContext(`2d`,{willReadFrequently:!0});if(!r)throw Error(`canvas 2D indisponible`);return r}function T(e,t,n){let r=ue(t,n);return r.imageSmoothingEnabled=!0,r.imageSmoothingQuality=`high`,r.drawImage(e,0,0,t,n),r.getImageData(0,0,t,n).data}async function de(e,t){let[n,r]=await Promise.all([le(e.color,!1),e.depth?le(e.depth,!0):Promise.resolve(null)]),i=null,a=null,o;if(!r)o={w:1,h:1,data:new Float32Array([.5])};else if(t.depth16){let e=r.width,t=r.height,n=T(r,e,t),i=new Float32Array(e*t);for(let r=0;r<e*t;r++)i[r]=(n[r*4]*256+n[r*4+1])/65535;a={w:e,h:t,data:i},o=E(i,e,t),r.close()}else{i=r;let e=Math.min(se,r.width),t=Math.max(1,Math.round(e*r.height/r.width)),n=T(r,e,t),a=new Float32Array(e*t);for(let r=0;r<e*t;r++)a[r]=n[r*4]/255;o={w:e,h:t,data:a}}let{ground:s,hMax:c}=O(o);return{color:n,depth8:i,depth16:a,cpu:o,ground:s,hMax:c,range:D(o)}}function E(e,t,n){let r=Math.min(se,t),i=Math.max(1,Math.round(r*n/t)),a=new Float32Array(r*i);for(let o=0;o<i;o++)for(let s=0;s<r;s++)a[o*r+s]=e[Math.min(n-1,Math.floor((o+.5)*n/i))*t+Math.min(t-1,Math.floor((s+.5)*t/r))];return{w:r,h:i,data:a}}function D(e){let t=1,n=0;for(let r=0;r<e.data.length;r++){let i=e.data[r];i<t&&(t=i),i>n&&(n=i)}return[Math.max(0,t-.03),Math.min(1,n+.03)]}function O(e){let{w:t,h:n,data:r}=e,i=new Uint8Array(n),a=new Float32Array(t),o=new Float32Array(n);for(let e=0;e<n;e++)a.set(r.subarray(e*t,e*t+t)),a.sort(),o[e]=a[Math.floor(t*.25)];let s=new Float32Array(n);for(let e=0;e<n;e++){let t=0,r=0;for(let i=-2;i<=2;i++){let a=e+i;a<0||a>=n||(t+=o[a],r++)}s[e]=t/r,i[e]=Math.round(Math.min(Math.max(s[e],0),1)*255)}let c=[];for(let e=0;e<n;e++)for(let n=0;n<t;n+=2)c.push(Math.max(r[e*t+n]-s[e],0));return c.sort((e,t)=>e-t),{ground:i,hMax:Math.max(c[Math.floor(c.length*.99)]??.1,.02)}}function k(e,t,n){let{w:r,h:i,data:a}=e,o=Math.min(Math.max(t*r-.5,0),r-1),s=Math.min(Math.max(n*i-.5,0),i-1),c=Math.floor(o),l=Math.floor(s),u=Math.min(c+1,r-1),d=Math.min(l+1,i-1),f=o-c,p=s-l,m=a[l*r+c],h=a[l*r+u],g=a[d*r+c],_=a[d*r+u];return(m*(1-f)+h*f)*(1-p)+(g*(1-f)+_*f)*p}var fe=e=>Math.min(Math.max(e,0),1);function pe(e,t,n,r,i,a,o){let s=t/Math.max(n,1),c=r/Math.max(i,1),l=1,u=1;s>c?u=c/s:l=s/c;let d=1/(Math.max(e.zoom,1)*(1+2*Math.max(e.overscan,0)));l*=d,u*=d;let f=fe(e.centerX),p=fe(e.centerY),m=Math.min(t,n),h=-a*e.parallax*m/Math.max(t,1)*l,g=-o*e.parallax*m/Math.max(n,1)*u;return{ox:f*(1-l),oy:p*(1-u),sx:l,sy:u,tx:h,ty:g,dolly:e.dolly,cx:f,cy:p,pivot:e.pivot}}function A(e,t,n,r){let i=r-e.pivot,a=t+i*(e.tx+e.dolly*(t-e.cx)),o=n+i*(e.ty+e.dolly*(n-e.cy));return[(a-e.ox)/e.sx,(o-e.oy)/e.sy]}function j(e,t,n,r,i){let a=e.ox+r*e.sx,o=e.oy+i*e.sy,s=t=>{let n=t-e.pivot,r=1+e.dolly*n;return[(a-n*(e.tx-e.dolly*e.cx))/r,(o-n*(e.ty-e.dolly*e.cy))/r]};if(Math.abs(e.tx)+Math.abs(e.ty)<1e-9&&Math.abs(e.dolly)<1e-9)return{u:a,v:o,depth:k(t,a,o)};let c=(n[1]-n[0])/48,l=n[1],u=l,d=s(l),f=k(t,d[0],d[1]);for(let e=0;e<48&&f<l;e++)u=l,l-=c,d=s(l),f=k(t,d[0],d[1]);let p=l,m=u;for(let e=0;e<8;e++){let e=.5*(p+m),n=s(e),r=k(t,n[0],n[1]);r>=e?(p=e,d=n,f=r):m=e}return{u:d[0],v:d[1],depth:f}}function me(e,t,n){if(t===0)return[0,0];let r=e*n*2*Math.PI,i=.72*Math.sin(r/23+.4)+.28*Math.sin(r/9.7+1.9),a=.62*Math.sin(r/29+2.2)+.38*Math.sin(r/13+.7);return[i*t,a*t*.6]}var M=Object.freeze({a:0,b:1,mix:0,transition:`fade`,softness:.15,noiseScale:28,noiseAmount:.25,irisX:.5,irisY:.5,glow:0,glowColor:[1,.74,.46],centerX:.5,centerY:.5,zoom:1,overscan:.04,panX:0,panY:0,parallax:.03,pivot:.5,dolly:0,drift:0,driftSpeed:1,focus:.5,focusBand:.06,aperture:0,bokeh:.5,fogColor:[.74,.77,.8],fog:0,fogStart:.6,fogEnd:0,fogNoise:0,flash:0,flashColor:[.82,.88,1],flashX:.5,flashY:-.15,exposure:0,contrast:1,saturation:1,temperature:0,tint:0,shadows:[1,1,1],highlights:[1,1,1],lift:[0,0,0],vignette:0,grain:0,grainSize:1,halation:0,halationColor:[1,.46,.26]}),N=new Set([`exposure`,`contrast`,`saturation`,`temperature`,`tint`,`shadows`,`highlights`,`lift`,`vignette`,`grain`,`grainSize`,`halationColor`]),he=e=>{let t=0,n=r=>{t=requestAnimationFrame(n),e(r/1e3)};return t=requestAnimationFrame(n),()=>cancelAnimationFrame(t)},P=[{steps:10,samples:24,scale:.8,dof:.34},{steps:12,samples:28,scale:1,dof:.4},{steps:16,samples:40,scale:1,dof:.5},{steps:24,samples:64,scale:1,dof:.5}],F={fade:0,rise:1,"depth-near":2,"depth-far":3,iris:4},ge=40,I=[],L=[];for(let e of Object.keys(M)){let t=M[e];typeof t==`number`?I.push(e):Array.isArray(t)&&L.push(e)}var R=(e,t,n)=>Math.min(Math.max(e,t),n);function _e(e){let t=R(e,0,1);return t<=.04045?t/12.92:((t+.055)/1.055)**2.4}function z(e){return[_e(e[0]),_e(e[1]),_e(e[2])]}function ve(e,t){let n=R(e,-1,1),r=R(t,-1,1),i=1+.2*n+.05*r,a=1+.02*n-.12*r,o=1-.24*n+.05*r,s=.2126*i+.7152*a+.0722*o;return[i/s,a/s,o/s]}var ye=class{canvas;gl;state;shots;ready;stats={fps:0,frameMs:0,gpuMs:NaN,cpuMs:0,level:3,width:0,height:0,dofWidth:0,dofHeight:0,samples:0,steps:0,frames:0};ok=!1;options;records;programs=null;vao=null;dummyColor=null;dummyDepth=null;targets=new Map;aniso=1;generation=0;resolveReady;rejectReady;readySettled=!1;readyPending=!1;cssW=1;cssH=1;W=1;H=1;dpr=1;lastDpr=0;needsResize=!0;visible=!0;destroyed=!1;lost=!1;staticMode=!1;reducedMotion;forceDraw=!1;dirtyFull=!0;dirtyComposite=!0;snap=new Float64Array(I.length+L.length*3).fill(NaN);snapTransition=``;grainFrame=-1;effPan=[0,0];lastTime=0;overlayTime=NaN;quality;level=3;maxLevel=3;lastLevelChange=0;raises=0;lastDraw=0;fpsWindowStart=0;fpsCount=0;baseInterval=1e3/60;lastTick=0;continuous=0;timerExt=null;queries=[];activeQuery=null;gpuSamples=0;gpuWarmup=0;overSince=0;overlays=[];abort=new AbortController;cleanups=[];tickQueued=!1;constructor(e,t,n){this.canvas=e,this.gl=t,this.options=n,this.shots=n.shots.slice(),this.state=structuredClone(M),this.shots.length<2&&(this.state.b=0),n.initial&&this.set(n.initial),this.records=this.shots.map(()=>({status:`idle`,promise:null,blobs:null,color:null,depth:null,ground:null,w:1,h:1,cpu:null,range:[0,1],hMax:.2,video:null,videoTex:null,videoOk:!1,videoTime:-1,maskTex:null,maskBmp:null,videoAmount:1,route:null,routeN:0,flowBmp:null,flowTex:null,flow:[0,0,7],layBmp:null,layTex:null,layDBmp:null,layDTex:null,altData:null,altTex:null}));let r=window.matchMedia(`(prefers-reduced-motion: reduce)`);if(this.reducedMotion=n.reducedMotion??r.matches,n.reducedMotion===void 0){let e=()=>{this.reducedMotion=r.matches,this.dirtyFull=!0};r.addEventListener(`change`,e),this.cleanups.push(()=>r.removeEventListener(`change`,e))}let i=window.matchMedia(`(pointer: coarse)`).matches;if(this.quality=n.quality??`auto`,this.maxLevel=i?2:3,this.level=this.levelFor(this.quality),this.ready=new Promise((e,t)=>{this.resolveReady=e,this.rejectReady=t}),this.ready.catch(()=>{}),!this.initGpu())return;this.ok=!0,e.dataset.plate=`loading`;let a=e=>{e.preventDefault(),this.lost=!0,this.dropGpu()},o=()=>{if(this.lost=!1,this.initGpu()){this.generation++;for(let[e,t]of this.records.entries())t.blobs&&t.status!==`error`&&(t.status=`loading`,t.promise=this.decodeAndUpload(e,t.blobs).catch(e=>{t.status=`error`,console.warn(`[plate] plan non restauré :`,e)}));this.invalidate()}};e.addEventListener(`webglcontextlost`,a),e.addEventListener(`webglcontextrestored`,o),this.cleanups.push(()=>{e.removeEventListener(`webglcontextlost`,a),e.removeEventListener(`webglcontextrestored`,o)});let s=new ResizeObserver(()=>{this.needsResize=!0,this.dirtyFull=!0});s.observe(e),this.cleanups.push(()=>s.disconnect());let c=new IntersectionObserver(e=>{for(let t of e)this.visible=t.isIntersecting},{rootMargin:`10% 0px`});c.observe(e),this.cleanups.push(()=>c.disconnect());let l=()=>{document.hidden||(this.dirtyComposite=!0)};document.addEventListener(`visibilitychange`,l),this.cleanups.push(()=>document.removeEventListener(`visibilitychange`,l));let u=this.index(this.state.a),d=this.index(this.state.b),f=[this.load(u)];this.state.mix>0&&d!==u&&f.push(this.load(d)),Promise.all(f).then(()=>{this.readyPending=!0,this.forceDraw=!0,this.invalidate(),this.options.autoRender===!1&&this.render(this.lastTime),setTimeout(()=>{this.destroyed||this.load(this.index(this.state.b)).catch(()=>{})},120)},e=>{this.canvas.dataset.plate=`error`,this.settleReady(e instanceof Error?e:Error(String(e)))}),n.autoRender!==!1&&this.cleanups.push(he(e=>{this.tickQueued||(this.tickQueued=!0,queueMicrotask(()=>{this.tickQueued=!1,this.render(e)}))}))}set(e){let t=this.state;for(let[n,r]of Object.entries(e))if(!(r===void 0||!(n in M))){if(Array.isArray(r)){let e=t[n];e[0]=Number(r[0]),e[1]=Number(r[1]),e[2]=Number(r[2])}else t[n]=n===`transition`?r in F?r:`fade`:Number(r)}this.ok&&(e.a!==void 0||e.b!==void 0)&&(this.load(this.index(this.state.a)).catch(()=>{}),this.load(this.index(this.state.b)).catch(()=>{}))}invalidate(){this.dirtyFull=!0,this.dirtyComposite=!0}index(e){let t=this.shots.length;return R(Math.round(Number.isFinite(e)?e:0),0,t-1)}diffState(){let e=this.state,t=0;for(let n of I){let r=e[n];r!==this.snap[t]&&(N.has(n)?this.dirtyComposite=!0:this.dirtyFull=!0,this.snap[t]=r),t++}for(let n of L){let r=e[n];for(let e=0;e<3;e++){let i=r[e];i!==this.snap[t]&&(N.has(n)?this.dirtyComposite=!0:this.dirtyFull=!0,this.snap[t]=i),t++}}this.state.transition!==this.snapTransition&&(this.snapTransition=this.state.transition,this.dirtyFull=!0)}isLoaded(e){return this.records[this.index(e)]?.status===`ready`}preload(e){return this.load(this.index(e))}load(e){let t=this.records[e];if(!t)return Promise.reject(Error(`plan ${e} inexistant`));if(t.promise)return t.promise;t.status=`loading`;let n=this.shots[e];return t.promise=ce(n,this.abort.signal).then(n=>(t.blobs=n,this.decodeAndUpload(e,n))).catch(r=>{t.status=`error`;let i=r instanceof Error?r:Error(String(r));throw!this.destroyed&&i.name!==`AbortError`&&(this.options.onError?.(i,e),console.warn(`[plate] plan ${n.label??e} non chargé :`,i.message)),i}),t.promise}async decodeAndUpload(e,t){let n=this.records[e],r=this.shots[e],i=this.generation,a=await de(t,r);if(this.destroyed||this.lost||i!==this.generation){a.color.close(),a.depth8?.close();return}let o=this.gl;n.color=y(o,a.color,this.aniso),n.w=a.color.width,n.h=a.color.height,a.color.close(),a.depth8?(n.depth=ee(o,a.depth8),a.depth8.close()):n.depth=a.depth16?b(o,a.depth16.w,a.depth16.h,a.depth16.data):re(o,1,1,new Uint8Array([128])),n.ground=re(o,1,a.ground.length,a.ground),n.cpu=a.cpu,n.range=a.range,n.hMax=a.hMax,n.status=`ready`,this.invalidate()}settleReady(e){this.readySettled||(this.readySettled=!0,e?this.rejectReady(e):this.resolveReady())}initGpu(){let e=this.gl;if(!e.getExtension(`EXT_color_buffer_float`))return!1;let t=e.getExtension(`EXT_texture_filter_anisotropic`);this.aniso=t?Math.min(4,e.getParameter(t.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):1,this.timerExt=e.getExtension(`EXT_disjoint_timer_query_webgl2`),this.queries=[],this.activeQuery=null,this.gpuWarmup=0;let n=g(e,o,`scène`),r=g(e,s,`préfiltre`),i=g(e,c,`tuiles`),a=g(e,l,`dilatation`),m=g(e,u,`collecte`),h=g(e,d,`réduction`),_=g(e,f,`agrandissement`),v=g(e,p,`composition`);return!n||!r||!i||!a||!m||!h||!_||!v?!1:(this.programs={scene:n,prefilter:r,tile:i,dilate:a,gather:m,down:h,up:_,composite:v},this.vao=e.createVertexArray(),this.dummyColor=S(e,new Uint8Array([0,0,0,255])),this.dummyDepth=re(e,1,1,new Uint8Array([128])),this.targets.clear(),!0)}dropGpu(){this.programs=null,this.vao=null,this.dummyColor=null,this.dummyDepth=null,this.targets.clear(),this.queries=[],this.activeQuery=null;for(let e of this.records)e.color=null,e.depth=null,e.ground=null,e.videoTex=null,e.maskTex=null,e.flowTex=null,e.layTex=null,e.layDTex=null,e.altTex=null,e.videoOk=!1}target(e,t,n,r){let i=this.targets.get(e);if(i&&i.w===t&&i.h===n)return i;v(this.gl,i??null);let a=_(this.gl,Math.max(1,t),Math.max(1,n),r);if(!a)throw Error(`[plate] cible ${e} impossible`);return this.targets.set(e,a),a}levelFor(e){return e===`low`?1:e===`medium`?2:e===`high`?3:this.maxLevel}setQuality(e){this.quality=e,this.setLevel(this.levelFor(e)),this.raises=0}setLevel(e){let t=R(e,0,3);t!==this.level&&(this.level=t,this.lastLevelChange=performance.now(),this.stats.gpuMs=NaN,this.gpuSamples=0,this.gpuWarmup=7,this.overSince=0,this.needsResize=!0,this.invalidate())}resize(){let e=window.matchMedia(`(pointer: coarse)`).matches,t=this.options.maxDpr??(e?1.25:1.5),n=R(this.options.renderScale??1,.3,1)*P[this.level].scale;this.lastDpr=window.devicePixelRatio||1,this.dpr=Math.min(this.lastDpr,t)*n,this.cssW=Math.max(1,this.canvas.clientWidth),this.cssH=Math.max(1,this.canvas.clientHeight);let r=Math.max(1,Math.round(this.cssW*this.dpr)),i=Math.max(1,Math.round(this.cssH*this.dpr));(this.canvas.width!==r||this.canvas.height!==i)&&(this.canvas.width=r,this.canvas.height=i),this.W=r,this.H=i,this.needsResize=!1,this.invalidate()}render(e){if(this.destroyed||this.lost||!this.programs)return;let t=performance.now(),n=e??t/1e3;this.lastTime=n,this.trackTick(t);let r=this.pair();if(!r||!this.forceDraw&&(!this.visible||document.hidden))return;(this.needsResize||(window.devicePixelRatio||1)!==this.lastDpr)&&this.resize(),this.diffState();let i=!this.reducedMotion&&!this.staticMode,a=this.state;if(i){if((a.drift!==0||a.fogNoise>0&&a.fog>0)&&(this.dirtyFull=!0),a.grain>0){let e=Math.floor(n*24);e!==this.grainFrame&&(this.grainFrame=e,this.dirtyComposite=!0)}for(let e of this.overlays)e.animating?.()&&(this.dirtyComposite=!0);this.post&&(this.dirtyComposite=!0);for(let e of[r.A,r.B])e?.video&&!e.video.paused&&e.videoAmount>0&&(this.dirtyFull=!0)}{let e=this.routeParams.join()+this.routeColor.join()+this.lights.join()+this.lightsShot+`|`+this.altParams.join()+this.altShot+`|`+this.sun.join()+this.dusk.join()+this.duskShot+`|`+this.sweep.join()+this.sweepShot;e!==this.routeSnap&&(this.routeSnap=e,this.dirtyFull=!0)}if(!(!this.dirtyFull&&!this.dirtyComposite&&!this.forceDraw))try{this.draw(n,i,r,t)}catch(e){this.gpuEnd(),console.error(`[plate] rendu interrompu :`,e),this.canvas.dataset.plate=`error`,this.settleReady(e instanceof Error?e:Error(String(e))),this.destroy()}}renderStatic(){this.staticMode=!0,this.grainFrame=0,this.invalidate(),this.forceDraw=!0;let e=()=>{this.forceDraw=!0,this.render(0)};this.pair()?e():this.ready.then(e,()=>{})}pair(){let e=this.state,t=this.index(e.a),n=this.index(e.b),r=this.records[t],i=this.records[n];r.status===`idle`&&this.load(t).catch(()=>{}),i.status===`idle`&&this.load(n).catch(()=>{});let a=r.status===`ready`,o=i.status===`ready`&&n!==t,s=R(Number.isFinite(e.mix)?e.mix:0,0,1);return a&&(!o||s<=0)?{A:r,B:null,mix:0}:o&&(!a||s>=1)?{A:i,B:null,mix:0}:a&&o?{A:r,B:i,mix:s}:null}draw(e,t,n,r){let i=this.gl,a=performance.now();this.gpuBegin(),i.bindVertexArray(this.vao),i.disable(i.BLEND),i.disable(i.DEPTH_TEST),i.disable(i.SCISSOR_TEST),i.disable(i.CULL_FACE),i.colorMask(!0,!0,!0,!0);let o=t?e:0,s=this.dirtyFull||!this.targets.has(`scene`),c=this.dofParams();s&&this.drawScene(o,n,c),this.drawComposite(c),this.drawOverlays(e,t,c),this.gpuEnd(),this.dirtyFull=!1,this.dirtyComposite=!1,this.forceDraw=!1;let l=performance.now()-a;this.stats.cpuMs=this.stats.frames?this.stats.cpuMs*.9+l*.1:l;let u=r-this.lastDraw;this.lastDraw&&u<250?(this.stats.frameMs=this.stats.frameMs?this.stats.frameMs*.92+u*.08:u,this.continuous=u<this.baseInterval*2.6?this.continuous+1:0):this.continuous=0,this.lastDraw=r,this.stats.frames++,this.fpsCount++,r-this.fpsWindowStart>=1e3&&(this.stats.fps=Math.round(this.fpsCount*1e3/(r-this.fpsWindowStart)),this.fpsWindowStart=r,this.fpsCount=0);let d=P[this.level];this.stats.level=this.level,this.stats.width=this.W,this.stats.height=this.H,this.stats.dofWidth=c.on?c.w:0,this.stats.dofHeight=c.on?c.h:0,this.stats.samples=d.samples,this.stats.steps=d.steps,this.govern(r),this.readyPending&&(this.readyPending=!1,this.canvas.dataset.plate=`ready`,this.settleReady())}dofParams(){let e=this.state,t=P[this.level],n=Math.max(e.aperture,0)*(this.H/1080),r=n*(1-R(e.focusBand,0,1))>.75,i=t.dof;return{on:r,cocFull:n,w:Math.ceil(this.W*i),h:Math.ceil(this.H*i),scale:i}}view(e){return pe(this.state,this.cssW,this.cssH,e.w,e.h,this.effPan[0],this.effPan[1])}drawScene(e,t,n){let r=this.gl,i=this.programs,a=this.state,o=P[this.level],[s,c]=me(e,a.drift,a.driftSpeed);this.effPan=[a.panX+s,a.panY+c];let l=this.target(`scene`,this.W,this.H,`rgba16f`);r.bindFramebuffer(r.FRAMEBUFFER,l.fbo),r.viewport(0,0,this.W,this.H);let u=t.A,d=t.B??t.A,f=this.view(u),p=this.view(d),m=z(a.fogColor),h=z(a.flashColor),g=z(a.glowColor);i.scene.use().tex(`uColA`,0,u.color).tex(`uDepA`,1,u.depth).tex(`uColB`,2,d.color).tex(`uDepB`,3,d.depth).tex(`uGroundB`,4,d.ground??this.dummyDepth).f(`uRes`,this.W,this.H).f(`uWinA`,f.ox,f.oy,f.sx,f.sy).f(`uWinB`,p.ox,p.oy,p.sx,p.sy).f(`uShiftA`,f.tx,f.ty).f(`uShiftB`,p.tx,p.ty).f(`uDolly`,a.dolly).f(`uCenter`,f.cx,f.cy).f(`uPivot`,a.pivot).i(`uSteps`,o.steps).f(`uRangeA`,u.range[0],u.range[1]).f(`uRangeB`,d.range[0],d.range[1]).f(`uAspectB`,d.w/d.h).f(`uHMaxB`,d.hMax).i(`uMode`,+!!t.B).i(`uTrans`,F[a.transition]??0).f(`uMix`,t.mix).f(`uSoft`,Math.max(a.softness,1e-4)).f(`uNoiseScale`,Math.max(a.noiseScale,.5)).f(`uNoiseAmt`,a.noiseAmount).f(`uIris`,a.irisX,a.irisY).f(`uGlow`,a.glow).v3(`uGlowColor`,g).v3(`uFogColor`,m).f(`uFog`,R(a.fog,0,1)).f(`uFogStart`,a.fogStart).f(`uFogEnd`,a.fogEnd).f(`uFogNoise`,R(a.fogNoise,0,1)).f(`uTime`,e).f(`uFlash`,Math.max(a.flash,0)).v3(`uFlashColor`,h).f(`uFlashPos`,a.flashX,a.flashY);for(let e of[u,d])e.flowBmp&&!e.flowTex&&(r.activeTexture(r.TEXTURE0+10),e.flowTex=ee(r,e.flowBmp));u.layBmp&&u.layDBmp&&!u.layTex&&(r.activeTexture(r.TEXTURE0+12),u.layTex=u.layBmp.map(e=>y(r,e,this.aniso)),u.layDTex=te(r,u.layDBmp)),u.altData&&!u.altTex&&(r.activeTexture(r.TEXTURE0+7),u.altTex=ne(r,u.altData.w,u.altData.h,u.altData.data));{let e=u.layTex&&u.layDTex?u.layTex:null;i.scene.tex(`uLay0`,12,e?.[0]??this.dummyColor).tex(`uLay1`,13,e?.[1]??this.dummyColor).tex(`uLay2`,14,e?.[2]??this.dummyColor).tex(`uLayD`,15,e?u.layDTex:this.dummyColor).f(`uLayOn`,+!!e).tex(`uAlt`,7,u.altTex??this.dummyColor);let n=this.records.indexOf(u),r=this.altParams;i.scene.f(`uAltP`,r[0],u.altTex&&this.altShot===n?r[1]:0,r[2],r[3]);let a=this.duskShot===n,o=this.sun,s=this.dusk;i.scene.f(`uSun`,o[0],o[1],o[2],a?o[3]:0).f(`uDusk`,a?s[0]:0,a?s[1]:0,a?s[2]:0,s[3]);let c=this.sweep,l=this.sweepShot===n||t.B!==null&&this.sweepShot===this.records.indexOf(d);i.scene.f(`uSweep`,c[0],c[1],l?c[2]:0,c[3])}{let e=this.updateVideo(u)&&u.maskTex?u.videoAmount:0,n=t.B&&this.updateVideo(d)&&d.maskTex?d.videoAmount:0,a=this.records.indexOf(u),o=this.records.indexOf(d),s=this.routeParams;i.scene.tex(`uVidA`,5,e>0?u.videoTex:this.dummyColor).tex(`uMaskA`,6,e>0?u.maskTex:this.dummyDepth).tex(`uVidB`,8,n>0?d.videoTex:this.dummyColor).tex(`uMaskB`,9,n>0?d.maskTex:this.dummyDepth).f(`uVidOn`,e,n).tex(`uFlowMaskA`,10,u.flowTex??this.dummyDepth).tex(`uFlowMaskB`,11,d.flowTex??this.dummyDepth).f(`uFlowA`,u.flow[0],u.flow[1],u.flow[2],u.flowTex&&this.flowAmount>0?this.flowAmount:0).f(`uFlowB`,d.flow[0],d.flow[1],d.flow[2],d.flowTex&&this.flowAmount>0?this.flowAmount:0).f(`uRouteP`,s[0],s[1],s[2],s[3]).v3(`uRouteColor`,z(this.routeColor)).f(`uAspectA`,u.w/u.h).f(`uLightOn`,+(this.lightsShot===a),t.B&&this.lightsShot===o?1:0);let c=i.scene.handle,l=r.getUniformLocation(c,`uRoute`),f=r.getUniformLocation(c,`uRouteN`),p=r.getUniformLocation(c,`uLights`),m=u.route??(t.B?d.route:null),h=+!!u.route,g=t.B&&d.route&&!u.route?1:0;l&&m&&r.uniform2fv(l,m),f&&r.uniform3f(f,m?u.route?u.routeN:d.routeN:0,h,g),p&&r.uniform4fv(p,this.lights)}r.drawArrays(r.TRIANGLES,0,3);let _=a.halation>0;if(!n.on&&!_)return;let v=this.target(`half`,n.w,n.h,`rgba16f`),b=n.cocFull*n.scale,x=Math.min(b,ge);if(r.bindFramebuffer(r.FRAMEBUFFER,v.fbo),r.viewport(0,0,v.w,v.h),i.prefilter.use().tex(`uScene`,0,l.tex).f(`uSceneSize`,this.W,this.H).f(`uDstSize`,v.w,v.h).f(`uBokeh`,R(a.bokeh,0,2)).f(`uFocus`,a.focus).f(`uBand`,Math.max(a.focusBand,0)).f(`uCocScale`,n.on?b:0).f(`uCocMax`,n.on?x:0),r.drawArrays(r.TRIANGLES,0,3),n.on){let e=Math.ceil(v.w/8),t=Math.ceil(v.h/8),n=this.target(`tiles`,e,t,`r16f`);r.bindFramebuffer(r.FRAMEBUFFER,n.fbo),r.viewport(0,0,e,t),i.tile.use().tex(`uHalf`,0,v.tex).i(`uHalfSize`,v.w,v.h),r.drawArrays(r.TRIANGLES,0,3);let a=this.target(`dilated`,e,t,`r16f`);r.bindFramebuffer(r.FRAMEBUFFER,a.fbo),i.dilate.use().tex(`uTiles`,0,n.tex).i(`uTileCount`,e,t).i(`uRadius`,R(Math.ceil(x/8),1,4)),r.drawArrays(r.TRIANGLES,0,3);let s=this.target(`gather`,v.w,v.h,`rgba16f`);r.bindFramebuffer(r.FRAMEBUFFER,s.fbo),r.viewport(0,0,v.w,v.h),i.gather.use().tex(`uHalf`,0,v.tex).tex(`uTiles`,1,a.tex).f(`uHalfSize`,v.w,v.h).f(`uTileUv`,1/(8*e),1/(8*t)).i(`uSamples`,o.samples).f(`uCocMax`,x),r.drawArrays(r.TRIANGLES,0,3)}if(_){let e=v,t=Math.ceil(e.w/2),n=Math.ceil(e.h/2),a=Math.ceil(t/2),o=Math.ceil(n/2),s=Math.ceil(a/2),c=Math.ceil(o/2),l=this.target(`b1`,t,n,`rgba16f`),u=this.target(`b2`,a,o,`rgba16f`),d=this.target(`b3`,s,c,`rgba16f`),f=this.target(`b2u`,a,o,`rgba16f`),p=this.target(`b1u`,t,n,`rgba16f`),m=(e,t,n)=>{r.bindFramebuffer(r.FRAMEBUFFER,t.fbo),r.viewport(0,0,t.w,t.h),i.down.use().tex(`uSrc`,0,e.tex).f(`uSrcSize`,e.w,e.h).f(`uDstSize`,t.w,t.h).f(`uThreshold`,n),r.drawArrays(r.TRIANGLES,0,3)},h=(e,t,n)=>{r.bindFramebuffer(r.FRAMEBUFFER,n.fbo),r.viewport(0,0,n.w,n.h),i.up.use().tex(`uSrc`,0,e.tex).tex(`uBase`,1,t.tex).f(`uSrcSize`,e.w,e.h).f(`uDstSize`,n.w,n.h),r.drawArrays(r.TRIANGLES,0,3)};m(e,l,.62),m(l,u,-1),m(u,d,-1),h(d,u,f),h(f,l,p)}}drawComposite(e){let t=this.gl,n=this.programs,r=this.state,i=this.targets.get(`scene`),a=e.on?this.targets.get(`gather`):void 0,o=r.halation>0?this.targets.get(`b1u`):void 0;t.bindFramebuffer(t.FRAMEBUFFER,this.post?this.target(`final`,this.W,this.H,`rgba16f`).fbo:null),t.viewport(0,0,this.W,this.H);let s=ve(r.temperature,r.tint),c=this.grainFrame<0?0:this.grainFrame%97;n.composite.use().tex(`uScene`,0,i.tex).tex(`uBlur`,1,a?.tex??this.dummyColor).tex(`uBloom`,2,o?.tex??this.dummyColor).f(`uRes`,this.W,this.H).f(`uBlurSize`,a?.w??1,a?.h??1).i(`uDofOn`,+!!a).f(`uFocus`,r.focus).f(`uBand`,Math.max(r.focusBand,0)).f(`uCocFull`,e.cocFull).f(`uHalation`,o?Math.max(r.halation,0):0).v3(`uHalationColor`,z(r.halationColor)).f(`uExposure`,r.exposure).v3(`uWhite`,s).f(`uContrast`,Math.max(r.contrast,.05)).f(`uSaturation`,Math.max(r.saturation,0)).v3(`uShadows`,r.shadows).v3(`uHighlights`,r.highlights).v3(`uLift`,r.lift).f(`uVignette`,R(r.vignette,0,1.5)).f(`uGrain`,Math.max(r.grain,0)).f(`uGrainScale`,Math.max(r.grainSize,.25)*(this.dpr>0?this.dpr:1)).f(`uGrainSeed`,c),t.drawArrays(t.TRIANGLES,0,3)}attachVideo(e,t,n){let r=this.records[this.index(e)],i=this.gl;r.videoTex&&i.deleteTexture(r.videoTex),r.maskTex&&i.deleteTexture(r.maskTex),r.video=t,r.videoTex=null,r.maskTex=null,r.videoOk=!1,r.maskBmp=n,this.invalidate()}attachFlow(e,t,n,r,i){let a=this.records[this.index(e)];a.flowTex&&this.gl.deleteTexture(a.flowTex),a.flowTex=null,a.flowBmp=t,a.flow=[n,r,i],this.invalidate()}attachLayers(e,t,n){let r=this.records[this.index(e)],i=this.gl;r.layTex?.forEach(e=>e&&i.deleteTexture(e)),r.layDTex&&i.deleteTexture(r.layDTex),r.layBmp=t,r.layDBmp=n,r.layTex=null,r.layDTex=null,this.invalidate()}attachAltitude(e,t,n,r){let i=this.records[this.index(e)];i.altTex&&this.gl.deleteTexture(i.altTex),i.altTex=null,i.altData={w:t,h:n,data:r},this.invalidate()}altParams=[0,0,40,-1];altShot=-1;sun=[0,0,.01,0];dusk=[0,0,0,.5];duskShot=-1;sweep=[0,.1,0,.2];sweepShot=-1;setVideoAmount(e,t){let n=this.records[this.index(e)];n.videoAmount!==t&&(n.videoAmount=t,this.dirtyFull=!0)}setRoute(e,t){let n=this.records[this.index(e)],r=Math.min(16,Math.floor(t.length/2));n.route=new Float32Array(32),n.route.set(t.slice(0,r*2)),n.routeN=r,this.dirtyFull=!0}routeParams=[0,0,.0022,0];routeColor=[1,.62,.2];lights=new Float32Array(16);lightsShot=-1;routeSnap=``;flowAmount=1;post=null;onPost(e){this.post=e,this.invalidate()}updateVideo(e){let t=this.gl,n=e.video;if(!n)return!1;if(e.maskBmp&&!e.maskTex&&(t.activeTexture(t.TEXTURE0+6),e.maskTex=ee(t,e.maskBmp)),n.readyState<2||n.videoWidth===0)return e.videoOk;e.videoTex||(e.videoTex=t.createTexture(),t.bindTexture(t.TEXTURE_2D,e.videoTex),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE));let r=n.currentTime;if(e.videoOk&&r===e.videoTime)return!0;e.videoTime=r;try{t.activeTexture(t.TEXTURE0+5),t.bindTexture(t.TEXTURE_2D,e.videoTex),t.pixelStorei(t.UNPACK_FLIP_Y_WEBGL,!1),t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),t.texImage2D(t.TEXTURE_2D,0,t.SRGB8_ALPHA8,t.RGBA,t.UNSIGNED_BYTE,n),e.videoOk=!0}catch{e.videoOk=!1}return e.videoOk}onOverlay(e,t={}){let n={fn:e,animating:t.animating};return this.overlays.push(n),this.invalidate(),()=>{let e=this.overlays.indexOf(n);e>=0&&this.overlays.splice(e,1),this.invalidate()}}overlayLocs=new WeakMap;drawOverlays(e,t,n){if(!this.overlays.length&&!this.post)return;let r=this.gl,i=this.targets.get(`scene`),a=this.state,o=Number.isNaN(this.overlayTime)?0:R(e-this.overlayTime,0,.1);this.overlayTime=e;let s=n.on?n.cocFull:0,c=this.current(),l=c?this.view(c):null,u={gl:r,time:t?e:0,delta:t?o:0,width:this.W,height:this.H,cssWidth:this.cssW,cssHeight:this.cssH,pixelRatio:this.dpr,state:a,animated:t,generation:this.generation,depthTexture:i.tex,bindDepth:(e,t=7)=>{let n=this.overlayLocs.get(e);n||(n=[r.getUniformLocation(e,`uPlateDepth`),r.getUniformLocation(e,`uPlateSize`),r.getUniformLocation(e,`uPlateFocus`)],this.overlayLocs.set(e,n)),r.activeTexture(r.TEXTURE0+t),r.bindTexture(r.TEXTURE_2D,i.tex),n[0]&&r.uniform1i(n[0],t),n[1]&&r.uniform2f(n[1],this.W,this.H),n[2]&&r.uniform4f(n[2],a.focus,Math.max(a.focusBand,0),s,s)},cocAt:e=>Math.min(Math.max(Math.abs(e-a.focus)-Math.max(a.focusBand,0),0)*s,s),imageToBuffer:(e,t)=>{let n=this.imageToScreen(e,t);return{x:n.x*this.dpr,y:n.y*this.dpr,depth:n.depth}},parallaxPx:l?[l.tx/l.sx*this.W,l.ty/l.sy*this.H]:[0,0]},d=this.post?this.target(`final`,this.W,this.H,`rgba16f`):null;r.bindFramebuffer(r.FRAMEBUFFER,d?d.fbo:null),r.viewport(0,0,this.W,this.H);for(let e of this.overlays)try{e.fn(u)}catch(e){console.error(`[plate] calque :`,e)}if(d&&this.post){r.bindFramebuffer(r.FRAMEBUFFER,null),r.viewport(0,0,this.W,this.H),r.disable(r.BLEND),r.bindVertexArray(this.vao);try{this.post({...u,finalTexture:d.tex})}catch(e){console.error(`[plate] passe finale :`,e)}}r.disable(r.BLEND),r.bindVertexArray(null)}current(e){let t=e===void 0?this.index(this.state.mix<.5?this.state.a:this.state.b):this.index(e),n=this.records[t];return n&&n.status===`ready`?n:null}depthAt(e,t,n){let r=this.current(n);return r?.cpu?k(r.cpu,e,t):NaN}imageToScreen(e,t,n){let r=this.current(n);if(!r?.cpu)return{x:NaN,y:NaN,depth:NaN};let i=this.view(r),a=k(r.cpu,e,t),[o,s]=A(i,e,t,a);return{x:o*this.cssW,y:s*this.cssH,depth:a}}screenToImage(e,t,n){let r=this.current(n);return r?.cpu?j(this.view(r),r.cpu,r.range,e/this.cssW,t/this.cssH):{u:NaN,v:NaN,depth:NaN}}trackTick(e){let t=e-this.lastTick;this.lastTick=e,t>2&&t<100&&(this.baseInterval=Math.min(this.baseInterval*1.002,t))}gpuBegin(){let e=this.timerExt;if(!e)return;let t=this.gl;for(let n of this.queries){if(!n.pending||!t.getQueryParameter(n.q,t.QUERY_RESULT_AVAILABLE)||(n.pending=!1,t.getParameter(e.GPU_DISJOINT_EXT)))continue;let r=t.getQueryParameter(n.q,t.QUERY_RESULT)/1e6;if(this.gpuWarmup<10){this.gpuWarmup++;continue}let i=Math.min(r,60);this.stats.gpuMs=Number.isNaN(this.stats.gpuMs)?i:this.stats.gpuMs*.85+i*.15,this.gpuSamples++}let n=this.queries.find(e=>!e.pending);if(!n){if(this.queries.length>=6)return;let e=t.createQuery();if(!e)return;n={q:e,pending:!1},this.queries.push(n)}t.beginQuery(e.TIME_ELAPSED_EXT,n.q),n.pending=!0,this.activeQuery=n.q}gpuEnd(){!this.timerExt||!this.activeQuery||(this.gl.endQuery(this.timerExt.TIME_ELAPSED_EXT),this.activeQuery=null)}govern(e){if(this.quality!==`auto`)return;let t=e-this.lastLevelChange;if(this.gpuSamples>12&&!Number.isNaN(this.stats.gpuMs)){let n=this.stats.gpuMs>10;n?this.overSince||=e:this.overSince=0,n&&e-this.overSince>1e3&&t>1500&&this.level>0?this.setLevel(this.level-(this.stats.gpuMs>25?2:1)):this.stats.gpuMs<3.5&&t>5e3&&this.level<this.maxLevel&&this.raises<2&&(this.raises++,this.setLevel(this.level+1));return}this.continuous>45&&t>2500&&this.level>0&&this.stats.frameMs>this.baseInterval*1.35+1&&(this.setLevel(this.level-1),this.continuous=0)}destroy(){if(this.destroyed)return;this.destroyed=!0,this.abort.abort();for(let e of this.cleanups.splice(0))e();this.overlays.length=0;let e=this.gl;if(!e.isContextLost()){for(let t of this.targets.values())v(e,t);for(let t of this.records)t.color&&e.deleteTexture(t.color),t.depth&&e.deleteTexture(t.depth),t.ground&&e.deleteTexture(t.ground),t.layTex?.forEach(t=>t&&e.deleteTexture(t)),t.layDTex&&e.deleteTexture(t.layDTex),t.altTex&&e.deleteTexture(t.altTex);if(this.programs)for(let e of Object.values(this.programs))e.dispose();for(let t of this.queries)e.deleteQuery(t.q);this.dummyColor&&e.deleteTexture(this.dummyColor),this.dummyDepth&&e.deleteTexture(this.dummyDepth),this.vao&&e.deleteVertexArray(this.vao)}this.targets.clear(),this.programs=null,this.settleReady(Error(`plaque détruite`))}};function be(e,t){if(!t.shots.length)throw Error(`[plate] aucun plan`);let n=null;try{n=e.getContext(`webgl2`,{alpha:!1,antialias:!1,depth:!1,stencil:!1,premultipliedAlpha:!0,preserveDrawingBuffer:!1,powerPreference:t.powerPreference??`default`})}catch{n=null}if(!n)return null;let r=new ye(e,n,t);return r.ok?r:(r.destroy(),null)}var B={rain:{id:0,count:1600,size:1.1,additive:.25,exposure:.025,state:{density:1,wind:.25,speed:1,opacity:.42,color:[.78,.82,.9],depthRange:[.15,.98],size:1}},spray:{id:1,count:900,size:3.4,additive:.45,exposure:.02,state:{density:1,wind:.7,speed:1,opacity:.45,color:[.9,.94,.97],depthRange:[.35,1],size:1}},dust:{id:2,count:560,size:2.4,additive:.8,exposure:0,state:{density:1,wind:.1,speed:1,opacity:.75,color:[1,.93,.8],depthRange:[.3,1],size:1}},mist:{id:3,count:70,size:190,additive:0,exposure:0,state:{density:1,wind:.2,speed:1,opacity:.1,color:[.92,.94,.96],depthRange:[.1,.8],size:1}},snow:{id:4,count:1e3,size:3.4,additive:.2,exposure:.008,state:{density:1,wind:.15,speed:1,opacity:.8,color:[1,1,1],depthRange:[.15,1],size:1}}},xe=`#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aA;   // x0, y0, z, phase
layout(location = 2) in vec4 aB;   // aléas : vitesse, taille, scintillement, balancement

uniform vec2 uRes;
uniform float uDpr;
uniform vec2 uOffset;      // dérive cumulée (hauteurs d'écran)
uniform vec2 uVel;         // vitesse courante (hauteurs d'écran / s)
uniform float uExposure;   // temps de pose (s) : longueur du trait de mouvement
uniform float uTime;
uniform int uKind;
uniform float uCount;
uniform float uDensity;
uniform vec2 uDepthRange;
uniform float uBaseSize;
uniform float uOpacity;
uniform vec2 uShift;       // parallaxe : px par unité de profondeur
uniform float uPivot;
uniform vec4 uPlateFocus;

out vec2 vP;               // position dans la particule (px) : travers, long
out float vR;              // rayon (px)
out float vHalf;           // demi-longueur du trait (px)
out float vSoftPx;         // largeur du bord (px)
out float vDepth;
out float vAlpha;

float coc(float z) {
  return min(max(abs(z - uPlateFocus.x) - uPlateFocus.y, 0.0) * uPlateFocus.z, uPlateFocus.w);
}

void main() {
  float fi = float(gl_InstanceID);
  float keep = clamp(uDensity * uCount - fi, 0.0, 1.0);
  if (keep <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float aspect = uRes.x / uRes.y;
  float z = aA.z;
  float depth = mix(uDepthRange.x, uDepthRange.y, z);
  // Perspective : le proche est plus gros et file plus vite à l'écran.
  float persp = mix(0.3, 1.0, z * z);
  float t = uTime;
  float ph = aA.w * 6.2831853;

  vec2 m = uOffset * persp * (0.8 + 0.4 * aB.x);
  vec2 sway = vec2(0.0);
  if (uKind == 4) sway = vec2(sin(t * (0.6 + aB.w) + ph) * 0.012 + sin(t * (1.7 + aB.z) + ph * 2.3) * 0.004, sin(t * (0.9 + aB.w * 0.7) + ph * 1.9) * 0.008);
  else if (uKind == 2) sway = vec2(sin(t * 0.31 + ph) * 0.012 + sin(t * 0.73 + ph * 1.7) * 0.005,
                                   cos(t * 0.27 + ph * 1.3) * 0.01);
  else if (uKind == 1) sway = vec2(0.0, sin(t * (1.6 + aB.w * 1.5) + ph) * 0.018);
  else if (uKind == 3) sway = vec2(sin(t * 0.05 + ph) * 0.03, cos(t * 0.04 + ph) * 0.015);

  vec2 p = aA.xy + vec2(m.x / aspect, m.y) + vec2(sway.x / aspect, sway.y);
  // Recyclage hors champ : une marge autour de l'écran, jamais d'apparition
  // visible sur les bords.
  float margin = uKind == 3 ? 0.35 : 0.08;
  p = fract(p) * (1.0 + 2.0 * margin) - margin;
  vec2 px = p * uRes + uShift * (depth - uPivot);

  // v7 : la neige a des flocons très inégaux (beaucoup de petits, quelques gros).
  float size = uBaseSize * uDpr * persp * (uKind == 4 ? 0.4 + 1.5 * aB.y * aB.y : 0.6 + 0.8 * aB.y);
  float k = coc(depth);
  float r = max(size * 0.5, k);
  float alpha = uOpacity * keep * mix(0.45, 1.0, z);

  // Une capsule orientée par la vitesse : longue pour la pluie (pose de
  // 1/40 s), courte pour les embruns, un disque pour la poussière.
  vec2 v = uVel * uRes.y * persp;
  float spd = length(v);
  vec2 dir = spd > 1e-3 ? v / spd : vec2(0.0, 1.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float hl = 0.5 * spd * uExposure;
  if (uKind == 0) {
    float wid = max(r, 0.6 * uDpr);
    // Trait plus large que la goutte : on pâlit au lieu d'épaissir.
    alpha *= min(1.0, (size * 0.5) / wid + 0.15) * mix(1.0, 0.6, clamp(k / 12.0, 0.0, 1.0));
    r = wid;
  } else {
    // Un disque plus large est plus pâle. La vraie conservation d'énergie
    // (au carré) rendrait invisibles les grains flous : on la tempère, avec
    // un plancher, comme l'œil devant un vrai bokeh lumineux.
    alpha *= max((size * 0.5) / r, 0.14);
    if (uKind == 2) alpha *= 0.55 + 0.45 * sin(t * (0.9 + aB.z * 1.6) + ph);
    // v7 : un flocon filé par le vent étale sa lumière sur son trait.
    if (uKind == 4) alpha *= r / (r + 0.55 * hl);
  }
  float pad = 1.5 * uDpr;
  vec2 ext = uKind == 3 ? vec2(r * 1.4) : vec2(r + pad, hl + r + pad);
  vec2 local = aCorner * ext;
  vec2 pos = px + nrm * local.x + dir * local.y;

  vP = local;
  vR = r;
  vHalf = hl;
  // Bord net pour un grain au point, à peine adouci pour un disque flou.
  vSoftPx = max(0.75 * uDpr, k > size * 0.5 ? 0.12 * r : 0.0);
  vDepth = depth;
  vAlpha = alpha;
  gl_Position = vec4(pos.x / uRes.x * 2.0 - 1.0, 1.0 - pos.y / uRes.y * 2.0, 0.0, 1.0);
}`,V=`#version 300 es
precision highp float;
precision highp int;
${m}
uniform vec3 uColor;
uniform int uKind;
uniform float uOcclusionSoftness;
uniform float uAdditive;
in vec2 vP;
in float vR;
in float vHalf;
in float vSoftPx;
in float vDepth;
in float vAlpha;
out vec4 fragColor;

void main() {
  float a;
  if (uKind == 3) {
    a = exp(-dot(vP, vP) / (vR * vR) * 3.2);
  } else {
    float d = length(vec2(vP.x, max(abs(vP.y) - vHalf, 0.0)));
    a = 1.0 - smoothstep(vR - vSoftPx, vR + vSoftPx, d);
    // Pluie : le trait s'efface vers ses bouts (goutte floue de mouvement).
    if (uKind == 0) a *= 1.0 - smoothstep(0.35, 1.0, abs(vP.y) / (vHalf + vR));
    // v7 : neige, un grain doux (gaussien) dont le trait s'effile aux deux bouts.
    if (uKind == 4) {
      a = exp(-d * d / (vR * vR) * 2.3) * (1.0 - 0.8 * smoothstep(0.1, 1.0, abs(vP.y) / (vHalf + vR)));
    }
  }
  a *= vAlpha * plateVisibility(gl_FragCoord.xy, vDepth, uOcclusionSoftness);
  if (a < 0.002) discard;
  // Prémultiplié : un alpha réduit rend le mélange en partie additif.
  fragColor = vec4(uColor * a, a * (1.0 - uAdditive));
}`;function H(e){let t=e>>>0;return()=>{t=t+1831565813>>>0;let e=t;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}}var Se=e=>Math.min(Math.max(e,0),1);function Ce(e,t){let n=B[t.kind],r=Math.max(1,Math.round(t.count??n.count)),i={...n.state,color:[...n.state.color],depthRange:[...n.state.depthRange]},a=e=>{for(let[t,n]of Object.entries(e)){if(n===void 0||!(t in i))continue;let e=t;if(Array.isArray(n)){let t=i[e];for(let e=0;e<t.length;e++)t[e]=Number(n[e])}else i[e]=Number(n)}};t.initial&&a(t.initial);let o=H(t.seed??20260928),s=new Float32Array(r*8);for(let e=0;e<r;e++){let t=e*8;s[t]=o(),s[t+1]=o(),s[t+2]=o(),s[t+3]=o(),s[t+4]=o(),s[t+5]=o(),s[t+6]=o(),s[t+7]=o()}let c=null,l=-1,u=[0,0];function d(e){let t=(t,n)=>{let r=e.createShader(t);return r?(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS)&&!e.isContextLost()?(console.error(`[particules] compilation :`,e.getShaderInfoLog(r)),null):r):null},n=t(e.VERTEX_SHADER,xe),r=t(e.FRAGMENT_SHADER,V);if(!n||!r)return null;let i=e.createProgram();if(e.attachShader(i,n),e.attachShader(i,r),e.linkProgram(i),e.deleteShader(n),e.deleteShader(r),!e.getProgramParameter(i,e.LINK_STATUS)&&!e.isContextLost())return console.error(`[particules] édition de liens :`,e.getProgramInfoLog(i)),null;let a=e.createVertexArray();e.bindVertexArray(a);let o=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,o),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0);let c=e.createBuffer();return e.bindBuffer(e.ARRAY_BUFFER,c),e.bufferData(e.ARRAY_BUFFER,s,e.STATIC_DRAW),e.enableVertexAttribArray(1),e.vertexAttribPointer(1,4,e.FLOAT,!1,32,0),e.vertexAttribDivisor(1,1),e.enableVertexAttribArray(2),e.vertexAttribPointer(2,4,e.FLOAT,!1,32,16),e.vertexAttribDivisor(2,1),e.bindVertexArray(null),{program:i,vao:a,buffers:[o,c],loc:new Map}}function f(){let e=i.wind,n=i.speed;switch(t.kind){case`rain`:return[e*1.3*n,2.4*n];case`snow`:return[e*.22*n,.085*n];case`dust`:return[e*.03*n,-.004*n];case`spray`:return[(.25+e*.9)*n,.02*n];case`mist`:return[(.006+e*.025)*n,0]}}let p=e.onOverlay(e=>{let a=e.gl;if(i.opacity<=0||i.density<=0||((!c||l!==e.generation)&&(c=d(a),l=e.generation),!c))return;let o=c,s=e=>{let t=o.loc.get(e);return t===void 0&&(t=a.getUniformLocation(o.program,e),o.loc.set(e,t)),t},p=f();u[0]=(u[0]+p[0]*e.delta)%1e3,u[1]=(u[1]+p[1]*e.delta)%1e3,a.useProgram(o.program),e.bindDepth(o.program),a.uniform2f(s(`uRes`),e.width,e.height),a.uniform1f(s(`uDpr`),e.pixelRatio),a.uniform2f(s(`uOffset`),u[0],u[1]),a.uniform2f(s(`uVel`),p[0],p[1]),a.uniform1f(s(`uExposure`),n.exposure),a.uniform1f(s(`uTime`),e.time),a.uniform1i(s(`uKind`),n.id),a.uniform1f(s(`uCount`),r),a.uniform1f(s(`uDensity`),Math.min(Math.max(i.density,0),1)),a.uniform2f(s(`uDepthRange`),i.depthRange[0],i.depthRange[1]),a.uniform1f(s(`uBaseSize`),n.size*Math.max(i.size,0)),a.uniform1f(s(`uOpacity`),Math.min(Math.max(i.opacity,0),1)),a.uniform2f(s(`uShift`),e.parallaxPx[0],e.parallaxPx[1]),a.uniform1f(s(`uPivot`),e.state.pivot),a.uniform3f(s(`uColor`),Se(i.color[0]),Se(i.color[1]),Se(i.color[2])),a.uniform1f(s(`uOcclusionSoftness`),t.kind===`mist`?.08:.025),a.uniform1f(s(`uAdditive`),n.additive),a.enable(a.BLEND),a.blendFunc(a.ONE,a.ONE_MINUS_SRC_ALPHA),a.bindVertexArray(o.vao),a.drawArraysInstanced(a.TRIANGLE_STRIP,0,4,r),a.bindVertexArray(null),a.disable(a.BLEND)},{animating:()=>i.opacity>0&&i.density>0&&i.speed!==0});return{kind:t.kind,state:i,set:a,destroy(){p();let t=c;if(t&&!e.gl.isContextLost()){e.gl.deleteProgram(t.program),e.gl.deleteVertexArray(t.vao);for(let n of t.buffers)e.gl.deleteBuffer(n)}c=null}}}var U=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},W=`#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,G=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uFinal;
uniform vec2 uRes;
uniform float uTime;
uniform vec4 uDrop[20];
uniform vec2 uDropS[20];
uniform float uFrost;
uniform float uGust;
uniform vec2 uWindS;
uniform vec4 uPanel;
uniform float uPanelOn;
uniform vec3 uAir;
uniform vec4 uCloud;      // quantité, phase d'avancée, vitesse apparente, part de nuit
uniform float uVig;
${t}
out vec4 fragColor;

vec3 sScene(vec2 uv) { return texture(uFinal, clamp(uv, 0.001, 0.999)).rgb; }
${e}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  return vnoise(p) * 0.5 + vnoise(p * 2.07 + 3.1) * 0.27 + vnoise(p * 4.3 - 1.7) * 0.15 + vnoise(p * 8.9 + 5.3) * 0.08;
}
vec3 crystal(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 9.0;
  float d2 = 9.0;
  vec2 best = vec2(0.0);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(hash21(i + g), hash21(i + g + 17.3));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; best = r; } else if (d < d2) { d2 = d; }
    }
  }
  d1 = sqrt(d1);
  d2 = sqrt(d2);
  float ang = atan(best.y, best.x);
  float needles = pow(abs(sin(ang * 7.0 + hash21(i) * 6.0)), 9.0) * (1.0 - smoothstep(0.1, 0.7, d1));
  return vec3(d2 - d1, needles, d1);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 pa = vec2(uv.x * aspect, uv.y);

  vec2 pm = smoothstep(uPanel.xy - 0.05, uPanel.xy + 0.03, uv) * (1.0 - smoothstep(uPanel.zw - 0.03, uPanel.zw + 0.09, uv));
  float calm = 1.0 - 0.88 * pm.x * pm.y * uPanelOn;

  vec2 refr = vec2(0.0);
  float white = 0.0;
  float spec = 0.0;
  float rimDark = 0.0;
  float blurAmt = 0.0;

  // --- Flocons posés, puis gouttes de fonte -------------------------------
  for (int i = 0; i < 20; i++) {
    vec4 D = uDrop[i];
    vec2 S = uDropS[i];
    if (S.y < 0.004) continue;
    vec2 d = (pa - vec2(D.x * aspect, D.y)) / D.z;
    d.y = d.y > 0.0 ? d.y / (1.0 + D.w) : d.y;
    float l2 = dot(d, d);
    if (l2 > 2.6) continue;
    float l = sqrt(l2);
    float melt = S.x;
    float a = S.y * calm;
    float ang = atan(d.y, d.x);
    // Un cristal écrasé sur le verre : six branches irrégulières, cœur dense, bords translucides.
    float arms = 0.68 + 0.045 * cos(ang * 6.0 + D.x * 40.0) + 0.46 * (vnoise(d * 2.6 + D.xy * 30.0) - 0.5) + 0.2 * (vnoise(d * 9.0 + D.yx * 17.0) - 0.5);
    float flake = (1.0 - smoothstep(arms * 0.5, arms * 1.3, l)) * (1.0 - melt);
    float grainy = 0.62 + 0.38 * vnoise(d * 16.0 + D.xy * 90.0);
    white += flake * a * 0.78 * grainy;
    blurAmt += flake * a;
    float inside = 1.0 - smoothstep(0.86, 1.0, l);
    float lens = inside * melt * a;
    refr += -d * (0.35 + 0.65 * l2) * D.z * 1.15 * lens;
    rimDark += smoothstep(0.62, 0.98, l) * inside * melt * a * 0.42;
    vec3 nn = normalize(vec3(d, sqrt(max(1.0 - l2, 0.02))));
    spec += pow(max(dot(nn, normalize(vec3(-0.25, 0.55, 0.75))), 0.0), 28.0) * lens;
  }

  // --- Givre -----------------------------------------------------------------
  float frost = 0.0;
  vec3 cr = vec3(0.0);
  if (uFrost > 0.004) {
    float e = min(min(uv.x, 1.0 - uv.x) * aspect, min(uv.y, 1.0 - uv.y));
    float field = uFrost * 0.31 * clamp(aspect * 0.9, 0.5, 1.0) - e * 1.55 + (fbm(pa * 3.1) - 0.5) * 0.44 * (0.4 + uFrost);
    frost = smoothstep(0.0, 0.3, field);
    if (frost > 0.002) {
      vec2 wq = pa + (vec2(fbm(pa * 2.3 + 4.0), fbm(pa * 2.3 - 7.0)) - 0.5) * 0.5;
      float f1 = 1.0 - abs(2.0 * fbm(wq * vec2(5.0, 9.0)) - 1.0);
      float f2 = 1.0 - abs(2.0 * fbm(wq * vec2(19.0, 12.0) + 3.0) - 1.0);
      float f3 = 1.0 - abs(2.0 * vnoise(wq * 70.0) - 1.0);
      vec3 c1 = crystal(pa * 26.0 + fbm(pa * 5.0) * 1.2);
      float plates = (1.0 - smoothstep(0.0, 0.05, c1.x)) * 0.1;
      float fern = pow(f1, 5.0) * 0.9 + pow(f2, 4.0) * 0.6 + pow(f3, 3.0) * 0.25 + c1.y * 0.35;
      float body = 0.25 + 0.75 * fbm(pa * 34.0);
      float density = clamp(plates + fern * 0.9 + body * 0.55, 0.0, 1.4);
      float front = smoothstep(0.0, 0.55, field);
      cr = vec3(clamp(density * mix(fern + plates * 0.6, 1.0, front), 0.0, 1.0), plates, fern);
      frost *= calm;
      refr += (vec2(vnoise(pa * 90.0), vnoise(pa * 90.0 + 31.0)) - 0.5) * 0.02 * frost * cr.x;
    }
  }

  vec2 suv = clamp(uv + vec2(refr.x / aspect, refr.y), 0.001, 0.999);
  vec3 col = sSplash(suv);
  float soft = clamp(blurAmt * 0.8 + frost * cr.x * 0.7, 0.0, 1.0);
  if (soft > 0.02) {
    vec2 px = 5.0 / uRes;
    vec3 b = sScene(suv + px * vec2(1.0, 0.4)) + sScene(suv + px * vec2(-0.7, 0.9))
           + sScene(suv + px * vec2(-0.5, -1.0)) + sScene(suv + px * vec2(0.9, -0.6));
    col = mix(col, b * 0.25, soft);
  }

  float lum = dot(uAir, vec3(0.3, 0.5, 0.2));
  vec3 ice = mix(mix(uAir, vec3(lum), 0.45), vec3(1.0), 0.35) * 1.02 + 0.04;
  col *= 1.0 - rimDark;
  col += (ice + 0.25) * spec * 0.9;
  col = mix(col, ice, clamp(white, 0.0, 0.94));
  if (frost > 0.002) {
    vec2 spc = pa * 300.0;
    vec2 spf = fract(spc) - 0.5;
    float sparkle = step(0.988, hash21(floor(spc))) * exp(-dot(spf, spf) * 18.0) * (0.5 + 0.5 * sin(uTime * 2.0 + hash21(floor(spc) + 3.0) * 40.0)) * 1.6;
    col = mix(col, ice * (0.72 + 0.32 * cr.y + 0.3 * cr.z), frost * (0.25 + 0.62 * cr.x));
    col += sparkle * frost * cr.x * 0.35;
  }

  // --- Rafales : des draps de neige balaient l'image --------------------
  if (uGust > 0.004) {
    vec2 wd = normalize(uWindS + vec2(1e-4));
    vec2 wp = vec2(-wd.y, wd.x);
    float along = dot(pa, wd);
    float across = dot(pa, wp);
    float t = uTime;
    float s1 = fbm(vec2(along * 1.4 - t * 1.9, across * 9.0 + sin(along * 2.0 + t * 0.7) * 0.5));
    float s2 = fbm(vec2(along * 3.1 - t * 3.4, across * 26.0 + 4.0));
    float s3 = vnoise(vec2(along * 9.0 - t * 9.0, across * 120.0));
    float sheets = smoothstep(0.3, 0.75, s1) * 0.62 + smoothstep(0.42, 0.8, s2) * 0.3 + s3 * 0.14;
    float g = clamp(uGust * (0.2 + 0.9 * sheets) + uGust * uGust * 0.12, 0.0, 0.9);
    col = mix(col, ice * (0.92 + 0.12 * s2), g * (0.35 + 0.65 * calm));
  }

  // --- Traversée de nuage -------------------------------------------------
  if (uCloud.x > 0.003) {
    vec2 c = vec2(0.56 * aspect, 0.52);
    float dens = 0.0;
    float lit = 0.0;
    for (int k = 0; k < 4; k++) {
      float ph = fract(uCloud.y + float(k) * 0.25);
      float sc = mix(0.35, 6.0, ph * ph);
      vec2 q = (pa - c) / sc + vec2(float(k) * 7.31, float(k) * 3.17) + vec2(uTime * 0.03, 0.0);
      float n = fbm(q * 1.7 + 0.6 * vec2(fbm(q * 0.9 + 2.0), fbm(q * 0.9 - 5.0)));
      float w = sin(3.14159 * ph);
      float dk = smoothstep(0.6 - 0.46 * uCloud.x, 0.78 - 0.36 * uCloud.x, n) * w;
      dens = dens + dk * (1.0 - dens);
      lit += n * w;
    }
    float a = clamp(dens * (0.72 + 0.5 * uCloud.x) + smoothstep(0.82, 1.0, uCloud.x), 0.0, 1.0);
    // Le nuage a du relief : ses creux sont plus sombres et bleutés.
    float sh = clamp(lit * 0.62, 0.0, 1.0);
    vec3 cc = mix(ice * vec3(0.56, 0.62, 0.74), ice * 1.07, smoothstep(0.25, 0.85, sh));
    cc = mix(cc, cc * vec3(0.15, 0.21, 0.36) + vec3(0.004, 0.008, 0.02), uCloud.w);
    col = mix(col, cc, a);
  }

  vec2 vc = uv - 0.5;
  col *= 1.0 - uVig * dot(vc, vc) * 1.1;
  fragColor = vec4(col, 1.0);
}`,we=class{drop=new Float32Array(80);st=new Float32Array(40);age=new Float32Array(20);hold=new Float32Array(20);life=new Float32Array(20).fill(-1);r0=new Float32Array(20);vy=new Float32Array(20);rnd=new Float32Array(20);debt=0;seed=7;active=20;splash;program=null;generation=-1;loc=new Map;constructor(e){this.splash=new n({fog:.55,size:e?1.5:1,seed:20261208,refraction:-.08}),e&&(this.active=12);for(let e=0;e<20;e++)this.drop[e*4+2]=.01}rand(){return this.seed=Math.imul(this.seed,1664525)+1013904223>>>0,this.seed/4294967296}update(e){let{dt:t,cold:n,gust:r,panel:i}=e,a=e.windX;this.debt=Math.min(3,this.debt+e.rate*t);for(let e=0;e<20;e++){let o=e*4;if(this.life[e]<0){if(this.debt>=1&&e<this.active){let t=this.rand(),a=this.rand();i&&t>i[0]&&t<i[2]&&a>i[1]&&a<i[3]&&this.rand()<.85&&(i[2]<.9?t=i[2]+(1-i[2])*this.rand():a=i[3]+(1-i[3])*this.rand()),--this.debt;let s=this.rand()<.16;this.r0[e]=(s?.024+.016*this.rand():.008+.014*this.rand())*(.8+.5*r),this.rnd[e]=this.rand(),this.age[e]=0,this.hold[e]=.35+1.3*this.rand()+n*(3+5*this.rand()),this.life[e]=this.hold[e]+1.2+n*1.5+(n>.8?1:4+6*this.rand()),this.vy[e]=0,this.drop[o]=t,this.drop[o+1]=a,this.drop[o+2]=this.r0[e],this.drop[o+3]=0}else this.st[e*2]=0,this.st[e*2+1]=0;continue}let s=this.age[e]=this.age[e]+t,c=.9+n*1.6,l=n>.8?0:U(this.hold[e],this.hold[e]+c,s),u=U(0,.14,s),d=1-U(this.life[e]-1.3,this.life[e],s);if(this.drop[o+2]=this.r0[e]*(1.25-.25*u)*(1-.36*l)*(.6+.4*d),l>.7){let n=Math.max(0,this.r0[e]-.016)/.03,i=.5+.5*Math.sin(s*(2+this.rnd[e]*3)+this.rnd[e]*20);this.vy[e]=Math.min(.5,this.vy[e]+t*n*.22*i),this.drop[o+1]-=this.vy[e]*t,this.drop[o]+=(a*r*.05+Math.sin(s*3+this.rnd[e]*9)*.004)*this.vy[e]*t*8,this.drop[o+3]=Math.min(1.6,this.vy[e]*6)}else this.drop[o]+=a*r*.012*t;this.st[e*2]=l,this.st[e*2+1]=u*d,(s>=this.life[e]||this.drop[o+1]<-.08||this.drop[o]<-.1||this.drop[o]>1.1)&&(this.life[e]=-1,this.st[e*2]=0,this.st[e*2+1]=0)}this.splash.setSpray(e.spray),i?this.splash.setMasks([[i[0],1-i[3],i[2],1-i[1]]]):this.splash.setMasks([]),this.splash.update(t)}burst(e,t,n){this.splash.burst(e,t,n)}build(e){let t=(t,n)=>{let r=e.createShader(t);return e.shaderSource(r,n),e.compileShader(r),e.getShaderParameter(r,e.COMPILE_STATUS)?r:(console.error(`[alpinisme] objectif :`,e.getShaderInfoLog(r)),null)},n=t(e.VERTEX_SHADER,W),r=t(e.FRAGMENT_SHADER,G);if(!n||!r)return null;let i=e.createProgram();return e.attachShader(i,n),e.attachShader(i,r),e.linkProgram(i),e.getProgramParameter(i,e.LINK_STATUS)?i:(console.error(`[alpinisme] objectif :`,e.getProgramInfoLog(i)),null)}draw(e,t,n,r,i,a){(!this.program||t!==this.generation)&&(this.program=this.build(e),this.generation=t,this.loc.clear());let o=this.program;if(!o)return;let s=t=>{let n=this.loc.get(t);return n===void 0&&(n=e.getUniformLocation(o,t),this.loc.set(t,n)),n};e.useProgram(o),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,n),e.uniform1i(s(`uFinal`),0),e.uniform2f(s(`uRes`),r,i),e.uniform1f(s(`uTime`),a.time),e.uniform4fv(s(`uDrop[0]`),this.drop),e.uniform2fv(s(`uDropS[0]`),this.st),e.uniform1f(s(`uFrost`),a.frost),e.uniform1f(s(`uGust`),a.gust),e.uniform2f(s(`uWindS`),a.windX,a.windY),a.panel&&e.uniform4f(s(`uPanel`),a.panel[0],a.panel[1],a.panel[2],a.panel[3]),e.uniform1f(s(`uPanelOn`),+!!a.panel),e.uniform3f(s(`uAir`),a.air[0],a.air[1],a.air[2]),e.uniform4f(s(`uCloud`),a.cloud,a.cloudPhase,0,a.night),e.uniform1f(s(`uVig`),a.vignette);let c=this.splash;e.uniform2f(s(`uSplRes`),r,i),e.uniform1f(s(`uSplTime`),c.time),e.uniform1f(s(`uSplSpray`),c.spray),e.uniform1f(s(`uSplFog`),c.fog),e.uniform1f(s(`uSplAmount`),c.amount),e.uniform1f(s(`uSplRefract`),c.refraction),e.uniform1f(s(`uSplSize`),c.size),e.uniform4fv(s(`uSplBurst[0]`),c.burstA),e.uniform4fv(s(`uSplBurstB[0]`),c.burstB),e.uniform4fv(s(`uSplRect[0]`),c.rects),e.drawArrays(e.TRIANGLES,0,3)}},K={clip:!1,zoom:1,rackLoop:0,pivot:.45,parallax:.034,fog:0,fogColor:[.7,.78,.9],fogStart:.5,fogEnd:0,exposure:0,contrast:1.04,saturation:1,temperature:0,vignette:.42,halation:.12,spray:0,night:0},q=[{...K,id:`depart`,walk:!0,orbit:[.25,.08,22,.05],flow:[.03,-.002,9],subject:[.84,.485],subjectM:[.75,.5],zoom:1.1,fIn:[.8,.2],fOut:[.74,.74],aperture:3.5,fog:.16,fogColor:[.2,.28,.46],fogStart:.6,fogEnd:0,exposure:.1,snow:.34,wind:.3,cold:.4,frost:.08,spray:.1,air:[.62,.7,.9],night:.45},{...K,id:`voir`,orbit:[.85,.22,17,.1],parallax:.05,flow:[.034,-.004,8],subject:[.6,.46],subjectM:[.66,.46],fIn:[.78,.68],fOut:[.52,.14],aperture:2.2,snow:.12,wind:.35,cold:.15,frost:0,spray:.16,air:[.9,.95,1]},{...K,id:`structurer`,walk:!0,orbit:[.25,.08,22,.05],flow:[.03,0,9],subject:[.84,.54],zoom:1.12,fIn:[.6,.25],fOut:[.76,.7],aperture:5.5,snow:.1,wind:.4,cold:.1,frost:0,spray:.22,air:[.95,.97,1],vignette:.36},{...K,id:`outiller`,layers:!0,orbit:[1,.3,15,.16],parallax:.085,pivot:.32,flow:[.034,0,10],subject:[.64,.56],fIn:[.51,.87],fOut:[.63,.25],aperture:9,rackLoop:13,exposure:.25,snow:.3,wind:.45,cold:1,frost:1,air:[.5,.6,.86],night:1,halation:.3},{...K,id:`methode`,walk:!0,orbit:[.25,.08,22,.05],flow:[-.06,.016,5],subject:[.64,.57],subjectM:[.6,.5],fIn:[.53,.2],fOut:[.74,.56],aperture:6,snow:.36,wind:.95,cold:.5,frost:.2,air:[.92,.96,1]},{...K,id:`realisations`,layers:!0,orbit:[.95,.28,16,.14],parallax:.08,pivot:.3,flow:[.036,-.003,9],subject:[.86,.66],zoom:1.08,fIn:[.775,.66],fOut:[.71,.4],aperture:7,snow:.42,wind:1.1,cold:.5,frost:.12,air:[.9,.92,.98]},{...K,id:`cabinet`,orbit:[.3,.1,26,.06],flow:[.03,0,10],subject:[.8,.44],subjectM:[.76,.5],fIn:[.7,.55],fOut:[.62,.27],aperture:6,snow:.26,wind:.5,cold:.85,frost:.5,air:[1,.8,.68],halation:.3},{...K,id:`arrivee`,orbit:[.35,.12,24,.3],parallax:.05,flow:[.034,0,10],subject:[.6,.48],fIn:[.275,.64],fOut:[.62,.45],aperture:8,snow:.2,wind:.3,cold:.6,frost:.14,air:[1,.86,.74],halation:.34}],Te={sun:[.818,.2235,.0118],horizon:.249,duration:42},Ee=`arrivee-lit`,De=[{cloud:1,gust:.4,storm:0,night:.3},{cloud:1,gust:.45,storm:0,night:0},{cloud:1,gust:.5,storm:0,night:.8},{cloud:1,gust:.6,storm:0,night:.5},{cloud:1,gust:.7,storm:0,night:0},{cloud:1,gust:1,storm:1,night:.35},{cloud:1,gust:.5,storm:0,night:.9}],Oe=[.72,.9,.63,.81,.53,.73,.475,.61,.5,.46,.555,.34,.58,.225,.548,.135,.512,.068],ke={r0:{shot:1,u:.5,v:.46},r1:{shot:1,u:.455,v:.25},r2:{shot:1,u:.66,v:.27},seracs:{shot:1,u:.66,v:.5},b0:{shot:4,u:.77,v:.8},b1:{shot:4,u:.735,v:.6},b2:{shot:4,u:.6,v:.43},b3:{shot:4,u:.545,v:.2},p0:{shot:5,u:.565,v:.34},p1:{shot:5,u:.71,v:.35},p2:{shot:5,u:.86,v:.47},cit:{shot:7,u:.618,v:.365}},Ae={0:[.711,.652,.018,.7,.767,.645,.018,.7,.7,.845,.07,.3,.79,.84,.06,.22],3:[.585,.64,.085,.22,.75,.68,.13,.26,.52,.87,.06,.2],6:[.578,.585,.022,.8,.578,.62,.06,.2,.652,.455,-.022,0,.752,.447,-.022,0],8:[.6,.47,.06,.3,.66,.475,.05,.28,.636,.535,.03,.35]},J=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},Y=(e,t,n)=>e+(t-e)*n,je=(e,t,n=.12,r=.42)=>1-J(n,r,Math.abs(e-t)),X=`/v7/alpinisme/p/`,Z=q.length;async function Me(e){let{canvas:t,stage:n,labels:r,mobile:i}=e,a=i&&Math.min(window.innerWidth,window.innerHeight)<700,o=a?1600:2560,s=a?640:1280,c=q.map(e=>({color:`${X}${e.id}-${o}.webp`,depth:`${X}${e.id}-depth-${s}.webp`,label:e.id}));c.push({color:`${X}${Ee}-${o}.webp`,depth:`${X}arrivee-depth-${s}.webp`,label:Ee});let l=new URLSearchParams(location.search),u=Math.min(q.length-1,Math.max(0,Math.round(e.start))),d=be(t,{shots:c,autoRender:!1,reducedMotion:!1,quality:i?`medium`:`high`,maxDpr:i?1.25:1.5,initial:{a:u,b:u,mix:0,overscan:.035,drift:.22,driftSpeed:1.15,grain:.2,grainSize:1.1,bokeh:.6,focusBand:.07,softness:.3,noiseScale:22,noiseAmount:.3}});if(!d)throw Error(`WebGL2 indisponible`);let f=d;await f.ready;let p=Ce(f,{kind:`snow`,count:i?700:1500,seed:11,initial:{depthRange:[.05,.75],size:1.15,opacity:.85}}),m=Ce(f,{kind:`snow`,count:i?160:340,seed:23,initial:{depthRange:[.7,1.25],size:2.4,opacity:.7}}),h=Ce(f,{kind:`mist`,count:i?26:46,seed:5,initial:{depthRange:[.35,1.05],opacity:0,size:1.2}}),g=new we(i),_={time:0,dt:0,rate:0,cold:0,frost:0,gust:0,windX:1,windY:-.2,air:[1,1,1],cloud:0,cloudPhase:0,night:0,spray:0,panel:null,vignette:.5};f.onPost(e=>g.draw(e.gl,e.generation,e.finalTexture,e.width,e.height,_));let v=q.map(()=>null),y=!l.has(`noclip`),ee=e=>{let t=q[e];if(!t||!t.clip||v[e]||!y)return;let n=document.createElement(`video`);n.muted=!0,n.loop=!0,n.playsInline=!0,n.preload=`auto`,n.crossOrigin=`anonymous`,n.setAttribute(`playsinline`,``),n.setAttribute(`muted`,``);let r={el:n,state:`loading`};v[e]=r,(async()=>{try{let i=await fetch(`${X}${t.id}-mask.webp`);if(!i.ok)throw Error(`masque ${t.id} : HTTP ${i.status}`);let o=await createImageBitmap(await i.blob(),{colorSpaceConversion:`none`,premultiplyAlpha:`none`});n.src=`${X}${t.id}${a?`-m`:``}.mp4`,await new Promise((e,r)=>{n.addEventListener(`canplay`,()=>e(),{once:!0}),n.addEventListener(`error`,()=>r(Error(`clip ${t.id}`)),{once:!0})}),f.attachVideo(e,n,o),e===q.length-1&&f.attachVideo(Z,n,o),r.state=`ready`}catch{r.state=`error`}})()},b=q.map(()=>!1),te=e=>{let t=q[e];!t||b[e]||(b[e]=!0,(async()=>{try{let n=await fetch(`${X}${t.id}-flow.webp`);if(!n.ok)return;let r=await createImageBitmap(await n.blob(),{colorSpaceConversion:`none`,premultiplyAlpha:`none`});f.attachFlow(e,r,t.flow[0],t.flow[1],t.flow[2]),e===q.length-1&&f.attachFlow(Z,r,t.flow[0],t.flow[1],t.flow[2])}catch{}})())},ne=q.map(()=>null),re=e=>{let t=q[e];if(!t||!t.walk||ne[e]||!y)return;let n=document.createElement(`video`);n.muted=!0,n.loop=!1,n.playsInline=!0,n.preload=`auto`,n.crossOrigin=`anonymous`,n.setAttribute(`playsinline`,``),n.setAttribute(`muted`,``);let r={el:n,state:`loading`,started:!1};ne[e]=r,(async()=>{try{let i=await fetch(`${X}${t.id}-walk-mask.webp`);if(!i.ok)throw Error(`masque de marche ${t.id} : HTTP ${i.status}`);let o=await createImageBitmap(await i.blob(),{colorSpaceConversion:`none`,premultiplyAlpha:`none`});n.src=`${X}${t.id}-walk${a?`-m`:``}.mp4`,await new Promise((e,r)=>{n.addEventListener(`canplay`,()=>e(),{once:!0}),n.addEventListener(`error`,()=>r(Error(`marche ${t.id}`)),{once:!0})}),f.attachVideo(e,n,o),r.state=`ready`}catch{r.state=`error`}})()},S=q.map(()=>!1),C=e=>{let t=q[e];!t||!t.layers||S[e]||(S[e]=!0,(async()=>{try{let n=async(e,t)=>{let n=await fetch(e);if(!n.ok)throw Error(`${e} : HTTP ${n.status}`);return createImageBitmap(await n.blob(),{colorSpaceConversion:t?`none`:`default`,premultiplyAlpha:`none`})},r=a?1600:2560,[i,o,s,c]=await Promise.all([n(`${X}${t.id}-L0-${r}.webp`,!1),n(`${X}${t.id}-L1-${r}.webp`,!1),n(`${X}${t.id}-L2-${r}.webp`,!1),n(`${X}${t.id}-Ld-${a?640:1280}.webp`,!0)]);f.attachLayers(e,[i,o,s],c)}catch{}})())},w=q.map(()=>!1),ie=e=>{let t=q[e];!t||t.id!==`voir`||w[e]||(w[e]=!0,(async()=>{try{let n=await fetch(`${X}${t.id}-alt.webp`);if(!n.ok)return;let r=await createImageBitmap(await n.blob(),{colorSpaceConversion:`none`,premultiplyAlpha:`none`}),i=r.width,a=r.height,o=T(r,i,a);r.close();let s=new Uint16Array(i*a*2);for(let e=0;e<i*a;e++)s[e*2]=x((o[e*4]*256+o[e*4+1])/65535),s[e*2+1]=x(o[e*4+2]/255);f.attachAltitude(e,i,a,s)}catch{}})())},ae=new Set,oe=e=>{v.forEach((t,n)=>{if(!t||t.state!==`ready`)return;let r=e.has(n);r&&t.el.paused?t.el.play().catch(()=>{}):!r&&!t.el.paused&&t.el.pause(),r?ae.add(n):ae.delete(n)})};f.setRoute(1,Oe);let se=[];r.querySelectorAll(`[data-lbl]`).forEach(e=>{let t=ke[e.dataset.lbl];t&&se.push({el:e,...t,group:e.dataset.group??``,shown:!1})});let ce=0,le=0,ue=0,de=0,E=null,D=window.matchMedia(`(hover: hover) and (pointer: fine)`).matches,O=e=>{ce=e.clientX/window.innerWidth*2-1,le=e.clientY/window.innerHeight*2-1};D&&window.addEventListener(`pointermove`,O,{passive:!0});let k=e=>{let n=e.target;if(!n||n.closest(`a, button, input, textarea, select, label, [data-panel], [data-map], .alp-head, .alp-pager`))return;let r=t.getBoundingClientRect();if(e.clientY>r.bottom)return;let i=f.screenToImage(e.clientX-r.left,e.clientY-r.top);Number.isFinite(i.depth)&&(E={depth:i.depth,t:j,shot:Math.round(me)})};window.addEventListener(`pointerdown`,k,{passive:!0});let fe=0,pe=0,A=!1,j=0,me=u,M=u,N=0,he=0,P=0,F=0,ge=0,I=9,L=.3,R=.6,_e=0,z=0,ve=-1,ye=0,B=()=>{let e=t.getBoundingClientRect();return fe=Math.max(1,e.width),pe=Math.max(1,e.height),A=window.innerHeight>window.innerWidth,f.resize(),!0};B();let xe=e=>{for(let t of[e,e+1,e-1])t<0||t>=q.length||(f.preload(t).catch(()=>{}),te(t),ee(t),re(t),C(t),ie(t));e>=q.length-2&&f.preload(Z).catch(()=>{})};xe(u);let V=0,H=window.setInterval(()=>{if(V>=q.length){window.clearInterval(H),f.preload(Z).catch(()=>{});return}f.preload(V).catch(()=>{}),te(V),V++},1400),Se=performance.now(),U=window.setInterval(()=>{performance.now()-Se>450&&oe(new Set)},500),W=f.state,G=(e,t,n,r)=>Y(e[r],t[r],n);return{frame:e=>{if(fe===0)return;Se=performance.now();let n=e.still,r=n?0:e.dt;j=e.time;let i=Math.min(q.length-1,Math.max(0,e.u)),a=Math.min(q.length-2,Math.floor(i)),o=a+1,s=i-a,c=Math.round(i),l=e.leg;if(l&&Number.isInteger(l.from)&&Math.abs(l.to-l.from)>1){let e=Math.min(l.from,l.to),t=Math.max(l.from,l.to);a=e,o=t,s=Math.min(1,Math.max(0,(i-e)/(t-e)))}l&&l.to>=0&&l.to<q.length&&(f.preload(l.to).catch(()=>{}),te(l.to),ee(l.to),re(l.to),C(l.to),ie(l.to));let u=q[a],d=q[o],v=De[Math.min(De.length-1,o-1)],y=s>1e-4&&s<.9999;y?(N=0,Math.round(me)!==c&&xe(c)):(M!==c&&(M=c,N=0,E=null,xe(c)),N+=r),me=i;let b=s<.5,x=b?u:d,S=b?a:o,w=J(.16,.47,s),ae=1-J(.53,.84,s),T=y&&!n?Math.min(w,ae)*v.cloud:0,D=b?J(0,.5,s):1-J(.5,1,s),O=b?D*D:D*D*(3-2*D)*.8,k=n?0:Math.max(0,Math.sin(j*.23)*Math.sin(j*.131+1.3))**3*.3*Math.min(1,Math.abs(x.wind)+.2),be=y?Math.sin(Math.PI*s)**2*v.gust:0,B=Math.min(1,Math.max(be,k));he+=r*(.1+.5*T+.25*be);let V=M===q.length-1&&!y;P+=((V&&N>2.2?1:0)-P)*(1-Math.exp(-r*(V?.55:3))),n&&(P=0);let H=S===q.length-1&&P>.002&&f.isLoaded(Z);W.a=S,W.b=H?Z:S,W.mix=H?P:0,W.transition=`rise`,W.noiseScale=46,W.noiseAmount=.2,W.softness=.2,W.glow=H?.7:0;let Ce=n?0:.012*Math.sin(j*.21),U=x.orbit??[0,0,20,0],we=(n||y?0:J(.4,3.2,N))*(A?.7:1),K=N*2*Math.PI/U[2],Ee=U[0]*Math.sin(K)*we,Oe=U[1]*Math.sin(K*.5+.8)*we,ke=n?0:U[3]*J(0,22,N)*+!y,X=S===q.length-1&&!n&&!y?.1*J(0,26,N):0,Me=x.layers||x.id===`voir`?.06:.035;W.zoom=x.zoom+Ce+X+(b?.3*O:.2*O);{let e=fe/pe,t=16/9,n=1/(Math.max(W.zoom,1)*(1+2*Me)),r=(e>t?1:e/t)*n,i=(e>t?t/e:1)*n,a=A?.5:.7,o=A?.3:.5,s=A&&x.subjectM?x.subjectM:x.subject;W.centerX=r<.999?Math.min(1,Math.max(0,(s[0]-a*r)/(1-r))):.5,W.centerY=i<.999?Math.min(1,Math.max(0,(s[1]-o*i)/(1-i))):.5}if(W.dolly=(b?.2*O:-.14*O)+ke,W.pivot=x.pivot,W.parallax=x.parallax*(A?.8:1),W.drift=n?0:.26+.5*B,W.overscan=Me,!n){let e=1-Math.exp(-r*2.2);ue+=(ce*.75-ue)*e,de+=(le*.5-de)*e}W.panX=ue+Ee+B*.12*Math.sin(j*7.3),W.panY=de+Oe+(b?-.9*O:1.1*O)+B*.1*Math.sin(j*9.1);let Ne=J(.9,3.4,N);if(x.rackLoop>0&&N>3.4){let e=(N-3.4)/x.rackLoop%1;Ne=e<.5?1-J(.3,.5,e):J(.8,1,e)}let Pe=f.depthAt(x.fIn[0],x.fIn[1],S),Fe=f.depthAt(x.fOut[0],x.fOut[1],S),Ie=Number.isFinite(Pe)&&Number.isFinite(Fe)?Y(Pe,Fe,y?0:Ne):.5;if(E&&!y){let e=J(0,.9,j-E.t)*(1-J(7,9,j-E.t));Ie=Y(Ie,E.depth,e),j-E.t>9&&(E=null)}W.focus=Ie,W.aperture=n?0:x.aperture*(1+.6*O)*(F>=3?0:1);let Q=J(.3,.7,s),Le=y?Math.sin(Math.PI*s)**2*v.storm:0;W.fog=Math.min(1,x.fog+.16*T+.2*B),W.fogColor[0]=x.fogColor[0],W.fogColor[1]=x.fogColor[1],W.fogColor[2]=x.fogColor[2],W.fogStart=x.fogStart+.4*T,W.fogEnd=x.fogEnd,W.fogNoise=n?0:.6,f.flowAmount=+!n,W.exposure=x.exposure-.5*Le-.1*B,W.contrast=x.contrast,W.saturation=x.saturation-.25*T,W.temperature=x.temperature,W.vignette=x.vignette,W.halation=x.halation,W.grain=n?0:.2,Le>.25&&!n&&(L-=r,L<=0&&(I=0,L=.35+.9*Math.abs(Math.sin(j*12.9898)*43758.5453%1),R=.25+.6*Math.abs(Math.sin(j*78.233)*12543.123%1))),I+=r;let Re=I<.05?I/.05:Math.exp(-(I-.05)/.16)*(.75+.25*Math.sin(I*70));W.flash=I<1.2?2.6*Re*Math.min(1,Le*2+.2):0,W.flashX=R,W.flashY=-.1;let ze=je(i,1,.06,.3);if(f.routeParams[0]=M===1&&!y?J(.8,4.6,N):+!!n,f.routeParams[1]=(n&&c===1?1:ze)*.95,f.routeParams[2]=A?.0034:.0024,M===1&&!y){z=J(.5,5.2,N);let e=N-6.5;ve=e>0&&e%8<4?e%8/4*1.25-.1:-1}else M!==1&&(y||(z=0),ve=-1);f.altShot=1,f.altParams[0]=n?1:z,f.altParams[1]=(n&&c===1?1:ze)*+(S===1),f.altParams[2]=A?48:72,f.altParams[3]=n?-1:ve,M===6&&!y?ye=N:M!==6&&!y&&(ye=0);let $=n?0:ye,Be=Te.sun[2],Ve=Y(Te.sun[1],Te.horizon+Be*2.1,J(1.5,17,$));f.duskShot=6,f.sun[0]=Te.sun[0],f.sun[1]=Ve,f.sun[2]=Be,f.sun[3]=1-.85*J(13,24,$),f.dusk[0]=J(8,21,$),f.dusk[1]=J(20,34,$),f.dusk[2]=J(27,40,$),f.dusk[3]=Te.horizon;let He=S===6?f.dusk[1]:0,Ue=S===6?J(17,25,$):0;{let e=q.length-1,t=M===e&&!y&&!n?N-2.5:-1,r=t<0?-1:t%17;f.sweepShot=H?Z:e,f.sweep[0]=r<0?-1:Y(.1,1.05,J(0,8,r)),f.sweep[1]=.075,f.sweep[2]=r<0?0:.75*(1-J(7,8.5,r))*J(0,.8,r),f.sweep[3]=.18}let We=H?Z:S,Ge=Ae[We];if(f.lightsShot=Ge?We:-1,Ge)for(let e=0;e<4;e++){let t=e*4;f.lights[t]=Ge[t]??0,f.lights[t+1]=Ge[t+1]??0,f.lights[t+2]=Ge[t+2]??.02;let r=n?.5:.5+.3*Math.sin(j*(1.3+e*.37)+e*2.1)+.2*Math.sin(j*(4.1+e)+e),i=(Ge[t+3]??0)*r*(H?P:1),a=ne[We];a&&a.state===`ready`&&(i=0),We===6&&(e<2?i*=1+1.6*He:i=Ue*(.85+.15*Math.sin(j*2.3+e))),f.lights[t+3]=i}let Ke=new Set;!n&&T<.98&&Ke.add(S),oe(Ke),ne.forEach((e,t)=>{if(!e||e.state!==`ready`)return;let r=t===S&&M===t&&!y&&!n;r&&!e.started&&N>.35?(e.started=!0,e.el.currentTime=0,e.el.play().catch(()=>{})):!r&&t!==S&&(e.started||e.el.currentTime>0)?(e.started=!1,e.el.pause(),e.el.currentTime!==0&&(e.el.currentTime=0)):!r&&e.started&&!e.el.paused&&y&&e.el.pause()});let qe=Math.min(1,G(u,d,Q,`snow`)+B*.7+T*.5),Je=G(u,d,Q,`wind`)*(1+2.6*B)+.12*Math.sin(j*.31),Ye=Math.max(G(u,d,Q,`night`),y?Math.sin(Math.PI*s)*v.night:0),Xe=F>=2?.55:F===1?.8:1,Ze=Y(u.air[0],d.air[0],Q),Qe=Y(u.air[1],d.air[1],Q),$e=Y(u.air[2],d.air[2],Q),et=1-.3*Ye-.25*He;for(let[e,t]of[[p,1],[m,1.5]])e.state.density=n?.45*qe:Math.min(1,(.12+.95*qe)*Xe),e.state.wind=Je*2.2*t,e.state.speed=n?0:(1.1+2.4*B+.8*Math.abs(Je))*t,e.state.color[0]=Math.min(1,(.55+.45*Ze)*et),e.state.color[1]=Math.min(1,(.55+.45*Qe)*et),e.state.color[2]=Math.min(1,(.55+.45*$e)*et);m.state.opacity=.55+.25*B,h.state.opacity=n?0:Math.min(.2,(.02+.07*Math.abs(Je)*qe+.16*B)*(1-.6*Ye)),h.state.wind=Je*9,h.state.speed=3+6*B,h.state.color[0]=Math.min(1,Ze*et),h.state.color[1]=Math.min(1,Qe*et),h.state.color[2]=Math.min(1,$e*et),_e+=r*Je;let tt=G(u,d,Q,`cold`);_.time=j,_.dt=r,_.rate=n?0:(.12+1.5*qe+2.4*B)*(F>=2?.6:1),_.cold=tt,_.frost=n?0:G(u,d,Q,`frost`)*(y?1-.3*T:J(0,5,N)*.35+.65),_.gust=n?0:B*(1-.6*T),_.windX=Je>=0?1:-1,_.windY=-.22,_.air=[Ze*(1-.45*Ye),Qe*(1-.4*Ye),$e*(1-.3*Ye)],_.cloud=T,_.cloudPhase=he,_.night=Math.min(1,Ye*.8+Le*.5),_.spray=n?0:G(u,d,Q,`spray`)*(.6+.4*qe),_.panel=e.panel,_.vignette=.3,ge>.9&&T<=.9&&!b&&d.cold<.6&&g.burst(.3+.3*v.gust,A?.5:.72,A?.25:.45),ge=T,g.update(_),f.render(j);let nt={routes:ze*(n?1:J(2.2,4.4,N)),belays:je(i,4,.06,.3)*(n?1:J(1.2,2.6,N)),peaks:je(i,5,.06,.3)*(n?1:J(1.2,2.6,N)),cit:je(i,7,.06,.3)*(n?1:J(3.5,5.5,N))},rt=t.getBoundingClientRect();for(let e of se){let t=e.shot===S?nt[e.group]??0:0,n=t>.004,r=0,i=0;if(n){let t=f.imageToScreen(e.u,e.v,S);r=t.x+rt.left,i=t.y+rt.top,n=Number.isFinite(r)&&r>(A?8:window.innerWidth*.43)&&r<window.innerWidth-30&&i>(A?210:60)&&i<rt.bottom-(A?30:60)}if(!n){e.shown&&=(e.el.style.visibility=`hidden`,!1);continue}e.el.style.transform=`translate3d(${r.toFixed(1)}px, ${i.toFixed(1)}px, 0)`,e.el.style.opacity=t.toFixed(3),e.shown||=(e.el.style.visibility=`visible`,!0)}},resize:B,setQuality:e=>{F=e,g.active=e>=2?10:i?12:20,f.setQuality(e>=2?`low`:e===1||i?`medium`:`high`)},get portrait(){return A},get stats(){return f.stats},dispose(){window.clearInterval(H),window.clearInterval(U),window.removeEventListener(`pointermove`,O),window.removeEventListener(`pointerdown`,k),v.forEach(e=>e?.el.pause()),ne.forEach(e=>e?.el.pause()),p.destroy(),m.destroy(),h.destroy(),f.destroy()}}}export{Me as createScene};