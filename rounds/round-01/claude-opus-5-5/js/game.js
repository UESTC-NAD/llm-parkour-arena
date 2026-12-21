// PRISM RUNNER — an endless runner through four art-style worlds joined by live portals.
// Everything (geometry, textures, shaders, music) is generated in code.
'use strict';
(() => {
const $ = id => document.getElementById(id);
THREE.ColorManagement.legacyMode = false;
const C = h => new THREE.Color(h);
const HDR = (r, g, b) => new THREE.Color().setRGB(r, g, b);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const T = 6, ZONE = 444, LANES = [-3.2, 0, 3.2], NW = 4, PR = 9.2, PCY = 3.2, CAMB = 8.5;
const uTime = { value: 0 };

// ============================================================ renderer
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.setClearColor(0x000000, 1);
renderer.setPixelRatio(1);
const isGL2 = renderer.capabilities.isWebGL2;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.3, 1600);
scene.add(camera);

// ============================================================ worlds
const WD = [
  { name: 'NEON METROPOLIS', tag: 'synthwave · bloom · chromatic glow', fog: C(0x2c0638), fogN: 50, fogF: 320, rim: HDR(3.2, 0.35, 2.4), shard: [HDR(3, .3, 2.4), HDR(.3, 2.4, 3.2), HDR(3, 1.8, .3)] },
  { name: 'CLOUDTOP MEADOWS', tag: 'cel shading · inked outlines', fog: C(0x9fd6ff), fogN: 90, fogF: 360, rim: HDR(2.6, 2.3, 0.7), shard: [HDR(.6, 2, .5), HDR(2.4, 2.4, 2.4), HDR(2.6, 2, .4)] },
  { name: 'SUMI-E MOUNTAINS', tag: 'ink wash · rice paper · vermilion', fog: C(0xe8e3d4), fogN: 25, fogF: 240, rim: HDR(2.8, 0.25, 0.15), shard: [HDR(.04, .04, .04), HDR(2.4, .2, .1), HDR(1.6, 1.5, 1.3)] },
  { name: '8-BIT DUSK DESERT', tag: 'pixel art · ordered dither · 16 colours', fog: C(0xe07a5f), fogN: 70, fogF: 320, rim: HDR(2.8, 1.3, 0.25), shard: [HDR(2.6, 1.6, .5), HDR(1.8, .5, 1.1), HDR(.6, .3, 1.2)] },
];
const FOGS = WD.map(w => new THREE.Fog(w.fog, w.fogN, w.fogF));

// ============================================================ shader snippets
const NOISE = `
float h12(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
`;
const SKY_VS = `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`;
const SKYF = [
// 0 NEON: synthwave sunset, striped sun, wire mountains, stars
`void main(){ vec3 d=normalize(vD); float y=d.y; float az=atan(d.x,-d.z);
 vec3 col=mix(fogC, vec3(1.1,0.1,0.55), smoothstep(-0.01,0.05,y));
 col=mix(col, vec3(0.2,0.02,0.34), smoothstep(0.04,0.25,y));
 col=mix(col, vec3(0.01,0.0,0.035), smoothstep(0.22,0.75,y));
 vec2 sp=vec2(az, y-0.15); float r=length(sp);
 float disc=smoothstep(0.205,0.2,r);
 float b=fract(sp.y*34.-uT*0.35); float w=clamp((0.03-sp.y)*3.2,0.,0.85);
 float cut= sp.y<0.03 ? step(w,b) : 1.;
 vec3 sc=mix(vec3(1.2,0.06,0.5), vec3(1.25,0.8,0.15), smoothstep(-0.2,0.2,sp.y));
 col=mix(col, sc, disc*cut);
 col+=vec3(1.4,0.15,0.9)*exp(-r*6.)*0.3;
 vec2 sg=vec2(az*90., y*90.); float s=h12(floor(sg));
 col+=vec3(2.)*step(0.982,s)*smoothstep(0.35,0.0,length(fract(sg)-0.5))*smoothstep(0.12,0.4,y)*(0.5+0.5*sin(uT*3.+s*60.));
 float m=(0.012+0.11*fbm(vec2(az*3.5,3.)))*smoothstep(0.12,0.55,abs(az));
 if(y<m){ float gl=smoothstep(0.92,1.,fract(az*60.))+smoothstep(0.9,1.,fract((m-y)*120.));
   col=vec3(0.03,0.0,0.07)+vec3(1.6,0.2,1.5)*gl*0.35*smoothstep(0.,m,y); }
 col+=vec3(2.6,0.4,2.)*smoothstep(0.004,0.,abs(y-m))*step(0.002,m);
 if(y<0.) col=mix(col, fogC, smoothstep(0.,-0.04,y));
 gl_FragColor=vec4(col,1.); }`,
// 1 TOON: bright sky, painted clouds, sun
`void main(){ vec3 d=normalize(vD); float y=d.y; float az=atan(d.x,-d.z);
 vec3 col=mix(fogC, vec3(0.1,0.36,1.0), smoothstep(0.0,0.22,y));
 col=mix(col, vec3(0.02,0.13,0.6), smoothstep(0.25,0.9,y));
 vec3 sd=normalize(vec3(-0.45,0.3,-1.)); float s=dot(d,sd);
 col+=vec3(3.,2.7,1.8)*smoothstep(0.9972,0.9976,s)+vec3(1.,0.85,0.5)*pow(max(s,0.),50.)*0.5;
 vec2 cp=vec2(az*2.6+uT*0.004, y*8.);
 float c=fbm(cp)*smoothstep(0.02,0.14,y)*smoothstep(0.6,0.22,y)*1.6;
 float cl=smoothstep(0.62,0.64,c); float sh=smoothstep(0.72,0.74,fbm(cp+vec2(0.06,-0.09))*smoothstep(0.02,0.14,y)*1.6);
 col=mix(col, mix(vec3(0.5,0.62,1.0), vec3(1.0,1.0,1.05), sh), cl);
 if(y<0.) col=mix(col, vec3(0.7,0.85,1.0), smoothstep(0.,-0.06,y));
 gl_FragColor=vec4(col,1.); }`,
// 2 INK: rice paper, vermilion sun, layered brushed ridges
`void main(){ vec3 d=normalize(vD); float y=d.y; float az=atan(d.x,-d.z);
 vec3 col=fogC*(1.0+0.05*y);
 vec3 sd=normalize(vec3(0.36,0.2,-1.)); float s=dot(d,sd);
 col=mix(col, vec3(0.85,0.05,0.03), smoothstep(0.9955,0.996,s));
 for(int i=0;i<3;i++){ float fi=float(i);
   float hgt=(0.05+0.24*fbm(vec2(az*(1.5+fi*1.2)+fi*11.,fi*3.)))*(1.-fi*0.25)-0.03;
   float k=smoothstep(hgt-0.14,hgt,y);
   vec3 shade=mix(fogC, vec3(0.1,0.1,0.12), (0.22+0.24*fi)*mix(0.1,1.,k));
   col=mix(col, shade, step(y,hgt)); }
 if(y<0.) col=fogC;
 gl_FragColor=vec4(col,1.); }`,
// 3 PIXEL: dusk gradient, setting sun, cratered moon, stars, cloud bands
`void main(){ vec3 d=normalize(vD); float y=d.y; float az=atan(d.x,-d.z);
 vec3 col=mix(fogC, vec3(0.55,0.12,0.32), smoothstep(0.0,0.2,y));
 col=mix(col, vec3(0.06,0.025,0.16), smoothstep(0.18,0.65,y));
 vec2 sp=vec2(az-0.45, y+0.02); float r=length(sp);
 col=mix(col, mix(vec3(3.,0.7,0.25),vec3(3.2,2.,0.4), smoothstep(-0.05,0.15,sp.y)), smoothstep(0.17,0.165,r));
 col+=vec3(1.2,0.4,0.15)*exp(-r*5.)*0.5;
 vec3 md=normalize(vec3(-0.55,0.42,-1.)); float s=dot(d,md);
 float moon=smoothstep(0.9975,0.998,s); float cr=fbm(d.xy*70.);
 col=mix(col, vec3(1.5,1.4,1.15)*(0.7+0.4*cr), moon);
 float band=fbm(vec2(az*2.,y*26.)); col=mix(col, vec3(0.95,0.32,0.42), smoothstep(0.5,0.6,band)*smoothstep(0.03,0.08,y)*smoothstep(0.32,0.12,y)*0.85);
 vec2 sg=vec2(az*70.,y*70.); float st=h12(floor(sg)); col+=vec3(1.6)*step(0.985,st)*smoothstep(0.22,0.5,y);
 if(y<0.) col=mix(col, fogC, smoothstep(0.,-0.04,y));
 gl_FragColor=vec4(col,1.); }`,
];
function skyMat(w) {
  return new THREE.ShaderMaterial({ uniforms: { fogC: { value: WD[w].fog }, uT: uTime }, vertexShader: SKY_VS,
    fragmentShader: 'uniform vec3 fogC; uniform float uT; varying vec3 vD;\n' + NOISE + SKYF[w], side: THREE.BackSide, depthWrite: false });
}
const FLOOR_VS = `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
function floorMat(w, body) {
  return new THREE.ShaderMaterial({ uniforms: { fogC: { value: WD[w].fog }, uT: uTime }, vertexShader: FLOOR_VS,
    fragmentShader: 'uniform vec3 fogC; uniform float uT; varying vec3 vW;\n' + NOISE + body, extensions: { derivatives: true } });
}

// Neon surfaces: procedural glowing edges / windows / track lines (no textures)
const NEON_VS = `varying vec2 vUv; varying vec3 vW; varying vec3 vN;
void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
const NEON_FS = `uniform vec3 base, edge, fogC; uniform float fogN, fogF, uT, eW; uniform int mode;
varying vec2 vUv; varying vec3 vW; varying vec3 vN;
float hh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
 vec3 n=normalize(vN);
 float lit=0.45+0.55*max(dot(n,normalize(vec3(-0.3,0.7,0.5))),0.);
 vec3 col=base*lit;
 float e=min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y));
 if(mode==0){
   col+=edge*(smoothstep(eW,eW*0.35,e)+0.04*smoothstep(0.4,0.0,e));
 } else if(mode==1){
   vec2 f=vec2(abs(n.x)>0.5? vW.z : vW.x, vW.y);
   vec2 cs=vec2(1.7,2.3); vec2 cell=floor(f/cs); vec2 fr=fract(f/cs);
   float win=step(0.2,fr.x)*step(fr.x,0.8)*step(0.25,fr.y)*step(fr.y,0.75)*(1.-step(0.5,abs(n.y)));
   float r=hh(cell+floor(vW.x*0.02)*13.7);
   float on=step(0.64,r)*win;
   vec3 wc=mix(vec3(2.4,0.5,1.7), vec3(0.35,1.7,2.6), step(0.5,hh(cell*1.7+3.1)));
   wc=mix(wc, vec3(2.6,2.0,0.8), step(0.88,hh(cell*2.3+1.3)));
   col=base*lit*0.7+wc*on*(0.75+0.25*sin(uT*2.+r*40.));
   col+=edge*smoothstep(eW,eW*0.35,e)*0.9;
 } else {
   if(n.y>0.5){
     float ax=abs(vW.x);
     float side=smoothstep(0.14,0.0,abs(ax-5.0));
     float lane=smoothstep(0.07,0.0,abs(ax-1.6))*step(0.45,fract(vW.z*0.25));
     vec2 g=abs(fract(vW.xz*0.5)-0.5); float grid=smoothstep(0.03,0.0,min(g.x,g.y));
     float pulse=pow(0.5+0.5*sin(vW.z*0.12+uT*9.),6.);
     col=base+edge*side*(1.2+2.0*pulse)+vec3(1.7,0.2,1.3)*lane+edge*grid*0.07+edge*pulse*0.05;
   } else col=base*0.6+edge*smoothstep(0.1,0.0,abs(vUv.y-0.8))*1.2;
 }
 float d=length(vW-cameraPosition);
 col=mix(col, fogC, smoothstep(fogN,fogF,d));
 gl_FragColor=vec4(col,1.);
}`;
function neonMat(base, edge, mode = 0, ew = 0.045) {
  return new THREE.ShaderMaterial({ uniforms: { base: { value: C(base) }, edge: { value: edge }, mode: { value: mode }, eW: { value: ew },
    fogC: { value: WD[0].fog }, fogN: { value: WD[0].fogN }, fogF: { value: WD[0].fogF }, uT: uTime }, vertexShader: NEON_VS, fragmentShader: NEON_FS });
}

// ============================================================ materials
const gradMap = (() => { const d = new Uint8Array([80, 80, 80, 255, 160, 160, 160, 255, 235, 235, 235, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; })();
const toon = (c, e = 0, side) => new THREE.MeshToonMaterial({ color: c, gradientMap: gradMap, emissive: e, side: side || THREE.FrontSide });
const lam = (c, flat, e = 0) => new THREE.MeshLambertMaterial({ color: c, flatShading: !!flat, emissive: e });
const basic = c => new THREE.MeshBasicMaterial({ color: c });

const M0 = {
  track: neonMat(0x07040f, HDR(0.25, 2.2, 3.2), 2),
  pillar: neonMat(0x07040e, HDR(1.6, 0.2, 1.4), 0, 0.03),
  bld: [neonMat(0x0b0a1a, HDR(0.3, 1.2, 2.4), 1, 0.012), neonMat(0x120818, HDR(2.2, 0.3, 1.6), 1, 0.012), neonMat(0x080b14, HDR(0.4, 2, 1.6), 1, 0.012)],
  arch: [basic(HDR(3.2, 0.3, 2.3)), basic(HDR(0.3, 2.4, 3.4))],
  board: [neonMat(0x3a0630, HDR(3, 0.4, 2.4), 0, 0.06), neonMat(0x062a3a, HDR(0.3, 2.6, 3), 0, 0.06)],
  low: neonMat(0x1a0a05, HDR(3.4, 1.3, 0.2), 0, 0.07),
  high: neonMat(0x1a0420, HDR(3.2, 0.3, 2.5), 0, 0.05),
  laser: basic(HDR(4, 0.4, 0.4)),
  post: basic(HDR(0.3, 2.4, 3.0)),
  wall: neonMat(0x060a18, HDR(0.3, 2.2, 3.4), 0, 0.04),
  coin: basic(HDR(3.4, 2.5, 0.5)),
};
const M1 = {
  grass: toon(0x72d64f), dirt: toon(0xa0703f), trunk: toon(0x8a5a32), leaf: [toon(0x4fbf4a), toon(0x84dd5a), toon(0x3aa55a)],
  cloud: toon(0xffffff, 0x1c2438), stone: toon(0x7d889e), moss: toon(0x5cc25a), hay: toon(0xf2c94c), wood: toon(0xb07a45),
  red: toon(0xe5484d), white: toon(0xe8e2d6), roof: toon(0xd9534f), flower: [toon(0xff8fc8), toon(0xfff07a), toon(0xffffff)],
  balloon: [toon(0xff6b6b), toon(0xffd93d), toon(0x6bcbff)], coin: toon(0xffd34d, 0x6a4a00),
};
const M2 = {
  stone: lam(0x606060), curb: lam(0x383838), bamboo: lam(0x6f7d62), leaf: lam(0x3c4a3a, true), pine: lam(0x2c352d, true), trunk: lam(0x3b3330),
  peak: lam(0x707074, true), red: basic(0xc8281e), black: basic(0x161616), log: lam(0x4a4038), boulder: lam(0x5e5e62, true), coin: basic(HDR(1.4, 0.06, 0.03)),
};
const M3 = {
  sand: [lam(0xe2a35f), lam(0xc98a52)], side: lam(0xa9653c), tar: lam(0x2e1a47, false, 0x2a0a30), cactus: lam(0x4f8a3a, true), mesa: [lam(0xb5523b, true), lam(0xd9774a, true), lam(0x8f3f35, true)],
  pyramid: lam(0xe8b36b, true), crate: lam(0x9c6236), crateDark: lam(0x5e3a20), stone: lam(0xd6b07a), stoneDark: lam(0x8a6a4a),
  totem: [lam(0x2a9d8f), lam(0xe76f51), lam(0xf4a261)], coin: lam(0xffd34d, false, 0x8a5a00), rock: lam(0x7a4a3a, true),
};

// lights per world (layer-isolated so each world keeps its own mood)
function lights(w, sky, gnd, hi, dc, di, pos) {
  const h = new THREE.HemisphereLight(sky, gnd, hi), d = new THREE.DirectionalLight(dc, di); d.position.set(...pos);
  [h, d].forEach(l => { l.layers.set(1 + w); scene.add(l); });
}
lights(0, 0x7a4cff, 0x200030, 0.9, 0xff5ccf, 0.9, [-1, 1, 0.4]);
lights(1, 0xffffff, 0x7f9fd0, 0.42, 0xfff4e0, 0.85, [-0.6, 1, 0.5]);
lights(2, 0xffffff, 0x8a8a8a, 0.8, 0xffffff, 0.55, [0.5, 1, 0.3]);
lights(3, 0xffc89a, 0x5b2a6b, 0.75, 0xffa060, 1.1, [1, 0.45, -0.4]);

// ============================================================ geometry
const G = {
  box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12), cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cone6: new THREE.ConeGeometry(0.5, 1, 6), cone7: new THREE.ConeGeometry(0.5, 1, 7), cone4: new THREE.ConeGeometry(0.5, 1, 4),
  ico: new THREE.IcosahedronGeometry(1, 1), ico0: new THREE.IcosahedronGeometry(1, 0), sph: new THREE.SphereGeometry(1, 14, 10),
  oct: new THREE.OctahedronGeometry(0.42, 0), coin: new THREE.CylinderGeometry(0.42, 0.42, 0.1, 18), arch: new THREE.TorusGeometry(8.6, 0.24, 8, 72, Math.PI),
  tetra: new THREE.TetrahedronGeometry(0.5),
};
function mesh(geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; }
function grp(...ch) { const g = new THREE.Group(); ch.forEach(c => g.add(c)); return g; }
function rot(m, x, y, z) { m.rotation.set(x, y, z); return m; }
function setLayer(o, l) { o.traverse(c => c.layers.set(l)); return o; }

// ============================================================ environments (follow the camera)
const ENV = [];
const ambient = [];
function ambientPoints(w, n, col, size, vel, box, additive) {
  const pos = new Float32Array(n * 3), r = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = rnd(-box[0], box[0]) / 2; pos[i * 3 + 1] = rnd(-box[1], box[1]) / 2; pos[i * 3 + 2] = rnd(-box[2], box[2]) / 2; r[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(r, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: uTime, col: { value: col }, size: { value: size }, vel: { value: new THREE.Vector3(...vel) }, box: { value: new THREE.Vector3(...box) }, uScale: { value: 800 } },
    vertexShader: `uniform float uT,size,uScale; uniform vec3 vel,box; attribute float rnd; varying float vA;
      void main(){ vec3 p=position+vel*uT*(0.6+0.8*rnd); p.x+=sin(uT*0.9+rnd*30.)*1.2; p.y+=cos(uT*0.7+rnd*17.)*0.6;
        vec3 c=cameraPosition+vec3(0.,0.,-box.z*0.38);
        p=mod(p-c+box*0.5,box)-box*0.5+c;
        vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=size*uScale/max(-mv.z,0.5)*(0.6+0.8*rnd); vA=rnd; }`,
    fragmentShader: `uniform vec3 col; varying float vA; void main(){ vec2 q=gl_PointCoord-0.5; float d=length(q); if(d>0.5) discard; gl_FragColor=vec4(col*(0.7+0.6*vA), smoothstep(0.5,0.15,d)); }`,
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; ambient.push(m); return p;
}
let traffic = null; const trafficData = [];
function buildEnvs() {
  for (let w = 0; w < NW; w++) {
    const g = new THREE.Group();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), skyMat(w)); sky.frustumCulled = false; sky.renderOrder = -10; g.add(sky);
    if (w === 0) {
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), floorMat(0, `void main(){ vec2 g=vW.xz/7.; vec2 fw=fwidth(g); vec2 a=abs(fract(g-0.5)-0.5)/fw; float l=1.-min(min(a.x,a.y),1.);
        float d=length(vW.xz-cameraPosition.xz); vec3 col=vec3(0.015,0.0,0.035)+vec3(2.4,0.25,2.0)*l*(1.-smoothstep(120.,480.,d)*0.8);
        float pz=pow(0.5+0.5*sin(vW.z*0.05+uT*3.),8.); col+=vec3(0.3,1.6,2.2)*l*pz*0.6;
        col=mix(col, fogC, smoothstep(70.,520.,d)); gl_FragColor=vec4(col,1.); }`));
      fl.rotation.x = -Math.PI / 2; fl.position.y = -14; fl.frustumCulled = false; g.add(fl);
      traffic = new THREE.InstancedMesh(G.box, new THREE.MeshBasicMaterial({ color: 0xffffff }), 140); traffic.frustumCulled = false;
      const cols = [HDR(3, .3, 2.2), HDR(.3, 2.4, 3.2), HDR(3.2, 2.2, .5), HDR(3.5, .5, .4)];
      for (let i = 0; i < 140; i++) {
        const s = i % 2 ? 1 : -1, laneY = pick([7, 11, 16, 22, 30]);
        trafficData.push({ x: s * pick([13, 19, 26, 34]) + rnd(-1, 1), y: laneY + rnd(-0.5, 0.5), z0: rnd(-360, 60), v: (s > 0 ? -1 : 1) * rnd(25, 70) });
        traffic.setColorAt(i, pick(cols));
      }
      g.add(traffic);
      g.add(ambientPoints(0, 500, HDR(2.2, 0.5, 2.6), 0.12, [0, 1.2, 0], [90, 40, 260], true));
    } else if (w === 1) {
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), floorMat(1, `void main(){ vec2 p=vW.xz*0.012+vec2(0.,uT*0.03); float n=fbm(p)+0.5*fbm(p*3.1-uT*0.04);
        vec3 c=vec3(0.3,0.5,0.95); c=mix(c, vec3(0.6,0.75,1.0), step(0.62,n)); c=mix(c, vec3(0.9,0.95,1.0), step(0.82,n));
        float d=length(vW.xz-cameraPosition.xz); c=mix(c,fogC,smoothstep(80.,460.,d)); gl_FragColor=vec4(c,1.); }`));
      fl.rotation.x = -Math.PI / 2; fl.position.y = -40; fl.frustumCulled = false; g.add(fl);
      g.add(ambientPoints(1, 350, HDR(1.3, 1.3, 1.1), 0.1, [0.6, -0.2, 0], [80, 30, 240], false));
    } else if (w === 2) {
      g.add(ambientPoints(2, 420, HDR(0.8, 0.05, 0.03), 0.2, [1.2, -1.8, 0], [70, 30, 220], false));
    } else {
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), floorMat(3, `void main(){ vec2 p=vW.xz*0.05; float n=fbm(p*vec2(1.,0.35));
        float r=sin(vW.x*0.5+n*9.)*0.5+0.5;
        vec3 c=mix(vec3(0.7,0.32,0.15), vec3(0.95,0.58,0.28), smoothstep(0.3,0.7,n)); c*=0.82+0.18*r;
        float d=length(vW.xz-cameraPosition.xz); c=mix(c,fogC,smoothstep(40.,330.,d)); gl_FragColor=vec4(c,1.); }`));
      fl.rotation.x = -Math.PI / 2; fl.position.y = -1.0; fl.frustumCulled = false; g.add(fl);
      g.add(ambientPoints(3, 350, HDR(1.1, 0.7, 0.4), 0.1, [4, 0.2, 0], [90, 20, 240], false));
    }
    setLayer(g, 1 + w); scene.add(g); ENV[w] = g;
  }
}
buildEnvs();
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
function updateTraffic(t) {
  for (let i = 0; i < trafficData.length; i++) {
    const o = trafficData[i]; let z = ((o.z0 + o.v * t) % 420 + 420) % 420 - 360;
    _p.set(o.x, o.y, z); _s.set(0.5, 0.3, 2.6); _m4.compose(_p, _q.identity(), _s); traffic.setMatrixAt(i, _m4);
  }
  traffic.instanceMatrix.needsUpdate = true;
}

