import{t as e}from"./gl.BVhHmrXF.js";var t=`#version 300 es
precision highp float;

out vec4 fragColor;

uniform vec4 uRect;       // rectangle de la plaque, pixels physiques, origine bas-gauche
uniform float uMode;      // 0 fond d'impression, 1 rosace, 2 cadre
uniform float uTime;
uniform float uReveal;
uniform float uDpr;
uniform float uScroll;
uniform float uLineW;     // épaisseur du trait, pixels physiques
uniform float uAlpha;
uniform vec3 uInk;
uniform vec3 uInk2;       // seconde teinte de l'encre optiquement variable
uniform float uOvi;
uniform vec2 uTilt;       // inclinaison simulée du document, -1..1
uniform vec3 uPointer;    // xy en pixels physiques, z intensité
uniform vec4 uPaper;      // fond opaque éventuel (portail) ; a = 0 sinon
uniform vec4 uBands[4];   // R0, amplitude, k, nombre de traits
uniform vec4 uBandsB[4];  // modulation B, k2, vitesse, poids
uniform vec4 uFrame;      // retrait (px), demi-largeur de bande (px), traits par onde, longueur d'onde (px)

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Couverture d'un trait antialiasé. t : coordonnée de famille (traits aux
// entiers) ; fw : sa variation par pixel ; w : épaisseur en pixels.
// Quand les traits deviennent plus serrés que les pixels, on bascule sur la
// couverture moyenne : c'est ce qui évite le fourmillement aux lisières.
float lineAA(float t, float fw, float w) {
  float d = abs(fract(t + 0.5) - 0.5);
  float h = 0.5 * w * fw;
  float cov = 1.0 - smoothstep(h - 0.5 * fw, h + 0.5 * fw, d);
  float avg = clamp(w * fw, 0.0, 1.0);
  return mix(cov, avg, smoothstep(0.3, 0.75, fw));
}

float over(float a, float b) {
  return 1.0 - (1.0 - a) * (1.0 - b);
}

// Une bande guillochée : r = R0 + B sin(k2 th) + A sin(k th + phase_j).
// Deux branches de l'arc sinus, deux familles qui se croisent : la trame
// tressée caractéristique des billets.
float band(float r, float th, float thAlt, vec4 P, vec4 Q, float time, float w) {
  float s = (r - P.x - Q.x * sin(Q.y * th)) / P.y;
  float sc = clamp(s, -1.0, 1.0);
  float a = asin(sc);
  float ph = time * Q.z;
  float f = P.w / TAU;
  float t1 = (a - P.z * th - ph) * f;
  float t2 = (PI - a - P.z * th + ph) * f;
  float t1b = (a - P.z * thAlt - ph) * f;
  float t2b = (PI - a - P.z * thAlt + ph) * f;
  float fw1 = min(fwidth(t1), fwidth(t1b));
  float fw2 = min(fwidth(t2), fwidth(t2b));
  float l = over(lineAA(t1, fw1, w), lineAA(t2, fw2, w));
  float fs = max(fwidth(s), 1e-4);
  float inside = 1.0 - smoothstep(1.0 - 1.5 * fs, 1.0 + 0.5 * fs, abs(s));
  return l * inside;
}

float rosette(vec2 p, float time, float w) {
  float r = length(p);
  float th = atan(p.y, p.x);
  float thAlt = th < 0.0 ? th + TAU : th;
  float acc = 0.0;
  for (int i = 0; i < 4; i++) {
    float weight = uBandsB[i].w;
    float b = band(r, th, thAlt, uBands[i], uBandsB[i], time, w);
    acc = over(acc, b * weight);
  }
  return acc;
}

// Bande droite pour les cadres : même famille, déroulée le long d'un bord.
float straightBand(float cross, float along, float wavelength, float perWave, float time, float w) {
  float kf = TAU / wavelength;
  float s = clamp(cross, -1.0, 1.0);
  float a = asin(s);
  float f = perWave / TAU;
  float t1 = (a - kf * along - time) * f;
  float t2 = (PI - a - kf * along + time) * f;
  float l = over(lineAA(t1, fwidth(t1), w), lineAA(t2, fwidth(t2), w));
  float fs = max(fwidth(cross), 1e-4);
  return l * (1.0 - smoothstep(1.0 - 1.5 * fs, 1.0 + 0.5 * fs, abs(cross)));
}

vec3 inkColor(vec2 p, float r) {
  if (uOvi <= 0.0) return uInk;
  // Encre optiquement variable : la teinte dépend de l'angle sous lequel on
  // « regarde » le document, simulé par le pointeur.
  vec2 dir = p / max(r, 1e-4);
  float tl = length(uTilt);
  float h = 0.5 + 0.5 * sin(dot(dir, uTilt) * 2.4 + r * 7.0 + tl * 2.6 - uTime * 0.15);
  // Au repos l'encre reste aubergine ; la bascule vers l'olive n'apparaît
  // qu'avec l'inclinaison, comme sur un vrai billet qu'on fait pivoter.
  float amount = uOvi * clamp(tl * 1.25 + 0.08, 0.0, 1.0);
  vec3 col = mix(uInk, uInk2, smoothstep(0.35, 0.95, h) * amount);
  float sheen = exp(-pow((dot(dir, uTilt / max(tl, 1e-3)) - 0.55) / 0.22, 2.0)) * tl * uOvi;
  return mix(col, vec3(0.96, 0.9, 0.95), sheen * 0.35);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float time = uTime;
  float cov = 0.0;
  vec3 col = uInk;
  float alpha = uAlpha;

  if (uMode < 0.5) {
    // Fond d'impression : deux familles de fines ondes presque parallèles.
    // Leur interférence dessine de grands moirés que le défilement fait
    // lentement glisser, comme un papier de sécurité qu'on incline.
    vec2 c = frag / uDpr;
    float sc = uScroll * 0.0011;
    float y1 = c.y + 24.0 * sin(c.x * 0.0098 + sc + time * 0.045) + 6.0 * sin(c.x * 0.031 - time * 0.06);
    float ca = cos(0.045), sa = sin(0.045);
    vec2 cr = vec2(ca * c.x - sa * c.y, sa * c.x + ca * c.y);
    float y2 = cr.y + 22.0 * sin(cr.x * 0.0091 - sc * 0.8 + time * 0.03);
    float t1 = y1 / 6.4;
    float t2 = y2 / 6.9;
    float w = 0.75 * uDpr;
    cov = over(lineAA(t1, fwidth(t1), w), lineAA(t2, fwidth(t2), w)) * 0.55;
  } else if (uMode < 1.5) {
    vec2 center = uRect.xy + 0.5 * uRect.zw;
    float scale = min(uRect.z, uRect.w);
    vec2 p = (frag - center) / scale;

    // Lentille sous le pointeur : légère torsion et grossissement. Le moiré
    // se réorganise sous le curseur, comme un motif de sécurité qu'on bouge.
    vec2 m = (uPointer.xy - center) / scale;
    vec2 dm = p - m;
    float lens = uPointer.z * exp(-dot(dm, dm) / 0.018);
    float ang = lens * 0.55;
    p = m + mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * dm * (1.0 - lens * 0.22);

    // Parallaxe d'inclinaison : la rosace tourne un peu avec le document.
    float tilt = (uTilt.x - uTilt.y) * 0.06;
    p = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * p;

    float r = length(p);
    float th = atan(p.y, p.x);
    // Trait gravé : épaisseur qui enfle et s'amincit le long de la courbe.
    float w = uLineW * (0.78 + 0.44 * (0.5 + 0.5 * sin(th * 3.0 + r * 31.0)));
    cov = rosette(p, time, w);

    // Gravure progressive, du centre vers le bord.
    float rr = uReveal * 0.56;
    cov *= 1.0 - smoothstep(rr - 0.035, rr, r);
    col = inkColor(p, r);
  } else if (uMode < 2.5) {
    // Cadre de titre : quatre bandes droites, une rosace à chaque angle.
    vec2 center = uRect.xy + 0.5 * uRect.zw;
    vec2 q = frag - center;
    float inset = uFrame.x * uDpr;
    float bw = uFrame.y * uDpr;
    vec2 cs = 0.5 * uRect.zw - vec2(inset + bw);
    vec2 aq = abs(q);
    float w = uLineW;
    float wl = uFrame.w * uDpr;
    float ph = time * 0.35;

    if (aq.x > cs.x - bw && aq.y > cs.y - bw) {
      vec2 corner = vec2(sign(q.x) * cs.x, sign(q.y) * cs.y);
      vec2 p = (q - corner) / (bw * 5.2);
      float r = length(p);
      float th = atan(p.y, p.x);
      float thAlt = th < 0.0 ? th + TAU : th;
      float b1 = band(r, th, thAlt, vec4(0.2, 0.12, 6.0, 36.0), vec4(0.0, 0.0, 0.08, 1.0), time, w);
      float b2 = band(r, th, thAlt, vec4(0.07, 0.06, 4.0, 16.0), vec4(0.0, 0.0, -0.1, 1.0), time, w);
      cov = over(b1, b2) * (1.0 - smoothstep(0.34, 0.36, r));
    } else if (aq.y > cs.y - bw && aq.x <= cs.x) {
      cov = straightBand((aq.y - cs.y) / bw, q.x, wl, uFrame.z, ph, w);
    } else if (aq.x > cs.x - bw && aq.y <= cs.y) {
      cov = straightBand((aq.x - cs.x) / bw, q.y, wl, uFrame.z, ph, w);
    }
    // Le cadre se trace en partant du haut à gauche, dans le sens du texte.
    float along = (q.x / uRect.z + 0.5) * 0.5 + (0.5 - q.y / uRect.w) * 0.5;
    cov *= 1.0 - smoothstep(uReveal * 1.08 - 0.08, uReveal * 1.08, along);
  } else {
    // Bande droite : filet guilloché qui sépare ou relie, tracé de gauche
    // à droite à la révélation.
    vec2 center = uRect.xy + 0.5 * uRect.zw;
    vec2 q = frag - center;
    float crossPos = q.y / (0.5 * uRect.w);
    cov = straightBand(crossPos, q.x, uFrame.w * uDpr, uFrame.z, time * 0.35, uLineW);
    float along = q.x / uRect.z + 0.5;
    cov *= 1.0 - smoothstep(uReveal * 1.05 - 0.05, uReveal * 1.05, along);
  }

  // Grain d'encre : un trait imprimé n'est jamais parfaitement plein.
  cov *= 0.86 + 0.14 * hash(floor(frag));
  float a = clamp(cov * alpha, 0.0, 1.0);
  vec4 ink = vec4(col * a, a);
  if (uPaper.a > 0.0) {
    // Fond opaque (volet du portail) : encre posée sur le papier.
    fragColor = vec4(uPaper.rgb * (1.0 - a) + ink.rgb, 1.0);
  } else {
    fragColor = ink;
  }
}`,n={hero:{bands:[[.085,.055,6,0,0,0,.05,1],[.2,.07,10,0,.018,5,-.035,1],[.335,.075,14,0,.02,7,.025,1],[.455,.026,28,0,0,0,-.02,.9]],density:.2,lineW:1.05,alpha:.92,ovi:1},cotes:{bands:[[.12,.07,16,128,.01,32,.08,1],[.28,.1,24,192,.02,12,-.06,1],[.43,.05,40,240,0,0,.05,.9],[0,1,1,1,0,0,0,0]],density:.2,lineW:.95,alpha:.9,ovi:0},prives:{bands:[[.14,.1,5,40,.03,3,.02,1],[.33,.13,6,72,.04,4,-.015,1],[.465,.025,12,96,0,0,.01,.9],[0,1,1,1,0,0,0,0]],density:.17,lineW:1.05,alpha:.9,ovi:0},alternatifs:{bands:[[.13,.08,9,63,.035,7,.04,1],[.3,.11,11,99,.05,13,-.03,1],[.44,.04,17,119,.02,5,.035,.9],[0,1,1,1,0,0,0,0]],density:.18,lineW:1,alpha:.9,ovi:0},medallion:{bands:[[.16,.12,8,48,.02,4,.04,1],[.38,.1,14,84,.015,7,-.03,1],[0,1,1,1,0,0,0,0],[0,1,1,1,0,0,0,0]],density:.2,lineW:.95,alpha:.85,ovi:0},ring:{bands:[[.468,.02,44,0,0,0,-.015,1],[.428,.009,22,0,0,0,.02,.8],[0,1,1,1,0,0,0,0],[0,1,1,1,0,0,0,0]],density:.22,lineW:.95,alpha:.95,ovi:0},line:{bands:[[0,1,1,1,0,0,0,0],[0,1,1,1,0,0,0,0],[0,1,1,1,0,0,0,0],[0,1,1,1,0,0,0,0]],density:.2,lineW:.9,alpha:.85,ovi:0},seal:{bands:[[.1,.07,10,60,0,0,.06,1],[.27,.1,15,105,.03,5,-.04,1],[.43,.055,30,180,.012,10,.03,1],[0,1,1,1,0,0,0,0]],density:.2,lineW:1,alpha:.95,ovi:1},sealFull:{bands:[[.1,.07,10,60,0,0,.06,1],[.27,.1,15,105,.03,5,-.04,1],[.43,.055,30,180,.012,10,.03,1],[.492,.02,36,0,0,0,-.02,.9]],density:.2,lineW:1,alpha:.95,ovi:1}};function r(e){let t=parseInt(e.replace(`#`,``),16);return[(t>>16&255)/255,(t>>8&255)/255,(t&255)/255]}var i={ink:r(`#4a0a33`),ink2:r(`#3d5a3a`),paper:r(`#f1ecf2`),underprintAlpha:.12},a=class r{surface;plates=[];options;pointer={x:-9999,y:-9999,strength:0,target:0};tilt={x:0,y:0,tx:0,ty:0};time=0;scroll=0;constructor(e,t){this.surface=e,this.options=t}static create(n,i){let a=e.create(n,t,{maxDpr:i.maxDpr??2});if(!a)return null;let o=new r(a,i);return a.observe(),o}get canvas(){return this.surface.canvas}scan(e=document){return this.plates=[...e.querySelectorAll(`[data-plate]`)].map(e=>{let t=e.dataset.plate,r=t===`frame`?2:t===`band`?3:1,i=e.dataset.frame?.split(`,`).map(Number);return{el:e,name:t,preset:n[r===1?t:`line`]??n.medallion,mode:r,reveal:+!!this.options.revealed,alpha:1,frame:i&&i.length===4?i:r===3?[0,0,7,46]:[22,7,8,58]}}),this.plates}plateFor(e){return this.plates.find(t=>t.el===e)}setPointer(e,t,n){let r=this.surface.canvas.getBoundingClientRect(),i=this.surface.dpr;this.pointer.x=(e-r.left)*i,this.pointer.y=(r.bottom-t)*i,this.pointer.target=+!!n,this.tilt.tx=(e/window.innerWidth-.5)*2,this.tilt.ty=(t/window.innerHeight-.5)*2}render(e){let t=this.surface,n=this.options,r=1-.001**e;this.pointer.strength+=(this.pointer.target-this.pointer.strength)*r*.9,this.tilt.x+=(this.tilt.tx-this.tilt.x)*r*.6,this.tilt.y+=(this.tilt.ty-this.tilt.y)*r*.6,t.clear(),t.uniform(`uTime`,this.time),t.uniform(`uDpr`,t.dpr),t.uniform(`uScroll`,this.scroll),t.uniform(`uInk`,i.ink),t.uniform(`uInk2`,i.ink2),t.uniform(`uTilt`,[this.tilt.x,this.tilt.y]),t.uniform(`uPointer`,[this.pointer.x,this.pointer.y,this.pointer.strength]);let a=n.opaquePaper?[...i.paper,1]:[0,0,0,0];t.uniform(`uPaper`,a),(n.underprint||n.opaquePaper)&&(t.uniform(`uMode`,0),t.uniform(`uAlpha`,n.underprint?i.underprintAlpha:0),t.uniform(`uOvi`,0),t.uniform(`uRect`,[0,0,t.width,t.height]),t.draw(),t.uniform(`uPaper`,[0,0,0,0]));let o=t.canvas.getBoundingClientRect();for(let e of this.plates){let n=e.el.getBoundingClientRect();if(n.bottom<o.top||n.top>o.bottom||n.width<2||n.height<2||e.reveal<=.001||e.alpha<=.002)continue;let r=Math.round((n.left-o.left)*t.dpr),i=Math.round((o.bottom-n.bottom)*t.dpr),a=Math.round(n.width*t.dpr),s=Math.round(n.height*t.dpr),c=Math.max(0,r),l=Math.max(0,i),u=Math.min(t.width,r+a)-c,d=Math.min(t.height,i+s)-l;if(u<=0||d<=0)continue;let f=e.preset;t.uniform(`uMode`,e.mode),t.uniform(`uRect`,[r,i,a,s]),t.uniform(`uReveal`,e.reveal),t.uniform(`uLineW`,f.lineW*t.dpr),t.uniform(`uAlpha`,f.alpha*e.alpha),t.uniform(`uOvi`,e.mode===1?f.ovi:0),e.mode!==1&&e.frame&&t.uniform(`uFrame`,e.frame);let p=Math.min(a,s);for(let e=0;e<4;e++){let n=f.bands[e],r=Math.max(n[0],.02)*p,i=n[7]>0?Math.max(6,Math.round(f.density*Math.PI*2*r/n[2])):1;t.uniform(`uBands[${e}]`,[n[0],n[1],n[2],i]),t.uniform(`uBandsB[${e}]`,[n[4],n[5],n[6],n[7]])}t.draw({x:c,y:l,w:u,h:d})}}dispose(){this.surface.dispose()}};export{a as t};