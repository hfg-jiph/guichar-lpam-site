import{r as e}from"./motion.BQOm36Rp.js";var t=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`,n=`#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,r=`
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
`,i=`${t}
${r}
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

out vec4 fragColor;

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

  Hit hA = march(uDepA, pA, uShiftA, uRangeA, jit);
  vec3 col = textureGrad(uColA, hA.uv, gxA, gyA).rgb;
  float d = hA.d;
  float r = 0.0;
  Hit hB = hA;

  if (uMode == 1) {
    hB = march(uDepB, pB, uShiftB, uRangeB, jit);
    vec3 cB = textureGrad(uColB, hB.uv, gxB, gyB).rgb;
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
`,a=`${t}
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
`,o=`${t}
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
`,s=`${t}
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
`,c=`${t}
${r}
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
`,l=`${t}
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
`,u=`${t}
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
`,d=`${t}
${r}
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
`,f=`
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
`,p=class{gl;handle;loc=new Map;constructor(e,t){this.gl=e,this.handle=t}at(e){let t=this.loc.get(e);return t===void 0&&(t=this.gl.getUniformLocation(this.handle,e),this.loc.set(e,t)),t}use(){return this.gl.useProgram(this.handle),this}f(e,t,n,r,i){let a=this.at(e);if(a===null)return this;let o=this.gl;return n===void 0?o.uniform1f(a,t):r===void 0?o.uniform2f(a,t,n):i===void 0?o.uniform3f(a,t,n,r):o.uniform4f(a,t,n,r,i),this}v3(e,t){let n=this.at(e);return n!==null&&this.gl.uniform3f(n,t[0],t[1],t[2]),this}i(e,t,n){let r=this.at(e);return r===null||(n===void 0?this.gl.uniform1i(r,t):this.gl.uniform2i(r,t,n)),this}tex(e,t,n){let r=this.gl;r.activeTexture(r.TEXTURE0+t),r.bindTexture(r.TEXTURE_2D,n);let i=this.at(e);return i!==null&&r.uniform1i(i,t),this}dispose(){this.gl.deleteProgram(this.handle)}};function m(e,t,r){let i=(t,n)=>{let i=e.createShader(t);return i?(e.shaderSource(i,n),e.compileShader(i),!e.getShaderParameter(i,e.COMPILE_STATUS)&&!e.isContextLost()?(console.error(`[plate] compilation (${r}) :`,e.getShaderInfoLog(i)),e.deleteShader(i),null):i):null},a=i(e.VERTEX_SHADER,n),o=i(e.FRAGMENT_SHADER,t);if(!a||!o)return null;let s=e.createProgram();return s?(e.attachShader(s,a),e.attachShader(s,o),e.linkProgram(s),e.deleteShader(a),e.deleteShader(o),!e.getProgramParameter(s,e.LINK_STATUS)&&!e.isContextLost()?(console.error(`[plate] édition de liens (${r}) :`,e.getProgramInfoLog(s)),e.deleteProgram(s),null):new p(e,s)):null}function h(e,t,n,r){let i=e.createTexture(),a=e.createFramebuffer();if(!i||!a)return null;e.bindTexture(e.TEXTURE_2D,i),e.texStorage2D(e.TEXTURE_2D,1,r===`rgba16f`?e.RGBA16F:e.R16F,t,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.bindFramebuffer(e.FRAMEBUFFER,a),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,i,0);let o=e.checkFramebufferStatus(e.FRAMEBUFFER)===e.FRAMEBUFFER_COMPLETE;return e.bindFramebuffer(e.FRAMEBUFFER,null),o?{fbo:a,tex:i,w:t,h:n,format:r}:(e.deleteFramebuffer(a),e.deleteTexture(i),null)}function g(e,t){t&&(e.deleteFramebuffer(t.fbo),e.deleteTexture(t.tex))}function _(e,t,n){let r=e.createTexture();if(!r)return null;let i=Math.floor(Math.log2(Math.max(t.width,t.height)))+1;return e.bindTexture(e.TEXTURE_2D,r),C(e),e.texStorage2D(e.TEXTURE_2D,i,e.SRGB8_ALPHA8,t.width,t.height),e.texSubImage2D(e.TEXTURE_2D,0,0,0,e.RGBA,e.UNSIGNED_BYTE,t),e.generateMipmap(e.TEXTURE_2D),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),n>1&&e.texParameterf(e.TEXTURE_2D,34046,n),r}function v(e,t){let n=e.createTexture();return n?(e.bindTexture(e.TEXTURE_2D,n),C(e),e.texImage2D(e.TEXTURE_2D,0,e.R8,e.RED,e.UNSIGNED_BYTE,t),S(e),n):null}function y(e,t,n,r){let i=e.createTexture();if(!i)return null;let a=new Uint16Array(r.length);for(let e=0;e<r.length;e++)a[e]=E(r[e]);return e.bindTexture(e.TEXTURE_2D,i),C(e),e.pixelStorei(e.UNPACK_ALIGNMENT,2),e.texImage2D(e.TEXTURE_2D,0,e.R16F,t,n,0,e.RED,e.HALF_FLOAT,a),e.pixelStorei(e.UNPACK_ALIGNMENT,4),S(e),i}function b(e,t,n,r){let i=e.createTexture();return i?(e.bindTexture(e.TEXTURE_2D,i),C(e),e.pixelStorei(e.UNPACK_ALIGNMENT,1),e.texImage2D(e.TEXTURE_2D,0,e.R8,t,n,0,e.RED,e.UNSIGNED_BYTE,r),e.pixelStorei(e.UNPACK_ALIGNMENT,4),S(e),i):null}function x(e,t){let n=e.createTexture();return n?(e.bindTexture(e.TEXTURE_2D,n),C(e),e.texImage2D(e.TEXTURE_2D,0,e.SRGB8_ALPHA8,1,1,0,e.RGBA,e.UNSIGNED_BYTE,t),S(e),n):null}function S(e){e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE)}function C(e){e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!1),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.NONE)}var w=new Float32Array(1),T=new Uint32Array(w.buffer);function E(e){w[0]=e;let t=T[0],n=t>>>16&32768,r=(t>>>23&255)-127+15,i=t&8388607;return r<=0?r<-10?n:(i=(i|8388608)>>1-r,n|i+4096>>13):r>=31||(i+=4096,i&8388608&&(i=0,r+=1,r>=31))?n|31744:n|r<<10|i>>13}var D=256;async function O(e,t){let n=async e=>{let n=await fetch(e,{signal:t});if(!n.ok)throw Error(`${e} : HTTP ${n.status}`);return n.blob()},[r,i]=await Promise.all([n(e.color),e.depth?n(e.depth):Promise.resolve(null)]);return{color:r,depth:i}}async function k(e,t){try{return await createImageBitmap(e,{premultiplyAlpha:`none`,colorSpaceConversion:t?`none`:`default`,imageOrientation:`none`})}catch(t){if(t instanceof TypeError)return createImageBitmap(e);throw t}}function A(e,t){if(typeof OffscreenCanvas<`u`){let n=new OffscreenCanvas(e,t).getContext(`2d`,{willReadFrequently:!0});if(n)return n}let n=document.createElement(`canvas`);n.width=e,n.height=t;let r=n.getContext(`2d`,{willReadFrequently:!0});if(!r)throw Error(`canvas 2D indisponible`);return r}function j(e,t,n){let r=A(t,n);return r.imageSmoothingEnabled=!0,r.imageSmoothingQuality=`high`,r.drawImage(e,0,0,t,n),r.getImageData(0,0,t,n).data}async function ee(e,t){let[n,r]=await Promise.all([k(e.color,!1),e.depth?k(e.depth,!0):Promise.resolve(null)]),i=null,a=null,o;if(!r)o={w:1,h:1,data:new Float32Array([.5])};else if(t.depth16){let e=r.width,t=r.height,n=j(r,e,t),i=new Float32Array(e*t);for(let r=0;r<e*t;r++)i[r]=(n[r*4]*256+n[r*4+1])/65535;a={w:e,h:t,data:i},o=M(i,e,t),r.close()}else{i=r;let e=Math.min(D,r.width),t=Math.max(1,Math.round(e*r.height/r.width)),n=j(r,e,t),a=new Float32Array(e*t);for(let r=0;r<e*t;r++)a[r]=n[r*4]/255;o={w:e,h:t,data:a}}let{ground:s,hMax:c}=P(o);return{color:n,depth8:i,depth16:a,cpu:o,ground:s,hMax:c,range:N(o)}}function M(e,t,n){let r=Math.min(D,t),i=Math.max(1,Math.round(r*n/t)),a=new Float32Array(r*i);for(let o=0;o<i;o++)for(let s=0;s<r;s++)a[o*r+s]=e[Math.min(n-1,Math.floor((o+.5)*n/i))*t+Math.min(t-1,Math.floor((s+.5)*t/r))];return{w:r,h:i,data:a}}function N(e){let t=1,n=0;for(let r=0;r<e.data.length;r++){let i=e.data[r];i<t&&(t=i),i>n&&(n=i)}return[Math.max(0,t-.03),Math.min(1,n+.03)]}function P(e){let{w:t,h:n,data:r}=e,i=new Uint8Array(n),a=new Float32Array(t),o=new Float32Array(n);for(let e=0;e<n;e++)a.set(r.subarray(e*t,e*t+t)),a.sort(),o[e]=a[Math.floor(t*.25)];let s=new Float32Array(n);for(let e=0;e<n;e++){let t=0,r=0;for(let i=-2;i<=2;i++){let a=e+i;a<0||a>=n||(t+=o[a],r++)}s[e]=t/r,i[e]=Math.round(Math.min(Math.max(s[e],0),1)*255)}let c=[];for(let e=0;e<n;e++)for(let n=0;n<t;n+=2)c.push(Math.max(r[e*t+n]-s[e],0));return c.sort((e,t)=>e-t),{ground:i,hMax:Math.max(c[Math.floor(c.length*.99)]??.1,.02)}}function F(e,t,n){let{w:r,h:i,data:a}=e,o=Math.min(Math.max(t*r-.5,0),r-1),s=Math.min(Math.max(n*i-.5,0),i-1),c=Math.floor(o),l=Math.floor(s),u=Math.min(c+1,r-1),d=Math.min(l+1,i-1),f=o-c,p=s-l,m=a[l*r+c],h=a[l*r+u],g=a[d*r+c],_=a[d*r+u];return(m*(1-f)+h*f)*(1-p)+(g*(1-f)+_*f)*p}var I=e=>Math.min(Math.max(e,0),1);function L(e,t,n,r,i,a,o){let s=t/Math.max(n,1),c=r/Math.max(i,1),l=1,u=1;s>c?u=c/s:l=s/c;let d=1/(Math.max(e.zoom,1)*(1+2*Math.max(e.overscan,0)));l*=d,u*=d;let f=I(e.centerX),p=I(e.centerY),m=Math.min(t,n),h=-a*e.parallax*m/Math.max(t,1)*l,g=-o*e.parallax*m/Math.max(n,1)*u;return{ox:f*(1-l),oy:p*(1-u),sx:l,sy:u,tx:h,ty:g,dolly:e.dolly,cx:f,cy:p,pivot:e.pivot}}function R(e,t,n,r){let i=r-e.pivot,a=t+i*(e.tx+e.dolly*(t-e.cx)),o=n+i*(e.ty+e.dolly*(n-e.cy));return[(a-e.ox)/e.sx,(o-e.oy)/e.sy]}function z(e,t,n,r,i){let a=e.ox+r*e.sx,o=e.oy+i*e.sy,s=t=>{let n=t-e.pivot,r=1+e.dolly*n;return[(a-n*(e.tx-e.dolly*e.cx))/r,(o-n*(e.ty-e.dolly*e.cy))/r]};if(Math.abs(e.tx)+Math.abs(e.ty)<1e-9&&Math.abs(e.dolly)<1e-9)return{u:a,v:o,depth:F(t,a,o)};let c=(n[1]-n[0])/48,l=n[1],u=l,d=s(l),f=F(t,d[0],d[1]);for(let e=0;e<48&&f<l;e++)u=l,l-=c,d=s(l),f=F(t,d[0],d[1]);let p=l,m=u;for(let e=0;e<8;e++){let e=.5*(p+m),n=s(e),r=F(t,n[0],n[1]);r>=e?(p=e,d=n,f=r):m=e}return{u:d[0],v:d[1],depth:f}}function B(e,t,n){if(t===0)return[0,0];let r=e*n*2*Math.PI,i=.72*Math.sin(r/23+.4)+.28*Math.sin(r/9.7+1.9),a=.62*Math.sin(r/29+2.2)+.38*Math.sin(r/13+.7);return[i*t,a*t*.6]}var V=Object.freeze({a:0,b:1,mix:0,transition:`fade`,softness:.15,noiseScale:28,noiseAmount:.25,irisX:.5,irisY:.5,glow:0,glowColor:[1,.74,.46],centerX:.5,centerY:.5,zoom:1,overscan:.04,panX:0,panY:0,parallax:.03,pivot:.5,dolly:0,drift:0,driftSpeed:1,focus:.5,focusBand:.06,aperture:0,bokeh:.5,fogColor:[.74,.77,.8],fog:0,fogStart:.6,fogEnd:0,fogNoise:0,flash:0,flashColor:[.82,.88,1],flashX:.5,flashY:-.15,exposure:0,contrast:1,saturation:1,temperature:0,tint:0,shadows:[1,1,1],highlights:[1,1,1],lift:[0,0,0],vignette:0,grain:0,grainSize:1,halation:0,halationColor:[1,.46,.26]}),H=new Set([`exposure`,`contrast`,`saturation`,`temperature`,`tint`,`shadows`,`highlights`,`lift`,`vignette`,`grain`,`grainSize`,`halationColor`]),U=[{steps:10,samples:24,scale:.8,dof:.34},{steps:12,samples:28,scale:1,dof:.4},{steps:16,samples:40,scale:1,dof:.5},{steps:24,samples:64,scale:1,dof:.5}],W={fade:0,rise:1,"depth-near":2,"depth-far":3,iris:4},G=40,K=[],q=[];for(let e of Object.keys(V)){let t=V[e];typeof t==`number`?K.push(e):Array.isArray(t)&&q.push(e)}var J=(e,t,n)=>Math.min(Math.max(e,t),n);function Y(e){let t=J(e,0,1);return t<=.04045?t/12.92:((t+.055)/1.055)**2.4}function X(e){return[Y(e[0]),Y(e[1]),Y(e[2])]}function Z(e,t){let n=J(e,-1,1),r=J(t,-1,1),i=1+.2*n+.05*r,a=1+.02*n-.12*r,o=1-.24*n+.05*r,s=.2126*i+.7152*a+.0722*o;return[i/s,a/s,o/s]}var Q=class{canvas;gl;state;shots;ready;stats={fps:0,frameMs:0,gpuMs:NaN,cpuMs:0,level:3,width:0,height:0,dofWidth:0,dofHeight:0,samples:0,steps:0,frames:0};ok=!1;options;records;programs=null;vao=null;dummyColor=null;dummyDepth=null;targets=new Map;aniso=1;generation=0;resolveReady;rejectReady;readySettled=!1;readyPending=!1;cssW=1;cssH=1;W=1;H=1;dpr=1;lastDpr=0;needsResize=!0;visible=!0;destroyed=!1;lost=!1;staticMode=!1;reducedMotion;forceDraw=!1;dirtyFull=!0;dirtyComposite=!0;snap=new Float64Array(K.length+q.length*3).fill(NaN);snapTransition=``;grainFrame=-1;effPan=[0,0];lastTime=0;overlayTime=NaN;quality;level=3;maxLevel=3;lastLevelChange=0;raises=0;lastDraw=0;fpsWindowStart=0;fpsCount=0;baseInterval=1e3/60;lastTick=0;continuous=0;timerExt=null;queries=[];activeQuery=null;gpuSamples=0;gpuWarmup=0;overSince=0;overlays=[];abort=new AbortController;cleanups=[];tickQueued=!1;constructor(t,n,r){this.canvas=t,this.gl=n,this.options=r,this.shots=r.shots.slice(),this.state=structuredClone(V),this.shots.length<2&&(this.state.b=0),r.initial&&this.set(r.initial),this.records=this.shots.map(()=>({status:`idle`,promise:null,blobs:null,color:null,depth:null,ground:null,w:1,h:1,cpu:null,range:[0,1],hMax:.2}));let i=window.matchMedia(`(prefers-reduced-motion: reduce)`);if(this.reducedMotion=r.reducedMotion??i.matches,r.reducedMotion===void 0){let e=()=>{this.reducedMotion=i.matches,this.dirtyFull=!0};i.addEventListener(`change`,e),this.cleanups.push(()=>i.removeEventListener(`change`,e))}let a=window.matchMedia(`(pointer: coarse)`).matches;if(this.quality=r.quality??`auto`,this.maxLevel=a?2:3,this.level=this.levelFor(this.quality),this.ready=new Promise((e,t)=>{this.resolveReady=e,this.rejectReady=t}),this.ready.catch(()=>{}),!this.initGpu())return;this.ok=!0,t.dataset.plate=`loading`;let o=e=>{e.preventDefault(),this.lost=!0,this.dropGpu()},s=()=>{if(this.lost=!1,this.initGpu()){this.generation++;for(let[e,t]of this.records.entries())t.blobs&&t.status!==`error`&&(t.status=`loading`,t.promise=this.decodeAndUpload(e,t.blobs).catch(e=>{t.status=`error`,console.warn(`[plate] plan non restauré :`,e)}));this.invalidate()}};t.addEventListener(`webglcontextlost`,o),t.addEventListener(`webglcontextrestored`,s),this.cleanups.push(()=>{t.removeEventListener(`webglcontextlost`,o),t.removeEventListener(`webglcontextrestored`,s)});let c=new ResizeObserver(()=>{this.needsResize=!0,this.dirtyFull=!0});c.observe(t),this.cleanups.push(()=>c.disconnect());let l=new IntersectionObserver(e=>{for(let t of e)this.visible=t.isIntersecting},{rootMargin:`10% 0px`});l.observe(t),this.cleanups.push(()=>l.disconnect());let u=()=>{document.hidden||(this.dirtyComposite=!0)};document.addEventListener(`visibilitychange`,u),this.cleanups.push(()=>document.removeEventListener(`visibilitychange`,u));let d=this.index(this.state.a),f=this.index(this.state.b),p=[this.load(d)];this.state.mix>0&&f!==d&&p.push(this.load(f)),Promise.all(p).then(()=>{this.readyPending=!0,this.forceDraw=!0,this.invalidate(),this.options.autoRender===!1&&this.render(this.lastTime),setTimeout(()=>{this.destroyed||this.load(this.index(this.state.b)).catch(()=>{})},120)},e=>{this.canvas.dataset.plate=`error`,this.settleReady(e instanceof Error?e:Error(String(e)))}),r.autoRender!==!1&&this.cleanups.push(e(e=>{this.tickQueued||(this.tickQueued=!0,queueMicrotask(()=>{this.tickQueued=!1,this.render(e)}))}))}set(e){let t=this.state;for(let[n,r]of Object.entries(e))if(!(r===void 0||!(n in V))){if(Array.isArray(r)){let e=t[n];e[0]=Number(r[0]),e[1]=Number(r[1]),e[2]=Number(r[2])}else t[n]=n===`transition`?r in W?r:`fade`:Number(r)}this.ok&&(e.a!==void 0||e.b!==void 0)&&(this.load(this.index(this.state.a)).catch(()=>{}),this.load(this.index(this.state.b)).catch(()=>{}))}invalidate(){this.dirtyFull=!0,this.dirtyComposite=!0}index(e){let t=this.shots.length;return J(Math.round(Number.isFinite(e)?e:0),0,t-1)}diffState(){let e=this.state,t=0;for(let n of K){let r=e[n];r!==this.snap[t]&&(H.has(n)?this.dirtyComposite=!0:this.dirtyFull=!0,this.snap[t]=r),t++}for(let n of q){let r=e[n];for(let e=0;e<3;e++){let i=r[e];i!==this.snap[t]&&(H.has(n)?this.dirtyComposite=!0:this.dirtyFull=!0,this.snap[t]=i),t++}}this.state.transition!==this.snapTransition&&(this.snapTransition=this.state.transition,this.dirtyFull=!0)}isLoaded(e){return this.records[this.index(e)]?.status===`ready`}preload(e){return this.load(this.index(e))}load(e){let t=this.records[e];if(!t)return Promise.reject(Error(`plan ${e} inexistant`));if(t.promise)return t.promise;t.status=`loading`;let n=this.shots[e];return t.promise=O(n,this.abort.signal).then(n=>(t.blobs=n,this.decodeAndUpload(e,n))).catch(r=>{t.status=`error`;let i=r instanceof Error?r:Error(String(r));throw!this.destroyed&&i.name!==`AbortError`&&(this.options.onError?.(i,e),console.warn(`[plate] plan ${n.label??e} non chargé :`,i.message)),i}),t.promise}async decodeAndUpload(e,t){let n=this.records[e],r=this.shots[e],i=this.generation,a=await ee(t,r);if(this.destroyed||this.lost||i!==this.generation){a.color.close(),a.depth8?.close();return}let o=this.gl;n.color=_(o,a.color,this.aniso),n.w=a.color.width,n.h=a.color.height,a.color.close(),a.depth8?(n.depth=v(o,a.depth8),a.depth8.close()):n.depth=a.depth16?y(o,a.depth16.w,a.depth16.h,a.depth16.data):b(o,1,1,new Uint8Array([128])),n.ground=b(o,1,a.ground.length,a.ground),n.cpu=a.cpu,n.range=a.range,n.hMax=a.hMax,n.status=`ready`,this.invalidate()}settleReady(e){this.readySettled||(this.readySettled=!0,e?this.rejectReady(e):this.resolveReady())}initGpu(){let e=this.gl;if(!e.getExtension(`EXT_color_buffer_float`))return!1;let t=e.getExtension(`EXT_texture_filter_anisotropic`);this.aniso=t?Math.min(4,e.getParameter(t.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):1,this.timerExt=e.getExtension(`EXT_disjoint_timer_query_webgl2`),this.queries=[],this.activeQuery=null,this.gpuWarmup=0;let n=m(e,i,`scène`),r=m(e,a,`préfiltre`),f=m(e,o,`tuiles`),p=m(e,s,`dilatation`),h=m(e,c,`collecte`),g=m(e,l,`réduction`),_=m(e,u,`agrandissement`),v=m(e,d,`composition`);return!n||!r||!f||!p||!h||!g||!_||!v?!1:(this.programs={scene:n,prefilter:r,tile:f,dilate:p,gather:h,down:g,up:_,composite:v},this.vao=e.createVertexArray(),this.dummyColor=x(e,new Uint8Array([0,0,0,255])),this.dummyDepth=b(e,1,1,new Uint8Array([128])),this.targets.clear(),!0)}dropGpu(){this.programs=null,this.vao=null,this.dummyColor=null,this.dummyDepth=null,this.targets.clear(),this.queries=[],this.activeQuery=null;for(let e of this.records)e.color=null,e.depth=null,e.ground=null}target(e,t,n,r){let i=this.targets.get(e);if(i&&i.w===t&&i.h===n)return i;g(this.gl,i??null);let a=h(this.gl,Math.max(1,t),Math.max(1,n),r);if(!a)throw Error(`[plate] cible ${e} impossible`);return this.targets.set(e,a),a}levelFor(e){return e===`low`?1:e===`medium`?2:e===`high`?3:this.maxLevel}setQuality(e){this.quality=e,this.setLevel(this.levelFor(e)),this.raises=0}setLevel(e){let t=J(e,0,3);t!==this.level&&(this.level=t,this.lastLevelChange=performance.now(),this.stats.gpuMs=NaN,this.gpuSamples=0,this.gpuWarmup=7,this.overSince=0,this.needsResize=!0,this.invalidate())}resize(){let e=window.matchMedia(`(pointer: coarse)`).matches,t=this.options.maxDpr??(e?1.25:1.5),n=J(this.options.renderScale??1,.3,1)*U[this.level].scale;this.lastDpr=window.devicePixelRatio||1,this.dpr=Math.min(this.lastDpr,t)*n,this.cssW=Math.max(1,this.canvas.clientWidth),this.cssH=Math.max(1,this.canvas.clientHeight);let r=Math.max(1,Math.round(this.cssW*this.dpr)),i=Math.max(1,Math.round(this.cssH*this.dpr));(this.canvas.width!==r||this.canvas.height!==i)&&(this.canvas.width=r,this.canvas.height=i),this.W=r,this.H=i,this.needsResize=!1,this.invalidate()}render(e){if(this.destroyed||this.lost||!this.programs)return;let t=performance.now(),n=e??t/1e3;this.lastTime=n,this.trackTick(t);let r=this.pair();if(!r||!this.forceDraw&&(!this.visible||document.hidden))return;(this.needsResize||(window.devicePixelRatio||1)!==this.lastDpr)&&this.resize(),this.diffState();let i=!this.reducedMotion&&!this.staticMode,a=this.state;if(i){if((a.drift!==0||a.fogNoise>0&&a.fog>0)&&(this.dirtyFull=!0),a.grain>0){let e=Math.floor(n*24);e!==this.grainFrame&&(this.grainFrame=e,this.dirtyComposite=!0)}for(let e of this.overlays)e.animating?.()&&(this.dirtyComposite=!0)}if(!(!this.dirtyFull&&!this.dirtyComposite&&!this.forceDraw))try{this.draw(n,i,r,t)}catch(e){this.gpuEnd(),console.error(`[plate] rendu interrompu :`,e),this.canvas.dataset.plate=`error`,this.settleReady(e instanceof Error?e:Error(String(e))),this.destroy()}}renderStatic(){this.staticMode=!0,this.grainFrame=0,this.invalidate(),this.forceDraw=!0;let e=()=>{this.forceDraw=!0,this.render(0)};this.pair()?e():this.ready.then(e,()=>{})}pair(){let e=this.state,t=this.index(e.a),n=this.index(e.b),r=this.records[t],i=this.records[n];r.status===`idle`&&this.load(t).catch(()=>{}),i.status===`idle`&&this.load(n).catch(()=>{});let a=r.status===`ready`,o=i.status===`ready`&&n!==t,s=J(Number.isFinite(e.mix)?e.mix:0,0,1);return a&&(!o||s<=0)?{A:r,B:null,mix:0}:o&&(!a||s>=1)?{A:i,B:null,mix:0}:a&&o?{A:r,B:i,mix:s}:null}draw(e,t,n,r){let i=this.gl,a=performance.now();this.gpuBegin(),i.bindVertexArray(this.vao),i.disable(i.BLEND),i.disable(i.DEPTH_TEST),i.disable(i.SCISSOR_TEST),i.disable(i.CULL_FACE),i.colorMask(!0,!0,!0,!0);let o=t?e:0,s=this.dirtyFull||!this.targets.has(`scene`),c=this.dofParams();s&&this.drawScene(o,n,c),this.drawComposite(c),this.drawOverlays(e,t,c),this.gpuEnd(),this.dirtyFull=!1,this.dirtyComposite=!1,this.forceDraw=!1;let l=performance.now()-a;this.stats.cpuMs=this.stats.frames?this.stats.cpuMs*.9+l*.1:l;let u=r-this.lastDraw;this.lastDraw&&u<250?(this.stats.frameMs=this.stats.frameMs?this.stats.frameMs*.92+u*.08:u,this.continuous=u<this.baseInterval*2.6?this.continuous+1:0):this.continuous=0,this.lastDraw=r,this.stats.frames++,this.fpsCount++,r-this.fpsWindowStart>=1e3&&(this.stats.fps=Math.round(this.fpsCount*1e3/(r-this.fpsWindowStart)),this.fpsWindowStart=r,this.fpsCount=0);let d=U[this.level];this.stats.level=this.level,this.stats.width=this.W,this.stats.height=this.H,this.stats.dofWidth=c.on?c.w:0,this.stats.dofHeight=c.on?c.h:0,this.stats.samples=d.samples,this.stats.steps=d.steps,this.govern(r),this.readyPending&&(this.readyPending=!1,this.canvas.dataset.plate=`ready`,this.settleReady())}dofParams(){let e=this.state,t=U[this.level],n=Math.max(e.aperture,0)*(this.H/1080),r=n*(1-J(e.focusBand,0,1))>.75,i=t.dof;return{on:r,cocFull:n,w:Math.ceil(this.W*i),h:Math.ceil(this.H*i),scale:i}}view(e){return L(this.state,this.cssW,this.cssH,e.w,e.h,this.effPan[0],this.effPan[1])}drawScene(e,t,n){let r=this.gl,i=this.programs,a=this.state,o=U[this.level],[s,c]=B(e,a.drift,a.driftSpeed);this.effPan=[a.panX+s,a.panY+c];let l=this.target(`scene`,this.W,this.H,`rgba16f`);r.bindFramebuffer(r.FRAMEBUFFER,l.fbo),r.viewport(0,0,this.W,this.H);let u=t.A,d=t.B??t.A,f=this.view(u),p=this.view(d),m=X(a.fogColor),h=X(a.flashColor),g=X(a.glowColor);i.scene.use().tex(`uColA`,0,u.color).tex(`uDepA`,1,u.depth).tex(`uColB`,2,d.color).tex(`uDepB`,3,d.depth).tex(`uGroundB`,4,d.ground??this.dummyDepth).f(`uRes`,this.W,this.H).f(`uWinA`,f.ox,f.oy,f.sx,f.sy).f(`uWinB`,p.ox,p.oy,p.sx,p.sy).f(`uShiftA`,f.tx,f.ty).f(`uShiftB`,p.tx,p.ty).f(`uDolly`,a.dolly).f(`uCenter`,f.cx,f.cy).f(`uPivot`,a.pivot).i(`uSteps`,o.steps).f(`uRangeA`,u.range[0],u.range[1]).f(`uRangeB`,d.range[0],d.range[1]).f(`uAspectB`,d.w/d.h).f(`uHMaxB`,d.hMax).i(`uMode`,+!!t.B).i(`uTrans`,W[a.transition]??0).f(`uMix`,t.mix).f(`uSoft`,Math.max(a.softness,1e-4)).f(`uNoiseScale`,Math.max(a.noiseScale,.5)).f(`uNoiseAmt`,a.noiseAmount).f(`uIris`,a.irisX,a.irisY).f(`uGlow`,a.glow).v3(`uGlowColor`,g).v3(`uFogColor`,m).f(`uFog`,J(a.fog,0,1)).f(`uFogStart`,a.fogStart).f(`uFogEnd`,a.fogEnd).f(`uFogNoise`,J(a.fogNoise,0,1)).f(`uTime`,e).f(`uFlash`,Math.max(a.flash,0)).v3(`uFlashColor`,h).f(`uFlashPos`,a.flashX,a.flashY),r.drawArrays(r.TRIANGLES,0,3);let _=a.halation>0;if(!n.on&&!_)return;let v=this.target(`half`,n.w,n.h,`rgba16f`),y=n.cocFull*n.scale,b=Math.min(y,G);if(r.bindFramebuffer(r.FRAMEBUFFER,v.fbo),r.viewport(0,0,v.w,v.h),i.prefilter.use().tex(`uScene`,0,l.tex).f(`uSceneSize`,this.W,this.H).f(`uDstSize`,v.w,v.h).f(`uBokeh`,J(a.bokeh,0,2)).f(`uFocus`,a.focus).f(`uBand`,Math.max(a.focusBand,0)).f(`uCocScale`,n.on?y:0).f(`uCocMax`,n.on?b:0),r.drawArrays(r.TRIANGLES,0,3),n.on){let e=Math.ceil(v.w/8),t=Math.ceil(v.h/8),n=this.target(`tiles`,e,t,`r16f`);r.bindFramebuffer(r.FRAMEBUFFER,n.fbo),r.viewport(0,0,e,t),i.tile.use().tex(`uHalf`,0,v.tex).i(`uHalfSize`,v.w,v.h),r.drawArrays(r.TRIANGLES,0,3);let a=this.target(`dilated`,e,t,`r16f`);r.bindFramebuffer(r.FRAMEBUFFER,a.fbo),i.dilate.use().tex(`uTiles`,0,n.tex).i(`uTileCount`,e,t).i(`uRadius`,J(Math.ceil(b/8),1,4)),r.drawArrays(r.TRIANGLES,0,3);let s=this.target(`gather`,v.w,v.h,`rgba16f`);r.bindFramebuffer(r.FRAMEBUFFER,s.fbo),r.viewport(0,0,v.w,v.h),i.gather.use().tex(`uHalf`,0,v.tex).tex(`uTiles`,1,a.tex).f(`uHalfSize`,v.w,v.h).f(`uTileUv`,1/(8*e),1/(8*t)).i(`uSamples`,o.samples).f(`uCocMax`,b),r.drawArrays(r.TRIANGLES,0,3)}if(_){let e=v,t=Math.ceil(e.w/2),n=Math.ceil(e.h/2),a=Math.ceil(t/2),o=Math.ceil(n/2),s=Math.ceil(a/2),c=Math.ceil(o/2),l=this.target(`b1`,t,n,`rgba16f`),u=this.target(`b2`,a,o,`rgba16f`),d=this.target(`b3`,s,c,`rgba16f`),f=this.target(`b2u`,a,o,`rgba16f`),p=this.target(`b1u`,t,n,`rgba16f`),m=(e,t,n)=>{r.bindFramebuffer(r.FRAMEBUFFER,t.fbo),r.viewport(0,0,t.w,t.h),i.down.use().tex(`uSrc`,0,e.tex).f(`uSrcSize`,e.w,e.h).f(`uDstSize`,t.w,t.h).f(`uThreshold`,n),r.drawArrays(r.TRIANGLES,0,3)},h=(e,t,n)=>{r.bindFramebuffer(r.FRAMEBUFFER,n.fbo),r.viewport(0,0,n.w,n.h),i.up.use().tex(`uSrc`,0,e.tex).tex(`uBase`,1,t.tex).f(`uSrcSize`,e.w,e.h).f(`uDstSize`,n.w,n.h),r.drawArrays(r.TRIANGLES,0,3)};m(e,l,.62),m(l,u,-1),m(u,d,-1),h(d,u,f),h(f,l,p)}}drawComposite(e){let t=this.gl,n=this.programs,r=this.state,i=this.targets.get(`scene`),a=e.on?this.targets.get(`gather`):void 0,o=r.halation>0?this.targets.get(`b1u`):void 0;t.bindFramebuffer(t.FRAMEBUFFER,null),t.viewport(0,0,this.W,this.H);let s=Z(r.temperature,r.tint),c=this.grainFrame<0?0:this.grainFrame%97;n.composite.use().tex(`uScene`,0,i.tex).tex(`uBlur`,1,a?.tex??this.dummyColor).tex(`uBloom`,2,o?.tex??this.dummyColor).f(`uRes`,this.W,this.H).f(`uBlurSize`,a?.w??1,a?.h??1).i(`uDofOn`,+!!a).f(`uFocus`,r.focus).f(`uBand`,Math.max(r.focusBand,0)).f(`uCocFull`,e.cocFull).f(`uHalation`,o?Math.max(r.halation,0):0).v3(`uHalationColor`,X(r.halationColor)).f(`uExposure`,r.exposure).v3(`uWhite`,s).f(`uContrast`,Math.max(r.contrast,.05)).f(`uSaturation`,Math.max(r.saturation,0)).v3(`uShadows`,r.shadows).v3(`uHighlights`,r.highlights).v3(`uLift`,r.lift).f(`uVignette`,J(r.vignette,0,1.5)).f(`uGrain`,Math.max(r.grain,0)).f(`uGrainScale`,Math.max(r.grainSize,.25)*(this.dpr>0?this.dpr:1)).f(`uGrainSeed`,c),t.drawArrays(t.TRIANGLES,0,3)}onOverlay(e,t={}){let n={fn:e,animating:t.animating};return this.overlays.push(n),this.invalidate(),()=>{let e=this.overlays.indexOf(n);e>=0&&this.overlays.splice(e,1),this.invalidate()}}overlayLocs=new WeakMap;drawOverlays(e,t,n){if(!this.overlays.length)return;let r=this.gl,i=this.targets.get(`scene`),a=this.state,o=Number.isNaN(this.overlayTime)?0:J(e-this.overlayTime,0,.1);this.overlayTime=e;let s=n.on?n.cocFull:0,c=this.current(),l=c?this.view(c):null,u={gl:r,time:t?e:0,delta:t?o:0,width:this.W,height:this.H,cssWidth:this.cssW,cssHeight:this.cssH,pixelRatio:this.dpr,state:a,animated:t,generation:this.generation,depthTexture:i.tex,bindDepth:(e,t=7)=>{let n=this.overlayLocs.get(e);n||(n=[r.getUniformLocation(e,`uPlateDepth`),r.getUniformLocation(e,`uPlateSize`),r.getUniformLocation(e,`uPlateFocus`)],this.overlayLocs.set(e,n)),r.activeTexture(r.TEXTURE0+t),r.bindTexture(r.TEXTURE_2D,i.tex),n[0]&&r.uniform1i(n[0],t),n[1]&&r.uniform2f(n[1],this.W,this.H),n[2]&&r.uniform4f(n[2],a.focus,Math.max(a.focusBand,0),s,s)},cocAt:e=>Math.min(Math.max(Math.abs(e-a.focus)-Math.max(a.focusBand,0),0)*s,s),imageToBuffer:(e,t)=>{let n=this.imageToScreen(e,t);return{x:n.x*this.dpr,y:n.y*this.dpr,depth:n.depth}},parallaxPx:l?[l.tx/l.sx*this.W,l.ty/l.sy*this.H]:[0,0]};r.bindFramebuffer(r.FRAMEBUFFER,null),r.viewport(0,0,this.W,this.H);for(let e of this.overlays)try{e.fn(u)}catch(e){console.error(`[plate] calque :`,e)}r.disable(r.BLEND),r.bindVertexArray(null)}current(e){let t=e===void 0?this.index(this.state.mix<.5?this.state.a:this.state.b):this.index(e),n=this.records[t];return n&&n.status===`ready`?n:null}depthAt(e,t,n){let r=this.current(n);return r?.cpu?F(r.cpu,e,t):NaN}imageToScreen(e,t,n){let r=this.current(n);if(!r?.cpu)return{x:NaN,y:NaN,depth:NaN};let i=this.view(r),a=F(r.cpu,e,t),[o,s]=R(i,e,t,a);return{x:o*this.cssW,y:s*this.cssH,depth:a}}screenToImage(e,t,n){let r=this.current(n);return r?.cpu?z(this.view(r),r.cpu,r.range,e/this.cssW,t/this.cssH):{u:NaN,v:NaN,depth:NaN}}trackTick(e){let t=e-this.lastTick;this.lastTick=e,t>2&&t<100&&(this.baseInterval=Math.min(this.baseInterval*1.002,t))}gpuBegin(){let e=this.timerExt;if(!e)return;let t=this.gl;for(let n of this.queries){if(!n.pending||!t.getQueryParameter(n.q,t.QUERY_RESULT_AVAILABLE)||(n.pending=!1,t.getParameter(e.GPU_DISJOINT_EXT)))continue;let r=t.getQueryParameter(n.q,t.QUERY_RESULT)/1e6;if(this.gpuWarmup<10){this.gpuWarmup++;continue}let i=Math.min(r,60);this.stats.gpuMs=Number.isNaN(this.stats.gpuMs)?i:this.stats.gpuMs*.85+i*.15,this.gpuSamples++}let n=this.queries.find(e=>!e.pending);if(!n){if(this.queries.length>=6)return;let e=t.createQuery();if(!e)return;n={q:e,pending:!1},this.queries.push(n)}t.beginQuery(e.TIME_ELAPSED_EXT,n.q),n.pending=!0,this.activeQuery=n.q}gpuEnd(){!this.timerExt||!this.activeQuery||(this.gl.endQuery(this.timerExt.TIME_ELAPSED_EXT),this.activeQuery=null)}govern(e){if(this.quality!==`auto`)return;let t=e-this.lastLevelChange;if(this.gpuSamples>12&&!Number.isNaN(this.stats.gpuMs)){let n=this.stats.gpuMs>10;n?this.overSince||=e:this.overSince=0,n&&e-this.overSince>1e3&&t>1500&&this.level>0?this.setLevel(this.level-(this.stats.gpuMs>25?2:1)):this.stats.gpuMs<3.5&&t>5e3&&this.level<this.maxLevel&&this.raises<2&&(this.raises++,this.setLevel(this.level+1));return}this.continuous>45&&t>2500&&this.level>0&&this.stats.frameMs>this.baseInterval*1.35+1&&(this.setLevel(this.level-1),this.continuous=0)}destroy(){if(this.destroyed)return;this.destroyed=!0,this.abort.abort();for(let e of this.cleanups.splice(0))e();this.overlays.length=0;let e=this.gl;if(!e.isContextLost()){for(let t of this.targets.values())g(e,t);for(let t of this.records)t.color&&e.deleteTexture(t.color),t.depth&&e.deleteTexture(t.depth),t.ground&&e.deleteTexture(t.ground);if(this.programs)for(let e of Object.values(this.programs))e.dispose();for(let t of this.queries)e.deleteQuery(t.q);this.dummyColor&&e.deleteTexture(this.dummyColor),this.dummyDepth&&e.deleteTexture(this.dummyDepth),this.vao&&e.deleteVertexArray(this.vao)}this.targets.clear(),this.programs=null,this.settleReady(Error(`plaque détruite`))}};function te(e,t){if(!t.shots.length)throw Error(`[plate] aucun plan`);let n=null;try{n=e.getContext(`webgl2`,{alpha:!1,antialias:!1,depth:!1,stencil:!1,premultipliedAlpha:!0,preserveDrawingBuffer:!1,powerPreference:t.powerPreference??`default`})}catch{n=null}if(!n)return null;let r=new Q(e,n,t);return r.ok?r:(r.destroy(),null)}var ne={rain:{id:0,count:1600,size:1.1,additive:.25,exposure:.025,state:{density:1,wind:.25,speed:1,opacity:.42,color:[.78,.82,.9],depthRange:[.15,.98],size:1}},spray:{id:1,count:900,size:3.4,additive:.45,exposure:.02,state:{density:1,wind:.7,speed:1,opacity:.45,color:[.9,.94,.97],depthRange:[.35,1],size:1}},dust:{id:2,count:560,size:2.4,additive:.8,exposure:0,state:{density:1,wind:.1,speed:1,opacity:.75,color:[1,.93,.8],depthRange:[.3,1],size:1}},mist:{id:3,count:70,size:190,additive:0,exposure:0,state:{density:1,wind:.2,speed:1,opacity:.1,color:[.92,.94,.96],depthRange:[.1,.8],size:1}},snow:{id:4,count:1e3,size:3.4,additive:.2,exposure:.008,state:{density:1,wind:.15,speed:1,opacity:.8,color:[1,1,1],depthRange:[.15,1],size:1}}},re=`#version 300 es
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
  if (uKind == 4) sway = vec2(sin(t * (0.6 + aB.w) + ph) * 0.012, 0.0);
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

  float size = uBaseSize * uDpr * persp * (0.6 + 0.8 * aB.y);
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
}`,ie=`#version 300 es
precision highp float;
precision highp int;
${f}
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
  }
  a *= vAlpha * plateVisibility(gl_FragCoord.xy, vDepth, uOcclusionSoftness);
  if (a < 0.002) discard;
  // Prémultiplié : un alpha réduit rend le mélange en partie additif.
  fragColor = vec4(uColor * a, a * (1.0 - uAdditive));
}`;function ae(e){let t=e>>>0;return()=>{t=t+1831565813>>>0;let e=t;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}}var $=e=>Math.min(Math.max(e,0),1);function oe(e,t){let n=ne[t.kind],r=Math.max(1,Math.round(t.count??n.count)),i={...n.state,color:[...n.state.color],depthRange:[...n.state.depthRange]},a=e=>{for(let[t,n]of Object.entries(e)){if(n===void 0||!(t in i))continue;let e=t;if(Array.isArray(n)){let t=i[e];for(let e=0;e<t.length;e++)t[e]=Number(n[e])}else i[e]=Number(n)}};t.initial&&a(t.initial);let o=ae(t.seed??20260928),s=new Float32Array(r*8);for(let e=0;e<r;e++){let t=e*8;s[t]=o(),s[t+1]=o(),s[t+2]=o(),s[t+3]=o(),s[t+4]=o(),s[t+5]=o(),s[t+6]=o(),s[t+7]=o()}let c=null,l=-1,u=[0,0];function d(e){let t=(t,n)=>{let r=e.createShader(t);return r?(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS)&&!e.isContextLost()?(console.error(`[particules] compilation :`,e.getShaderInfoLog(r)),null):r):null},n=t(e.VERTEX_SHADER,re),r=t(e.FRAGMENT_SHADER,ie);if(!n||!r)return null;let i=e.createProgram();if(e.attachShader(i,n),e.attachShader(i,r),e.linkProgram(i),e.deleteShader(n),e.deleteShader(r),!e.getProgramParameter(i,e.LINK_STATUS)&&!e.isContextLost())return console.error(`[particules] édition de liens :`,e.getProgramInfoLog(i)),null;let a=e.createVertexArray();e.bindVertexArray(a);let o=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,o),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0);let c=e.createBuffer();return e.bindBuffer(e.ARRAY_BUFFER,c),e.bufferData(e.ARRAY_BUFFER,s,e.STATIC_DRAW),e.enableVertexAttribArray(1),e.vertexAttribPointer(1,4,e.FLOAT,!1,32,0),e.vertexAttribDivisor(1,1),e.enableVertexAttribArray(2),e.vertexAttribPointer(2,4,e.FLOAT,!1,32,16),e.vertexAttribDivisor(2,1),e.bindVertexArray(null),{program:i,vao:a,buffers:[o,c],loc:new Map}}function f(){let e=i.wind,n=i.speed;switch(t.kind){case`rain`:return[e*1.3*n,2.4*n];case`snow`:return[e*.22*n,.085*n];case`dust`:return[e*.03*n,-.004*n];case`spray`:return[(.25+e*.9)*n,.02*n];case`mist`:return[(.006+e*.025)*n,0]}}let p=e.onOverlay(e=>{let a=e.gl;if(i.opacity<=0||i.density<=0||((!c||l!==e.generation)&&(c=d(a),l=e.generation),!c))return;let o=c,s=e=>{let t=o.loc.get(e);return t===void 0&&(t=a.getUniformLocation(o.program,e),o.loc.set(e,t)),t},p=f();u[0]=(u[0]+p[0]*e.delta)%1e3,u[1]=(u[1]+p[1]*e.delta)%1e3,a.useProgram(o.program),e.bindDepth(o.program),a.uniform2f(s(`uRes`),e.width,e.height),a.uniform1f(s(`uDpr`),e.pixelRatio),a.uniform2f(s(`uOffset`),u[0],u[1]),a.uniform2f(s(`uVel`),p[0],p[1]),a.uniform1f(s(`uExposure`),n.exposure),a.uniform1f(s(`uTime`),e.time),a.uniform1i(s(`uKind`),n.id),a.uniform1f(s(`uCount`),r),a.uniform1f(s(`uDensity`),Math.min(Math.max(i.density,0),1)),a.uniform2f(s(`uDepthRange`),i.depthRange[0],i.depthRange[1]),a.uniform1f(s(`uBaseSize`),n.size*Math.max(i.size,0)),a.uniform1f(s(`uOpacity`),Math.min(Math.max(i.opacity,0),1)),a.uniform2f(s(`uShift`),e.parallaxPx[0],e.parallaxPx[1]),a.uniform1f(s(`uPivot`),e.state.pivot),a.uniform3f(s(`uColor`),$(i.color[0]),$(i.color[1]),$(i.color[2])),a.uniform1f(s(`uOcclusionSoftness`),t.kind===`mist`?.08:.025),a.uniform1f(s(`uAdditive`),n.additive),a.enable(a.BLEND),a.blendFunc(a.ONE,a.ONE_MINUS_SRC_ALPHA),a.bindVertexArray(o.vao),a.drawArraysInstanced(a.TRIANGLE_STRIP,0,4,r),a.bindVertexArray(null),a.disable(a.BLEND)},{animating:()=>i.opacity>0&&i.density>0&&i.speed!==0});return{kind:t.kind,state:i,set:a,destroy(){p();let t=c;if(t&&!e.gl.isContextLost()){e.gl.deleteProgram(t.program),e.gl.deleteVertexArray(t.vao);for(let n of t.buffers)e.gl.deleteBuffer(n)}c=null}}}export{f as i,te as n,V as r,oe as t};