// ============================================================ the runner
const RM = [
  { suit: new THREE.MeshStandardMaterial({ color: 0x1b1d33, metalness: 0.6, roughness: 0.3 }), accent: basic(HDR(0.3, 2.6, 3.4)), skin: new THREE.MeshStandardMaterial({ color: 0x2a2d4a, metalness: 0.7, roughness: 0.25 }), visor: basic(HDR(3.4, 0.4, 2.5)), shoe: basic(HDR(0.3, 2.6, 3.4)), scarf: new THREE.MeshBasicMaterial({ color: HDR(3.2, 0.35, 2.4), side: THREE.DoubleSide }) },
  { suit: toon(0xff8a3d), accent: toon(0x2f6fd6), skin: toon(0xffd2a8), visor: toon(0x24306b), shoe: toon(0xffffff), scarf: toon(0xe5484d, 0, THREE.DoubleSide) },
  { suit: lam(0x1c1c1c), accent: lam(0x303030), skin: lam(0xdcd6c8), visor: basic(0x101010), shoe: lam(0x111111), scarf: new THREE.MeshBasicMaterial({ color: 0xc8281e, side: THREE.DoubleSide }) },
  { suit: lam(0x3b5d8a), accent: lam(0xf7b55a), skin: lam(0xf2c09a), visor: lam(0x2e1a47), shoe: lam(0x7a3b7a), scarf: new THREE.MeshLambertMaterial({ color: 0xe0615a, side: THREE.DoubleSide }) },
];
class Runner {
  constructor() {
    this.root = new THREE.Group(); this.parts = [];
    const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
    const capT = cap(0.23, 0.34), capUA = cap(0.075, 0.2), capLA = cap(0.065, 0.2), capUL = cap(0.1, 0.28), capLL = cap(0.085, 0.3);
    const band = new THREE.TorusGeometry(0.225, 0.03, 6, 24), belt = new THREE.TorusGeometry(0.235, 0.04, 6, 24);
    const P = (par, geo, role, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => { const m = new THREE.Mesh(geo, RM[0][role]); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.x = rx; par.add(m); this.parts.push([m, role]); return m; };
    const Gp = (par, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; };
    this.pivot = Gp(this.root, 0, 1, 0);
    const hips = Gp(this.pivot, 0, 0, 0);
    P(hips, G.sph, 'suit', 0, 0.02, 0, 0.24, 0.17, 0.18);
    const torso = this.torso = Gp(hips, 0, 0.06, 0);
    P(torso, capT, 'suit', 0, 0.34, 0);
    P(torso, G.box, 'accent', 0, 0.44, -0.205, 0.26, 0.2, 0.05);
    P(torso, belt, 'accent', 0, 0.12, 0, 1, 1, 1, Math.PI / 2);
    const head = Gp(torso, 0, 0.82, 0);
    P(head, G.sph, 'skin', 0, 0, 0, 0.2, 0.23, 0.215);
    P(head, G.box, 'visor', 0, 0.03, -0.17, 0.3, 0.085, 0.1);
    P(head, band, 'accent', 0, 0.09, 0, 1, 1, 1, Math.PI / 2);
    this.neck = Gp(torso, 0, 0.7, 0.14);
    this.arms = []; this.elbows = []; this.legs = []; this.knees = [];
    for (const s of [-1, 1]) {
      const sh = Gp(torso, s * 0.31, 0.62, 0); P(sh, capUA, 'suit', 0, -0.16, 0);
      const el = Gp(sh, 0, -0.33, 0); P(el, capLA, 'suit', 0, -0.14, 0); P(el, G.sph, 'skin', 0, -0.3, 0, 0.075, 0.075, 0.075);
      P(el, G.box, 'accent', 0, -0.1, 0, 0.15, 0.05, 0.15);
      const hp = Gp(hips, s * 0.12, -0.02, 0); P(hp, capUL, 'suit', 0, -0.22, 0);
      const kn = Gp(hp, 0, -0.46, 0); P(kn, capLL, 'suit', 0, -0.22, 0); P(kn, G.box, 'shoe', 0, -0.475, -0.05, 0.15, 0.09, 0.3);
      P(kn, G.box, 'accent', 0, -0.02, -0.08, 0.12, 0.08, 0.04);
      this.arms.push(sh); this.elbows.push(el); this.legs.push(hp); this.knees.push(kn);
    }
    // scarf ribbon (simulated chain)
    this.N = 16; this.rel = Array.from({ length: this.N }, (_, i) => new THREE.Vector3(0, 0, i * 0.13));
    const pos = new Float32Array(this.N * 2 * 3), idx = [];
    for (let i = 0; i < this.N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setIndex(idx);
    this.scarf = new THREE.Mesh(sg, RM[0].scarf); this.scarf.frustumCulled = false;
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    scene.add(this.root, this.scarf, this.shadow);
    this.pose = { lL: 0, lR: 0, kL: 0, kR: 0, aL: 0, aR: 0, eL: 0, eR: 0, lean: 0, py: 1, spread: 0.1 };
    this.lastAnchor = new THREE.Vector3(); this.first = true;
  }
  setWorld(w) { for (const [m, r] of this.parts) m.material = RM[w][r]; this.scarf.material = RM[w].scarf; }
  animate(run, dt) {
    const P = this.pose, k = 1 - Math.exp(-dt * 22);
    run.phase += dt * run.speed * 0.4;
    const ph = run.phase, s = Math.sin(ph), c = Math.cos(ph);
    let t = { lL: s * 0.95, lR: -s * 0.95, kL: -0.25 - 1.25 * Math.max(0, c), kR: -0.25 - 1.25 * Math.max(0, -c), aL: -s * 0.9, aR: s * 0.9, eL: 1.25, eR: 1.25, lean: -0.24, py: 1.0 + Math.abs(c) * 0.07, spread: 0.12 };
    if (run.dead) t = { lL: 0.6, lR: -0.3, kL: -0.4, kR: -0.8, aL: 2.6, aR: 2.2, eL: 0.3, eR: 0.5, lean: 0, py: 1, spread: 0.9 };
    else if (run.slide > 0) t = { lL: 1.5, lR: 1.25, kL: -0.15, kR: -0.7, aL: -0.7, aR: -1.0, eL: 0.3, eR: 0.4, lean: 1.0, py: 0.5, spread: 0.35 };
    else if (run.y > 0.05 || run.vy > 0) t = { lL: 1.15, lR: 0.35, kL: -1.75, kR: -1.0, aL: 2.5, aR: 2.1, eL: 0.4, eR: 0.6, lean: -0.1, py: 1.0, spread: 0.45 };
    for (const key in P) P[key] += (t[key] - P[key]) * k;
    this.legs[0].rotation.x = P.lL; this.legs[1].rotation.x = P.lR; this.knees[0].rotation.x = P.kL; this.knees[1].rotation.x = P.kR;
    this.arms[0].rotation.x = P.aL; this.arms[1].rotation.x = P.aR; this.elbows[0].rotation.x = P.eL; this.elbows[1].rotation.x = P.eR;
    this.arms[0].rotation.z = -P.spread; this.arms[1].rotation.z = P.spread;
    let flip = 0;
    if (run.flip && run.y > 0.01 && !run.dead) flip = -Math.PI * 2 * sstep(0.05, 0.92, run.airT / run.airDur);
    this.pivot.rotation.x = P.lean + flip + (run.dead ? run.deadSpin : 0);
    this.pivot.position.y = P.py;
    this.root.position.set(run.x, run.y, -run.d + run.dz);
    this.root.rotation.z = run.dead ? this.root.rotation.z : (run.x - LANES[run.lane]) * 0.11;
    this.shadow.visible = !run.overGap && run.y > -0.5;
    this.shadow.position.set(run.x, 0.03, -run.d + run.dz);
    const sc = 1 / (1 + Math.max(0, run.y) * 0.35); this.shadow.scale.set(sc, sc, sc); this.shadow.material.opacity = 0.35 * sc;
    // scarf
    this.root.updateMatrixWorld(true);
    const anchor = this.neck.getWorldPosition(_p);
    if (this.first) { this.lastAnchor.copy(anchor); this.first = false; }
    const dx = anchor.x - this.lastAnchor.x, dy = anchor.y - this.lastAnchor.y, dz = anchor.z - this.lastAnchor.z; this.lastAnchor.copy(anchor);
    const seg = 0.13, tt = uTime.value, rel = this.rel;
    rel[0].set(0, 0, 0);
    for (let i = 1; i < this.N; i++) {
      const r = rel[i]; r.x -= dx; r.y -= dy; r.z -= dz; r.y -= 0.6 * dt;
      r.y += Math.sin(tt * 15 - i * 0.7) * 0.018 * i / this.N; r.x += Math.cos(tt * 11 - i * 0.5) * 0.012 * i / this.N;
      const px = r.x - rel[i - 1].x, py = r.y - rel[i - 1].y, pz = r.z - rel[i - 1].z, L = Math.hypot(px, py, pz) || 1;
      r.set(rel[i - 1].x + px / L * seg, rel[i - 1].y + py / L * seg, rel[i - 1].z + pz / L * seg);
    }
    const pa = this.scarf.geometry.attributes.position.array;
    for (let i = 0; i < this.N; i++) {
      const r = rel[i], n = rel[Math.min(i + 1, this.N - 1)], q = rel[Math.max(i - 1, 0)];
      let tx = n.x - q.x, tz = n.z - q.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const wdt = 0.09 * (1 - i / this.N * 0.6), ox = -tz * wdt, oz = tx * wdt, twist = Math.sin(tt * 9 + i * 0.5) * 0.04;
      pa[i * 6] = anchor.x + r.x + ox; pa[i * 6 + 1] = anchor.y + r.y + twist; pa[i * 6 + 2] = anchor.z + r.z + oz;
      pa[i * 6 + 3] = anchor.x + r.x - ox; pa[i * 6 + 4] = anchor.y + r.y - twist; pa[i * 6 + 5] = anchor.z + r.z - oz;
    }
    this.scarf.geometry.attributes.position.needsUpdate = true; this.scarf.geometry.computeVertexNormals(); this.scarf.geometry.computeBoundingSphere();
  }
}
const runner = new Runner();

// ============================================================ portal
const portal = new THREE.Group();
const ringMat = new THREE.ShaderMaterial({
  uniforms: { cA: { value: new THREE.Color() }, cB: { value: new THREE.Color() }, uT: uTime },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 cA,cB; uniform float uT; varying vec2 vUv;
    void main(){ float a=vUv.x*6.2832; float f=0.5+0.5*sin(a*3.+uT*4.); vec3 c=mix(cA,cB,f);
      float p=0.7+0.9*pow(0.5+0.5*sin(a*18.-uT*12.),6.); gl_FragColor=vec4(c*p*1.3,1.); }`,
});
portal.add(new THREE.Mesh(new THREE.TorusGeometry(PR, 0.3, 16, 160), ringMat));
const ring2 = new THREE.Mesh(new THREE.TorusGeometry(PR + 0.9, 0.07, 6, 160), ringMat); portal.add(ring2);
const ring3 = new THREE.Mesh(new THREE.TorusGeometry(PR + 1.8, 0.04, 6, 160, Math.PI * 1.3), ringMat); portal.add(ring3);
const portalPts = (() => {
  const n = 900, a = new Float32Array(n * 3), b = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = Math.random() * Math.PI * 2; a[i * 3 + 1] = PR + (Math.random() - 0.5) * 4 * Math.random(); a[i * 3 + 2] = (Math.random() - 0.5) * 3; b[i * 3] = rnd(0.3, 1.6) * (Math.random() < 0.5 ? -1 : 1); b[i * 3 + 1] = Math.random(); b[i * 3 + 2] = rnd(0.5, 1.5); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aux', new THREE.BufferAttribute(b, 3));
  const m = new THREE.ShaderMaterial({ uniforms: { cA: ringMat.uniforms.cA, cB: ringMat.uniforms.cB, uT: uTime, uScale: { value: 800 } },
    vertexShader: `attribute vec3 aux; uniform float uT,uScale; varying vec3 vC; uniform vec3 cA,cB;
      void main(){ float an=position.x+uT*aux.x; float r=position.y+sin(uT*2.+position.x*7.)*0.3; vec3 p=vec3(cos(an)*r, sin(an)*r, position.z+sin(uT*1.3+an*3.)*0.4);
        vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=aux.z*0.09*uScale/max(-mv.z,0.5); vC=mix(cA,cB,aux.y); }`,
    fragmentShader: `varying vec3 vC; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor=vec4(vC*smoothstep(0.5,0.,d),1.); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
})();
portal.add(portalPts);
portal.traverse(o => o.frustumCulled = false);
scene.add(portal);

// shards: the old world shatters around you as you cross
const SH_N = 220;
const shards = new THREE.InstancedMesh(G.tetra, new THREE.MeshBasicMaterial({ color: 0xffffff }), SH_N); shards.frustumCulled = false;
shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const shardData = Array.from({ length: SH_N }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1 }));
for (let i = 0; i < SH_N; i++) shards.setColorAt(i, new THREE.Color(1, 1, 1));
scene.add(shards);
let shardCursor = 0;
function spawnShard(p, v, col, s, life) {
  const idx = shardCursor, o = shardData[idx]; shardCursor = (shardCursor + 1) % SH_N;
  o.p.copy(p); o.v.copy(v); o.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); o.w.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)); o.s = s; o.life = life; o.max = life;
  shards.setColorAt(idx, col); shards.instanceColor.needsUpdate = true;
}
function updateShards(dt) {
  for (let i = 0; i < SH_N; i++) {
    const o = shardData[i];
    if (o.life <= 0) { _m4.makeScale(0, 0, 0); shards.setMatrixAt(i, _m4); continue; }
    o.life -= dt; o.p.addScaledVector(o.v, dt); o.v.multiplyScalar(Math.exp(-dt * 0.8)); o.v.y -= dt * 4;
    o.r.x += o.w.x * dt; o.r.y += o.w.y * dt; o.r.z += o.w.z * dt;
    const k = Math.max(0, o.life / o.max), sc = o.s * Math.min(1, k * 3);
    _q.setFromEuler(o.r); _s.set(sc, sc * 0.6, sc * 1.4); _m4.compose(o.p, _q, _s); shards.setMatrixAt(i, _m4);
  }
  shards.instanceMatrix.needsUpdate = true;
}

