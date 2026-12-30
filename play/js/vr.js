// VR (WebXR): head and hands, the floating HUD, and menus painted from the page's own HTML panels.
import { THREE, renderer, U, Geo, mat, resize } from './psx.js';
import { T, m } from './textures.js';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4, X = renderer.xr, $ = i => document.getElementById(i);
const hand = () => ({ ok: false, pos: new V3(), q: new Q4(), ray: new V3(), dir: new V3(0, 0, -1), rq: new Q4(), b: [], was: [], ax: [0, 0], pad: null });
export const vr = { on: false, rig: new THREE.Group(), cam: new THREE.PerspectiveCamera(70, 1, .05, 60), head: new V3(), hq: new Q4(), yaw: 0, pitch: 0, L: hand(), R: hand(), ui: new THREE.Scene(), hit: null, ended: null };
vr.rig.add(vr.cam);
const HW = 760, HH = 480, PW = 640, PH = 800;
const plane = (w, h, pw, ph) => { const c = document.createElement('canvas'); c.width = pw; c.height = ph; const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false })); o.visible = false; o.x = c.getContext('2d'); o.t = t; vr.ui.add(o); return o; };
const hudP = plane(1.9, 1.19, HW, HH), panP = plane(1.24, 1.55, PW, PH);
let ripP = null; hudP.renderOrder = 1; panP.renderOrder = 2;
const glove = c => { const g = new Geo().color(c); g.ball(0, 0, .02, [.036, .024, .05], 9, 6); for (let i = 0; i < 4; i++) g.at(-.024 + i * .016, 0, -.02, -Math.PI / 2 - .25).loft([[0, .009, .009], [.05, .0085, .0085], [.062, .003, .003]], 6); g.at(0, 0, .05, Math.PI / 2).loft([[0, .03, .026], [.09, .042, .038]], 9); return g.mesh(m('cloth')); };
export const gloves = { L: glove('#4a6a78'), R: glove('#4a6a78') };
const laser = new THREE.Mesh(new THREE.BoxGeometry(.004, .004, 1).translate(0, 0, -.5), new THREE.MeshBasicMaterial({ color: '#ffc23a', transparent: true, opacity: .55, depthWrite: false }));
export const bits = new THREE.Group(); bits.add(gloves.L, gloves.R, laser);

export async function vrSupported() { try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-vr')); } catch { return false; } }
export async function enterVR(res) {
  const s = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] });
  X.enabled = true; X.setReferenceSpaceType('local-floor'); X.setFramebufferScaleFactor({ 240: .5, 480: 1 }[res] || .75);
  s.addEventListener('end', () => { vr.on = false; vr.s = null; X.enabled = false; U.uXR.value = 0; U.uAff.value = .45; document.body.classList.remove('vr'); renderer.setRenderTarget(null); resize(); vr.ended && vr.ended(); });
  await X.setSession(s); vr.s = s; vr.fresh = true; vr.lift = null; U.uXR.value = 1; U.uAff.value = .1; document.body.classList.add('vr'); vr.on = true;
}
const mt = new M4(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), sc = new V3();
/** Read head and controllers for this frame into world space. */
export function readPoses(frame) {
  const ref = X.getReferenceSpace(); if (!frame || !ref) return false; const vp = frame.getViewerPose(ref); if (!vp) return false;
  vr.local = new V3().copy(vp.transform.position); vr.localQ = new Q4().copy(vp.transform.orientation); if (vr.lift == null && vr.local.y > .2) vr.lift = vr.local.y < 1.35 ? 1.6 - vr.local.y : 0; // seated players are raised to standing height
  for (const h of [vr.L, vr.R]) { h.was = h.b; h.b = []; h.ax = [0, 0]; h.ok = false; }
  for (const s of vr.s.inputSources) { const h = s.handedness === 'left' ? vr.L : s.handedness === 'right' ? vr.R : null; if (!h) continue; const g = s.gripSpace && frame.getPose(s.gripSpace, ref), r = frame.getPose(s.targetRaySpace, ref); h.g = g && g.transform.matrix.slice(); h.r = r && r.transform.matrix.slice(); h.ok = !!r; h.pad = s.gamepad; if (s.gamepad) { h.b = s.gamepad.buttons.map(b => b.pressed); const a = s.gamepad.axes; h.ax = a.length > 3 ? [a[2], a[3]] : [a[0] || 0, a[1] || 0]; } }
  place(); return true;
}
export function place() {
  vr.rig.position.y = vr.lift || 0; vr.rig.updateMatrixWorld(true); if (!vr.local) return; const R = vr.rig.matrixWorld; vr.head.copy(vr.local).applyMatrix4(R); vr.hq.copy(vr.rig.quaternion).multiply(vr.localQ);
  const f = new V3(0, 0, -1).applyQuaternion(vr.hq); vr.yaw = Math.hypot(f.x, f.z) > .05 ? Math.atan2(f.x, f.z) : vr.yaw; vr.pitch = Math.asin(Math.max(-1, Math.min(1, f.y)));
  for (const h of [vr.L, vr.R]) if (h.ok) { mt.fromArray(h.r).premultiply(R).decompose(h.ray, h.rq, sc); h.dir.set(0, 0, -1).applyQuaternion(h.rq); if (h.g) mt.fromArray(h.g).premultiply(R).decompose(h.pos, h.q, sc); else { h.pos.copy(h.ray); h.q.copy(h.rq); } }
}
export const pressed = (h, i) => !!h.b[i] && !h.was[i];
export const buzz = (h, v = .5, ms = 60) => { try { h.pad?.hapticActuators?.[0]?.pulse?.(v, ms); } catch { } };
/** Turn or move the play space so the head ends up at x,z (and optionally facing yaw). */
export function moveHead(x, z, yaw) { if (yaw != null) { eu.setFromQuaternion(vr.rig.quaternion); vr.rig.rotation.set(0, eu.y + (yaw - vr.yaw), 0); place(); } vr.rig.position.x += x - vr.head.x; vr.rig.position.z += z - vr.head.z; place(); }

