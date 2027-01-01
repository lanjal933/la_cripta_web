/* Ciudades 3D de Cripta20: mallas y dibujo en WebGL2, sin librerías. */
'use strict';
(function () {

// ---------- Azar con semilla y ruido ----------
function azar(semilla) {
  let a = semilla >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash2(x, y, s) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 974634777); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function ruido(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = hash2(i, j, s), q = hash2(i + 1, j, s), r = hash2(i, j + 1, s), t = hash2(i + 1, j + 1, s);
  return p + (q - p) * a + (r - p) * b + (p - q - r + t) * a * b;
}
function fbm(x, y, s, o = 4) { let v = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { v += a * ruido(x, y, s + i * 17); n += a; x *= 2.03; y *= 2.03; a *= .5; } return v / n; }

// ---------- Malla: 24 bytes por vértice ----------
// pos 3f | normal i8x4 | color u8x4 (a = oclusión) | material, azar, altura*4, bandera
const PASO = 24;
class Malla {
  constructor(cap = 1 << 16) { this.n = 0; this.reserva(cap); this.pos(0, 0, 0, 0); this.sem = 0; this.ao = null; }
  reserva(cap) { const b = new ArrayBuffer(cap * PASO); if (this.u8) new Uint8Array(b).set(this.u8); this.cap = cap; this.f = new Float32Array(b); this.i8 = new Int8Array(b); this.u8 = new Uint8Array(b); }
  pos(x, y, z, rot = 0, esc = 1) { this.ox = x; this.oy = y; this.oz = z; this.c = Math.cos(rot); this.s = Math.sin(rot); this.rot = rot; this.e = esc; this.base = y; return this; }
  // Sistema local dentro del actual; devuelve el estado para volver con vuelve()
  dentro(x, y, z, rot = 0, esc = 1) {
    const g = [this.ox, this.oy, this.oz, this.rot, this.e, this.base], p = this.mundo(x, y, z), b = this.base;
    this.pos(p[0], p[1], p[2], this.rot + rot, this.e * esc); this.base = b; return g;
  }
  vuelve(g) { this.pos(g[0], g[1], g[2], g[3], g[4]); this.base = g[5]; }
  mundo(x, y, z) { const e = this.e; return [this.ox + (x * this.c + z * this.s) * e, this.oy + y * e, this.oz + (z * this.c - x * this.s) * e]; }
  vert(x, y, z, nx, ny, nz, col, mat, ao, ban) {
    if (this.n === this.cap) this.reserva(this.cap * 2);
    const o = this.n * PASO, f = o >> 2, h = y - this.base;
    this.f[f] = x; this.f[f + 1] = y; this.f[f + 2] = z;
    this.i8[o + 12] = nx * 127; this.i8[o + 13] = ny * 127; this.i8[o + 14] = nz * 127;
    this.u8[o + 16] = col >> 16; this.u8[o + 17] = (col >> 8) & 255; this.u8[o + 18] = col & 255;
    if (ao == null) ao = this.ao != null ? this.ao : .62 + .38 * Math.min(1, Math.max(0, h / 3));
    this.u8[o + 19] = Math.max(0, Math.min(255, ao * 255));
    this.u8[o + 20] = mat; this.u8[o + 21] = this.sem; this.u8[o + 22] = Math.max(0, Math.min(255, h * 4)); this.u8[o + 23] = ban || 0;
    this.n++;
  }
  tri(a, b, c, col, mat = 0) {
    a = this.mundo(a[0], a[1], a[2]); b = this.mundo(b[0], b[1], b[2]); c = this.mundo(c[0], c[1], c[2]);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.vert(a[0], a[1], a[2], nx, ny, nz, col, mat); this.vert(b[0], b[1], b[2], nx, ny, nz, col, mat); this.vert(c[0], c[1], c[2], nx, ny, nz, col, mat);
  }
  quad(a, b, c, d, col, mat) { this.tri(a, b, c, col, mat); this.tri(a, c, d, col, mat); }
  // Caja con la base en y, centrada en x,z
  caja(x, y, z, w, h, d, col, mat = 0, colTapa, matTapa) {
    const a = x - w / 2, b = x + w / 2, e = z - d / 2, f = z + d / 2, t = y + h;
    this.quad([a, y, f], [b, y, f], [b, t, f], [a, t, f], col, mat); this.quad([b, y, e], [a, y, e], [a, t, e], [b, t, e], col, mat);
    this.quad([b, y, f], [b, y, e], [b, t, e], [b, t, f], col, mat); this.quad([a, y, e], [a, y, f], [a, t, f], [a, t, e], col, mat);
    this.quad([a, t, f], [b, t, f], [b, t, e], [a, t, e], colTapa == null ? col : colTapa, matTapa == null ? mat : matTapa);
  }
  // Viga entre dos puntos locales
  viga(p, q, g, col, mat = 0) {
    const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l = Math.hypot(dx, dz);
    let ax = l > .01 ? -dz / l : 1, az = l > .01 ? dx / l : 0; const L = Math.hypot(dx, dy, dz) || 1;
    const bx = (dy * az) / L, by = (dz * ax - dx * az) / L, bz = (-dy * ax) / L, r = g / 2, P = [];
    for (const o of [p, q]) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push([o[0] + (ax * i + bx * j) * r, o[1] + by * j * r, o[2] + (az * i + bz * j) * r]);
    for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; this.quad(P[i], P[k], P[4 + k], P[4 + i], col, mat); }
  }
  // Revolución: perfil [[radio, altura, color?, material?], ...]
  torno(x, y, z, perfil, n, col, mat = 0, suave = false, giro = 0) {
    for (let k = 0; k + 1 < perfil.length; k++) {
      const [r0, h0] = perfil[k], [r1, h1] = perfil[k + 1], co = perfil[k + 1][2] == null ? col : perfil[k + 1][2], ma = perfil[k + 1][3] == null ? mat : perfil[k + 1][3];
      const l = Math.hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / l, ny = (r0 - r1) / l;
      for (let i = 0; i < n; i++) {
        const a = giro + i / n * 6.283185, b = giro + (i + 1) / n * 6.283185, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
        const P = [[x + r0 * ca, y + h0, z + r0 * sa], [x + r0 * cb, y + h0, z + r0 * sb], [x + r1 * cb, y + h1, z + r1 * sb], [x + r1 * ca, y + h1, z + r1 * sa]];
        if (!suave) { if (r0 > 0) this.tri(P[0], P[1], P[2], co, ma); if (r1 > 0) this.tri(P[0], P[2], P[3], co, ma); }
        else {
          const N = [[ca, sa], [cb, sb], [cb, sb], [ca, sa]].map(q => [nr * (q[0] * this.c + q[1] * this.s), ny, nr * (q[1] * this.c - q[0] * this.s)]);
          const W = P.map(p => this.mundo(p[0], p[1], p[2]));
          for (const q of [0, 1, 2, 0, 2, 3]) this.vert(W[q][0], W[q][1], W[q][2], N[q][0], N[q][1], N[q][2], co, ma, null, 1);
        }
      }
    }
  }
  // Bola deformada (copas, rocas, nubes)
  bola(x, y, z, rx, ry, rz, col, mat, def = .18, s = 0, liso = .45) {
    const g = s * 1.7;
    for (const t of ICO) {
      const W = t.map(k => { const v = ICV[k], f = 1 - def / 2 + def * hash2(k, s | 0, 91), a = v[0] * Math.cos(g) - v[2] * Math.sin(g), b = v[0] * Math.sin(g) + v[2] * Math.cos(g); return this.mundo(x + a * rx * f, y + v[1] * ry * f, z + b * rz * f); });
      const c = this.mundo(x, y, z), [A, B, C] = W;
      let nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      if (nx * (A[0] - c[0]) + ny * (A[1] - c[1]) + nz * (A[2] - c[2]) < 0) { nx = -nx; ny = -ny; nz = -nz; }
      for (const p of W) {
        let a = p[0] - c[0], b = p[1] - c[1], d = p[2] - c[2]; const m = Math.hypot(a, b, d) || 1; a = nx * (1 - liso) + a / m * liso; b = ny * (1 - liso) + b / m * liso; d = nz * (1 - liso) + d / m * liso; const q = Math.hypot(a, b, d) || 1;
        this.vert(p[0], p[1], p[2], a / q, b / q, d / q, col, mat, .55 + .45 * Math.min(1, Math.max(0, (p[1] - c[1]) / (ry * this.e) * .5 + .6)), 1);
      }
    }
  }
}
// Icosfera de una subdivisión (80 caras)
const ICV = [], ICO = [];
(function () {
  const t = (1 + Math.sqrt(5)) / 2, pon = v => { const l = Math.hypot(...v); ICV.push(v.map(q => q / l)); return ICV.length - 1; };
  [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].forEach(pon);
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const m = {}, medio = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; return m[k] != null ? m[k] : (m[k] = pon([0, 1, 2].map(i => (ICV[a][i] + ICV[b][i]) / 2))); };
  for (const [a, b, c] of F) { const d = medio(a, b), e = medio(b, c), f = medio(c, a); ICO.push([a, d, f], [b, e, d], [c, f, e], [d, e, f]); }
})();