// ============================================================ track generation
let objs = [], anims = [], rows = [], coins = [], gapTiles = new Set(), genTile = 0, nextRowD = 0;
const worldOf = d => ((Math.floor(d / ZONE) % NW) + NW) % NW;
function addObj(o, d, w) { setLayer(o, 1 + w); scene.add(o); objs.push({ d, o }); return o; }
const anim = (o, f) => { anims.push({ o, f }); return o; };

const BUILD = [
  // ---------------- NEON
  (g, k, gap) => {
    if (!gap) { g.add(mesh(G.box, M0.track, 0, -0.6, 0, 10.4, 1.2, T - 0.04)); if (k % 4 === 0) g.add(mesh(G.box, M0.pillar, 0, -7.6, 0, 3, 13, 2.2)); }
    for (const s of [-1, 1]) if (Math.random() < 0.8) {
      const top = rnd(-4, 80), wd = rnd(6, 14);
      g.add(mesh(G.box, pick(M0.bld), s * rnd(15 + wd / 2, 52), (top - 60) / 2, rnd(-2, 2), wd, top + 60, rnd(6, 12)));
    }
    if (k % 8 === 4) g.add(mesh(G.arch, M0.arch[(k >> 3) & 1], 0, 0, 0));
    if (k % 6 === 3) { const s = pick([-1, 1]); g.add(mesh(G.box, pick(M0.board), s * 9.5, rnd(6, 11), 0, 0.3, rnd(3, 5), rnd(5, 8))); }
  },
  // ---------------- TOON
  (g, k, gap) => {
    if (!gap) {
      g.add(mesh(G.box, M1.grass, 0, -0.3, 0, 10.4, 0.6, T + 0.02));
      g.add(mesh(G.box, M1.dirt, 0, -2.1, 0, 9.6, 3.0, T));
      if (Math.random() < 0.5) for (let i = 0; i < 3; i++) g.add(mesh(G.sph, pick(M1.flower), pick([-1, 1]) * rnd(4.6, 5.0), 0.12, rnd(-2.5, 2.5), 0.16, 0.16, 0.16));
    } else {
      for (const zz of [-T / 2, T / 2]) g.add(rot(mesh(G.cone7, M1.dirt, 0, -3, zz * 0.98, 9.6, 3, 0.4), Math.PI, 0, 0));
    }
    if (k % 2 === 0) {
      const s = pick([-1, 1]), r = rnd(4, 8), isl = new THREE.Group(), y0 = rnd(-9, 1), ph = Math.random() * 6;
      isl.add(mesh(G.cyl, M1.grass, 0, 0, 0, r * 2, 1, r * 2));
      isl.add(rot(mesh(G.cone7, M1.dirt, 0, -r * 0.9 - 0.5, 0, r * 2, r * 1.8, r * 2), Math.PI, 0, 0));
      if (Math.random() < 0.25) {
        isl.add(mesh(G.cone6, M1.white, 0, 3.5, 0, 2.6, 7, 2.6)); isl.add(mesh(G.cone6, M1.roof, 0, 7.6, 0, 2.4, 1.6, 2.4));
        const bl = new THREE.Group(); bl.position.set(0, 6.4, -1.25);
        for (let i = 0; i < 4; i++) { const b = mesh(G.box, M1.white, 0, 2.3, 0, 0.55, 4.6, 0.12); const pv = new THREE.Group(); pv.rotation.z = i * Math.PI / 2; pv.add(b); bl.add(pv); }
        isl.add(anim(bl, (o, t, dt) => o.rotation.z += dt * 1.6));
      } else {
        const n = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const tx = rnd(-r * 0.6, r * 0.6), tz = rnd(-r * 0.6, r * 0.6), h = rnd(1.6, 3), f = rnd(1.4, 2.3);
          isl.add(mesh(G.cyl6, M1.trunk, tx, h / 2, tz, 0.5, h, 0.5));
          isl.add(mesh(G.ico, pick(M1.leaf), tx, h + f * 0.7, tz, f, f * 0.9, f));
          isl.add(mesh(G.ico, pick(M1.leaf), tx + f * 0.4, h + f * 1.2, tz, f * 0.6, f * 0.6, f * 0.6));
        }
      }
      isl.position.set(s * rnd(13 + r, 36), y0, rnd(-3, 3));
      g.add(anim(isl, (o, t) => o.position.y = y0 + Math.sin(t * 0.7 + ph) * 0.7));
    }
    if (Math.random() < 0.4) {
      const c = new THREE.Group(), n = 4 + Math.floor(Math.random() * 4), s = pick([-1, 1]);
      for (let i = 0; i < n; i++) { const r = rnd(2.5, 6); c.add(mesh(G.ico, M1.cloud, i * rnd(2.5, 4) - n * 1.5, rnd(-1, 1.5) + (i % 2) * r * 0.3, rnd(-2, 2), r * 1.3, r, r)); }
      c.position.set(s * rnd(28, 90), rnd(-26, 22), rnd(-3, 3)); g.add(c);
    }
    if (Math.random() < 0.06) {
      const b = new THREE.Group(), m = pick(M1.balloon), y0 = rnd(6, 22), ph = Math.random() * 6;
      b.add(mesh(G.sph, m, 0, 0, 0, 2.2, 2.6, 2.2)); b.add(mesh(G.box, M1.wood, 0, -3.6, 0, 1, 0.8, 1)); b.add(mesh(G.cyl6, M1.wood, 0, -2.6, 0, 0.06, 1.6, 0.06));
      b.position.set(pick([-1, 1]) * rnd(16, 40), y0, 0); g.add(anim(b, (o, t) => o.position.y = y0 + Math.sin(t * 0.5 + ph) * 1.5));
    }
  },
  // ---------------- INK
  (g, k, gap) => {
    if (!gap) { g.add(mesh(G.box, M2.stone, 0, -0.5, 0, 10.0, 1.0, T - 0.14)); for (const s of [-1, 1]) g.add(mesh(G.box, M2.curb, s * 5.2, -0.35, 0, 0.5, 1.3, T - 0.14)); }
    for (const s of [-1, 1]) if (Math.random() < 0.7) {
      const n = 3 + Math.floor(Math.random() * 4), bx = s * rnd(7, 11);
      for (let i = 0; i < n; i++) {
        const h = rnd(12, 24), x = bx + rnd(-1.5, 1.5), z = rnd(-2.8, 2.8), lean = s * rnd(0, 0.14);
        const st = rot(mesh(G.cyl6, M2.bamboo, x, h / 2 - 2, z, 0.26, h, 0.26), 0, 0, lean); g.add(st);
        for (let j = 0; j < 2; j++) g.add(rot(mesh(G.ico0, M2.leaf, x - Math.sin(lean) * h * (0.75 + j * 0.15), h * (0.7 + j * 0.15) - 2, z, rnd(1.2, 2), 0.25, rnd(0.4, 0.7)), 0, rnd(0, 3), rnd(-0.4, 0.4)));
      }
    }
    if (Math.random() < 0.18) {
      const s = pick([-1, 1]), x = s * rnd(14, 26), h = rnd(5, 9), p = new THREE.Group();
      p.add(rot(mesh(G.cyl6, M2.trunk, 0, h / 2, 0, 0.6, h, 0.6), 0, 0, s * 0.2));
      for (let j = 0; j < 3; j++) p.add(mesh(G.cone7, M2.pine, s * (0.6 + j * 0.5), h * (0.6 + j * 0.17), 0, rnd(5, 8) - j * 1.4, 1.2, rnd(3, 5)));
      p.position.set(x, -1, rnd(-2, 2)); g.add(p);
    }
    if (k % 3 === 0) for (const s of [-1, 1]) { const h = rnd(60, 150), r = rnd(25, 60); g.add(rot(mesh(G.cone6, M2.peak, s * rnd(50, 170), h / 2 - 25, rnd(-10, 10), r, h, r), 0, rnd(0, 3), 0)); }
    if (k % 12 === 6) {
      for (const s of [-1, 1]) g.add(mesh(G.cyl, M2.red, s * 6.5, 4.3, 0, 0.85, 10.6, 0.85));
      g.add(mesh(G.box, M2.black, 0, 9.7, 0, 17, 0.8, 1.2)); g.add(rot(mesh(G.box, M2.black, -8.3, 9.85, 0, 1.4, 0.7, 1.2), 0, 0, 0.25)); g.add(rot(mesh(G.box, M2.black, 8.3, 9.85, 0, 1.4, 0.7, 1.2), 0, 0, -0.25));
      g.add(mesh(G.box, M2.red, 0, 8.9, 0, 15, 0.7, 0.9)); g.add(mesh(G.box, M2.red, 0, 7.4, 0, 14.6, 0.5, 0.6));
    }
  },
  // ---------------- PIXEL
  (g, k, gap) => {
    if (!gap) g.add(mesh(G.box, M3.sand[k & 1], 0, -0.5, 0, 10.4, 1.0, T - 0.02));
    else g.add(mesh(G.box, M3.tar, 0, -0.75, 0, 10.4, 0.5, T));
    for (const s of [-1, 1]) {
      if (Math.random() < 0.35) {
        const c = new THREE.Group(), h = rnd(3, 6.5);
        c.add(mesh(G.cyl6, M3.cactus, 0, h / 2, 0, 0.9, h, 0.9));
        c.add(mesh(G.cyl6, M3.cactus, 0.8, h * 0.55, 0, 0.6, 0.5, 0.6)); c.add(mesh(G.cyl6, M3.cactus, 1.05, h * 0.55 + 0.8, 0, 0.6, 1.8, 0.6));
        if (Math.random() < 0.6) { c.add(mesh(G.cyl6, M3.cactus, -0.75, h * 0.4, 0, 0.55, 0.45, 0.55)); c.add(mesh(G.cyl6, M3.cactus, -1.0, h * 0.4 + 0.7, 0, 0.55, 1.5, 0.55)); }
        c.position.set(s * rnd(7.5, 18), -1, rnd(-2.5, 2.5)); c.rotation.y = rnd(0, 3); g.add(c);
      }
      if (Math.random() < 0.25) g.add(rot(mesh(G.ico0, M3.rock, s * rnd(7, 25), -0.6, rnd(-2, 2), rnd(0.8, 2), rnd(0.6, 1.4), rnd(0.8, 2)), 0, rnd(0, 3), 0));
    }
    if (k % 3 === 0) {
      const s = pick([-1, 1]), m = new THREE.Group(); let w = rnd(16, 34), y = -1;
      for (let i = 0; i < 3; i++) { const h = rnd(5, 12); m.add(mesh(G.box, M3.mesa[i], 0, y + h / 2, 0, w, h, w * rnd(0.6, 1))); y += h; w *= rnd(0.7, 0.9); }
      m.position.set(s * rnd(35, 110), 0, rnd(-6, 6)); g.add(m);
    }
    if (k % 11 === 0) g.add(rot(mesh(G.cone4, M3.pyramid, pick([-1, 1]) * rnd(80, 150), 20, 0, 80, 44, 80), 0, Math.PI / 4, 0));
    if (k % 10 === 5) {
      for (const s of [-1, 1]) { g.add(mesh(G.box, M3.stoneDark, s * 6.6, 4, 0, 1.4, 10, 1.4)); g.add(mesh(G.box, M3.stone, s * 6.6, 9.3, 0, 1.9, 0.8, 1.9)); }
      g.add(mesh(G.box, M3.stone, 0, 10.1, 0, 15.5, 1.2, 1.6)); g.add(mesh(G.box, M3.totem[1], 0, 10.1, -0.85, 6, 0.6, 0.1));
    }
  },
];

