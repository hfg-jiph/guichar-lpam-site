var e=`
uniform vec2 uSplRes;
uniform float uSplTime, uSplSpray, uSplFog, uSplAmount, uSplRefract, uSplSize;
uniform vec4 uSplBurst[4];   // x, y (origine en bas), âge en s, force (0 = libre)
uniform vec4 uSplBurstB[4];  // graine, durée de vie en s, portée (hauteurs d'écran), -
uniform vec4 uSplRect[4];     // gauche, bas, droite, haut
`,t=`
float sHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float sNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(sHash(i), sHash(i + vec2(1., 0.)), f.x), mix(sHash(i + vec2(0., 1.)), sHash(i + vec2(1., 1.)), f.x), f.y);
}
float sKeep(vec2 uv){
  float k = 0.;
  for (int i = 0; i < 4; i++){
    vec4 r = uSplRect[i];
    vec2 d = max(r.xy - uv, uv - r.zw);
    k = max(k, 1. - smoothstep(-.012, .05, max(d.x, d.y)));
  }
  return 1. - k;
}
vec3 sBlur(vec2 uv, float r){
  vec3 c = vec3(0.);
  for (int i = 0; i < 12; i++){
    float fi = float(i), a = fi * 2.39996;
    vec2 o = vec2(cos(a), sin(a)) * sqrt((fi + .5) / 12.) * r;
    o.x *= uSplRes.y / uSplRes.x;
    c += sScene(uv + o);
  }
  return c / 12.;
}

// Humidité laissée par les paquets en un point (espace p : x * aspect, y, divisés par la taille).
float sWet(vec2 q){
  float asp = uSplRes.x / uSplRes.y, w = 0.;
  for (int i = 0; i < 4; i++){
    vec4 b = uSplBurst[i];
    if (b.w <= 0.) continue;
    vec4 c = uSplBurstB[i];
    float d = length(q - vec2(b.x * asp, b.y) / uSplSize) * uSplSize;
    d += (sNoise(q * uSplSize * 3.2 + c.x * 17.) - .5) * .3;              // contour déchiqueté
    float front = c.z * (1. - exp(-b.z * 7.));                            // l'eau arrive vite
    float sec = 1. - smoothstep(c.y * .3, c.y, b.z);                      // puis sèche
    w += b.w * smoothstep(front, front * .2, d) * sec * 1.25;
  }
  return w;
}

// Gouttes posées : une par case d'une grille hachée. xy = pente, z = masque.
// Pour que la grille ne se voie pas (« confettis ») : rangées décalées, tailles très
// inégales (beaucoup de fines, peu de grosses), gouttes ovales et tournées, et des
// PLAQUES : les embruns ne mouillent pas la vitre partout pareil.
vec3 sDrops(vec2 p, float scale, float t, float sd, float thMin, float spray){
  vec2 g = p * scale;
  float dec = sHash(vec2(floor(g.y), sd + 3.3));
  g.x += dec;
  vec2 id = floor(g), f = fract(g) - .5;
  float h = sHash(id + sd);
  float hr = sHash(id + 4.1 + sd);
  float r0 = .04 + .27 * hr * hr * hr;
  vec2 c = (vec2(sHash(id + 1.7 + sd), sHash(id + 9.3 + sd)) - .5) * 2. * max(0., .47 - r0 * 1.25);
  float vie = fract(t * (.02 + .03 * h) + h * 7.);
  float cyc = smoothstep(0., .04, vie) * smoothstep(1., .55, vie);       // embruns : naît, tient, s'évapore
  vec2 ctr = (id + .5 + c - vec2(dec, 0.)) / scale;
  float plaque = smoothstep(.3, .72, sNoise(ctr * 2.3 + sd * 1.7 + floor(t * .02 + h) * 5.3));
  float wet = sWet(ctr) + spray * cyc * plaque * 1.6;                     // humidité au CENTRE : la goutte reste entière
  float th = thMin + (1. - thMin) * h;
  float k = smoothstep(th, th + .3, wet);
  if (k <= 0.) return vec3(0.);
  float r = r0 * (.35 + .65 * k);
  vec2 d = f - c;
  float an = h * 6.2832, ca = cos(an), sa = sin(an);
  vec2 e = vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y) * vec2(1., 1.1 + .45 * sHash(id + 6.6 + sd));
  float a = atan(e.y, e.x);
  r *= 1. + .13 * sin(a * 3. + h * 40.) + .07 * sin(a * 5. + h * 90.);    // jamais un disque parfait
  float m = smoothstep(r, r * .55, length(e)) * smoothstep(0., .25, k);
  return vec3(d / r * m, m);
}

// Une goutte qui coule : la goutte, son chapelet, son sillage. xy = pente, z = masque, w = sillage.
vec4 sRunner(vec2 p, float cx, float y, float r, float top, float col){
  vec2 d = (p - vec2(cx, y)) * vec2(1., .72);
  float m = smoothstep(r, r * .45, length(d));
  vec2 n = d / r * m;
  float len = clamp(top - y, .001, .4);
  float above = step(y, p.y) * smoothstep(y + len, y, p.y);
  float cell = .018;
  vec2 tp = vec2(p.x - cx, (fract(p.y / cell) - .5) * cell);
  float tr = smoothstep(.0038, .0012, length(tp)) * above * step(.45, sHash(vec2(col, floor(p.y / cell))));
  n += tp / .0038 * tr * .6;
  float wake = smoothstep(r * 1.7, 0., abs(p.x - cx)) * above;
  return vec4(n, max(m, tr), wake);
}

vec4 sRunners(vec2 p, float t){
  float asp = uSplRes.x / uSplRes.y, w = .055, top = 1. / uSplSize;
  vec4 acc = vec4(0.);
  // Embruns continus : des colonnes qui coulent en boucle, d'autant plus nombreuses que le niveau monte.
  {
    float col = floor(p.x / w), h = sHash(vec2(col, 3.1));
    if (h < uSplSpray * .62){
      float ph = fract(t * (.035 + .07 * sHash(vec2(col, 8.2))) + h * 5.);
      ph += .018 * sin(ph * 40. + h * 30.);                               // par à-coups
      float y = (1.15 - ph * 1.4) * top;
      float cx = (col + .5) * w + (h - .5) * w * .5 + sin(p.y * 9. + h * 20.) * .005;
      acc += sRunner(p, cx, y, .007 + .008 * sHash(vec2(col, 1.9)), top * 1.2, col);
    }
  }
  // Paquets : quelques grosses gouttes partent de la zone mouillée, après un temps d'accroche.
  for (int i = 0; i < 4; i++){
    vec4 b = uSplBurst[i];
    if (b.w <= 0.) continue;
    vec4 c = uSplBurstB[i];
    float col = floor(p.x / w + c.x), h = sHash(vec2(col, c.x * 7.3 + 1.));
    if (h > .22 + .4 * b.w) continue;
    float cx = (col + .5 - c.x) * w + (h - .5) * w * .4 + sin(p.y * 9. + h * 20.) * .005;
    vec2 bc = vec2(b.x * asp, b.y) / uSplSize;
    float reach = c.z / uSplSize;
    if (abs(cx - bc.x) > reach * (.25 + .7 * sHash(vec2(col, c.x + 2.)))) continue;
    float tau = b.z - (.3 + 2.2 * sHash(vec2(col, c.x + 3.)));
    if (tau < 0.) continue;
    float y0 = bc.y + (sHash(vec2(col, c.x + 4.)) - .5) * reach * 1.1;
    float v = (.05 + .13 * sHash(vec2(col, c.x + 5.))) * (.6 + .6 * b.w);
    float y = y0 - v * (tau + .22 * sin(tau * 2.3 + h * 6.3) - .22 * sin(h * 6.3));
    float sec = 1. - smoothstep(c.y * .55, c.y, b.z);
    float r = (.008 + .011 * sHash(vec2(col, c.x + 6.))) * (.7 + .5 * b.w) * (.4 + .6 * sec) * smoothstep(0., .25, tau);
    acc += sRunner(p, cx, y, r, y0, col) * vec4(1., 1., 1., sec) * smoothstep(0., .08, sec);
  }
  return acc;
}

vec3 sSplash(vec2 uv){
  float keep = sKeep(uv) * uSplAmount;
  vec3 col = sScene(uv);
  if (keep > .002){
  float asp = uSplRes.x / uSplRes.y;
  vec2 p = vec2(uv.x * asp, uv.y) / uSplSize;
  float t = uSplTime;

  vec3 g1 = sDrops(p, 23., t, 0., .18, uSplSpray);
  vec3 g2 = sDrops(p + 3.1, 49., t * 1.3, 5., .08, uSplSpray);
  vec3 g3 = sDrops(p + 7.7, 9., t * .7, 11., .34, uSplSpray * .5);       // grosses gouttes : surtout après un paquet
  vec4 gc = sRunners(p, t);
  vec2 n = (g1.xy + g2.xy * .5 + g3.xy * 1.3 + gc.xy) * keep;
  float m = clamp((g1.z + g2.z + g3.z + gc.z) * keep, 0., 1.);
  float clair = clamp(gc.w, 0., 1.);

  // La nappe du paquet : un film d'eau qui déforme tout pendant une seconde, en s'écoulant.
  float wet = 0., film = 0.;
  for (int i = 0; i < 4; i++){
    vec4 b = uSplBurst[i];
    if (b.w <= 0.) continue;
    vec4 c = uSplBurstB[i];
    float d = length(p - vec2(b.x * asp, b.y) / uSplSize) * uSplSize + (sNoise(p * uSplSize * 3.2 + c.x * 17.) - .5) * .3;
    float front = c.z * (1. - exp(-b.z * 7.));
    float cover = smoothstep(front, front * .2, d);
    wet += b.w * cover * (1. - smoothstep(c.y * .3, c.y, b.z)) * 1.25;
    film += b.w * smoothstep(front + .04, front - .3, d) * exp(-b.z * 1.9);
  }
  film = clamp(film, 0., 1.) * keep;
  vec2 fq = p * uSplSize * vec2(7., 2.2) + vec2(0., t * 1.6);
  vec2 off = (vec2(sNoise(fq), sNoise(fq + 31.7)) - .5) * .1 * film;
  off.y -= .02 * film;

  float fog = clamp(wet * .85 + uSplSpray * .6, 0., 1.) * uSplFog * keep;
  vec3 fond = fog + film > .01 ? sBlur(uv + off, (.0065 * fog + .004 * film) * (1. - clair * .85)) : sScene(uv);
  fond += (fog * .018 + film * .09) * (1. - clair * .7);                  // voile laiteux de l'eau
  vec3 goutte = sScene(uv + off + n * uSplRefract * vec2(1. / asp, 1.) - vec2(0., .01) * m) * 1.08;
  col = mix(fond, goutte, m);
  float bord = m * (1. - m) * 4.;
  col *= 1. - .24 * bord;                                                 // ménisque sombre
  col *= 1. - .14 * m * smoothstep(.1, 1., n.y);                          // le haut de la goutte est plus sombre
  col += vec3(1., .96, .9) * .13 * m * smoothstep(.2, 1., -n.y);          // reflet au bas de la goutte
  vec3 nn = normalize(vec3(n, .55));
  col += .5 * m * pow(max(dot(nn, normalize(vec3(-.45, .6, .6))), 0.), 28.);
  }
  return col;
}
`,n=()=>typeof matchMedia==`function`&&matchMedia(`(prefers-reduced-motion: reduce)`).matches,r=class{burstA=new Float32Array(16);burstB=new Float32Array(16);rects=new Float32Array(16).fill(2);time=0;spray=0;fog;refraction;size;enabled;sprayTarget=0;seed;constructor(e={}){this.enabled=e.ignoreReducedMotion?!0:!n(),this.fog=e.fog??1,this.refraction=e.refraction??-.08,this.size=e.size??1,this.seed=(e.seed??Math.floor(Math.random()*1e9))>>>0,this.spray=this.sprayTarget=this.enabled?Math.min(1,Math.max(0,e.spray??0)):0,this.time=this.seed%1e3*.37}rnd(){return this.seed=this.seed*1664525+1013904223>>>0,this.seed/4294967296}get amount(){return+!!this.enabled}get wet(){if(!this.enabled)return!1;if(this.spray>.004||this.sprayTarget>0)return!0;for(let e=0;e<4;e++)if(this.burstA[e*4+3]>0)return!0;return!1}burst(e=.7,t,n){if(!this.enabled)return;let r=Math.min(1,Math.max(.05,e)),i=0,a=-1;for(let e=0;e<4;e++){if(this.burstA[e*4+3]<=0){i=e,a=1/0;break}let t=this.burstA[e*4+2]/this.burstB[e*4+1];t>a&&(a=t,i=e)}let o=i*4;this.burstA[o]=t??.15+this.rnd()*.7,this.burstA[o+1]=1-(n??.25+this.rnd()*.5),this.burstA[o+2]=0,this.burstA[o+3]=r,this.burstB[o]=1+this.rnd()*40,this.burstB[o+1]=5+8*r,this.burstB[o+2]=.28+.8*r}setSpray(e){this.sprayTarget=this.enabled?Math.min(1,Math.max(0,e)):0}setMasks(e){this.rects.fill(2),e.slice(0,4).forEach((e,t)=>{this.rects[t*4]=e[0],this.rects[t*4+1]=1-e[3],this.rects[t*4+2]=e[2],this.rects[t*4+3]=1-e[1]})}clear(){this.burstA.fill(0),this.spray=0}update(e){if(!this.enabled)return;let t=Math.min(e,.1);this.time+=t,this.spray+=(this.sprayTarget-this.spray)*(1-Math.exp(-t*1.4));for(let e=0;e<4;e++){let n=e*4;this.burstA[n+3]<=0||(this.burstA[n+2]+=t,this.burstA[n+2]>=this.burstB[n+1]&&(this.burstA[n+3]=0))}}};export{t as n,e as r,r as t};