// ---------- Matrices ----------
const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp(f, asp, n, l) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0]); },
  orto(w, h, n, f) { return new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
  mira(e, t) {
    let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2], l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = zz, xz = -zx; l = Math.hypot(xx, xz) || 1; xx /= l; xz /= l; const yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
    return new Float32Array([xx, yx, zx, 0, 0, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  },
  // Posición + giro en Y + giro local en Z + cabeceo en X
  pieza(x, y, z, ry = 0, rz = 0) {
    const c = Math.cos(ry), s = Math.sin(ry), a = Math.cos(rz), b = Math.sin(rz);
    return new Float32Array([c * a, b, -s * a, 0, -c * b, a, s * b, 0, s, 0, c, 0, x, y, z, 1]);
  }
};
M4.id = M4.pieza(0, 0, 0);

// ---------- Sombreadores ----------
const CAB = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
`;
const COMUN = `
uniform vec3 uSol,uSolC,uAmbC,uAmbS,uCenit,uHoriz,uOjo; uniform float uT,uNoche,uNiebla,uNubes;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return vn(p)*.5+vn(p*2.1+7.)*.27+vn(p*4.3+3.)*.15+vn(p*8.7)*.08;}
vec3 cielo(vec3 d){
  float s=max(dot(d,uSol),0.);
  vec3 c=mix(uHoriz,uCenit,pow(clamp(d.y,0.,1.),.55));
  return c+uSolC*(pow(s,6.)*.035+pow(s,60.)*.06)*(1.-uNoche*.6);
}
vec3 niebla(vec3 c,vec3 P){
  vec3 v=P-uOjo;float d=length(v);v/=d;float f=1.-exp(-pow(d*uNiebla,1.7));
  return mix(c,cielo(vec3(v.x,max(v.y,.015),v.z)),f);
}`;
const SOMBRA = `
uniform sampler2DShadow uSomb; uniform mat4 uSombM; uniform float uSombT;
float sombra(vec3 P,vec3 N){
  vec4 q=uSombM*vec4(P+N*.22,1.);vec3 s=q.xyz*.5+.5;
  vec2 b=abs(q.xy);float borde=max(b.x,b.y);if(borde>=.99||s.z>1.)return 1.;
  float r=0.;for(int i=0;i<10;i++){float a=float(i)*2.39996,l=sqrt((float(i)+.5)/10.)*2.1;r+=texture(uSomb,vec3(s.xy+vec2(cos(a),sin(a))*l*uSombT,s.z-.0006));}
  return mix(r/10.,1.,smoothstep(.85,.99,borde));
}`;
const VS = CAB + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 aE;
uniform mat4 uVP,uM; uniform float uTv;
out vec3 P,N; out vec4 C; flat out vec4 E; out float H;
void main(){
  vec3 p=aP;
  if(aE.x>11.5&&aE.x<12.5){float w=aE.w/255.;p+=aN.xyz*sin(uTv*3.2+aP.x*.9+aP.y*.7+aP.z*.9)*.55*w;p.y+=sin(uTv*2.1+aP.x)*.15*w;}
  vec4 q=uM*vec4(p,1.);P=q.xyz;N=mat3(uM)*aN.xyz;C=aC;E=aE;H=aE.z/4.;gl_Position=uVP*q;
}`;
const FS = CAB + COMUN + SOMBRA + `
in vec3 P,N; in vec4 C; flat in vec4 E; in float H; out vec4 o;
uniform sampler2D uSuelo,uLuz; uniform float uG; uniform vec3 uRoca;
void main(){
  int m=int(E.x+.5); vec3 n=normalize(N),V=normalize(uOjo-P);
  if((E.w<.5||m==12)&&dot(n,V)<0.)n=-n;
  vec3 b=pow(C.rgb,vec3(2.2)); float ao=C.a,esp=0.; vec3 emi=vec3(0.);
  vec3 T=abs(n.y)>.985?vec3(1,0,0):normalize(cross(vec3(0,1,0),n));
  float u=dot(P,T),v=abs(n.y)>.985?P.z:P.y/max(.3,sqrt(1.-n.y*n.y)); vec2 uv=vec2(u,v);
  float px=max(length(fwidth(P)),.0001),det=clamp(1.35-px*2.2,0.,1.);
  float gr=fb(P.xz*.13+P.y*.11);
  vec2 su=P.xz/(2.*uG)+.5;
  if(m==1){ // sillares
    float f=floor(v/.72);vec2 q=vec2(u/1.35+mod(f,2.)*.5,v/.72);vec2 c=floor(q),r=fract(q);
    float j=min(min(r.x,1.-r.x)*1.35,min(r.y,1.-r.y)*.72);
    b*=mix(1.,(.84+.3*h21(c+3.))*mix(.62,1.,smoothstep(.02,.1,j)),det);b*=.82+.36*gr;
    b=mix(b,b*vec3(.75,.85,.62),smoothstep(2.5,0.,H)*.5);
  }else if(m==2){ // tejas
    vec2 q=uv/vec2(.55,.62);float f=floor(q.y);q.x+=mod(f,2.)*.5;vec2 c=floor(q),r=fract(q);
    float k=(.74+.5*h21(c))*mix(.6,1.08,smoothstep(0.,.45,r.y))*mix(.8,1.,smoothstep(0.,.2,min(r.x,1.-r.x)));
    b*=mix(.93,k,det);b*=.78+.44*gr;
  }else if(m==3){b*=.86+.28*fb(uv*.9);b*=mix(.78,1.,smoothstep(0.,1.6,H));}
  else if(m==4){float k=floor(u/.42);float r=fract(u/.42);b*=mix(.95,(.78+.4*h21(vec2(k,2.)))*mix(.6,1.,smoothstep(0.,.14,min(r,1.-r))),det);b*=.85+.3*vn(vec2(u*5.,v*.5));}
  else if(m==5){b*=.72+.55*fb(P.xz*.55+P.y*.6);b*=mix(1.,.8+.45*vn(P.xz*2.6+P.y*2.1),det);}
  else if(m==6){ // ventanas
    float l=step(E.y/255.,.28+.45*uNoche)*clamp(uNoche*1.15,0.,1.);
    vec3 R=reflect(-V,n),ci=cielo(vec3(R.x,abs(R.y),R.z));b=mix(b*.3,mix(ci,vec3(dot(ci,vec3(.33))),.55)*.5,.5);
    vec3 cal=mix(vec3(1.,.4,.09),vec3(1.,.58,.2),h21(vec2(E.y,1.)));
    emi=cal*l*(1.35+.7*h21(vec2(E.y,5.)));b*=1.-l;
  }
  else if(m==7){ // terreno
    float g1=fb(P.xz*.045),g2=vn(P.xz*.7),g3=vn(P.xz*2.9);
    b*=.5+.62*g1;b*=mix(1.,.82+.22*g2+.16*g3,clamp(1.4-px*.9,0.,1.));
    float pen=smoothstep(.84,.66,n.y);float es=vn(vec2(P.y*.8+g1*6.,(P.x+P.z)*.06));
    b=mix(b,uRoca*(.55+.3*es+.5*fb(P.xz*.11+P.y*.13)+.3*(g2-.5)),pen);
    if(abs(su.x-.5)<.5&&abs(su.y-.5)<.5){vec4 t=texture(uSuelo,su);vec3 c=pow(t.rgb/max(t.a,.01),vec3(2.2));
      c*=mix(1.,.8+.4*vn(P.xz*1.9),clamp(1.4-px,0.,1.));c*=.88+.24*g2;b=mix(b,c,t.a*(1.-pen*.85));}
  }
  else if(m==8){emi=b*(1.+2.6*uNoche);b*=.6;}
  else if(m==9){float k=fb(P.xz*.22+vec2(uT*.06,-uT*.09)),q=fb(P.xz*.6-uT*.05);emi=mix(vec3(.25,.02,.0),vec3(3.2,1.05,.16),smoothstep(.36,.64,k*.7+q*.3));b=vec3(.05);}
  else if(m==10){esp=.9;b*=.9+.2*gr;} // metal y cúpulas
  else if(m==11){ // cascada
    float k=vn(vec2(u*1.6,P.y*.22+uT*3.4))*.6+vn(vec2(u*4.,P.y*.5+uT*5.))*.4;b=mix(vec3(.16,.42,.62),vec3(.92,.97,1.),smoothstep(.25,.75,k));
    ao=1.;
  }
  else if(m==12){b*=.9+.2*gr;ao=1.;}
  else if(m==13){b*=.75+.5*vn(vec2(u*6.,v*.8));b*=.8+.4*vn(vec2(u*.8,v*2.4));} // paja
  else if(m==14){ // empedrado liso
    vec2 q=P.xz/1.5;q.x+=mod(floor(q.y),2.)*.5;vec2 r=fract(q);float j=min(min(r.x,1.-r.x),min(r.y,1.-r.y));
    b*=mix(1.,(.86+.26*h21(floor(q)))*mix(.7,1.,smoothstep(.01,.07,j)),det)*(.85+.3*gr);}
  else if(m==15){esp=.5;vec2 w=P.xz*.5+uT*.25;float k=vn(w)+vn(w*2.3-uT*.4)*.5;b=mix(b,cielo(vec3(.2,.9,.2)),.35+.2*k);ao=1.;}
  float luz=max(dot(n,uSol),0.); if(m==5)luz=luz*.75+.18; if(m==12)luz=luz*.6+.3;
  float s=luz>0.?sombra(P,n):0.;
  vec3 amb=mix(uAmbS,uAmbC,n.y*.5+.5);
  vec3 c=b*(uSolC*luz*s+amb*ao*(.55+.45*ao));
  if(esp>0.){vec3 R=reflect(-V,n);c+=esp*(cielo(vec3(R.x,abs(R.y),R.z))*(.06+.3*pow(1.-max(dot(n,V),0.),4.))+uSolC*s*pow(max(dot(R,uSol),0.),40.)*.55*mix(vec3(1),b*2.,.5));}
  if(uNoche>0.&&abs(su.x-.5)<.5&&abs(su.y-.5)<.5){vec3 l=pow(texture(uLuz,su).rgb,vec3(1.6));float k=m==7?1.:exp(-H*.22)*.8;c+=(b+.015)*l*k*uNoche*3.4;}
  c+=emi;
  o=vec4(niebla(c,P),m==11?C.a*.92:1.);
}`;
const FAGUA = CAB + COMUN + SOMBRA + `
in vec3 P,N; in vec4 C; flat in vec4 E; in float H; out vec4 o; uniform sampler2D uLuz; uniform float uG; uniform vec3 uHondo,uClaro;
float ola(vec2 p){return vn(p*.32+vec2(uT*.28,uT*.17))*.55+vn(p*.83-vec2(uT*.35,-uT*.22))*.3+vn(p*2.1+uT*.5)*.15;}
void main(){
  float prof=C.a*12.;vec3 V=normalize(uOjo-P);float d=length(uOjo-P),e=.25+d*.0006;
  float a=ola(P.xz),f=1./(1.+d*.0022);vec3 n=normalize(vec3((a-ola(P.xz+vec2(e,0)))/e*.55*f,1.,(a-ola(P.xz+vec2(0,e)))/e*.55*f));
  float fr=.03+.97*pow(1.-max(dot(n,V),0.),5.);vec3 R=reflect(-V,n);R.y=abs(R.y);
  float s=sombra(P,vec3(0,1,0));
  vec3 ag=mix(uClaro,uHondo,1.-exp(-prof*.45));ag*=uSolC*(.25+.55*s)*max(uSol.y,.25)+uAmbC*.8;
  vec3 c=mix(ag,cielo(normalize(R)),min(fr,.85));c+=uSolC*s*pow(max(dot(R,uSol),0.),220.)*2.2;
  float es=smoothstep(.95,.15,prof+(vn(P.xz*.9+uT*.35)-.5)*1.3+sin(uT*.9+prof*5.)*.12);
  c=mix(c,(uSolC*(.3+.5*s)*max(uSol.y,.3)+uAmbC)*.85,es*.75);
  vec2 su=(P.xz+n.xz*9.)/(2.*uG)+.5;if(uNoche>0.)c+=pow(texture(uLuz,clamp(su,0.,1.)).rgb,vec3(1.5))*uNoche*1.1*(.35+fr);
  o=vec4(niebla(c,P),clamp(.5+prof*.35+es+fr*.4,0.,1.));
}`;
const VTOT = CAB + `out vec2 q; void main(){q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(q,1.,1.);}`;
const FCIELO = CAB + COMUN + `
in vec2 q; out vec4 o; uniform mat4 uInv;
void main(){
  vec4 f=uInv*vec4(q,1.,1.);vec3 d=normalize(f.xyz/f.w-uOjo);vec3 c=cielo(d);
  if(d.y>.0){
    if(uNoche>.3){vec3 a=d*190.;vec2 g=vec2(atan(d.x,d.z)*95.,d.y*130.);vec2 i=floor(g);float h=h21(i);vec2 k=fract(g)-.5;c+=step(.962,h)*smoothstep(.22,.0,length(k))*(uNoche-.3)*(.5+.5*sin(uT*2.+h*600.))*smoothstep(0.,.15,d.y)*1.6;}
    float di=dot(d,uSol);c+=uSolC*smoothstep(.9988,.9993,di)*mix(3.,2.2,uNoche);
    vec2 w=d.xz/(d.y+.12)*1.3+uT*.006;float n=smoothstep(.5,.82,fb(w)+.06)*smoothstep(0.,.16,d.y);
    c=mix(c,uSolC*.28*(.6+.4*max(uSol.y,0.))+uAmbC*.85+uHoriz*.2,n*.75);
  }else if(uNubes>0.){
    float t=(-95.-uOjo.y)/min(d.y,-.001);vec2 w=(uOjo+d*t).xz;float n=fb(w*.0075+uT*.008),k=fb((w+uSol.xz*26.)*.0075+uT*.008);
    vec3 nu=uAmbC*.95+uSolC*.3*clamp(.5+(n-k)*5.,0.,1.4);vec3 ab=mix(uHoriz,uCenit,.8)*.9;
    c=mix(mix(ab,nu,smoothstep(.3,.55,n)),uHoriz,1.-exp(-t*.0011));
  }
  o=vec4(c,1.);
}`;
const FAO = CAB + `
in vec2 q; out vec4 o; uniform sampler2D uProf; uniform vec4 uPr; uniform vec2 uPx; uniform float uRad;
float lz(vec2 u){float z=texture(uProf,u).r*2.-1.;return uPr.w/(z+uPr.z);}
vec3 vp(vec2 u){float z=lz(u);return vec3((u*2.-1.)/uPr.xy*z,-z);}
void main(){
  vec2 u=q*.5+.5;if(texture(uProf,u).r>.9999){o=vec4(1);return;}
  vec3 p=vp(u),a=vp(u+vec2(uPx.x,0))-p,b=p-vp(u-vec2(uPx.x,0)),c=vp(u+vec2(0,uPx.y))-p,d=p-vp(u-vec2(0,uPx.y));
  vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
  float g=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*6.2832,r=0.;
  float R=uRad*uPr.y/-p.z*.5;
  for(int i=0;i<14;i++){float l=(float(i)+.5)/14.,t=g+float(i)*2.39996;vec2 s=u+vec2(cos(t)*uPx.x/uPx.y,sin(t))*l*R;vec3 v=vp(s)-p;float k=dot(v,v);r+=max(0.,dot(v,n)-.12-.0015*-p.z)/(k+.35)*smoothstep(uRad*uRad*1.6,0.,k);}
  o=vec4(vec3(mix(clamp(1.-r*.30*uRad/2.2,0.,1.),1.,smoothstep(500.,1000.,-p.z))),1.);
}`;
const FBRI = CAB + `in vec2 q; out vec4 o; uniform sampler2D uTx; uniform vec2 uPx; uniform int uMo; uniform float uNoche;
void main(){vec2 u=q*.5+.5;vec3 c=vec3(0);
 if(uMo==0){for(int i=0;i<4;i++){c+=min(texture(uTx,u+(vec2(i&1,i>>1)*2.-1.)*uPx).rgb,vec3(6.));}c*=.25;float l=max(c.r,max(c.g,c.b));c*=mix(smoothstep(2.,3.6,l)*.6,smoothstep(.8,1.7,l),min(1.,uNoche*1.6));}
 else{float w[5]=float[](.227,.1946,.1216,.054,.0162);c=texture(uTx,u).rgb*w[0];for(int i=1;i<5;i++)c+=(texture(uTx,u+uPx*float(i)*1.4).rgb+texture(uTx,u-uPx*float(i)*1.4).rgb)*w[i];}
 o=vec4(c,1.);}`;