const DEPTH = { low: 0.8, high: 0.4, wall: 3 };
const OB = [
  { low: () => grp(mesh(G.box, M0.low, 0, 0.5, 0, 2.6, 1, 0.8)),
    high: () => grp(mesh(G.box, M0.high, 0, 2.95, 0, 2.7, 3.2, 0.3), mesh(G.box, M0.laser, 0, 1.38, 0, 2.7, 0.07, 0.07), mesh(G.box, M0.post, -1.38, 2.3, 0, 0.08, 4.6, 0.08), mesh(G.box, M0.post, 1.38, 2.3, 0, 0.08, 4.6, 0.08)),
    wall: () => grp(mesh(G.box, M0.wall, 0, 2.25, 0, 2.7, 4.5, 3)) },
  { low: () => grp(rot(mesh(G.cyl, M1.hay, 0, 0.55, 0, 1.1, 2.5, 1.1), 0, 0, Math.PI / 2), rot(mesh(G.cyl, M1.wood, -0.6, 0.55, 0, 1.14, 0.08, 1.14), 0, 0, Math.PI / 2), rot(mesh(G.cyl, M1.wood, 0.6, 0.55, 0, 1.14, 0.08, 1.14), 0, 0, Math.PI / 2)),
    high: () => grp(mesh(G.box, M1.wood, -1.25, 2.3, 0, 0.25, 4.6, 0.25), mesh(G.box, M1.wood, 1.25, 2.3, 0, 0.25, 4.6, 0.25), mesh(G.box, M1.red, 0, 2.95, 0, 2.5, 3.1, 0.22), mesh(G.box, M1.white, 0, 2.95, -0.02, 2.52, 0.4, 0.22)),
    wall: () => grp(mesh(G.box, M1.stone, 0, 2.15, 0, 2.7, 4.3, 3), mesh(G.box, M1.moss, 0, 4.4, 0, 2.85, 0.4, 3.1)) },
  { low: () => grp(rot(mesh(G.cyl6, M2.log, 0, 0.5, 0, 1.0, 2.7, 1.0), 0.3, 0, Math.PI / 2)),
    high: () => grp(mesh(G.box, M2.red, 0, 2.95, 0, 2.5, 3.1, 0.2), mesh(G.box, M2.black, 0, 4.55, 0, 2.9, 0.3, 0.4), mesh(G.box, M2.black, -1.35, 2.3, 0, 0.14, 4.6, 0.14), mesh(G.box, M2.black, 1.35, 2.3, 0, 0.14, 4.6, 0.14)),
    wall: () => grp(rot(mesh(G.ico0, M2.boulder, 0, 2.1, 0, 1.55, 2.4, 1.8), 0.2, 0.5, 0), rot(mesh(G.ico0, M2.boulder, 0.6, 0.9, 0.6, 1.1, 1.0, 1.1), 0, 1, 0)) },
  { low: () => grp(mesh(G.box, M3.crate, 0, 0.5, 0, 2.4, 1, 0.8), mesh(G.box, M3.crateDark, 0, 0.5, 0, 2.45, 0.2, 0.85), mesh(G.box, M3.crateDark, 0, 0.5, 0, 0.2, 1.05, 0.85)),
    high: () => grp(mesh(G.box, M3.stone, 0, 2.95, 0, 2.6, 3.1, 0.4), mesh(G.box, M3.stoneDark, -1.3, 2.3, 0, 0.3, 4.6, 0.5), mesh(G.box, M3.stoneDark, 1.3, 2.3, 0, 0.3, 4.6, 0.5), mesh(G.box, M3.totem[0], 0, 2.2, -0.21, 2.2, 0.3, 0.05)),
    wall: () => grp(mesh(G.box, M3.totem[0], 0, 0.75, 0, 2.6, 1.5, 2.8), mesh(G.box, M3.totem[1], 0, 2.25, 0, 2.4, 1.5, 2.7), mesh(G.box, M3.totem[2], 0, 3.75, 0, 2.6, 1.5, 2.8), mesh(G.box, M3.crateDark, 0, 2.4, -1.37, 1.2, 0.3, 0.05)) },
];
const COIN = [
  () => mesh(G.oct, M0.coin, 0, 0, 0, 1, 1.3, 1),
  () => mesh(G.oct, M1.coin, 0, 0, 0, 1, 1.3, 1),
  () => grp(mesh(G.sph, M2.coin, 0, 0, 0, 0.32, 0.42, 0.32), mesh(G.box, M2.black, 0, 0.42, 0, 0.3, 0.07, 0.3), mesh(G.box, M2.black, 0, -0.42, 0, 0.3, 0.07, 0.3)),
  () => rot(mesh(G.coin, M3.coin, 0, 0, 0, 1, 1, 1), Math.PI / 2, 0, 0),
];