/* ---- HTML to canvas ---- */
function paint(x, root, W, H) {
  const o = root.getBoundingClientRect(), walk = (e, al) => {
    const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return; al *= +s.opacity; if (al < .02) return; const r = e.getBoundingClientRect(), X0 = r.left - o.left, Y0 = r.top - o.top; if (Y0 > H || Y0 + r.height < 0) return; x.globalAlpha = al;
    if (!/, 0\)$|transparent/.test(s.backgroundColor)) { x.fillStyle = s.backgroundColor; x.fillRect(X0, Y0, r.width, r.height); }
    const bw = ['Top', 'Right', 'Bottom', 'Left'].map(k => parseFloat(s['border' + k + 'Width']) || 0); if (bw.some(v => v)) { x.fillStyle = s.borderTopColor; x.fillRect(X0, Y0, r.width, bw[0]); x.fillStyle = s.borderRightColor; x.fillRect(X0 + r.width - bw[1], Y0, bw[1], r.height); x.fillStyle = s.borderBottomColor; x.fillRect(X0, Y0 + r.height - bw[2], r.width, bw[2]); x.fillStyle = s.borderLeftColor; x.fillRect(X0, Y0, bw[3], r.height); }
    const p = e.style.getPropertyValue('--p'); if (p) { x.fillStyle = e.style.getPropertyValue('--c'); x.fillRect(X0, Y0, r.width * parseFloat(p) / 100, r.height); }
    if (e.tagName === 'IMG') { if (e.complete && e.naturalWidth) { x.imageSmoothingEnabled = false; if (s.objectFit === 'cover') { const k = Math.max(r.width / e.naturalWidth, r.height / e.naturalHeight), w = r.width / k, h = r.height / k; x.drawImage(e, (e.naturalWidth - w) / 2, (e.naturalHeight - h) / 2, w, h, X0, Y0, r.width, r.height); } else x.drawImage(e, X0, Y0, r.width, r.height); } return; }
    x.font = `${s.fontSize} ${s.fontFamily}`; x.textBaseline = 'middle'; x.textAlign = 'left';
    if (e.tagName === 'INPUT') { if (e.type === 'range') { const k = (e.value - e.min) / (e.max - e.min), y = Y0 + r.height / 2; x.fillStyle = '#3c5a50'; x.fillRect(X0, y - 4, r.width, 8); x.fillStyle = '#7dffb2'; x.fillRect(X0, y - 4, r.width * k, 8); x.fillRect(X0 + (r.width - 16) * k, y - 14, 16, 28); } else { x.fillStyle = e.value ? s.color : '#7d8a80'; x.fillText(e.value || e.placeholder, X0 + 14, Y0 + r.height / 2); } return; }
    for (const n of e.childNodes) { if (n.nodeType === 1) { walk(n, al); x.globalAlpha = al; x.font = `${s.fontSize} ${s.fontFamily}`; } else if (n.nodeType === 3 && n.data.trim()) { const g = document.createRange(); for (const w of n.data.matchAll(/\S+/g)) { g.setStart(n, w.index); g.setEnd(n, w.index + w[0].length); const q = g.getBoundingClientRect(), a = q.left - o.left, b = q.top - o.top + q.height / 2; if (b < -20 || b > H + 20) continue; if (s.textShadow !== 'none') { x.fillStyle = '#000'; x.fillText(w[0], a + 2, b + 2); } x.fillStyle = s.color; x.fillText(w[0], a, b); } } }
  }; walk(root, 1); x.globalAlpha = 1;
}
let hudT = 0, panT = 0, wasOpen = false; const hf = new V3(), up = new V3(0, 1, 0);
/** Draw the HUD and any open menu, and point at the menu. Returns true while a menu has the trigger. */
export function vrUI(dt, open, rip) {
  const H = $('panel'), isOpen = !!open, h = vr.R.ok ? vr.R : vr.L;
  if ((hudT -= dt) < 0) { hudT = .12; hudP.x.clearRect(0, 0, HW, HH); if (!isOpen) paint(hudP.x, $('hud'), HW, HH); const o = $('hud'); for (const i of ['toast', 'talk']) { const e = $(i); if (!e.hidden && +getComputedStyle(e).opacity > .02) { const r = e.getBoundingClientRect(); hudP.x.save(); hudP.x.translate(r.left, r.top); paint(hudP.x, e, HW, HH); hudP.x.restore(); } } hudP.t.needsUpdate = true; }
  hudP.visible = true; const d = new V3(0, -.12, -1.75).applyQuaternion(vr.hq).add(vr.head); if (hf.distanceTo(d) > 2.5) hf.copy(d); hf.lerp(d, 1 - Math.exp(-dt * 7)); hudP.position.copy(hf); hudP.lookAt(vr.head);
  if (isOpen && !wasOpen) { const y = vr.yaw; panP.position.set(vr.head.x + Math.sin(y) * 1.35, vr.head.y - .12, vr.head.z + Math.cos(y) * 1.35); panP.lookAt(vr.head.x, vr.head.y - .12, vr.head.z); panT = 0; hudP.t.needsUpdate = true; } wasOpen = isOpen; panP.visible = isOpen; vr.hit = null; let len = 3;
  if (isOpen) {
    panP.updateMatrixWorld(true); const inv = panP.matrixWorld.clone().invert(), a = h.ray.clone().applyMatrix4(inv), b = h.dir.clone().transformDirection(inv); if (h.ok && b.z < -.01) { const t = -a.z / b.z, u = (a.x + b.x * t) / 1.24 + .5, v = .5 - (a.y + b.y * t) / 1.55; if (t > 0 && u > 0 && u < 1 && v > 0 && v < 1) { len = t; const o = H.getBoundingClientRect(), px = o.left + u * PW, py = o.top + v * PH; vr.hit = { u: u * PW, v: v * PH, e: [...H.querySelectorAll('button,input')].find(e => { const r = e.getBoundingClientRect(); return !e.disabled && px >= r.left && px <= r.right && py >= r.top && py <= r.bottom; }) || null, px }; } }
    H.scrollTop += (Math.abs(vr.R.ax[1]) > .2 ? vr.R.ax[1] : 0) * dt * 900;
    if ((panT -= dt) < 0) { panT = .09; const x = panP.x; x.fillStyle = '#13201d'; x.fillRect(0, 0, PW, PH); paint(x, H, PW, PH); if (H.scrollHeight > H.clientHeight + 4) { x.fillStyle = '#0a1311'; x.fillRect(PW - 12, 0, 12, PH); x.fillStyle = '#7dffb2'; x.fillRect(PW - 12, H.scrollTop / H.scrollHeight * PH, 12, H.clientHeight / H.scrollHeight * PH); } if (vr.hit) { if (vr.hit.e) { const o = H.getBoundingClientRect(), r = vr.hit.e.getBoundingClientRect(); x.strokeStyle = '#ffc23a'; x.lineWidth = 5; x.strokeRect(r.left - o.left - 2, r.top - o.top - 2, r.width + 4, r.height + 4); } x.fillStyle = '#ffc23a'; x.fillRect(vr.hit.u - 5, vr.hit.v - 5, 10, 10); } panP.t.needsUpdate = true; }
  }
  laser.visible = h.ok; laser.position.copy(h.ray); laser.quaternion.copy(h.rq); laser.scale.z = len;
  if (!ripP) { ripP = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .85), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(rip), transparent: true, depthTest: false })); ripP.material.map.magFilter = ripP.material.map.minFilter = THREE.NearestFilter; ripP.material.map.generateMipmaps = false; ripP.renderOrder = 3; vr.ui.add(ripP); } ripP.visible = !!vr.ripping; if (vr.ripping) { ripP.material.map.needsUpdate = true; ripP.position.set(0, 0, -.62).applyQuaternion(vr.hq).add(vr.head); ripP.quaternion.copy(vr.hq); }
  return isOpen;
}
export function clickPanel() { const t = vr.hit; if (!t || !t.e) return; panT = 0; if (t.e.tagName === 'INPUT') { if (t.e.type === 'range') { const r = t.e.getBoundingClientRect(), k = Math.max(0, Math.min(1, (t.px - r.left) / r.width)); t.e.value = +t.e.min + k * (t.e.max - t.e.min); t.e.dispatchEvent(new Event('input')); } else t.e.focus(); } else t.e.click(); }
export function drawVR(scene, over) {
  const c = U.uFogC.value, g = v => Math.pow(v * 1.35, .88); renderer.setClearColor(new THREE.Color(g(c.x), g(c.y), g(c.z)), 1); renderer.clear(); renderer.render(scene, vr.cam); renderer.render(over, vr.cam); renderer.clearDepth(); renderer.render(vr.ui, vr.cam);
}
