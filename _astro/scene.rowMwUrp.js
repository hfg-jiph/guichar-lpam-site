import{F as e,G as t,H as n,I as r,Q as i,R as a,U as o,W as s,Z as c,k as l,l as u,n as d,o as f,s as p}from"./three.module.D13F7fT1.js";import{a as m,c as h,d as g,i as _,l as v,n as y,o as b,r as x,s as S,t as C,u as w}from"./Courbes.astro_astro_type_script_index_0_lang.C860Cj3Z.js";var T={masonry:0,earth:1,roof:2,walls:3,foliage:4,dark:5},E={cordon:.3,terrePlein:.33,parapet:.4,ravelin:.26},D=e=>{let t=0;for(let n=0;n<e.length;n++){let r=e[n],i=e[(n+1)%e.length];t+=r[0]*i[1]-i[0]*r[1]}return t/2};function O(e,t){let n=D(e)>0?1:-1,r=e.length;return e.map((i,a)=>{let o=e[(a+r-1)%r],s=e[(a+1)%r],c=Math.hypot(i[0]-o[0],i[1]-o[1])||1,l=Math.hypot(s[0]-i[0],s[1]-i[1])||1,u=[-(i[1]-o[1])/c*n,(i[0]-o[0])/c*n],d=[-(s[1]-i[1])/l*n,(s[0]-i[0])/l*n],f=u[0]+d[0],p=u[1]+d[1],m=Math.hypot(f,p)||1,h=t/Math.max(.2,f/m*u[0]+p/m*u[1]);return[i[0]+f/m*h,i[1]+p/m*h]})}function k(e){let t=e/Math.cos(Math.PI/5);return Array.from({length:5},(e,n)=>{let r=(36+72*n)*Math.PI/180;return[t*Math.sin(r),t*Math.cos(r)]})}var A=class{pos=[];zone=[];inked=[];tri(e,t,n,r,i=!0){this.pos.push(...e,...t,...n),this.zone.push(r,r,r),this.inked.push(i)}quad(e,t,n,r,i,a=!0){this.tri(e,t,n,i,a),this.tri(e,n,r,i,a)}loft(e,t){let n=t.map(([t,n])=>O(e,t).map(([e,t])=>[e,n,t])),r=e.length;for(let e=0;e<n.length-1;e++){let i=n[e],a=n[e+1],o=t[e][2];for(let e=0;e<r;e++){let t=(e+1)%r;this.quad(i[e],i[t],a[t],a[e],o)}}}cap(e,n,r,i){let a=e.map(([e,t])=>new c(e,t)),o=n.map(e=>e.map(([e,t])=>new c(e,t))),s=[...a,...o.flat()];for(let[e,n,c]of t.triangulateShape(a,o)){let t=e=>[e.x,r,e.y];this.tri(t(s[e]),t(s[n]),t(s[c]),i)}}box(e,t,n,r,i,a,o,s={top:!0,bottom:!1}){let c=Math.cos(a),l=Math.sin(a),u=(t,n,r)=>[e[0]+t*c+r*l,n,e[2]-t*l+r*c],d=[u(-t,n,-i),u(t,n,-i),u(t,n,i),u(-t,n,i)],f=[u(-t,r,-i),u(t,r,-i),u(t,r,i),u(-t,r,i)];for(let e=0;e<4;e++){let t=(e+1)%4;this.quad(d[e],d[t],f[t],f[e],o)}s.top&&this.quad(f[0],f[1],f[2],f[3],o),s.bottom&&this.quad(d[0],d[3],d[2],d[1],o)}hippedRoof(e,t,n,r,i,a){let o=Math.cos(i),s=Math.sin(i),c=(t,n,r)=>[e[0]+t*o+r*s,n,e[2]-t*s+r*o],l=t/2,u=n/2,d=Math.min(u,l),f=c(-l,a,-u),p=c(l,a,-u),m=c(l,a,u),h=c(-l,a,u),g=c(-l+d,a+r,0),_=c(l-d,a+r,0);this.quad(f,p,_,g,T.roof),this.quad(m,h,g,_,T.roof),this.tri(h,f,g,T.roof),this.tri(p,m,_,T.roof)}spire(e,t,n,r,i,a,o,s=0){let c=(t,n)=>Array.from({length:a},(r,i)=>{let o=s+i/a*Math.PI*2;return[e[0]+t*Math.cos(o),n,e[2]+t*Math.sin(o)]}),l=c(t,r);if(n<=0){let t=[e[0],i,e[2]];for(let e=0;e<a;e++)this.tri(l[e],l[(e+1)%a],t,o);return}let u=c(n,i);for(let e=0;e<a;e++){let t=(e+1)%a;this.quad(l[e],l[t],u[t],u[e],o)}}crown(e,t,n,r){let i=(1+Math.sqrt(5))/2,a=[[-1,i,0],[1,i,0],[-1,-i,0],[1,-i,0],[0,-1,i],[0,1,i],[0,-1,-i],[0,1,-i],[i,0,-1],[i,0,1],[-i,0,-1],[-i,0,1]],o=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]],s=1/Math.hypot(1,i),c=Math.cos(r),l=Math.sin(r),u=r=>{let[i,o,u]=a[r],d=(i*c-u*l)*s,f=(i*l+u*c)*s;return[e[0]+d*t,e[1]+o*s*n,e[2]+f*t]};for(let[e,t,n]of o)this.tri(u(e),u(t),u(n),T.foliage,!1)}};function j(e,t){let n=e.length/9,r=t=>`${Math.round(e[t]*1e4)},${Math.round(e[t+1]*1e4)},${Math.round(e[t+2]*1e4)}`,i=new Float32Array(n*3),a=new Map,o=(e,t)=>{let n=r(e*9+(t+1)%3*3),i=r(e*9+(t+2)%3*3);return n<i?`${n}|${i}`:`${i}|${n}`};for(let t=0;t<n;t++){let n=t*9,r=e[n+3]-e[n],s=e[n+4]-e[n+1],c=e[n+5]-e[n+2],l=e[n+6]-e[n],u=e[n+7]-e[n+1],d=e[n+8]-e[n+2],f=s*d-c*u,p=c*l-r*d,m=r*u-s*l,h=Math.hypot(f,p,m)||1;i[t*3]=f/h,i[t*3+1]=p/h,i[t*3+2]=m/h;for(let e=0;e<3;e++){let n=o(t,e),r=a.get(n);r?r.push(t):a.set(n,[t])}}let s=Math.cos(20*Math.PI/180),c=new Float32Array(n*9);for(let e=0;e<n;e++)if(t[e])for(let t=0;t<3;t++){let n=a.get(o(e,t)).filter(t=>t!==e);if(n.length===0||n.some(t=>Math.abs(i[e*3]*i[t*3]+i[e*3+1]*i[t*3+1]+i[e*3+2]*i[t*3+2])<s))for(let n=0;n<3;n++)c[e*9+n*3+t]=1}return c}function M(){let e=new A,t=S(),n=t[0][1],r=n-.46,i=n-.7,{masonry:a,earth:o}=T;e.loft(t,[[-.1,0,a],[-.03,.27,a],[-.057,.27,a],[-.057,E.cordon,a],[0,E.cordon,o],[0,E.terrePlein,o],[.03,E.terrePlein,o],[.03,E.parapet,o],[.15,E.parapet,o],[.17,E.terrePlein,o]]),e.cap(O(t,.17),[k(r)],E.terrePlein,o),e.loft(k(r),[[0,E.terrePlein,o],[r-i,0,o]]);let s=h();e.loft(s,[[-.06,0,a],[0,.24,a],[0,E.ravelin,o],[.02,E.ravelin,o],[.04,.31,o],[.1,.31,o],[.12,E.ravelin,o]]),e.cap(O(s,.12),[],E.ravelin,o);let c=n+.12,l=.21;e.box([0,0,c-l/2],.14,0,.44,l/2,0,a),e.tri([-.14,.44,c],[.14,.44,c],[0,.53,c],a),e.tri([.14,.44,c-l],[-.14,.44,c-l],[0,.53,c-l],a),e.quad([-.14,.44,c-l],[-.14,.44,c],[0,.53,c],[0,.53,c-l],a),e.quad([.14,.44,c],[.14,.44,c-l],[0,.53,c-l],[0,.53,c],a),e.quad([-.05,0,c+.002],[.05,0,c+.002],[.05,.24,c+.002],[-.05,.24,c+.002],T.dark,!1);let u=c,d=s[1][1];e.box([0,0,(u+d)/2],.07,.11,.14,(d-u)/2,0,a,{top:!0,bottom:!0});for(let t of[.35,.68])e.box([0,0,u+(d-u)*t],.05,0,.11,.03,0,a);for(let[t,n]of[[72,.9],[144,.7],[216,.7],[288,.9]]){let r=t*Math.PI/180,a=i-.22,o=[a*Math.sin(r),0,a*Math.cos(r)];e.box(o,n/2,0,.2,.1,r,T.walls,{top:!1,bottom:!1}),e.hippedRoof(o,n+.02,.24,.13,r,.2)}let f=[0,0,-.8];e.box(f,.12,0,.26,.23,0,T.walls,{top:!1,bottom:!1});let[p,,m]=f,g=(e,t,n)=>[p+e,t,m+n];e.quad(g(-.14,.26,-.24),g(-.14,.26,.24),g(0,.4,.24),g(0,.4,-.24),T.roof),e.quad(g(.14,.26,.24),g(.14,.26,-.24),g(0,.4,-.24),g(0,.4,.24),T.roof),e.tri(g(-.12,.26,.23),g(.12,.26,.23),g(0,.38,.23),T.walls),e.tri(g(.12,.26,-.23),g(-.12,.26,-.23),g(0,.38,-.23),T.walls);let _=[p,0,m+.17];e.spire(_,.06,.06,.26,.42,4,T.walls,Math.PI/4),e.spire(_,.07,0,.42,.66,8,T.roof);for(let n=0;n<5;n++){let r=t[n*5+2],i=Math.hypot(r[0],r[1]),o=[r[0]-r[0]/i*.06,0,r[1]-r[1]/i*.06];e.spire(o,.045,.045,E.cordon,.42,6,a),e.spire(o,.055,0,.42,.49,6,T.roof)}let v=O(t,.3),y=0;for(let t=0;t<v.length;t++){let r=v[t],i=v[(t+1)%v.length],a=Math.hypot(i[0]-r[0],i[1]-r[1]),o=a-.16;if(o<0)continue;let s=Math.max(1,Math.floor(o/.2)+1);for(let t=0;t<s;t++){let c=(s>1?.08+t*o/(s-1):a/2)/a,l=r[0]+(i[0]-r[0])*c,u=r[1]+(i[1]-r[1])*c;Math.abs(l)<.2&&u>n-.6||e.crown([l,E.terrePlein+.055,u],.05,.06,y+=2.399)}}let b=new Float32Array(e.pos),x=b.length/9,C=new Float32Array(x*9);for(let e=0;e<x;e++)C[e*9]=1,C[e*9+4]=1,C[e*9+8]=1;return{positions:b,bary:C,edges:j(e.pos,e.inked),zones:new Float32Array(e.zone),beacon:[_[0],.68,_[2]],triangles:x}}var N=`
attribute vec3 aBary;
attribute vec3 aEdge;
attribute float aZone;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vBary;
varying vec3 vEdge;
varying float vZone;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vLocal = position;
  vBary = aBary;
  vEdge = aEdge;
  vZone = aZone;
  gl_Position = projectionMatrix * viewMatrix * world;
}`,P=`
uniform vec3 uBg;
uniform vec3 uLine;
uniform vec3 uMajor;
uniform vec3 uGlow;
uniform vec3 uCamPos;
uniform vec3 uMouse;
uniform float uMouseStr;
uniform float uFogNear;
uniform float uFogFar;
uniform float uCitadel;
uniform vec3 uBeacon;

varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vBary;
varying vec3 vEdge;
varying float vZone;

float contour(float v, float widthPx) {
  float fw = max(fwidth(v), 1e-5);
  float d = abs(fract(v + 0.5) - 0.5);
  return 1.0 - smoothstep(0.5 * widthPx - 0.5, 0.5 * widthPx + 0.5, d / fw);
}

void main() {
  // Normale de facette tirée des dérivées : exacte sur un modèle à facettes,
  // indépendante du sens des triangles.
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (dot(n, uCamPos - vWorld) < 0.0) n = -n;
  float wpp = max(length(fwidth(vWorld)), 1e-5);
  vec3 fb = max(fwidth(vBary), vec3(1e-5));
  float courseFw = fwidth(vLocal.y / 0.06);
  float hatchFw = fwidth(vLocal.y / 0.028);
  float bankFw = fwidth(vLocal.y / 0.045);
  float zone = floor(vZone + 0.5);

  vec3 L = normalize(vec3(-0.55, 0.75, -0.35));
  float shade = clamp(dot(n, L), 0.0, 1.0);
  vec3 col = uBg + vec3(0.03, 0.016, 0.026) * clamp(vWorld.y * 0.16 + 0.3, 0.0, 1.6) + vec3(0.07, 0.04, 0.06) * shade;

  // Tons des zones : la maçonnerie un peu plus claire que la terre, les toits
  // plus sombres, les couronnes d'arbres en masses sombres coiffées de clair.
  float masonry = 1.0 - step(0.5, zone);
  float earth = step(0.5, zone) * (1.0 - step(1.5, zone));
  float roof = step(1.5, zone) * (1.0 - step(2.5, zone));
  float walls = step(2.5, zone) * (1.0 - step(3.5, zone));
  float foliage = step(3.5, zone) * (1.0 - step(4.5, zone));
  float dark = step(4.5, zone);
  col += vec3(0.04, 0.022, 0.034) * (0.4 + shade) * masonry;
  col += vec3(0.03, 0.018, 0.026) * (0.4 + shade) * walls;
  // Un plancher de ton pour les faces tournées à l'ombre : un talus à contre-jour
  // reste de la terre gravée, jamais un trou dans la nuit.
  col += vec3(0.032, 0.018, 0.028) * (1.0 - shade) * (masonry + earth + walls + 0.6 * roof);
  col -= vec3(0.012, 0.008, 0.01) * roof;
  col = mix(col, mix(uBg * 1.4, mix(uLine, uMajor, 0.4), 0.18 + 0.5 * pow(max(n.y, 0.0), 2.0)), foliage);
  col = mix(col, uBg * 0.45, dark);

  // Allumage depuis la porte (+z), par les deux côtés, comme le plan gravé.
  float sweep = abs(atan(vLocal.x, vLocal.z)) / 3.141593;
  float lit = (1.0 - smoothstep(uCitadel * 1.06 - 0.05, uCitadel * 1.06, sweep)) * uCitadel;

  // Arêtes vives, environ 1,2 px, plus discrètes de loin.
  vec3 px = mix(vec3(1e4), vBary / fb, vEdge);
  float e = min(min(px.x, px.y), px.z);
  float edge = (1.0 - smoothstep(0.3, 1.4, e)) * mix(1.0, 0.6, smoothstep(0.02, 0.06, wpp));

  // Lits de l'escarpe (faces raides), hachures des toits et des talus de terre,
  // comme les hachures d'un plan gravé ; toutes s'effacent avant le moiré.
  float steep = 1.0 - smoothstep(0.55, 0.85, abs(n.y));
  float course = contour(vLocal.y / 0.06, 1.0) * steep * masonry * (1.0 - smoothstep(0.16, 0.3, courseFw));
  float hatch = contour(vLocal.y / 0.028, 1.0) * roof * (1.0 - smoothstep(0.16, 0.3, hatchFw));
  float bank = contour(vLocal.y / 0.045, 1.0) * steep * earth * (1.0 - smoothstep(0.16, 0.3, bankFw));

  float dm = length(vWorld.xz - uMouse.xz);
  float torch = uMouseStr * exp(-dm * dm / 22.0);

  vec3 lineCol = mix(mix(uLine, uMajor, 0.55), uGlow, lit);
  float lineA = edge * mix(0.6, 1.0, lit) + (course * 0.3 + hatch * 0.34 + bank * 0.26) * mix(0.8, 1.6, lit);
  lineA *= 1.0 + torch * 1.2;
  col = mix(col, lineCol, clamp(lineA, 0.0, 1.0));

  // La dernière lumière éclaire le haut de la chapelle.
  float db = length(vLocal - uBeacon);
  col += uGlow * exp(-db * db / 0.06) * uCitadel * 0.3;

  float dist = length(vWorld - uCamPos);
  col = mix(col, uBg, smoothstep(uFogNear, uFogFar, dist));
  gl_FragColor = vec4(col, 1.0);
}`,F=`
uniform float uPixel;
uniform float uTime;
uniform float uCitadel;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float pulse = 0.82 + 0.18 * sin(uTime * 1.3);
  gl_PointSize = uPixel * 22.0 * pulse;
  vAlpha = uCitadel * pulse;
}`,I=`
uniform vec3 uColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  // Un point net dans un halo, et un éclat en croix très fin.
  float core = 1.0 - smoothstep(0.04, 0.09, d);
  float halo = exp(-d * d * 22.0) * 0.6;
  float glint = (exp(-abs(c.x) * 70.0) + exp(-abs(c.y) * 70.0)) * (1.0 - smoothstep(0.0, 0.5, d)) * 0.5;
  float a = clamp(core + halo + glint, 0.0, 1.0) * vAlpha;
  // Mélange additif : la couleur est pondérée une seule fois par a.
  gl_FragColor = vec4(uColor, a);
}`,L=`
uniform float uTerrace;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vRaw;

// Terrasses : l'altitude se range par paliers d'une double courbe. Paliers
// plats, contremarches larges et adoucies : un relief mis en ordre, pas un
// escalier crénelé par la grille du maillage.
const float STEP = 0.72;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  float h = world.y;
  float q = floor(h / STEP) * STEP;
  float f = (h - q) / STEP;
  // Déplacement partiel : la silhouette marque les paliers sans épouser
  // la grille du maillage ; l'ombrage et les lignes de bord font le reste.
  world.y = mix(h, q + STEP * smoothstep(0.58, 1.0, f), uTerrace * 0.45);
  vRaw = h;
  vWorld = world.xyz;
  vNormal = normal;
  gl_Position = projectionMatrix * viewMatrix * world;
}`,R=`
uniform vec3 uBg;
uniform vec3 uLine;
uniform vec3 uMajor;
uniform vec3 uGlow;
uniform vec3 uCamPos;
uniform vec3 uMouse;
uniform float uMouseStr;
uniform float uInterval;
uniform float uFogNear;
uniform float uFogFar;
uniform float uTime;

uniform vec3 uRegion;
uniform vec2 uRegionPos[3];

uniform float uTerrace;

uniform float uRisk;
uniform float uRiskLevel;

uniform float uPath;
uniform float uPathLen;
uniform vec2 uPathPts[8];
uniform vec2 uPathHead;
uniform vec2 uWaypoints[4];
uniform float uWaypointT[4];

uniform float uCitadel;
uniform vec2 uFort;
uniform vec2 uFortPts[25];
uniform vec2 uRavelin[3];

varying vec3 vWorld;
varying vec3 vNormal;
varying float vRaw;

// Unités de terrain par pixel, calculées une fois en flot uniforme : les
// traits dessinés dans des branches n'appellent jamais fwidth.
float wpp;

// Trait de largeur constante à l'écran (en pixels) autour de d = 0.
float band(float d, float widthPx) {
  float fw = max(fwidth(d), 1e-5);
  return 1.0 - smoothstep(0.5 * widthPx - 0.5, 0.5 * widthPx + 0.5, abs(d) / fw);
}

// Même trait pour une distance au sol (sentier, plan du fort) : la dérivée
// d'une distance non signée s'annule sur son axe et y percerait le trait.
float bandW(float d, float widthPx) {
  return 1.0 - smoothstep(0.5 * widthPx - 0.5, 0.5 * widthPx + 0.5, abs(d) / wpp);
}

// Traits réguliers : un à chaque valeur entière de v.
float contour(float v, float widthPx) {
  float fw = max(fwidth(v), 1e-5);
  float d = abs(fract(v + 0.5) - 0.5);
  return 1.0 - smoothstep(0.5 * widthPx - 0.5, 0.5 * widthPx + 0.5, d / fw);
}

// Distance signée au tracé bastionné (polygone, Inigo Quilez), négative dedans.
float sdFort(vec2 p) {
  float d = dot(p - uFortPts[0], p - uFortPts[0]);
  float s = 1.0;
  for (int i = 0, j = 24; i < 25; j = i, i++) {
    vec2 e = uFortPts[j] - uFortPts[i];
    vec2 w = p - uFortPts[i];
    vec2 b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= uFortPts[i].y, p.y < uFortPts[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s *= -1.0;
  }
  return s * sqrt(d);
}

float segment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

void main() {
  wpp = max(length(fwidth(vWorld.xz)), 1e-5);
  vec3 n = normalize(vNormal);

  // Terrasses : la pente d'origine multipliée par la dérivée du palier. Les
  // marches sont plates, les contremarches raides, sans facettes.
  float tf = fract(vRaw / 0.72);
  float tt = clamp((tf - 0.58) / 0.42, 0.0, 1.0);
  float slopeK = 6.0 * tt * (1.0 - tt) / 0.42;
  vec2 grad = -n.xz / max(n.y, 0.05);
  vec3 nTerrace = normalize(vec3(-grad.x * slopeK, 1.0, -grad.y * slopeK));
  n = normalize(mix(n, nTerrace, uTerrace));

  vec3 L = normalize(vec3(-0.55, 0.75, -0.35));
  float shade = clamp(dot(n, L), 0.0, 1.0);
  float y = vWorld.y;

  vec3 col = uBg + vec3(0.03, 0.016, 0.026) * clamp(y * 0.16 + 0.3, 0.0, 1.6) + vec3(0.07, 0.04, 0.06) * shade;
  // En terrasses, la lumière sépare nettement marches et contremarches.
  col += vec3(0.06, 0.034, 0.05) * shade * uTerrace;

  // --- Courbes de niveau -------------------------------------------------
  float t = y / uInterval;
  float minor = contour(t, 1.15);
  float major = contour(t / 5.0, 2.0);

  // Lumière rasante sous le pointeur.
  float dm = length(vWorld.xz - uMouse.xz);
  float torch = uMouseStr * exp(-dm * dm / 22.0);

  // Halo des univers de marché mis en avant.
  float reg = 0.0;
  for (int i = 0; i < 3; i++) {
    vec2 d = vWorld.xz - uRegionPos[i];
    reg += uRegion[i] * exp(-dot(d, d) / 34.0);
  }

  float lineA = (minor * 0.36 + major * 0.78) * (1.0 - uTerrace);
  vec3 lineCol = mix(uLine, uMajor, major);
  // Terrasses : bord et pied de chaque contremarche, tracés depuis
  // l'altitude d'origine, lisse, et non depuis le maillage déplacé.
  if (uTerrace > 0.001) {
    float lip = contour(vRaw / 0.72 - 0.58, 1.7);
    float foot = contour(vRaw / 0.72, 1.0);
    lineA += (lip * 0.95 + foot * 0.3) * uTerrace;
    lineCol = mix(lineCol, uMajor, lip * uTerrace);
    col += vec3(0.022, 0.012, 0.019) * mod(floor(vRaw / 0.72), 2.0) * uTerrace;
  }
  lineCol = mix(lineCol, uGlow, clamp(reg * 0.95 + torch * 0.8, 0.0, 1.0));
  lineA *= 1.0 + torch * 1.4 + reg * 1.2;

  // --- Budget de risque : un seuil qui descend et se fixe ------------------
  // Au-dessus, le relief s'éteint sous des hachures : on n'y va pas. La
  // mesa de la citadelle n'est pas concernée.
  vec2 fp = vWorld.xz - uFort;
  float mesaMask = smoothstep(4.8, 6.8, length(fp));
  float level = mix(8.6, uRiskLevel, uRisk);
  float dr = y - level;
  float above = smoothstep(0.0, 0.3, dr) * uRisk * mesaMask;
  lineA *= 1.0 - above * 0.82;

  col = mix(col, lineCol, clamp(lineA, 0.0, 1.0));

  // Suite du risque : assombrissement, hachures, trait du seuil.
  if (uRisk > 0.001) {
    float hatch = contour((vWorld.x - vWorld.z) / 0.5, 1.0) * above;
    col = mix(col, uBg * 0.55, above * 0.6);
    col = mix(col, uMajor, hatch * 0.32);
    col += uGlow * exp(-dr * dr / 0.05) * uRisk * mesaMask * 0.18;
    col = mix(col, uGlow, band(dr, 2.4) * uRisk * mesaMask);
  }

  // --- Sentier de la méthode : pointillé, tracé jusqu'à uPath ---------------
  if (uPath > 0.001) {
    float best = 1e9;
    float along = 0.0;
    float acc = 0.0;
    for (int i = 0; i < 7; i++) {
      vec2 a = uPathPts[i];
      vec2 ab = uPathPts[i + 1] - a;
      float len = length(ab);
      float k = clamp(dot(vWorld.xz - a, ab) / max(len * len, 1e-4), 0.0, 1.0);
      float d = length(vWorld.xz - (a + ab * k));
      if (d < best) {
        best = d;
        along = acc + k * len;
      }
      acc += len;
    }
    float trail = smoothstep(0.0, 0.04, uPath);
    float u = along / 0.62;
    float fu = min(max(fwidth(u), 1e-4), 0.2);
    float f = fract(u);
    float dash = smoothstep(0.0, fu * 1.5, f) * (1.0 - smoothstep(0.58 - fu * 1.5, 0.58, f));
    float drawn = 1.0 - smoothstep(uPath * uPathLen - 0.08, uPath * uPathLen + 0.08, along);
    float pathA = bandW(best, 2.4) * dash * mix(0.5, 1.0, drawn) * trail;
    col += uGlow * exp(-best * best / 0.03) * drawn * trail * 0.16;

    // Tête du tracé : un point net et une onde qui s'en éloigne.
    float dh = length(vWorld.xz - uPathHead);
    float moving = 1.0 - smoothstep(0.985, 0.999, uPath);
    float phase = fract(uTime * 0.55);
    float head = (1.0 - smoothstep(2.5, 3.5, dh / wpp)) + exp(-dh * dh / 0.1) * 0.45 + bandW(dh - phase * 1.5, 1.4) * (1.0 - phase) * 0.8;

    // Jalons : un cercle par étape, plein une fois atteint.
    float wp = 0.0;
    for (int i = 0; i < 4; i++) {
      float dw = length(vWorld.xz - uWaypoints[i]);
      float reached = step(uWaypointT[i], uPath);
      wp += bandW(dw - 0.36, 1.4) * mix(0.5, 1.0, reached) + (1.0 - smoothstep(0.15, 0.19, dw)) * reached;
    }

    col = mix(col, uGlow, clamp(pathA + head * moving * trail + wp * trail, 0.0, 1.0));
  }

  // --- Ultima Arx : le plan bastionné, tracé depuis la porte ----------------
  // Rempart double, chemin couvert, demi-lune devant la porte. Le tracé
  // s'allume de la porte vers le bastion du fond, par les deux côtés.
  if (dot(fp, fp) < 36.0) {
    float sd = sdFort(fp);
    float rav = min(min(segment(fp, uRavelin[0], uRavelin[1]), segment(fp, uRavelin[1], uRavelin[2])), segment(fp, uRavelin[2], uRavelin[0]));
    float plan = bandW(sd, 2.0) + bandW(sd + 0.22, 1.0) * 0.5 + bandW(sd - 0.9, 1.0) * 0.4 + bandW(rav, 1.6) * 0.8;
    float sweep = abs(atan(fp.x, fp.y)) / 3.141593;
    float lit = 1.0 - smoothstep(uCitadel * 1.06 - 0.05, uCitadel * 1.06, sweep);
    col += uGlow * exp(-sd * sd / 0.05) * 0.07 * lit * uCitadel;
    col += uGlow * 0.025 * (1.0 - smoothstep(-0.03, 0.03, sd)) * uCitadel;
    col = mix(col, uGlow, clamp(plan * mix(0.22, 1.0, lit), 0.0, 1.0));
  }

  // Brouillard : le relief se perd dans la nuit plutôt que de s'arrêter net.
  float dist = length(vWorld - uCamPos);
  col = mix(col, uBg, smoothstep(uFogNear, uFogFar, dist));

  gl_FragColor = vec4(col, 1.0);
}`,z=`
uniform float uLevel;
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position.x, uLevel, position.z, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`,B=`
uniform float uRisk;
uniform vec3 uGlow;
uniform vec3 uCamPos;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vWorld;

float contour(float v, float widthPx) {
  float fw = max(fwidth(v), 1e-5);
  float d = abs(fract(v + 0.5) - 0.5);
  return 1.0 - smoothstep(0.5 * widthPx - 0.5, 0.5 * widthPx + 0.5, d / fw);
}

void main() {
  vec2 g = vWorld.xz / 2.0;
  float grid = max(contour(g.x, 1.0), contour(g.y, 1.0));
  vec2 e = (vWorld.xz - vec2(0.3, -8.8)) / vec2(19.0, 10.5);
  float fade = 1.0 - smoothstep(0.72, 1.12, length(e));
  float fog = 1.0 - smoothstep(uFogNear, uFogFar, length(vWorld - uCamPos));
  float a = uRisk * fade * fog * (0.07 + grid * 0.16);
  gl_FragColor = vec4(uGlow, a);
}`,V=`
uniform float uTime;
uniform float uPixel;
attribute float aSeed;
varying float vAlpha;
void main() {
  vec3 p = position;
  p.y += sin(uTime * 0.25 + aSeed * 6.28) * 0.35;
  p.x += sin(uTime * 0.11 + aSeed * 12.0) * 0.5;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPixel * (0.6 + aSeed) * (12.0 / -mv.z);
  vAlpha = smoothstep(60.0, 8.0, -mv.z) * (0.35 + 0.65 * aSeed);
}`,H=`
uniform vec3 uColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float a = smoothstep(0.5, 0.0, d) * vAlpha * 0.5;
  gl_FragColor = vec4(uColor * a, a);
}`;function U(e,t){let n=.72,r=Math.floor(e/n)*n,i=Math.min(1,Math.max(0,((e-r)/n-.58)/.42));return(r+n*i*i*(3-2*i)-e)*t*.45}var W={bg:new u(`#0b0910`),line:new u(`#8f5a7d`),major:new u(`#d99bc0`),glow:new u(`#ffd9ec`)},G=class{renderer;scene=new o;camera;terrainMat;planeMat;dustMat;citadelMat;beaconMat;disposables=[];canvas;current;target;lookAt=new i;restCamera=new e;pointer={ndc:new c,strength:0,targetStrength:0,world:new i};tmp=new i;size={width:1,height:1};plane;citadel;beacon;time=0;dpr;slow=0;constructor(t,o,T){this.canvas=t,this.renderer=new d({canvas:t,antialias:!0,alpha:!1,powerPreference:`high-performance`}),this.dpr=Math.min(window.devicePixelRatio,1.75),this.renderer.setPixelRatio(this.dpr),this.renderer.outputColorSpace=n,this.renderer.setClearColor(W.bg,1),this.camera=new e(38,1,.1,170),this.current=structuredClone(o),this.target=structuredClone(o);let E=new p;E.setAttribute(`position`,new f(T.positions,3)),E.setAttribute(`normal`,new f(T.normals,3)),E.setIndex(new f(T.index,1)),E.computeBoundingSphere(),this.disposables.push(E),this.terrainMat=new s({vertexShader:L,fragmentShader:R,uniforms:{uBg:{value:W.bg},uLine:{value:W.line},uMajor:{value:W.major},uGlow:{value:W.glow},uCamPos:{value:new i},uMouse:{value:new i},uMouseStr:{value:0},uInterval:{value:.36},uFogNear:{value:20},uFogFar:{value:74},uTime:{value:0},uRegion:{value:new i},uRegionPos:{value:x.map(e=>new c(e.x,e.z))},uTerrace:{value:0},uRisk:{value:0},uRiskLevel:{value:3.1},uPath:{value:0},uPathLen:{value:w()},uPathPts:{value:y.map(([e,t])=>new c(e,t))},uPathHead:{value:new c(...g(0))},uWaypoints:{value:b.map(e=>new c(...g(e)))},uWaypointT:{value:b},uCitadel:{value:0},uFort:{value:new c(C.x,C.z)},uFortPts:{value:S().map(([e,t])=>new c(e,t))},uRavelin:{value:h().map(([e,t])=>new c(e,t))}}}),this.disposables.push(this.terrainMat),this.scene.add(new l(E,this.terrainMat));let D=M(),O=new p;O.setAttribute(`position`,new f(D.positions,3)),O.setAttribute(`aBary`,new f(D.bary,3)),O.setAttribute(`aEdge`,new f(D.edges,3)),O.setAttribute(`aZone`,new f(D.zones,1)),O.computeBoundingSphere(),this.disposables.push(O),this.citadelMat=new s({vertexShader:N,fragmentShader:P,uniforms:{uBg:{value:W.bg},uLine:{value:W.line},uMajor:{value:W.major},uGlow:{value:W.glow},uCamPos:this.terrainMat.uniforms.uCamPos,uMouse:this.terrainMat.uniforms.uMouse,uMouseStr:this.terrainMat.uniforms.uMouseStr,uFogNear:{value:20},uFogFar:{value:74},uCitadel:this.terrainMat.uniforms.uCitadel,uBeacon:{value:new i(...D.beacon)}},side:2}),this.disposables.push(this.citadelMat),this.citadel=new l(O,this.citadelMat),this.citadel.position.set(C.x,_.height,C.z),this.scene.add(this.citadel);let k=new p;k.setAttribute(`position`,new f(new Float32Array([C.x+D.beacon[0],_.height+D.beacon[1],C.z+D.beacon[2]]),3)),this.disposables.push(k),this.beaconMat=new s({vertexShader:F,fragmentShader:I,uniforms:{uPixel:{value:this.dpr},uTime:this.terrainMat.uniforms.uTime,uCitadel:this.terrainMat.uniforms.uCitadel,uColor:{value:W.glow}},transparent:!0,depthWrite:!1,blending:2}),this.disposables.push(this.beaconMat),this.beacon=new a(k,this.beaconMat),this.beacon.renderOrder=2,this.scene.add(this.beacon);let A=new r(72,m,1,1);A.rotateX(-Math.PI/2),this.disposables.push(A),this.planeMat=new s({vertexShader:z,fragmentShader:B,uniforms:{uLevel:{value:8.6},uRisk:{value:0},uGlow:{value:W.glow},uCamPos:{value:new i},uFogNear:{value:20},uFogFar:{value:74}},transparent:!0,depthWrite:!1}),this.disposables.push(this.planeMat);let j=new l(A,this.planeMat);j.renderOrder=1,this.plane=j,this.scene.add(j);let U=new p,G=new Float32Array(2700),K=new Float32Array(900);for(let e=0;e<900;e++){let t=Math.sin(e*12.9898)*43758.5453%1,n=Math.sin(e*78.233)*12543.123%1,r=Math.sin(e*39.425)*24634.634%1,i=(Math.abs(t)-.5)*72,a=(Math.abs(n)-.5)*m*.95;G[e*3]=i,G[e*3+1]=v(i,a)+.6+Math.abs(r)*5,G[e*3+2]=a,K[e]=Math.abs(r)}U.setAttribute(`position`,new f(G,3)),U.setAttribute(`aSeed`,new f(K,1)),this.disposables.push(U),this.dustMat=new s({vertexShader:V,fragmentShader:H,uniforms:{uTime:{value:0},uPixel:{value:this.dpr},uColor:{value:new u(`#f3c9df`)}},transparent:!0,depthWrite:!1,blending:2}),this.disposables.push(this.dustMat),this.scene.add(new a(U,this.dustMat)),this.resize(),this.apply(1)}setState(e){Object.assign(this.target,e)}setTime(e){this.time=e}snap(){Object.assign(this.current,structuredClone(this.target)),this.apply(1)}setPointer(e,t,n){this.pointer.ndc.set(e/this.size.width*2-1,-(t/this.size.height)*2+1),this.pointer.targetStrength=+!!n}project(e,t,n,r=!1){return this.tmp.set(e,t,n).project(r?this.restCamera:this.camera),{x:(this.tmp.x*.5+.5)*this.size.width,y:(-this.tmp.y*.5+.5)*this.size.height,visible:this.tmp.z<1&&Math.abs(this.tmp.x)<1.15&&Math.abs(this.tmp.y)<1.15}}resize(){let e=this.canvas.clientWidth,t=this.canvas.clientHeight;!e||!t||(this.size.width=e,this.size.height=t,this.renderer.setSize(e,t,!1),this.camera.aspect=e/t,this.camera.fov=e<900?46:38,this.camera.updateProjectionMatrix())}apply(e){let t=this.current,n=this.target;for(let r=0;r<3;r++)t.camPos[r]=t.camPos[r]+(n.camPos[r]-t.camPos[r])*e,t.target[r]=t.target[r]+(n.target[r]-t.target[r])*e,t.region[r]=t.region[r]+(n.region[r]-t.region[r])*e;t.terrace+=(n.terrace-t.terrace)*e,t.risk+=(n.risk-t.risk)*e,t.path+=(n.path-t.path)*e,t.citadel+=(n.citadel-t.citadel)*e}govern(e){e<=0||e>.25||this.dpr<=1||(this.slow=e>.022?this.slow+e:Math.max(0,this.slow-e*.5),!(this.slow<1.2)&&(this.slow=0,this.dpr=Math.max(1,this.dpr-.25),this.renderer.setPixelRatio(this.dpr),this.dustMat.uniforms.uPixel.value=this.dpr,this.beaconMat.uniforms.uPixel.value=this.dpr,this.resize()))}render(e){this.time+=e,this.govern(e),this.apply(1-.0025**e),this.pointer.strength+=(this.pointer.targetStrength-this.pointer.strength)*(1-.01**e);let t=this.current,n=Math.sin(this.time*.07)*.6;this.camera.position.set(t.camPos[0]+n+this.pointer.ndc.x*.8,t.camPos[1]+this.pointer.ndc.y*.35,t.camPos[2]),this.lookAt.set(t.target[0],t.target[1],t.target[2]),this.camera.lookAt(this.lookAt),this.restCamera.copy(this.camera),this.restCamera.position.set(t.camPos[0]+n,t.camPos[1],t.camPos[2]),this.restCamera.lookAt(this.lookAt),this.restCamera.updateMatrixWorld(),this.tmp.set(this.pointer.ndc.x,this.pointer.ndc.y,.5).unproject(this.camera).sub(this.camera.position).normalize();let r=(2.2-this.camera.position.y)/(this.tmp.y||-1e-4);r>0&&this.pointer.world.copy(this.camera.position).addScaledVector(this.tmp,r);let i=this.terrainMat.uniforms;i.uCamPos.value.copy(this.camera.position),i.uMouse.value.copy(this.pointer.world),i.uMouseStr.value=this.pointer.strength,i.uTerrace.value=t.terrace,i.uRisk.value=t.risk,i.uRegion.value.set(t.region[0],t.region[1],t.region[2]),i.uPath.value=t.path,i.uPathHead.value.set(...g(t.path)),i.uCitadel.value=t.citadel,i.uTime.value=this.time;let a=U(_.height,t.terrace);this.citadel.position.y=_.height+a,this.beacon.position.y=a,this.dustMat.uniforms.uTime.value=this.time;let o=this.planeMat.uniforms;o.uRisk.value=t.risk,o.uLevel.value=8.6+-5.5*t.risk,o.uCamPos.value.copy(this.camera.position),this.plane.visible=t.risk>.002,this.renderer.render(this.scene,this.camera)}dispose(){this.disposables.forEach(e=>e.dispose()),this.renderer.dispose()}};export{G as CourbesScene};