function buildTile(k) {
  const d0 = k * T, w = worldOf(d0 + 0.1), gap = gapTiles.has(k);
  const g = new THREE.Group(); g.position.z = -(d0 + T / 2);
  BUILD[w](g, k, gap);
  addObj(g, d0 + T + 30, w);
}
function addCoin(d, x, y, w) {
  const m = COIN[w](); m.position.set(x, y, -d);
  addObj(m, d + 2, w); coins.push({ d, x, y, m, w, taken: false, spin: Math.random() * 6 });
}
function planRows(dMax) {
  while (nextRowD < dMax) {
    const d = nextRowD, off = d % ZONE;
    if (d < 70 || off < 50 || off > ZONE - 45) { nextRowD += 6; continue; }
    const w = worldOf(d), sp = clamp(run.speed + 3, 22, 60), diff = clamp(d / 3000, 0, 1);
    let row; const r = Math.random();
    if (r < 0.13) {
      const k = Math.ceil(d / T);
      if ((k * T) % ZONE > ZONE - 60) { nextRowD += 6; continue; }
      gapTiles.add(k); row = { d: k * T, types: ['gap', 'gap', 'gap'], depth: T, gap: true };
    } else {
      let types;
      if (r < 0.25) types = ['low', 'low', 'low'];
      else if (r < 0.37) types = ['high', 'high', 'high'];
      else {
        const pool = ['free', 'free', 'low', 'high', 'wall', 'wall', 'wall'];
        if (diff > 0.4) pool.push('wall', 'low', 'high');
        do { types = [0, 1, 2].map(() => pick(pool)); } while (!types.some(t => t !== 'wall') || types.every(t => t === 'free'));
      }
      row = { d, types, depth: Math.max(...types.map(t => DEPTH[t] || 0)), gap: false };
      types.forEach((t, i) => { if (DEPTH[t]) { const o = OB[w][t](); o.position.set(LANES[i], 0, -(d + DEPTH[t] / 2)); addObj(o, d + DEPTH[t] + 4, w); } });
    }
    rows.push(row);
    // coins
    if (Math.random() < 0.65) {
      const cand = row.gap ? [0, 1, 2] : [0, 1, 2].filter(i => row.types[i] !== 'wall');
      const L = pick(cand), ty = row.gap ? 'gap' : row.types[L], x = LANES[L];
      if (ty === 'low' || ty === 'gap') { const c = row.d + (ty === 'gap' ? T / 2 : 0.4); for (let i = -3; i <= 3; i++) { const u = i / 3.6; addCoin(c + i * 2.2, x, 1.0 + 2.3 * (1 - u * u), w); } }
      else if (ty === 'high') { for (let i = -3; i <= 2; i++) addCoin(row.d + i * 2.4, x, 0.6, w); }
      else for (let i = -5; i <= 1; i++) addCoin(row.d + i * 2.4, x, 1.0, w);
    }
    nextRowD = row.d + row.depth + Math.max(15, sp * rnd(0.74, 1.12) * (1 - diff * 0.12));
  }
}