const FFIN = CAB + `in vec2 q; out vec4 o; uniform sampler2D uTx,uAO,uB1,uB2; uniform vec2 uPx; uniform float uNoche;
void main(){vec2 u=q*.5+.5;vec3 c=texture(uTx,u).rgb;float a=0.;
 for(int i=0;i<4;i++)for(int j=0;j<4;j++)a+=texture(uAO,u+(vec2(i,j)-1.5)*uPx).r;a/=16.;
 float l=max(c.r,max(c.g,c.b));c*=mix(mix(.0,1.,a),1.,smoothstep(1.,2.2,l)*.8);
 c+=texture(uB1,u).rgb*.38+texture(uB2,u).rgb*.5;c*=mix(.92,1.3,uNoche);
 c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));
 float g=dot(c,vec3(.3,.59,.11));c=mix(vec3(g),c,1.2);c=mix(c,c*c*(3.-2.*c),.25);c*=1.-.17*pow(length(q*vec2(.72,.8)),2.6);
 c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;o=vec4(c,1.);}`;
const FVACIO = CAB + `flat in vec4 E; in vec4 C; in vec3 P,N; in float H; void main(){}`;

// ---------- Horas del día ----------
const uni = v => { const l = Math.hypot(...v); return v.map(q => q / l); };
const HORAS = {
  dia: { sol: uni([-.55, .72, .5]), solC: [2.5, 2.15, 1.62], ambC: [.3, .42, .68], ambS: [.2, .17, .13], cenit: [.1, .27, .66], horiz: [.5, .68, .86], noche: 0 },
  atardecer: { sol: uni([-.78, .34, .42]), solC: [3.5, 1.75, .78], ambC: [.44, .42, .66], ambS: [.3, .2, .2], cenit: [.15, .2, .46], horiz: [1.0, .6, .38], noche: .45 },
  noche: { sol: uni([-.45, .72, .4]), solC: [.2, .28, .47], ambC: [.065, .095, .19], ambS: [.035, .04, .07], cenit: [.008, .014, .045], horiz: [.045, .075, .16], noche: 1 }
};

