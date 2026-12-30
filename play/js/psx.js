// PS1-style renderer: vertex snapping, affine texture warp, per-vertex light, 15-bit dither.
import * as THREE from './three.module.min.js';
THREE.ColorManagement.enabled = false;
export { THREE };
export const NL = 10;
const V3 = THREE.Vector3, V4 = THREE.Vector4;
export const U = {
  uSnap: { value: new THREE.Vector2(240, 160) },
  uAmb: { value: new V3(.3, .3, .35) }, uAmb2: { value: new V3(.12, .1, .12) },
  uFogC: { value: new V3(0, 0, 0) }, uFog: { value: new THREE.Vector2(6, 26) },
  uLP: { value: Array.from({ length: NL }, () => new V4(0, 0, 0, 0)) },
  uLC: { value: Array.from({ length: NL }, () => new V3()) },
  uLamp: { value: new V4(0, 0, 0, 0) }, uLampD: { value: new V3(0, 0, 1) },
  uT: { value: 0 }, uXR: { value: 0 }, uAff: { value: .45 }, uRed: { value: 0 }, uStat: { value: 0 }, uDark: { value: 0 },
};
const VS = `
attribute vec3 color;
uniform vec2 uSnap; uniform vec3 uAmb,uAmb2,uLampD; uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}];
uniform vec4 uLamp; uniform vec2 uFog; uniform float glow; uniform vec2 scroll; uniform float uT;
varying vec3 vL; varying vec2 vUv; varying vec3 vA; varying float vF;
void main(){
  vec4 wp=modelMatrix*vec4(position,1.);
  vec3 n=normalize(mat3(modelMatrix)*normal);
  vec3 L=mix(uAmb2,uAmb,n.y*.5+.5);
  for(int i=0;i<${NL};i++){
    vec3 d=uLP[i].xyz-wp.xyz; float r=length(d); float a=clamp(1.-r/max(uLP[i].w,.001),0.,1.);
    L+=uLC[i]*a*a*max(dot(n,d/max(r,.001))*.75+.25,0.);
  }
  vec3 ld=wp.xyz-uLamp.xyz; float lr=length(ld); float c=dot(ld/max(lr,.001),uLampD);
  L+=vec3(1.,.96,.85)*uLamp.w*smoothstep(.86,.97,c)*clamp(1.-lr/9.,0.,1.)*max(dot(n,-ld/max(lr,.001))*.7+.3,0.);
  vL=mix(L,vec3(1.),glow)*color;
  vec4 mv=viewMatrix*wp; vec4 p=projectionMatrix*mv;
  if(p.w>.05){ p.xy=floor(p.xy/p.w*uSnap+.5)/uSnap*p.w; }
  vec2 u=uv+scroll*uT; float w=max(p.w,.2);
  vUv=u; vA=vec3(u*w,w);
  vF=clamp((-mv.z-uFog.x)/(uFog.y-uFog.x),0.,1.);
  gl_Position=p;
}`;
const FS = `
uniform sampler2D map; uniform vec3 tint,uFogC; uniform float alpha,cut,addF,uXR,uAff,uRed,uStat,uDark,uT;
varying vec3 vL; varying vec2 vUv; varying vec3 vA; varying float vF;
void main(){
  vec4 t=texture2D(map,mix(vUv,vA.xy/vA.z,uAff));
  if(t.a<cut) discard;
  vec3 c=t.rgb*tint*min(vL,vec3(1.7));
  c=mix(c,addF>.5?vec3(0.):uFogC,vF);
  if(uXR>.5){ // in a headset there is no full-screen pass, so grade and dither here
    vec2 q=floor(mod(gl_FragCoord.xy,4.)); float d=mod(q.x*2.+q.y*3.,4.)*.25+mod(floor(q.x*.5)+floor(q.y*.5),2.)*.125;
    c=pow(max(c,0.)*1.35,vec3(.88)); c=mix(c,vec3(dot(c,vec3(.4))+.12,0.,0.),uRed*.55);
    c+=(fract(sin(dot(gl_FragCoord.xy+floor(uT*14.),vec2(12.98,78.23)))*43758.5)-.5)*(.03+.22*uStat);
    c=floor(c*31.+d)/31.*(1.-uDark);
  }
  gl_FragColor=vec4(c,t.a*alpha);
}`;
export function mat(map, o = {}) {
  const m = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS,
    uniforms: { ...U, map: { value: map }, tint: { value: new THREE.Color(o.tint ?? 0xffffff) }, glow: { value: o.glow ?? 0 },
      alpha: { value: o.alpha ?? 1 }, cut: { value: o.alpha != null ? .02 : .5 }, addF: { value: o.add ? 1 : 0 },
      scroll: { value: new THREE.Vector2(...(o.scroll || [0, 0])) } },
    transparent: o.alpha != null, depthWrite: o.alpha == null,
    side: o.two ? THREE.DoubleSide : THREE.FrontSide,
    blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  return m;
}
const _v = new V3(), _n = new V3(), _nm = new THREE.Matrix3();
const hex = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
/** Geometry writer. Everything in the game is modelled in code with this. */
export class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.m = new THREE.Matrix4(); this.nm = new THREE.Matrix3(); this.rect = null; this.col = [1, 1, 1]; }
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    this.m.compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? new V3(...s) : new V3(s, s, s));
    this.nm.getNormalMatrix(this.m); return this;
  }
  uv(r) { this.rect = r; return this; }           // [x0,y0,x1,y1] in 0..1, y up
  color(c) { this.col = typeof c === 'number' || typeof c === 'string' ? hex(c) : c; return this; }
  v(x, y, z, nx, ny, nz, u, v) {
    _v.set(x, y, z).applyMatrix4(this.m); _n.set(nx, ny, nz).applyMatrix3(this.nm).normalize();
    this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z);
    const r = this.rect; if (r) { u = r[0] + (r[2] - r[0]) * u; v = r[1] + (r[3] - r[1]) * v; }
    this.u.push(u, v); this.c.push(...this.col); return this.p.length / 3 - 1;
  }
  quad(o, a, b, us = 1, vs = 1, sub = 0) {        // origin, edge a (u), edge b (v); normal a x b
    const la = Math.hypot(...a), lb = Math.hypot(...b);
    const na = sub ? Math.max(1, Math.ceil(la / sub)) : 1, nb = sub ? Math.max(1, Math.ceil(lb / sub)) : 1;
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const id = [];
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
      const s = i / na, t = j / nb;
      id.push(this.v(o[0] + a[0] * s + b[0] * t, o[1] + a[1] * s + b[1] * t, o[2] + a[2] * s + b[2] * t, ...n, s * us, t * vs));
    }
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
      const q = j * (na + 1) + i, r = q + na + 1;
      this.i.push(id[q], id[q + 1], id[r + 1], id[q], id[r + 1], id[r]);
    }
    return this;
  }
  box(x, y, z, w, h, d, o = {}) {                 // centre x,z ; y is the bottom
    const X = x - w / 2, Z = z - d / 2, s = o.s, sub = o.sub ?? 0, k = o.skip || '';
    const f = (a, b) => s ? [a / s, b / s] : [1, 1];
    if (!k.includes('f')) this.quad([X, y, Z + d], [w, 0, 0], [0, h, 0], ...f(w, h), sub);
    if (!k.includes('b')) this.quad([X + w, y, Z], [-w, 0, 0], [0, h, 0], ...f(w, h), sub);
    if (!k.includes('r')) this.quad([X + w, y, Z + d], [0, 0, -d], [0, h, 0], ...f(d, h), sub);
    if (!k.includes('l')) this.quad([X, y, Z], [0, 0, d], [0, h, 0], ...f(d, h), sub);
    if (!k.includes('t')) this.quad([X, y + h, Z + d], [w, 0, 0], [0, 0, -d], ...f(w, d), sub);
    if (!k.includes('u')) this.quad([X, y, Z], [w, 0, 0], [0, 0, d], ...f(w, d), sub);
    return this;
  }
  /** rings: [y, rx, rz, ox, oz]; angle 0 faces +z and maps to u=.5 */
  loft(rings, seg = 8, o = {}) {
    const a0 = o.a0 ?? -Math.PI, a1 = o.a1 ?? Math.PI, y0 = rings[0][0], y1 = rings.at(-1)[0], up = y1 > y0, rows = [];
    const lo = Math.min(y0, y1), span = Math.abs(y1 - y0) || 1, pw = o.sq ?? 1;
    const f = v => Math.sign(v) * Math.abs(v) ** pw;
    rings.forEach((r, j) => {
      const q = rings[Math.max(0, j - 1)], k = rings[Math.min(rings.length - 1, j + 1)];
      const dy = k[0] - q[0], dr = (k[1] + k[2] - q[1] - q[2]) / 2, sl = dy ? -dr / dy : (up ? 1 : -1) * 4, row = [];
      for (let i = 0; i <= seg; i++) {
        const t = i / seg, a = a0 + (a1 - a0) * t, sn = Math.sin(a), cs = Math.cos(a);
        const P = [f(sn) * r[1] + (r[3] || 0), r[0], f(cs) * r[2] + (r[4] || 0)];
        if (o.disp) o.disp(a, r[0], P);
        const e = r[1] / (r[2] || .001);
        row.push(this.v(...P, sn, sl, cs * e, o.fullU ? t : a / (Math.PI * 2) + .5, o.vf ? o.vf(r[0]) : (r[0] - lo) / span));
      }
      rows.push(row);
    });
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) {
      const A = rows[j][i], B = rows[j][i + 1], C = rows[j + 1][i + 1], D = rows[j + 1][i];
      up ? this.i.push(A, B, C, A, C, D) : this.i.push(A, C, B, A, D, C);
    }
    return this;
  }
  cyl(x, y, z, r, h, seg = 10, o = {}) {          // capped cylinder standing on y
    const t = o.r2 ?? r, m = this.m.clone(), nm = this.nm.clone();
    this.m.multiply(new THREE.Matrix4().makeTranslation(x, y, z));
    this.loft([[0, r, r], [h, t, t]], seg);
    if (!o.open) { this.loft([[h, t, t], [h + .0001, .0001, .0001]], seg, { vf: () => .5 }); this.loft([[0, r, r], [-.0001, .0001, .0001]], seg, { vf: () => .5 }); }
    this.m = m; this.nm = nm; return this;
  }
  ball(x, y, z, r, seg = 10, rows = 6, o = {}) {
    const R = Array.isArray(r) ? r : [r, r, r], q = [];
    for (let j = 0; j <= rows; j++) { const t = -Math.PI / 2 + Math.PI * j / rows * (o.part ?? 1) + (o.from ?? 0); q.push([y + Math.sin(t) * R[1], Math.max(.0001, Math.cos(t) * R[0]), Math.max(.0001, Math.cos(t) * R[2]), x, z]); }
    return this.loft(q, seg, o);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); return g;
  }
  mesh(m) { return new THREE.Mesh(this.build(), m); }
}
export const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.autoClear = false;
const rt = new THREE.WebGLRenderTarget(480, 320, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
export const cctv = new THREE.WebGLRenderTarget(192, 144, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
export const post = {
  tex: { value: rt.texture }, res: { value: new THREE.Vector2(480, 320) }, red: U.uRed, stat: U.uStat, dark: U.uDark, t: U.uT, zoom: { value: 0 },
};
const pscene = new THREE.Scene(), pcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
pscene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  depthTest: false, uniforms: post,
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tex;uniform vec2 res;uniform float red,stat,dark,t,zoom;varying vec2 v;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
  float b4(vec2 p){p=mod(floor(p),4.);float x=p.x,y=p.y;
    float a=mod(x+y*0.,2.),c=mod(y,2.),d=floor(x/2.),e=floor(y/2.);
    float l=mod(a*2.+c*3.-4.*a*c+4.,4.);float m=mod(d*2.+e*3.-4.*d*e+4.,4.);return (l*4.+m)/16.;}
  void main(){
    vec2 u=v; vec2 px=floor(u*res);
    if(stat>0.){u.x+=(h(vec2(floor(u.y*res.y*.25),floor(t*20.)))-.5)*.08*stat;}
    vec3 c=texture2D(tex,u).rgb;
    if(stat>0.){float o=.006*stat;c.r=texture2D(tex,u+vec2(o,0.)).r;c.b=texture2D(tex,u-vec2(o,0.)).b;}
    float g=h(px+floor(t*14.)); c+=(g-.5)*(.035+.5*stat);
    float d=distance(v,vec2(.5)); c*=1.-smoothstep(.38,.85,d)*(.42+.4*zoom);
    c=mix(c,vec3(dot(c,vec3(.4)),0.,0.)+vec3(.12,0.,0.),red*smoothstep(.05,.7,d+red*.3));
    c*=1.-dark;
    c=pow(max(c,0.)*1.35,vec3(.88)); c=floor(c*31.+b4(px))/31.;
    c*=.965+.035*step(.5,fract(v.y*res.y*.5));
    gl_FragColor=vec4(c,1.);}`,
})));
export const view = { h: 320, cam: new THREE.PerspectiveCamera(70, 1.5, .03, 60) };
export function resize() {
  if (renderer.xr.isPresenting) return;
  const w = innerWidth, h = innerHeight, k = h > w ? view.h * 1.35 : view.h, H = Math.round(Math.min(k, h)), W = Math.round(H * w / h);
  renderer.setPixelRatio(1); renderer.setSize(Math.max(W, Math.min(w, W * 3)), Math.max(H, Math.min(h, H * 3)), false);
  rt.setSize(W, H); post.res.value.set(W, H); U.uSnap.value.set(W / 2, H / 2); view.cam.aspect = w / h; view.cam.updateProjectionMatrix();
}
export function draw(scene, over) {
  renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color(U.uFogC.value.x, U.uFogC.value.y, U.uFogC.value.z)); renderer.clear();
  renderer.render(scene, view.cam);
  if (over) { renderer.clearDepth(); renderer.render(over, view.cam); }
  renderer.setRenderTarget(null); renderer.render(pscene, pcam);
}
export function drawTo(target, scene, cam) {
  const back = renderer.getRenderTarget(), xr = renderer.xr.enabled, g = U.uXR.value; renderer.xr.enabled = false; U.uXR.value = 0;
  const s = U.uSnap.value.clone(); U.uSnap.value.set(target.width / 2, target.height / 2);
  renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam); renderer.xr.enabled = xr; U.uXR.value = g; renderer.setRenderTarget(back); U.uSnap.value.copy(s);
}
export function thumb(obj, size = 72) {           // little pictures of items for tickets
  const back = renderer.getRenderTarget(), xr = renderer.xr.enabled, g = U.uXR.value; renderer.xr.enabled = false; U.uXR.value = 0;
  const t = new THREE.WebGLRenderTarget(size, size), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(28, 1, .01, 10);
  s.add(obj); const bb = new THREE.Box3().setFromObject(obj), m = bb.getCenter(new V3()), r = bb.getSize(new V3()).length() / 2;
  c.position.set(m.x + r * 1.6, m.y + r * 1.9, m.z + r * 3.3); c.lookAt(m);
  const keep = [U.uAmb.value.clone(), U.uAmb2.value.clone(), U.uFog.value.clone(), U.uSnap.value.clone(), U.uLC.value.map(v => v.clone())];
  U.uAmb.value.set(1.2, 1.2, 1.2); U.uAmb2.value.set(.5, .45, .45); U.uFog.value.set(50, 60); U.uSnap.value.set(500, 500); U.uLC.value.forEach(v => v.set(0, 0, 0));
  renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, c);
  const px = new Uint8Array(size * size * 4); renderer.readRenderTargetPixels(t, 0, 0, size, size, px); renderer.xr.enabled = xr; U.uXR.value = g; renderer.setRenderTarget(back);
  U.uAmb.value.copy(keep[0]); U.uAmb2.value.copy(keep[1]); U.uFog.value.copy(keep[2]); U.uSnap.value.copy(keep[3]); U.uLC.value.forEach((v, i) => v.copy(keep[4][i]));
  const k = document.createElement('canvas'); k.width = k.height = size; const x = k.getContext('2d'), im = x.createImageData(size, size);
  for (let y = 0; y < size; y++) im.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
  x.putImageData(im, 0, 0); s.remove(obj); t.dispose(); renderer.setClearColor(0, 1); return k.toDataURL();
}