// ============================================================ post-processing
const POST_VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const PAL = ['1a1028', '2e1a47', '4b2a6b', '7a3b7a', 'b0496b', 'e0615a', 'f28b4a', 'f7b55a', 'fce08a', 'fff4d6', '3b5d8a', '5b8fb0', '8fc1c9', '2b3a2a', '4f6b3a', '8a9a4a']
  .map(h => new THREE.Vector3(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255));
const compMat = new THREE.ShaderMaterial({
  uniforms: { tA: { value: null }, tB: { value: null }, dA: { value: null }, dB: { value: null }, sA: { value: 0 }, sB: { value: 1 }, useB: { value: 0 }, time: uTime,
    near: { value: camera.near }, far: { value: camera.far }, res: { value: new THREE.Vector2() }, invProj: { value: new THREE.Matrix4() }, camWorld: { value: new THREE.Matrix4() },
    camPos: { value: new THREE.Vector3() }, pC: { value: new THREE.Vector3() }, pR: { value: PR }, rimA: { value: new THREE.Color() }, rimB: { value: new THREE.Color() },
    sRect: { value: new THREE.Vector4(0, 0, 1, 1) }, pScr: { value: new THREE.Vector2(0.5, 0.5) }, pal: { value: PAL } },
  vertexShader: POST_VS, depthTest: false, depthWrite: false,
  fragmentShader: `
uniform sampler2D tA,tB,dA,dB; uniform int sA,sB; uniform float useB,time,near,far,pR;
uniform vec2 res,pScr; uniform mat4 invProj,camWorld; uniform vec3 camPos,pC,rimA,rimB; uniform vec4 sRect; uniform vec3 pal[16];
varying vec2 vUv;
${NOISE}
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 disp(vec3 c,float e){ return pow(aces(c*e), vec3(1./2.2)); }
float iz(sampler2D d, vec2 uv){ float z=texture2D(d,uv).x; return (far - z*(far-near))/(near*far); }
float edgeD(sampler2D d, vec2 uv, vec2 px){
  float c=iz(d,uv), l=iz(d,uv-vec2(px.x,0.)), r=iz(d,uv+vec2(px.x,0.)), u=iz(d,uv+vec2(0.,px.y)), b=iz(d,uv-vec2(0.,px.y));
  float e=(abs(l+r-2.*c)+abs(u+b-2.*c))/max(c,1e-6);
  return smoothstep(0.05,0.16,e)*(1.-smoothstep(150.,340.,1./c));
}
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
float edgeC(sampler2D t, vec2 uv, vec2 px){
  vec3 a=texture2D(t,uv-vec2(px.x,0.)).rgb, b=texture2D(t,uv+vec2(px.x,0.)).rgb, c=texture2D(t,uv+vec2(0.,px.y)).rgb, d=texture2D(t,uv-vec2(0.,px.y)).rgb;
  a/=1.+a; b/=1.+b; c/=1.+c; d/=1.+d;
  return length(vec2(lum(b)-lum(a), lum(c)-lum(d)));
}
float bayer2(vec2 a){ a=floor(a); return fract(dot(a,vec2(.5,a.y*.75))); }
float bayer4(vec2 a){ return bayer2(.5*a)*.25+bayer2(a); }
vec4 styleCol(int s, sampler2D t, sampler2D d, vec2 uv){
  vec2 px=1./res;
  if(s==0){ // NEON: chromatic fringe + subtle scanlines, full bloom
    vec2 q=uv-.5; float ca=.0016+.006*dot(q,q);
    vec3 c=vec3(texture2D(t,uv+q*ca).r, texture2D(t,uv).g, texture2D(t,uv-q*ca).b);
    c=disp(c,1.0);
    c*=0.93+0.07*sin(uv.y*res.y*1.5708);
    return vec4(c,1.);
  } else if(s==1){ // TOON: punchy palette + ink outlines from depth & colour
    vec3 c=disp(texture2D(t,uv).rgb,0.9);
    float L=lum(c); c=clamp(mix(vec3(L),c,1.3),0.,1.);
    float th=max(1.,res.y/700.);
    float e=max(edgeD(d,uv,px*th), smoothstep(0.07,0.16,edgeC(t,uv,px*th))*0.7);
    c=mix(c, vec3(0.1,0.09,0.22), e*0.92);
    return vec4(c,0.35);
  } else if(s==2){ // INK WASH: luminance -> ink density on rice paper, vermilion kept
    vec3 c=disp(texture2D(t,uv).rgb,1.05);
    float L=lum(c);
    float red=clamp((c.r-max(c.g,c.b))*3.2-0.2,0.,1.);
    vec2 p=uv*res/max(1.,res.y/900.);
    float fib=fbm(p*vec2(0.015,0.11))*0.6+vn(p*0.35)*0.4;
    vec3 paper=vec3(0.94,0.905,0.83)*(0.93+0.09*fib);
    float ink=1.-L;
    float wash=smoothstep(0.1,0.9,ink+(fbm(uv*vec2(5.,28.))-0.5)*0.22);
    wash=floor(wash*4.+0.55*fib)/4.;
    float th=max(1.,res.y/600.)*(0.6+1.1*vn(uv*35.));
    float e=edgeD(d,uv,px*th);
    float dens=clamp(max(wash*0.93,e*0.95),0.,1.);
    vec3 col=mix(paper, vec3(0.05,0.05,0.07), dens);
    col=mix(col, vec3(0.78,0.1,0.07)*(0.75+0.45*L), red);
    return vec4(col, red*0.25);
  } else { // PIXEL: block sampling, ordered dither, 16-colour palette, pixel outline
    float ps=max(3.,floor(res.y/210.));
    vec2 cell=floor(uv*res/ps); vec2 suv=(cell+.5)*ps/res;
    vec3 c=disp(texture2D(t,suv).rgb,1.1);
    float e=edgeD(d,suv,vec2(ps)/res);
    c+=(bayer4(cell)-0.5)*0.12;
    vec3 best=pal[0]; float bd=9.;
    for(int i=0;i<16;i++){ vec3 df=c-pal[i]; float dd=dot(df,df); if(dd<bd){bd=dd;best=pal[i];} }
    best=mix(best, pal[0], step(0.5,e)*0.9);
    return vec4(best,0.3);
  }
}
void main(){
  vec2 uv=vUv;
  vec4 A=styleCol(sA,tA,dA,uv);
  if(useB<0.5){ gl_FragColor=A; return; }
  vec4 vp=invProj*vec4(uv*2.-1.,1.,1.); vp/=vp.w;
  vec3 dir=(camWorld*vec4(vp.xyz,0.)).xyz;
  float t=(pC.z-camPos.z)/dir.z;
  if(t<=0.){ gl_FragColor=A; return; }
  vec3 h=camPos+dir*t; vec2 q=h.xy-pC.xy; float rad=length(q); float ang=atan(q.y,q.x);
  float R=pR+0.35*sin(ang*7.+time*3.)+0.22*sin(ang*13.-time*5.)+0.15*sin(ang*3.+time*1.7);
  float hd=-vp.z*t; float da=1./iz(dA,uv);
  float vis=step(hd-0.45,da);
  float inside=(1.-smoothstep(R-0.35,R,rad))*vis;
  inside*=step(sRect.x,uv.x)*step(uv.x,sRect.z)*step(sRect.y,uv.y)*step(uv.y,sRect.w);
  vec4 col=A;
  if(inside>0.001){
    float k=pow(clamp(rad/R,0.,1.),5.);
    vec2 uvB=uv+(pScr-uv)*0.1*k+vec2(sin(ang*5.+time*4.),cos(ang*5.-time*3.))*0.004*k;
    vec4 B=styleCol(sB,tB,dB,uvB);
    B.rgb+=mix(rimB,rimA,0.5)*k*0.25;
    col=mix(A,B,inside);
  }
  float ring=exp(-abs(rad-R)*2.4)*vis;
  float flow=0.5+0.5*sin(ang*24.+time*9.-rad*2.);
  vec3 rc=mix(rimA,rimB,0.5+0.5*sin(ang*2.+time*2.));
  col.rgb+=clamp(rc*0.35,0.,1.)*ring*(0.6+0.8*flow);
  col.a=max(col.a, ring*0.8);
  gl_FragColor=col;
}`,
});
const brightMat = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: POST_VS, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
    vec3 f(vec2 o){ vec4 c=texture2D(t,vUv+o*px); float l=max(c.r,max(c.g,c.b)); return c.rgb*smoothstep(0.55,0.98,l)*c.a; }
    void main(){ gl_FragColor=vec4((f(vec2(-1.,-1.))+f(vec2(1.,-1.))+f(vec2(-1.,1.))+f(vec2(1.,1.)))*0.25,1.); }` });
const blurMat = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: POST_VS, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
    void main(){ vec3 c=texture2D(t,vUv).rgb*0.227; c+=(texture2D(t,vUv+dir*1.384).rgb+texture2D(t,vUv-dir*1.384).rgb)*0.316; c+=(texture2D(t,vUv+dir*3.23).rgb+texture2D(t,vUv-dir*3.23).rgb)*0.07; gl_FragColor=vec4(c,1.); }` });