class Pintor {
  constructor(lienzo) {
    const gl = this.gl = lienzo.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('sin-webgl2');
    this.lienzo = lienzo; this.chico = Math.min(screen.width, screen.height) < 600;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('OES_texture_float_linear');
    this.pr = { cuerpo: this.prog(VS, FS), agua: this.prog(VS, FAGUA), sombra: this.prog(VS, FVACIO), cielo: this.prog(VTOT, FCIELO), ao: this.prog(VTOT, FAO), brillo: this.prog(VTOT, FBRI), fin: this.prog(VTOT, FFIN) };
    this.vacio = gl.createVertexArray(); this.escala = 1; this.piezas = [];
    const t = this.tamSombra = Math.min(this.chico ? 2048 : 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    this.txSombra = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.txSombra); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, t, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.fbSombra = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbSombra); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.txSombra, 0); gl.drawBuffers([gl.NONE]);
    this.luz = HORAS.dia; this.sombraVieja = true;
  }
  prog(v, f) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  sube(m) {
    const gl = this.gl, va = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, m.u8.subarray(0, m.n * PASO), gl.STATIC_DRAW);
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, PASO, 0); gl.vertexAttribPointer(1, 4, gl.BYTE, true, PASO, 12); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, PASO, 16); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, PASO, 20);
    gl.bindVertexArray(null); return { va, b, n: m.n };
  }
  textura(cv, ant) {
    const gl = this.gl, t = ant || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
  }
  escena(g) {
    const gl = this.gl; for (const p of this.piezas.concat(this.agua ? [this.agua] : [])) { gl.deleteVertexArray(p.va); gl.deleteBuffer(p.b); }
    this.piezas = [Object.assign(this.sube(g.malla), { mat: null })];
    for (const p of g.piezas) this.piezas.push(Object.assign(this.sube(p.malla), { mat: p.mat, claro: p.claro }));
    this.agua = g.agua ? this.sube(g.agua) : null; this.txSuelo = this.textura(g.suelo, this.txSuelo); this.txLuz = this.textura(g.luces, this.txLuz);
    this.g = g; this.sombraVieja = true;
  }
  tamano() {
    const gl = this.gl, L = this.lienzo, d = Math.min(devicePixelRatio || 1, this.chico ? 1.75 : 2) * this.escala;
    const w = Math.max(2, Math.round(L.clientWidth * d)), h = Math.max(2, Math.round(L.clientHeight * d)); if (this.w === w && this.h === h) return;
    this.w = L.width = w; this.h = L.height = h; this.destinos(w, h);
  }
  destinos(w, h) {
    const gl = this.gl; if (this.ds) for (const o of this.ds) o[1].call(gl, o[0]); this.ds = [];
    const F = this.hdr ? gl.RGBA16F : gl.RGBA8, ms = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    const tx = (f, w, h, lin) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); const k = lin ? gl.LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); this.ds.push([t, gl.deleteTexture]); return t; };
    const fb = (c, d) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (c) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); this.ds.push([f, gl.deleteFramebuffer]); return f; };
    this.fbMS = fb(); for (const [a, f] of [[gl.COLOR_ATTACHMENT0, F], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); this.ds.push([r, gl.deleteRenderbuffer]); }
    this.tC = tx(F, w, h, true); this.tP = tx(gl.DEPTH_COMPONENT24, w, h, false); this.fC = fb(this.tC, this.tP);
    this.aw = w + 1 >> 1; this.ah = h + 1 >> 1; this.tA = tx(gl.RGBA8, this.aw, this.ah, true); this.fA = fb(this.tA);
    this.br = [4, 12].map(k => { const a = Math.max(1, Math.round(w / k)), b = Math.max(1, Math.round(h / k)), t = [tx(F, a, b, true), tx(F, a, b, true)]; return { w: a, h: b, t, f: t.map(q => fb(q)) }; });
  }
  usa(pr, extra = {}) {
    const gl = this.gl, u = pr.u, l = this.luz; gl.useProgram(pr.p);
    const v3 = { uSol: l.sol, uSolC: l.solC, uAmbC: l.ambC, uAmbS: l.ambS, uCenit: l.cenit, uHoriz: l.horiz, uOjo: this.ojo, uRoca: this.g.roca, uHondo: this.g.hondo, uClaro: this.g.claro };
    for (const k in v3) if (u[k]) gl.uniform3fv(u[k], v3[k]);
    const f1 = { uT: this.t, uTv: this.t, uNoche: l.noche, uNiebla: this.g.niebla, uNubes: this.g.nubes ? 1 : 0, uG: this.g.G, uSombT: 1 / this.tamSombra };
    for (const k in f1) if (u[k]) gl.uniform1f(u[k], f1[k]);
    for (const k in extra) if (u[k]) gl.uniformMatrix4fv(u[k], false, extra[k]);
    if (u.uSombM) gl.uniformMatrix4fv(u.uSombM, false, this.mSombra);
    [['uSomb', this.txSombra], ['uSuelo', this.txSuelo], ['uLuz', this.txLuz]].forEach(([n, t], i) => { if (u[n]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[n], i); } });
  }
  cuerpos(pr, claro = false) { const gl = this.gl; for (const p of this.piezas) { if (!!p.claro !== claro) continue; gl.uniformMatrix4fv(pr.u.uM, false, p.mat ? p.mat(this.t) : M4.id); gl.bindVertexArray(p.va); gl.drawArrays(gl.TRIANGLES, 0, p.n); } }
  haceSombra() {
    const gl = this.gl, s = this.luz.sol, r = this.g.radio * 1.5 + 20, c = this.g.centro;
    this.mSombra = M4.mul(M4.orto(r, r, 1, r * 6), M4.mira([c[0] + s[0] * r * 3, c[1] + s[1] * r * 3, c[2] + s[2] * r * 3], c));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbSombra); gl.viewport(0, 0, this.tamSombra, this.tamSombra); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); this.usa(this.pr.sombra, { uVP: this.mSombra }); this.cuerpos(this.pr.sombra); gl.disable(gl.POLYGON_OFFSET_FILL); this.sombraVieja = false;
  }
  tapa(pr, fb, w, h, tx, pon) {
    const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.useProgram(pr.p); let i = 0;
    for (const k in tx) if (pr.u[k]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tx[k]); gl.uniform1i(pr.u[k], i++); }
    if (pon) pon(pr.u); gl.bindVertexArray(this.vacio); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  dibuja(cam, t) {
    if (!this.g) return; const gl = this.gl; this.t = t; this.ojo = cam.ojo; this.tamano(); const w = this.w, h = this.h;
    if (this.sombraVieja) this.haceSombra();
    const n = Math.max(1, cam.dist * .03), f = 2600, P = M4.persp(cam.fov, w / h, n, f), VP = this.VP = M4.mul(P, M4.mira(cam.ojo, cam.mira));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbMS); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.usa(this.pr.cuerpo, { uVP: VP }); this.cuerpos(this.pr.cuerpo);
    this.usa(this.pr.cielo, { uInv: inversa(VP) }); gl.bindVertexArray(this.vacio); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (this.agua) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); this.usa(this.pr.agua, { uVP: VP, uM: M4.id }); gl.bindVertexArray(this.agua.va); gl.drawArrays(gl.TRIANGLES, 0, this.agua.n); gl.disable(gl.BLEND); }
    if (this.piezas.some(p => p.claro)) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); this.usa(this.pr.cuerpo, { uVP: VP }); this.cuerpos(this.pr.cuerpo, true); gl.depthMask(true); gl.disable(gl.BLEND); }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbMS); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fC);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);
    this.tapa(this.pr.ao, this.fA, this.aw, this.ah, { uProf: this.tP }, u => { gl.uniform4f(u.uPr, P[0], P[5], (f + n) / (n - f), 2 * f * n / (n - f)); gl.uniform2f(u.uPx, 1 / w, 1 / h); gl.uniform1f(u.uRad, 3.4); });
    let ent = this.tC, ew = w, eh = h;
    for (const [i, b] of this.br.entries()) {
      this.tapa(this.pr.brillo, b.f[0], b.w, b.h, { uTx: ent }, u => { gl.uniform1i(u.uMo, i ? 1 : 0); gl.uniform1f(u.uNoche, this.luz.noche); gl.uniform2f(u.uPx, 1 / ew, i ? 0 : 1 / eh); });
      for (let k = 0; k < 2; k++) { this.tapa(this.pr.brillo, b.f[1], b.w, b.h, { uTx: b.t[0] }, u => { gl.uniform1i(u.uMo, 1); gl.uniform2f(u.uPx, 1 / b.w, 0); }); this.tapa(this.pr.brillo, b.f[0], b.w, b.h, { uTx: b.t[1] }, u => { gl.uniform1i(u.uMo, 1); gl.uniform2f(u.uPx, 0, 1 / b.h); }); }
      ent = b.t[0]; ew = b.w; eh = b.h;
    }
    this.tapa(this.pr.fin, null, w, h, { uTx: this.tC, uAO: this.tA, uB1: this.br[0].t[0], uB2: this.br[1].t[0] }, u => { gl.uniform2f(u.uPx, 1 / this.aw, 1 / this.ah); gl.uniform1f(u.uNoche, this.luz.noche); });
  }
}
function inversa(m) {
  const a = Array.from(m), o = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (let c = 0; c < 4; c++) {
    let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(a[c * 4 + r]) > Math.abs(a[c * 4 + p])) p = r;
    if (p !== c) for (let k = 0; k < 4; k++) { [a[k * 4 + c], a[k * 4 + p]] = [a[k * 4 + p], a[k * 4 + c]]; [o[k * 4 + c], o[k * 4 + p]] = [o[k * 4 + p], o[k * 4 + c]]; }
    const d = a[c * 4 + c]; for (let k = 0; k < 4; k++) { a[k * 4 + c] /= d; o[k * 4 + c] /= d; }
    for (let r = 0; r < 4; r++) if (r !== c) { const f = a[c * 4 + r]; for (let k = 0; k < 4; k++) { a[k * 4 + r] -= f * a[k * 4 + c]; o[k * 4 + r] -= f * o[k * 4 + c]; } }
  }
  return new Float32Array(o);
}
window.Ciudad = { azar, hash2, ruido, fbm, Malla, M4, Pintor, HORAS };
})();