const finalMat = new THREE.ShaderMaterial({
  uniforms: { tC: { value: null }, tB1: { value: null }, tB2: { value: null }, warp: { value: 0 }, flash: { value: 0 }, burst: { value: 0 }, flashC: { value: new THREE.Color() }, time: uTime, res: { value: new THREE.Vector2() }, fade: { value: 0 } },
  vertexShader: POST_VS, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D tC,tB1,tB2; uniform float warp,flash,burst,time,fade; uniform vec3 flashC; uniform vec2 res; varying vec2 vUv;
    float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec2 uv=vUv, d=uv-0.5; vec3 c;
      if(warp>0.01){ vec3 acc=vec3(0.); for(int i=0;i<12;i++){ float s=1.-float(i)*0.011*warp; vec2 u=0.5+d*s; vec3 sm=texture2D(tC,u).rgb; acc+=sm; } c=acc/12.; }
      else c=texture2D(tC,uv).rgb;
      if(burst>0.01){ float k=0.035*burst; c.r=mix(c.r, texture2D(tC,0.5+d*(1.-k)).r, 0.85); c.b=mix(c.b, texture2D(tC,0.5+d*(1.+k)).b, 0.85); }
      c+=texture2D(tB1,uv).rgb*0.85+texture2D(tB2,uv).rgb*0.9;
      float ang=atan(d.y,d.x); float streak=pow(hs(vec2(floor(ang*90.),0.)),18.)*smoothstep(0.15,0.7,length(d))*warp;
      c+=flashC*streak*0.9;
      c=mix(c, flashC, clamp(flash,0.,1.));
      c*=1.-dot(d,d)*0.55;
      c+=(hs(uv*res+fract(time)*100.)-0.5)*0.025;
      c=mix(c, vec3(0.), fade);
      gl_FragColor=vec4(c,1.); }`,
});
const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), compMat);
quad.frustumCulled = false; quadScene.add(quad);
function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); }

let RT = null, W = 1, H = 1, prBase = Math.min(window.devicePixelRatio || 1, 2), resScale = prBase > 1.5 ? 0.8 : 1;
function makeRT(w, h, depth) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: isGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: !!depth, stencilBuffer: false });
  if (depth) { rt.depthTexture = new THREE.DepthTexture(w, h); rt.depthTexture.type = THREE.UnsignedIntType; }
  return rt;
}
function resize() {
  const pr = prBase * resScale;
  W = Math.max(2, Math.floor(innerWidth * pr)); H = Math.max(2, Math.floor(innerHeight * pr));
  renderer.setSize(W, H, false);
  if (RT) Object.values(RT).forEach(r => { if (r.depthTexture) r.depthTexture.dispose(); r.dispose(); });
  const qw = Math.max(1, W >> 2), qh = Math.max(1, H >> 2), ew = Math.max(1, W >> 3), eh = Math.max(1, H >> 3);
  RT = { A: makeRT(W, H, true), B: makeRT(W, H, true), comp: makeRT(W, H, false), q1: makeRT(qw, qh), q2: makeRT(qw, qh), e1: makeRT(ew, eh), e2: makeRT(ew, eh) };
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  compMat.uniforms.res.value.set(W, H); finalMat.uniforms.res.value.set(W, H);
  ambient.forEach(m => m.uniforms.uScale.value = H * 0.8);
  portalPts.material.uniforms.uScale.value = H * 0.8;
}
addEventListener('resize', resize);
resize();

// ============================================================ game state
const state = { mode: 'title', paused: false };
let run = null, cur = 0, nextPortalD = ZONE, ts = 1, flash = 0, burst = 0, warpPost = 0, shake = 0, fovKick = 0, riserFor = -1, overTimer = 0;
let best = +(localStorage.getItem('prismBest') || 0);

function clearWorld() {
  for (const o of objs) scene.remove(o.o);
  objs = []; anims = []; rows = []; coins = []; gapTiles = new Set(); genTile = 0; nextRowD = 0;
  for (const s of shardData) s.life = 0;
}
function startRun(demo, asTitle) {
  clearWorld();
  run = { d: 0, x: 0, lane: 1, y: 0, vy: 0, slide: 0, speed: demo ? 38 : 24, demo, dead: false, deadT: 0, dz: 0, deadSpin: 0, phase: 0, airT: 0, airDur: 0.68, flip: false,
    jumps: 0, orbs: 0, crossed: 0, score: 0, overGap: false, buffer: 0, diveSlide: false, t: 0, falling: false, combo: 0 };
  cur = 0; nextPortalD = ZONE; riserFor = -1; ts = 1; flash = 0.6; burst = 0; warpPost = 0; shake = 0; fovKick = 0;
  state.mode = asTitle ? 'title' : 'play';
  SFX.setWorld(0); SFX.duck(1);
  document.body.className = 'w0';
  runner.first = true; runner.root.rotation.set(0, 0, 0);
  $('title').classList.toggle('hide', !asTitle);
  $('over').classList.add('hide');
  $('hud').style.opacity = asTitle ? 0 : 1; $('worldTag').style.opacity = asTitle ? 0 : 1;
  $('demoTag').style.opacity = (!asTitle && demo) ? 1 : 0;
  setWorldTag(0);
  if (!asTitle) showBanner(0);
  planRows(320); while (genTile * T < 310) buildTile(genTile++);
}
function setWorldTag(w) { $('wIdx').textContent = `WORLD ${w + 1} / 4`; $('wName').textContent = WD[w].name; }
function showBanner(w) {
  const b = $('banner'); b.className = 'ui w' + w;
  b.querySelector('.idx').textContent = `— WORLD ${w + 1} —`; b.querySelector('.name').textContent = WD[w].name; b.querySelector('.tag').textContent = WD[w].tag;
  void b.offsetWidth; b.classList.add('show');
}

// ---------------- controls
function act(a) {
  if (!run || run.dead) return;
  if (a === 'left' && run.lane > 0) { run.lane--; SFX.lane(); }
  else if (a === 'right' && run.lane < 2) { run.lane++; SFX.lane(); }
  else if (a === 'jump') {
    if (run.y <= 0.001 && !run.falling) {
      run.vy = 13; run.slide = 0; run.airT = 0; run.airDur = 2 * 13 / 38; run.jumps++; run.flip = run.jumps % 3 === 0; SFX.jump();
    } else run.buffer = 0.16;
  } else if (a === 'slide') {
    if (run.y > 0.001) { run.vy = Math.min(run.vy, -26); run.diveSlide = true; }
    else if (run.slide <= 0) { run.slide = 0.78; SFX.slide(); }
  }
}
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  SFX.init();
  if (k === 'm') { SFX.toggleMute(); return; }
  if (k === 'f') { const f = $('fps'); f.style.display = f.style.display === 'block' ? 'none' : 'block'; return; }
  if (k === 'd') {
    if (state.mode !== 'play' || run.dead) startRun(true);
    else { run.demo = !run.demo; $('demoTag').style.opacity = run.demo ? 1 : 0; }
    return;
  }
  if (state.mode === 'title') { if ([' ', 'enter', 'arrowup', 'w'].includes(k)) startRun(false); return; }
  if (k === 'r' || ((k === ' ' || k === 'enter') && run.dead)) { startRun(false); return; }
  if (k === 'p') { state.paused = !state.paused; return; }
  if (state.paused) return;
  const map = { arrowleft: 'left', arrowright: 'right', arrowup: 'jump', w: 'jump', ' ': 'jump', arrowdown: 'slide', s: 'slide' };
  if (map[k]) { if (run.demo) { run.demo = false; $('demoTag').style.opacity = 0; } act(map[k]); }
});
let touch0 = null;
addEventListener('touchstart', e => { SFX.init(); touch0 = [e.touches[0].clientX, e.touches[0].clientY]; if (state.mode === 'title' || (run && run.dead)) startRun(false); }, { passive: true });
addEventListener('touchend', e => {
  if (!touch0) return; const t = e.changedTouches[0], dx = t.clientX - touch0[0], dy = t.clientY - touch0[1]; touch0 = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return act('jump');
  if (run.demo) { run.demo = false; $('demoTag').style.opacity = 0; }
  act(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'jump' : 'slide'));
}, { passive: true });

// ---------------- autopilot
function wallNear(lane) {
  for (const r of rows) { if (r.gap || r.types[lane] !== 'wall') continue; if (r.d < run.d + 2.6 && r.d + 3 > run.d - 1.2) return true; }
  return false;
}
function ai() {
  let next = null;
  for (const r of rows) if (r.d + r.depth > run.d - 0.2) { next = r; break; }
  if (!next) return;
  const dist = next.d - run.d, grounded = run.y <= 0.001 && !run.falling;
  if (!next.gap && dist < 70) {
    let bestL = run.lane, bc = 1e9;
    for (let i = 0; i < 3; i++) {
      const ty = next.types[i]; let c = ty === 'free' ? 0 : ty === 'wall' ? 1000 : 1.2;
      c += Math.abs(i - run.lane) * 0.5;
      const lo = Math.min(i, run.lane), hi = Math.max(i, run.lane);
      for (let j = lo; j <= hi; j++) if (j !== run.lane && wallNear(j)) c += 600;
      for (const cn of coins) if (!cn.taken && Math.abs(cn.x - LANES[i]) < 0.1 && cn.d > run.d && cn.d < next.d + 4) c -= 0.15;
      if (c < bc) { bc = c; bestL = i; }
    }
    if (bestL !== run.lane && !(dist < run.speed * 0.12 && next.types[run.lane] !== 'wall')) {
      while (run.lane !== bestL) act(bestL < run.lane ? 'left' : 'right');
    }
  }
  const ty = next.gap ? 'gap' : next.types[run.lane];
  if (ty === 'gap' && dist < run.speed * 0.09 + 0.6 && dist > -2 && grounded) act('jump');
  else if (ty === 'low' && dist < run.speed * 0.24 + 0.4 && dist > -0.5 && grounded) act('jump');
  else if (ty === 'high' && dist < run.speed * 0.3 + 0.5 && dist > -0.5 && run.slide <= 0.05) act('slide');
}

// ---------------- death
function die(kind) {
  if (run.dead) return;
  run.dead = true; run.deadT = 0; run.kind = kind;
  if (kind === 'hit') { run.vy = 7; shake = 1; ts = 0.25; }
  SFX.crash(); SFX.duck(0.3);
  if (state.mode === 'play') {
    const sc = run.score;
    if (sc > best) { best = sc; localStorage.setItem('prismBest', best); }
    $('finalScore').textContent = `SCORE ${sc.toLocaleString()} · ${run.orbs} ORB${run.orbs === 1 ? '' : 'S'} · ${run.crossed} BORDER${run.crossed === 1 ? '' : 'S'} CROSSED`;
    $('bestScore').textContent = `BEST ${best.toLocaleString()}`;
  }
}

// ---------------- world crossing
function crossPortal() {
  const from = cur; cur = (cur + 1) % NW; nextPortalD += ZONE; run.crossed++;
  flash = 0.55; burst = 1; warpPost = 1; ts = 0.32; shake = Math.max(shake, 0.45); fovKick = 1;
  finalMat.uniforms.flashC.value.copy(WD[cur].rim).multiplyScalar(0.45);
  SFX.impact(); SFX.setWorld(cur);
  if (state.mode === 'play') { showBanner(cur); setWorldTag(cur); }
  document.body.className = 'w' + cur;
  // the old world shatters into shards around the camera
  const cz = camera.position.z;
  for (let i = 0; i < 160; i++) {
    const a = Math.random() * Math.PI * 2, r = rnd(1.5, PR + 1);
    _p.set(Math.cos(a) * r, PCY + Math.sin(a) * r, cz - rnd(1, 30));
    const v = new THREE.Vector3(Math.cos(a) * rnd(4, 18), Math.sin(a) * rnd(4, 18), -run.speed * rnd(0.3, 1.0));
    spawnShard(_p, v, pick(WD[from].shard), rnd(0.25, 1.1), rnd(1.0, 2.2));
  }
}

// ============================================================ update
const _v = new THREE.Vector3();
function update(dt, rdt) {
  uTime.value += dt;
  const t = uTime.value;
  if (!run.dead) {
    const target = run.demo ? 38 + Math.min(8, run.d * 0.006) : 24 + Math.min(30, run.d * 0.012);
    run.speed = damp(run.speed, target, 1.5, dt);
    run.d += run.speed * dt; run.t += dt;
    if (run.demo) ai();
    run.x = damp(run.x, LANES[run.lane], 16, dt);
    // vertical
    const k = Math.floor(run.d / T), inTile = run.d - k * T;
    run.overGap = gapTiles.has(k) && inTile > 0.45 && inTile < T - 0.45;
    if (run.y > 0 || run.vy > 0 || run.overGap) {
      run.vy -= 38 * dt; run.y += run.vy * dt; run.airT += dt;
      if (run.y <= 0 && !run.overGap && !run.falling) {
        run.y = 0; run.vy = 0; SFX.land();
        if (run.diveSlide) { run.diveSlide = false; run.slide = 0.7; SFX.slide(); }
        if (run.buffer > 0) { run.buffer = 0; act('jump'); }
      } else if (run.y < 0 && run.overGap) { run.falling = true; }
      if (run.falling && run.y < -0.6) die('fall');
    }
    run.buffer = Math.max(0, run.buffer - dt);
    if (run.slide > 0) run.slide -= dt;
    // collisions
    const h = run.slide > 0 ? 0.95 : 1.9;
    for (const r of rows) {
      if (r.d > run.d + 1 || r.d + r.depth < run.d - 1 || r.gap) continue;
      for (let i = 0; i < 3; i++) {
        const ty = r.types[i]; if (!DEPTH[ty]) continue;
        if (run.d + 0.35 < r.d || run.d - 0.35 > r.d + DEPTH[ty] || Math.abs(run.x - LANES[i]) > 1.6) continue;
        if ((ty === 'low' && run.y < 1.0) || (ty === 'high' && run.y + h > 1.42) || ty === 'wall') die('hit');
      }
    }
    // coins
    const cy = run.y + (run.slide > 0 ? 0.5 : 1.0);
    for (const c of coins) {
      if (c.taken || Math.abs(c.d - run.d) > 1.1) continue;
      if (Math.abs(c.x - run.x) < 1.2 && Math.abs(c.y - cy) < 1.35) {
        c.taken = true; run.orbs++; run.combo++; SFX.coin(run.combo);
        for (let i = 0; i < 5; i++) spawnShard(_v.set(c.x, c.y, -c.d), new THREE.Vector3(rnd(-4, 4), rnd(2, 7), rnd(-4, 2) - run.speed * 0.8), WD[worldOf(c.d)].rim, 0.18, 0.5);
      }
    }
    run.score = Math.floor(run.d) + run.orbs * 50 + run.crossed * 500;
  } else {
    run.deadT += rdt;
    if (run.kind === 'hit') { run.vy -= 30 * dt; run.y = Math.max(0, run.y + run.vy * dt); run.dz += 9 * dt * Math.max(0, 1 - run.deadT); run.deadSpin += dt * 5 * Math.max(0, 1 - run.deadT * 0.8); }
    else if (run.y > -40) { run.vy -= 38 * dt; run.y += run.vy * dt; }
    ts = damp(ts, 1, 1.2, rdt);
    if (state.mode === 'title' || run.demo) { if (run.deadT > 1.6) startRun(run.demo, state.mode === 'title'); }
    else if (run.deadT > 0.7) $('over').classList.remove('hide');
  }
  // streaming world
  planRows(run.d + 306); while (genTile * T < run.d + 300) buildTile(genTile++);
  for (let i = objs.length - 1; i >= 0; i--) if (objs[i].d < run.d - 12) { scene.remove(objs[i].o); objs.splice(i, 1); }
  if (rows.length && rows[0].d + rows[0].depth < run.d - 10) rows.shift();
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    if (c.d < run.d - 6) { coins.splice(i, 1); continue; }
    c.spin += dt * 3; c.m.rotation.y = c.spin;
    if (c.taken) { c.m.position.y += dt * 9; c.m.scale.multiplyScalar(Math.exp(-dt * 9)); }
  }
  if (anims.length > 400) anims = anims.filter(a => a.o.parent && objs.some(o => o.o === a.o.parent || o.o === a.o.parent.parent));
  for (const a of anims) a.f(a.o, t, dt);
  // riser before portal
  if (!run.dead && riserFor !== nextPortalD && (nextPortalD - run.d) / run.speed < 2.2) { riserFor = nextPortalD; SFX.riser(2.2); }

  runner.animate(run, dt);
  // camera
  const camZ = -run.d + CAMB + run.dz * 0.3;
  camera.position.x = damp(camera.position.x, run.x * 0.55, 6, dt);
  camera.position.y = damp(camera.position.y, 3.9 + Math.max(-2, run.y) * 0.4 - (run.slide > 0 ? 0.45 : 0), 6, dt);
  camera.position.z = camZ;
  if (run.first === undefined) { run.first = true; camera.position.x = run.x * 0.55; camera.position.y = 3.9; }
  _v.set(run.x * 0.8, 1.7 + Math.max(-1.5, run.y) * 0.3, -run.d - 12);
  camera.lookAt(_v);
  const toPortal = nextPortalD - (run.d - CAMB);
  const warpPre = Math.pow(clamp(1 - toPortal / 50, 0, 1), 2);
  camera.rotation.z += (run.x - LANES[run.lane]) * 0.025 + Math.sin(t * 0.7) * 0.004;
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake * 0.5; camera.position.y += (Math.random() - 0.5) * shake * 0.5; shake = Math.max(0, shake - rdt * 2.2); }
  camera.fov = 60 + (run.speed - 24) * 0.32 + warpPre * 26 + fovKick * 18;
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  // crossing (the camera passes the portal plane)
  if (run.d - CAMB + 0.0 >= nextPortalD) crossPortal();
  flash = Math.max(0, flash - rdt * 3.2); burst = Math.max(0, burst - rdt * 1.4); warpPost = Math.max(0, warpPost - rdt * 1.6); fovKick = Math.max(0, fovKick - rdt * 1.8);
  if (!run.dead) ts = damp(ts, 1, 2.6, rdt);
  finalMat.uniforms.warp.value = Math.max(warpPre * 0.9, warpPost);
  finalMat.uniforms.flash.value = flash; finalMat.uniforms.burst.value = Math.max(burst, warpPre * 0.5);
  if (flash <= 0) finalMat.uniforms.flashC.value.copy(WD[(cur + 1) % NW].rim).multiplyScalar(0.45);
  // env & fx
  for (let w = 0; w < NW; w++) ENV[w].position.set(0, 0, camera.position.z);
  updateTraffic(t);
  updateShards(dt);
  portal.position.set(0, PCY, -nextPortalD);
  portal.visible = toPortal < 420;
  ring2.rotation.z = t * 0.5; ring3.rotation.z = -t * 0.8;
  ringMat.uniforms.cA.value.copy(WD[cur].rim); ringMat.uniforms.cB.value.copy(WD[(cur + 1) % NW].rim);
  // HUD
  if (state.mode === 'play') {
    $('score').textContent = run.score.toLocaleString();
    $('sub').textContent = `${run.orbs} orbs · ${Math.floor(run.speed * 3.6)} km/h`;
  }
}

// ============================================================ render
function portalRect() {
  let x0 = 1, y0 = 1, x1 = -1, y1 = -1;
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2;
    _v.set(Math.cos(a) * (PR + 1.6), PCY + Math.sin(a) * (PR + 1.6), -nextPortalD).applyMatrix4(camera.matrixWorldInverse);
    if (_v.z > -1) return [0, 0, 1, 1];
    _v.applyMatrix4(camera.projectionMatrix);
    x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y);
  }
  const r = [clamp((x0 + 1) / 2 - 0.03, 0, 1), clamp((y0 + 1) / 2 - 0.03, 0, 1), clamp((x1 + 1) / 2 + 0.03, 0, 1), clamp((y1 + 1) / 2 + 0.03, 0, 1)];
  if (r[2] <= r[0] || r[3] <= r[1]) return null;
  return r;
}
function renderWorld(w, rt) {
  camera.layers.mask = 1 | (1 << (1 + w));
  scene.fog = FOGS[w];
  runner.setWorld(w);
  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
}
function render() {
  const nxt = (cur + 1) % NW;
  renderWorld(cur, RT.A);
  let useB = 0;
  if (portal.visible && camera.position.z > -nextPortalD) {
    const r = portalRect();
    if (r) {
      useB = 1;
      const rt = RT.B;
      rt.scissor.set(Math.floor(r[0] * W), Math.floor(r[1] * H), Math.ceil((r[2] - r[0]) * W), Math.ceil((r[3] - r[1]) * H));
      rt.scissorTest = true;
      renderWorld(nxt, rt);
      rt.scissorTest = false;
      compMat.uniforms.sRect.value.set(r[0], r[1], r[2], r[3]);
      _v.set(0, PCY, -nextPortalD).project(camera);
      compMat.uniforms.pScr.value.set((_v.x + 1) / 2, (_v.y + 1) / 2);
    }
  }
  const u = compMat.uniforms;
  u.tA.value = RT.A.texture; u.dA.value = RT.A.depthTexture; u.tB.value = RT.B.texture; u.dB.value = RT.B.depthTexture;
  u.sA.value = cur; u.sB.value = nxt; u.useB.value = useB;
  u.invProj.value.copy(camera.projectionMatrixInverse); u.camWorld.value.copy(camera.matrixWorld); u.camPos.value.copy(camera.position);
  u.pC.value.set(0, PCY, -nextPortalD); u.rimA.value.copy(WD[cur].rim); u.rimB.value.copy(WD[nxt].rim);
  u.near.value = camera.near; u.far.value = camera.far;
  pass(compMat, RT.comp);
  brightMat.uniforms.t.value = RT.comp.texture; brightMat.uniforms.px.value.set(1 / W, 1 / H); pass(brightMat, RT.q1);
  const qw = RT.q1.width, qh = RT.q1.height;
  blurMat.uniforms.t.value = RT.q1.texture; blurMat.uniforms.dir.value.set(1.2 / qw, 0); pass(blurMat, RT.q2);
  blurMat.uniforms.t.value = RT.q2.texture; blurMat.uniforms.dir.value.set(0, 1.2 / qh); pass(blurMat, RT.q1);
  blurMat.uniforms.t.value = RT.q1.texture; blurMat.uniforms.dir.value.set(2.4 / qw, 0); pass(blurMat, RT.e1);
  blurMat.uniforms.t.value = RT.e1.texture; blurMat.uniforms.dir.value.set(0, 2.4 / RT.e1.height); pass(blurMat, RT.e2);
  finalMat.uniforms.tC.value = RT.comp.texture; finalMat.uniforms.tB1.value = RT.q1.texture; finalMat.uniforms.tB2.value = RT.e2.texture;
  pass(finalMat, null);
}

// ============================================================ main loop (+ adaptive resolution)
let last = performance.now(), acc = 0, frames = 0, slowWin = 0, fastWin = 0, fpsShow = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000; last = now;
  const rdt = Math.min(0.05, raw);
  acc += raw; frames++;
  if (acc > 1.0) {
    const fps = frames / acc; fpsShow = fps; $('fps').textContent = `${fps.toFixed(0)} fps · ${W}×${H}`;
    if (fps < 50 && resScale > 0.5) { if (++slowWin >= 2) { resScale = Math.max(0.5, resScale - 0.1); resize(); slowWin = 0; } } else slowWin = 0;
    if (fps > 58 && resScale < 1) { if (++fastWin >= 6) { resScale = Math.min(1, resScale + 0.1); resize(); fastWin = 0; } } else fastWin = 0;
    acc = 0; frames = 0;
  }
  if (state.paused) { render(); return; }
  update(rdt * ts, rdt);
  render();
}
startRun(true, true);
camera.position.set(0, 3.9, CAMB);
window.__prism = { get run() { return run; }, get world() { return cur; }, get mode() { return state.mode; }, get res() { return [W, H, resScale]; } };
requestAnimationFrame(loop);
})();
