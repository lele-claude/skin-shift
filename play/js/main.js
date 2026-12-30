// Skin Shift: input, camera, drawing, HUD and the link between the room and the shift.
import { THREE, renderer, view, resize, draw, drawTo, cctv, post, U, Geo, mat } from './psx.js';
import { world, NAV, STORES } from './worlds.js';
import { Human, item, ITEMS, purger, TELLS, HATS, FACES } from './models.js';
import { T, m, canvas, toTex, rng } from './textures.js';
import * as snd from './audio.js';
import { net, connect, join, put, others, myId, newCode, web, setPublic, invited } from './net.js';
import { vr, bits, gloves, vrSupported, enterVR, readPoses, moveHead, pressed, buzz, vrUI, clickPanel, drawVR } from './vr.js';
import { voice, setMode, listen } from './voice.js';
import { Sim, C, SHIFT } from './sim.js';
import { $, el, show, close, open, toast, itemPic, COLORS } from './ui.js';
const V3 = THREE.Vector3, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), str = (s, n) => typeof s === 'string' ? s.slice(0, n) : '', num = v => Number.isFinite(v) ? v : 0;
const sfx = snd.sfx, touch = matchMedia('(pointer:coarse)').matches;

/* ---------- saved settings ---------- */
const me = { n: 'Worker ' + (10 + Math.random() * 89 | 0), u: COLORS[Math.random() * 10 | 0], h: 'cap', f: 'none', vol: .8, sens: 1, res: 320, gore: 1, pub: 0, sd: 1 + Math.random() * 9999 | 0 };
try { const s = JSON.parse(localStorage.getItem('skinshift') || '{}'); for (const k in me) if (typeof s[k] === typeof me[k]) me[k] = s[k]; } catch { }

/* ---------- state ---------- */
let W = null, joinT = Date.now(), cfg = { m: 'reg', s: 'food', n: 1, p: '' }, sim = null, simAcc = 0, seq = 0, acts = [], spot = null, entered = false;
const P = { x: 0, z: 3.6, yaw: 0, pitch: 0, carry: [], dead: 0, spec: false, bob: 0, purge: 0, cool: 0, zoom: 0, st: 0 }, keys = {}, avatars = new Map(), custs = new Map();
let lastFx = 0, subT = 0, noLock = touch, death = null, shake = 0, flash = 0, lastShown = '', spec = null, pmAge = 0;
const over = new THREE.Scene(), gun = purger(), tray = new THREE.Group(); over.add(gun, tray, bits); bits.visible = false;
const app = {
  id: myId, me, G: null, missed: null, shots: {}, col: c => COLORS.includes(c) ? c : COLORS[0],
  save() { try { localStorage.setItem('skinshift', JSON.stringify(me)); } catch { } snd.volume(me.vol); if (view.h !== me.res) { view.h = me.res; resize(); } podKey = ''; push(); },
  players() { const L = others(net.room).filter(p => num(p.t)).map(p => ({ id: str(p.id, 12), n: str(p.n, 16) || 'Worker', u: p.u, t: p.t, raw: p })); return [{ id: myId, n: me.n, u: me.u, t: joinT }, ...L].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)); },
  hostId() { const g = others(net.room).find(p => p.g); return sim ? myId : g ? g.id : app.players()[0].id; },
  isHost: () => app.hostId() === myId, isGHost: () => !!sim, playing: () => !!app.G,
  cfg() { if (app.isHost()) return cfg; const h = others(net.room).find(p => p.id === app.hostId()); const c = h && h.cfg; return c && STORES[c.s] ? { m: c.m === 'not' ? 'not' : 'reg', s: c.s, n: clamp(num(c.n) | 0, 1, 5), p: str(c.p, 12) } : cfg; },
  setCfg(o) { if (!app.isHost()) return; Object.assign(cfg, o); push(); },
  rooms() { const seen = new Set([net.code]); return others(net.lobby).map(p => p.open).filter(r => r && /^[a-z0-9]{4}$/.test(r.c) && !seen.has(r.c) && seen.add(r.c)).map(r => ({ c: r.c, n: str(r.n, 16), k: num(r.k), ph: !!r.ph })).slice(0, 20); },
  async setVoice(k) { me.vm = k; const ok = await setMode(k); if (!ok) toast(voice.err, 4000); },
  async enter(code) { if (sim) { sim = null; } if (app.G) endPlay(); avatars.forEach(dropA); avatars.clear(); joinT = Date.now(); acts = []; close(); spot = null; toast('Joining room ' + code.toUpperCase()); keepCode(code); const ok = await join(code); push(); if ((net.live || web()) && !ok) toast('Could not reach that room. You can still play alone.', 4000); else toast('You are in room ' + code.toUpperCase()); spawnLab(); lock(); },
  setPub(v) { me.pub = v; setPublic(v); infoKey = ''; app.save(); },
  canVR: false, inVR: () => vr.on,
  async vr() { if (vr.on) { vr.s.end(); return; } try { await enterVR(me.res); noLockBefore = noLock; close(); spot = null; if (locked()) document.exitPointerLock(); toast('Left stick moves, right stick turns. The trigger picks things in the lab. On shift, right grip uses and the trigger purges.', 7000); } catch (e) { toast('VR could not start: ' + (e && e.message || 'no headset found'), 5000); } },
  start() {
    const ps = app.players(); if (!app.isHost()) return; if (cfg.m === 'not' && ps.length < 2) { toast('Not yourself needs at least 2 players in the room.'); return; }
    const imp = cfg.m === 'not' ? (ps.some(p => p.id === cfg.p) ? cfg.p : ps[Math.random() * ps.length | 0].id) : null; sim = new Sim({ mode: cfg.m, store: cfg.s, night: cfg.n, players: ps.length, monster: imp, dur: app.dur || SHIFT }); simAcc = 0; app.missed = null; pushG(); apply(sim.snap());
  },
  again() { if (app.G.r && app.G.r.w && cfg.m === 'reg') cfg.n = Math.min(5, app.G.n + 1); sim = null; app.start(); }, toLab() { sim = null; endPlay(); push(); },
  leaveShift() { if (sim) return app.toLab(); app.enter(newCode()); }, closePanel() { close(); spot = null; lock(); },
};
if (location.hostname === 'localhost') window.app = Object.assign(app, { P, keys, custs, avatars, act, net, sim: () => sim, view, W: () => W, voice, vr3: () => vr });

/* ---------- network ---------- */
let infoKey = '';
function push() {
  const spd = { id: myId, t: joinT, n: me.n, u: me.u, h: me.h, f: me.f, sd: me.sd, w: W ? W.id : 'lab', p: [P.x, P.z, P.yaw, P.pitch].map(v => Math.round(v * 100) / 100), k: P.carry.join('.'), a: acts, tk: voice.talking ? 1 : 0, cfg }; if (!sim) spd.g = null; put(net.room, spd);
  const info = app.isHost() && (!web() || me.pub) ? { c: net.code, n: me.n, k: app.players().length, ph: app.G ? 1 : 0 } : null, k = net.kind + JSON.stringify(info); if (k !== infoKey) { infoKey = k; put(net.lobby, { id: myId, open: info }); }
}
function pushG() { if (sim) put(net.room, { g: sim.snap() }); }
function act(...a) { acts.push([++seq, app.G.id, ...a]); if (acts.length > 6) acts.shift(); push(); }
function people() { const o = { [myId]: { x: P.x, z: P.z, yaw: P.yaw, acts } }; for (const p of others(net.room)) if (Array.isArray(p.p)) o[str(p.id, 12)] = { x: num(p.p[0]), z: num(p.p[1]), yaw: num(p.p[2]), acts: Array.isArray(p.a) ? p.a : [] }; return o; }
let lastTick = performance.now(), tickN = 0;
setInterval(() => {
  const now = performance.now(), dt = Math.min(1.2, (now - lastTick) / 1000); lastTick = now; if (!entered) return; tickN++;
  if (sim) { const Q = people(); for (let a = dt; a > 0; a -= .05) sim.step(Math.min(.05, a), Q); const s = sim.snap(); if (tickN % 2) put(net.room, { g: s }); apply(s); }
  else { const h = others(net.room).find(p => p.g && typeof p.g === 'object' && Array.isArray(p.g.q)); if (h) apply(h.g); else if (app.G) { endPlay(); toast('The shift was closed.'); } }
  if (tickN % 2) push();
}, 50);

/* ---------- worlds ---------- */
function setWorld(id) { if (W && W.id === id) return; if (W) W.dispose(); avatars.forEach(dropA); avatars.clear(); pod = null; podKey = ''; W = world(id); W.use(); snd.ambience(entered ? id : null); $('store').textContent = STORES[id] ? STORES[id].shop : ''; }
function spawnLab() { P.x = (Math.random() - .5) * 2; P.z = 3.7; P.yaw = PI; P.pitch = 0; P.carry = []; P.dead = 0; }
function endPlay() { app.G = null; custs.forEach(c => dropC(c)); custs.clear(); death = null; lastShown = ''; post.red.value = post.dark.value = post.stat.value = 0; clearRip(); close(); spot = null; setWorld('lab'); spawnLab(); $('tickets').replaceChildren(); $('note').textContent = ''; push(); lock(); }
function beginPlay(g) { custs.forEach(dropC); custs.clear(); app.G = g; close(); spot = null; death = null; clearRip(); post.red.value = post.dark.value = 0; P.dead = 0; P.carry = []; P.purge = 0; lastShown = ''; app.missed = null; const late = g.c > 5; lastFx = late ? Math.max(0, ...g.f.map(f => f[0])) : 0; if (W && W.id === g.s) { W.dispose(); W = null; } setWorld(g.s); W.inter.forEach(i => delete i.t0); if (isPM()) { P.x = 4; P.z = 12.5; P.yaw = PI; } else { P.x = [-1.8, .2, -4, 2.6, -5.4, 3.4][app.players().findIndex(p => p.id === myId) % 6] ?? 0; P.z = -3.4; P.yaw = 0; } P.pitch = 0; sfx('start'); toast(isPM() ? 'You are the imposter' : `Night ${g.n}. Survive until 6 AM.`, 4000); lock(); push(); }
const isPM = () => !!(app.G && app.G.mo && app.G.mo.p === myId), myCust = () => app.G && app.G.q.find(q => q[11] === myId);

/* ---------- snapshots ---------- */
const LINES = [o => `Hey. ${o}.`, o => `Can I get ${o}?`, o => `${o}. Please.`, o => `Long night, huh? ${o}.`, o => `I will have ${o}.`, o => `Um, ${o}, thanks.`, o => `They told me to ask for ${o}.`, o => `${o}. I am so hungry.`, o => `You look warm in there. ${o}.`, o => `Is it just you tonight? ${o}.`];
const and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
function say(who, s, t = 4.5) { $('sub').replaceChildren(el('em', {}, who + ': '), s); subT = t; }
function apply(g) {
  if (typeof g.id !== 'string' || !STORES[g.s]) return; if (!app.G || app.G.id !== g.id) beginPlay(g); app.G = g; const ids = new Set();
  for (const q of g.q) {
    if (!Array.isArray(q)) continue; ids.add(q[0]); let c = custs.get(q[0]);
    if (!c) { const tells = str(q[2], 60).split('.').filter(k => TELLS[k]); c = { id: q[0], tells, h: new Human({ seed: num(q[1]), tells }), x: num(q[4]), z: num(q[5]), yaw: num(q[6]), st: q[3], mine: q[11] === myId }; W.scene.add(c.h.group); custs.set(q[0], c); }
    c.q = q; c.st = q[3];
  }
  for (const [k, c] of custs) if (!ids.has(k)) { dropC(c); custs.delete(k); }
  for (const f of Array.isArray(g.f) ? g.f : []) if (Array.isArray(f) && f[0] > lastFx) { lastFx = f[0]; fx(f.slice(1)); }
  if (g.ph === 'end' && lastShown !== g.id) { lastShown = g.id; const w = isPM() ? !g.r.w : g.r.w; sfx(w ? 'win' : 'lose'); unlock(); show('result', app); }
}
function fx([k, a, b, d]) {
  const c = custs.get(k === 'kill' || k === 'ms' ? b : a), at = c ? [c.x, c.z] : [];
  if (k === 'in') sfx('chime', 4, 5);
  if (k === 'or' && c) { const it = c.q[7].split('.').filter(i => ITEMS[i]).map(i => ITEMS[i][0].toLowerCase()); c.h.babble = 1.4; snd.babble(c.q[1], ...at, 5 + it.length * 3, false); if (!c.mine && Math.hypot(c.x - P.x, c.z - P.z) < 12) { const s = LINES[c.q[1] % LINES.length](and(it)); say('Customer', s.replace(/(^|[.?!] )([a-z])/g, (_, p, l) => p + l.toUpperCase())); } }
  if (k === 'sv') sfx('cash', ...at); if (k === 'ty' && c) { c.h.babble = .5; if (Math.hypot(c.x - P.x, c.z - P.z) < 6) say('Customer', 'Thanks. Stay safe.', 2.5); }
  if (k === 'ang') { sfx('angry', ...at); say('Customer', 'Forget it. I am leaving.', 3); }
  if (k === 'zap') { sfx('zap', ...at); flash = .5; if (c) c.zap = 1; toast(b ? 'Monster purged' : 'That was a real person. Strike ' + app.G.x + ' of 3.', 2600); if (!b) sfx('deny'); }
  if (k === 'rev') { sfx('reveal', ...at); shake = 1; if (!isPM()) post.stat.value = 1; }
  if (k === 'ms' && a === myId) { P.x = 4 + Math.random() - .5; P.z = 11.5; P.yaw = PI; P.pitch = 0; pmAge = 0; push(); toast('New skin. Walk in like a customer.', 4000); }
  if (k === 'mz' && a === myId) { post.stat.value = 1; toast('They got you. Finding another skin.', 3500); }
  if (k === 'kill') { const t = str(d, 60).split('.').filter(Boolean); if (a === myId) { app.missed = t; P.dead = 1; P.carry = []; death = { t: 0, cid: b, cuts: [], n: 0, yaw: vr.on ? P.yaw : openSide() }; unlockKeys(); } else { sfx('rip', ...at); setTimeout(() => sfx('rip', ...at), 500); setTimeout(() => sfx('snarl', ...at), 900); const v = app.players().find(p => p.id === a); toast(`${v ? v.n : 'A worker'} was skinned`, 3000); if (!app.missed) app.missed = t; if (c) blood(...at); } }
}
function blood(x, z) { if (!me.gore) return; const g = new Geo().color('#5a0a08'); for (let i = 0; i < 9; i++) g.at(x + (Math.random() - .5) * 1.4, .008 + i * .0004, z - .4 + (Math.random() - .5) * 1.4, 0, Math.random() * 6).loft([[0, .1 + Math.random() * .3, .1 + Math.random() * .2], [.001, .001, .001]], 7); W.scene.add(g.mesh(m('white', { two: true }))); }
const dropC = c => { W.scene.remove(c.h.group); c.h.dispose(); }, dropA = a => { a.h.group.parent?.remove(a.h.group); a.tag.geometry.dispose(); a.tag.material.uniforms.map.value.dispose(); a.h.dispose(); };

/* ---------- other players ---------- */
function syncAvatars(dt, t) {
  const on = new Set(), G = app.G; for (const p of others(net.room)) {
    const id = str(p.id, 12); if (!Array.isArray(p.p) || p.w !== W.id || (G && G.mo && G.mo.p === id)) continue; on.add(id); const hat = HATS.some(h => h[0] === p.h) ? p.h : 'none', face = FACES.some(h => h[0] === p.f) ? p.f : 'none', key = [app.col(p.u), hat, face, num(p.sd), str(p.n, 16)].join('|'); let a = avatars.get(id);
    if (!a || a.key !== key) { if (a) dropA(a); a = { key, x: num(p.p[0]), z: num(p.p[1]), yaw: num(p.p[2]), h: new Human({ seed: num(p.sd) || 1, uniform: app.col(p.u), hat, face }), talk: 0 }; const n = str(p.n, 16) || 'Worker'; a.tag = new Geo().quad([-.5, 0, 0], [1, 0, 0], [0, .2, 0]).mesh(mat(toTex(canvas(160, 32, x => { x.font = '26px "Jersey 10",monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000'; x.fillText(n, 82, 18); x.fillStyle = '#e9e2c8'; x.fillText(n, 80, 16); }), false), { glow: 1, two: true })); a.tag.position.y = 2.12; a.h.group.add(a.tag); W.scene.add(a.h.group); avatars.set(id, a); }
    const dead = G && G.d.includes(id), k = 1 - Math.exp(-dt * 10), dx = num(p.p[0]) - a.x, dz = num(p.p[1]) - a.z; if (Math.hypot(dx, dz) > 4) { a.x += dx; a.z += dz; } if (!dead) { a.x += dx * k; a.z += dz * k; } a.yaw += wrap(num(p.p[2]) - a.yaw) * k; const sp = dead ? 0 : Math.hypot(dx, dz) * 10; a.h.speed = sp < .12 ? 0 : Math.min(4, sp); a.h.group.position.set(a.x, 0, a.z); a.h.group.rotation.y = a.yaw; a.h.pose = dead ? 'dead' : p.k ? 'counter' : 'idle'; a.h.thrash = dead && [...custs.values()].some(c => (c.st === C.FEED || c.st === C.PMK) && c.q[10] === id); a.h.look = dead ? null : new V3(a.x + Math.sin(a.yaw) * 3, 1.6 + Math.tan(clamp(num(p.p[3]), -1.2, 1.2)) * 3, a.z + Math.cos(a.yaw) * 3); if (a.talk > 0) { a.talk -= dt; a.h.babble = .1; } a.tag.visible = !dead; a.tag.rotation.y = Math.atan2(view.cam.position.x - a.x, view.cam.position.z - a.z) - a.yaw; a.h.update(dt, t);
  } for (const [id, a] of avatars) if (!on.has(id)) { dropA(a); avatars.delete(id); }
}
function syncCust(dt, t) {
  let door = false; const eye = view.cam.position; for (const c of custs.values()) {
    const q = c.q, k = 1 - Math.exp(-dt * 11), dx = num(q[4]) - c.x, dz = num(q[5]) - c.z; if (Math.hypot(dx, dz) > 5) { c.x += dx; c.z += dz; } else { c.x += dx * k; c.z += dz * k; } c.yaw += wrap(num(q[6]) - c.yaw) * k; const sp = Math.hypot(dx, dz) * 11, h = c.h; h.speed = sp < .15 ? 0 : Math.min(5, sp); let y = death && death.cid === c.id ? (vr.on ? .16 : -.62) : 0; if (c.st === C.CHASE && c.z > -2.2 && c.z < -.9) y = 1.02;
    h.pose = q[12] ? 'hands' : c.st === C.ORDER || c.st === C.PMO ? 'counter' : c.st === C.REVEAL ? 'reveal' : [C.CHASE, C.FEED, C.PMK].includes(c.st) ? 'attack' : c.st === C.ZAP ? 'dead' : 'idle'; h.thrash = c.st === C.ZAP; c.y = (c.y || 0) + (y - (c.y || 0)) * k; h.group.position.set(c.x, c.y, c.z); h.group.rotation.y = c.yaw; const near = Math.hypot(eye.x - c.x, eye.z - c.z); h.look = near < 5.5 && c.st !== C.ZAP ? eye.clone() : null; if (c.st === C.ZAP) { const s = Math.max(.01, h.mat.uniforms.tint.value.g - dt * .3); h.mat.uniforms.tint.value.setRGB(s * .7, s, s * .6); }
    h.group.visible = !(c.mine && c.st !== C.PMK) && !(c.mine); h.update(dt, t); if (Math.hypot(c.x - 4, c.z - 6) < 2.1) door = true; if ((c.st === C.CHASE || c.st === C.FEED) && Math.random() < dt * 1.5) sfx('snarl', c.x, c.z);
  } if (Math.hypot(P.x - 4, P.z - 6) < 2) door = true; W.doorWant = door ? 1 : 0;
}
let pod = null, podKey = '';
function syncPod(dt, t) { if (!W.pod) return; const k = [me.u, me.h, me.f].join(); if (k !== podKey) { if (pod) { W.scene.remove(pod.group); pod.dispose(); } pod = new Human({ seed: me.sd, uniform: me.u, hat: me.h, face: me.f }); W.scene.add(pod.group); podKey = k; } pod.group.position.set(...W.pod); pod.group.rotation.y = open === 'cosm' ? -.9 + Math.sin(t * .6) * .8 : t * .4; pod.look = open === 'cosm' ? view.cam.position.clone() : null; pod.update(dt, t); }

/* ---------- lab screens ---------- */
let scrT = 0; function screens() {
  if (!W.scr1) return; const { x, W: w, H: h, t } = W.scr1, L = (s, X, Y, f, c = '#7dffb2', a = 'left') => { x.textAlign = a; x.font = f + 'px "Jersey 10",monospace'; x.fillStyle = c; x.fillText(s, X, Y); }; x.fillStyle = '#04120c'; x.fillRect(0, 0, w, h); L('STAFF SYSTEM', 12, 26, 24); x.fillStyle = '#7dffb2'; x.fillRect(12, 32, w - 24, 2); L('Name   ' + me.n, 12, 58, 22, '#e9e2c8'); L('Room   ' + (net.code || '----').toUpperCase(), 12, 82, 22, '#e9e2c8'); L('Voice  ' + { ptt: 'Push to talk', open: 'Open mic', off: 'No mic' }[voice.mode], 12, 106, 22, '#e9e2c8'); L('Uniform', 12, 130, 22, '#e9e2c8'); x.fillStyle = me.u; x.fillRect(82, 116, 60, 16); L('Other rooms: ' + app.rooms().length, 12, 156, 22, '#ffc23a'); if (performance.now() % 1000 < 500) L('> USE COMPUTER_', 12, 186, 22); x.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < h; i += 4) x.fillRect(0, i, w, 1); t.needsUpdate = true;
  const s = W.scr2, c = app.cfg(), ps = app.players(); { const x = s.x, Q = (z, X, Y, f, k, a = 'left') => { x.textAlign = a; x.font = f + 'px "Jersey 10",monospace'; x.fillStyle = k; x.fillText(z, X, Y); }; x.fillStyle = '#0a0d14'; x.fillRect(0, 0, s.W, s.H); const im = shotsImg[c.s]; if (im) x.drawImage(im, 0, 0, 250, 176); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, 126, 250, 50); Q(STORES[c.s].name, 12, 162, 40, '#fff'); Q('Tonight', 270, 32, 28, '#ffc23a'); Q(c.m === 'not' ? 'Not yourself' : 'Regular', 270, 72, 46, c.m === 'not' ? '#ff5a42' : '#7dffb2'); Q('Night ' + c.n, 270, 104, 30, '#e9e2c8'); Q(ps.length + (ps.length === 1 ? ' player' : ' players'), 270, 134, 30, '#e9e2c8'); Q(ps.map(p => p.n).join(', ').slice(0, 34), 270, 160, 20, '#a9a88f'); s.t.needsUpdate = true; }
}
const shotsImg = {};
function shots() { const keepH = W; for (const k in STORES) { const w = world(k); w.use(); for (let i = 0; i < 3; i++) w.tick(.05, 1); const h = [0, 1].map(i => { const q = new Human({ seed: 21 + i * 9 }); q.group.position.set(NAV.reg[i], 0, NAV.regZ); q.group.rotation.y = PI; for (let j = 0; j < 20; j++) q.update(.05, 1); w.scene.add(q.group); return q; }), rt = new THREE.WebGLRenderTarget(320, 220), cam = new THREE.PerspectiveCamera(62, 320 / 220, .1, 50); cam.position.set(4.6, 1.9, 4.6); cam.lookAt(-1.6, 1.1, -2.4); w.scene.updateMatrixWorld(); drawTo(rt, w.scene, cam); const px = new Uint8Array(320 * 220 * 4); renderer.readRenderTargetPixels(rt, 0, 0, 320, 220, px); const cv = canvas(320, 220, x => { const im = x.createImageData(320, 220); for (let y = 0; y < 220; y++) for (let i = 0; i < 1280; i++) im.data[y * 1280 + i] = (i & 3) === 3 ? 255 : Math.min(255, px[(219 - y) * 1280 + i] * 1.5); x.putImageData(im, 0, 0); }); shotsImg[k] = cv; app.shots[k] = cv.toDataURL(); h.forEach(q => q.dispose()); w.dispose(); rt.dispose(); } keepH && keepH.use(); }

/* ---------- input ---------- */
const cv = renderer.domElement; document.body.prepend(cv); const locked = () => document.pointerLockElement === cv;
let noLockBefore = false; function lock() { if (vr.on || noLock || !entered || open) return; try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(e => { if (e && e.name !== 'InvalidStateError' && !locked() && e.name === 'SecurityError') { noLock = true; } }); } catch { noLock = true; } }
function unlock() { unlockKeys(); if (locked()) document.exitPointerLock(); } function unlockKeys() { for (const k in keys) keys[k] = false; }
document.addEventListener('pointerlockerror', () => { if (++lockFail > 2) { noLock = true; toast('Drag with the mouse to look around.'); } }); let lockFail = 0;
document.addEventListener('pointerlockchange', () => { spike = null; lockedAt = performance.now(); if (locked()) lockFail = 0; else if (vr.on) { } else if (entered && !open && !noLock && !P.dead) { unlockKeys(); show('pause', app); } });
const look = (dx, dy) => { if (death || open) return; const k = .0024 * me.sens * (P.zoom > .5 ? .42 : 1); P.yaw = wrap(P.yaw - dx * k); P.pitch = clamp(P.pitch - dy * k, -1.35, 1.35); };
// Browsers sometimes report one huge false jump during fast mouse movement. Hold back any sudden spike
// until the next move: a real flick carries on the same way, a false jump does not and is dropped.
let spike = null, avgMove = 0, lastMove = 0, lockedAt = 0;
function mouseLook(dx, dy, now = performance.now()) {
  const size = Math.hypot(dx, dy), turn = (x, y, n) => { const k = Math.min(1, 300 / (n || 1)); look(x * k, y * k); avgMove = avgMove * .6 + Math.min(n, 300) * .4; };
  if (!size || now - lockedAt < 60) return; if (now - lastMove > 120) avgMove = 0; lastMove = now;
  if (spike) { const s = spike; spike = null; if (now - s.t < 80 && size > s.n * .35 && dx * s.x + dy * s.y > 0) turn(s.x, s.y, s.n); }
  if (size > 150 && size > avgMove * 3 + 60) spike = { x: dx, y: dy, n: size, t: now }; else turn(dx, dy, size);
}
document.addEventListener('mousemove', e => { if (locked()) mouseLook(e.movementX, e.movementY); else if (noLock && !touch && e.buttons & 1 && e.target === cv) mouseLook(e.movementX * 1.6, e.movementY * 1.6); });
let downAt = 0; cv.addEventListener('mousedown', e => { if (!entered || touch) return; if (!locked() && !noLock) { lock(); return; } if (e.button === 2) keys.look = true; if (e.button === 0) { downAt = performance.now(); if (locked()) { if (app.G) keys.purge = true; else use(); } } }); addEventListener('mouseup', e => { if (e.button === 0) keys.purge = false; if (e.button === 2) keys.look = false; }); addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('click', () => { if (noLock && !touch && performance.now() - downAt < 200) use(); });
const KM = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run', KeyF: 'purge', KeyV: 'talk', KeyC: 'look' };
addEventListener('keydown', e => { if (/INPUT/.test(e.target.tagName) && e.target.type === 'text') { if (e.key === 'Escape') e.target.blur(); return; } if (!entered) return; if (e.code === 'KeyV') { voice.ptt = true; } if (e.code === 'Escape' && open && open !== 'result') { app.closePanel(); return; } if (open) return; if (e.code === 'Escape' && noLock) { show('pause', app); return; } const k = KM[e.code]; if (k) { keys[k] = true; e.preventDefault(); } if (e.repeat) return; if (e.code === 'KeyE') use(); if (e.code === 'KeyQ') hands(); });
addEventListener('keyup', e => { const k = KM[e.code]; if (k) keys[k] = false; if (e.code === 'KeyV') voice.ptt = false; }); addEventListener('blur', () => { unlockKeys(); voice.ptt = false; }); addEventListener('resize', resize);
const stick = { x: 0, y: 0, id: null, X: 0, Y: 0 };
if (touch) {
  document.body.classList.add('touch'); let lk = null; const nub = $('stick').firstElementChild;
  cv.addEventListener('pointerdown', e => { if (!entered || open) return; if (e.clientX < innerWidth * .42 && e.clientY > innerHeight * .4 && stick.id == null) { stick.id = e.pointerId; stick.X = e.clientX; stick.Y = e.clientY; } else if (!lk) lk = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', e => { if (e.pointerId === stick.id) { const x = clamp((e.clientX - stick.X) / 46, -1, 1), y = clamp((e.clientY - stick.Y) / 46, -1, 1); stick.x = x; stick.y = y; nub.style.transform = `translate(${x * 40}px,${y * 40}px)`; } else if (lk && e.pointerId === lk.id) { look((e.clientX - lk.x) * 2.1, (e.clientY - lk.y) * 2.1); lk.x = e.clientX; lk.y = e.clientY; } });
  const up = e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; nub.style.transform = ''; } if (lk && e.pointerId === lk.id) lk = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  const hold = (id, f) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); f(true); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => f(false)); }; hold('tPurge', v => keys.purge = v); hold('tTalk', v => voice.ptt = v); $('tUse').onclick = () => use(); $('tHands').onclick = () => hands(); $('tLook').onclick = () => { keys.look = !keys.look; }; $('tMenu').onclick = () => { unlockKeys(); show('pause', app); };
}

/* ---------- doing things ---------- */
const eyeY = 1.62, pointer = () => { const h = vr.R.ok ? vr.R : vr.L; return vr.on && h.ok ? { x: h.ray.x, y: h.ray.y, z: h.ray.z, yaw: Math.atan2(h.dir.x, h.dir.z), pitch: clamp(Math.asin(clamp(h.dir.y, -1, 1)), -1.35, 1.35) } : { x: P.x, y: eyeY, z: P.z, yaw: P.yaw, pitch: P.pitch }; }; let aim = null, target = null;
function findAim() {
  aim = target = null; if (P.dead || open) return; const A = pointer(), f = [Math.sin(A.yaw) * Math.cos(A.pitch), Math.sin(A.pitch), Math.cos(A.yaw) * Math.cos(A.pitch)]; let best = 0;
  for (const i of W.inter) { if (isPM()) break; const dx = i.x - A.x, dy = i.y - A.y, dz = i.z - A.z, d = Math.hypot(dx, dy, dz); if (d > (i.r || 2.1)) continue; const c = (dx * f[0] + dy * f[1] + dz * f[2]) / d, s = c - d * .015; if (c > (i.r ? .78 : .9) && s > best) { best = s; aim = i; } }
  const L = isPM() ? [...avatars].filter(([id]) => !app.G.d.includes(id)).map(([id, a]) => ({ id, x: a.x, z: a.z, pl: 1 })) : [...custs.values()]; let bd = isPM() ? 3.3 : 7; for (const c of L) { const dx = c.x - A.x, dz = c.z - A.z, d = Math.hypot(dx, dz), a = Math.abs(wrap(Math.atan2(dx, dz) - A.yaw)); if (d < bd && a < Math.atan2(.38, d) + .02) { const y = A.y + Math.tan(A.pitch) * d; if (y > -.35 && y < 2.4) { bd = d; target = c; } } }
  if (target && !target.pl && aim && aim.kind !== 'bin' && bd < 2.8 && (Math.abs(A.pitch) < .3)) aim = null;
}
const wants = c => c.q[7] ? c.q[7].split('.') : [];
function use() {
  if (open || P.dead || !W) return; if (aim) { const i = aim; if (i.kind === 'ui') { unlock(); spot = W.spots[i.ui]; sfx('click'); show(i.ui, app); return; } if (i.kind === 'bin') { if (P.carry.length) { P.carry = []; sfx('pick'); } return; } if (i.kind === 'item') { if (i.time && !i.t0) { i.t0 = performance.now(); sfx(['soda', 'shake', 'coffee'].includes(i.item) ? 'pour' : 'cook'); return; } if (i.time && !i.ok) return; if (P.carry.length >= 3) { toast('Your hands are full. Use the bin to drop things.'); sfx('deny'); return; } P.carry.push(i.item); i.t0 = 0; i.ok = false; sfx('pick'); push(); return; } }
  if (target && !target.pl) { const w = wants(target), g = P.carry.filter(k => w.includes(k)); if (w.length && Math.hypot(target.x - P.x, target.z - P.z) < 3.1) { if (g.length) { const give = []; for (const k of w) { const i = P.carry.indexOf(k); if (i >= 0) { P.carry.splice(i, 1); give.push(k); } } act('sv', target.id, give.join('.')); } else { toast('You are not carrying anything they asked for.'); sfx('deny'); } } }
}
function hands() { if (target && !target.pl && !P.dead && app.G && Math.hypot(target.x - P.x, target.z - P.z) < 5) { act('hd', target.id); say('You', 'Show me your hands.', 2); } }
function move(dt) {
  let fx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0) + stick.x, fz = (keys.f ? 1 : 0) - (keys.b ? 1 : 0) - stick.y; const L = Math.hypot(fx, fz); if (L > 1) { fx /= L; fz /= L; } if (open || (P.dead && !(vr.on && !death))) fx = fz = 0; const sp = (keys.run || (touch && L > .95) ? 3.7 : 2.3) * (P.zoom > .5 ? .5 : 1), s = Math.sin(P.yaw), c = Math.cos(P.yaw), vx = (s * fz - c * fx) * sp, vz = (c * fz + s * fx) * sp; const waiting = isPM() && !myCust(); if (!waiting) { P.x += vx * dt; P.z += vz * dt; }
  if (W.id === 'lab' || !isPM()) P.z = Math.min(P.z, 5.55); else { P.z = Math.min(P.z, 13); P.x = clamp(P.x, -8.5, 8.5); }
  for (let k = 0; k < 2; k++) for (const [a, b, d, e] of W.col) { const nx = clamp(P.x, a, d), nz = clamp(P.z, b, e), dx = P.x - nx, dz = P.z - nz, q = Math.hypot(dx, dz), r = .27; if (q >= r) continue; if (q > 1e-4) { P.x = nx + dx / q * r; P.z = nz + dz / q * r; } else { const o = [P.x - a, d - P.x, P.z - b, e - P.z], i = o.indexOf(Math.min(...o)); if (i === 0) P.x = a - r; if (i === 1) P.x = d + r; if (i === 2) P.z = b - r; if (i === 3) P.z = e + r; } }
  const v = Math.hypot(vx, vz) * (waiting ? 0 : 1), pb = P.bob; P.bob += v * dt * 2.7; P.v = v; if (v > .3 && Math.floor(P.bob / PI) !== Math.floor(pb / PI)) sfx('step');
}
/* ---------- VR ---------- */
let armed = true, vx0 = null, vz0 = null, turned = false; function vrStep(dt) {
  const ok = readPoses(xframe); if (!ok) return false; if (vr.fresh || P.x !== vx0 || P.z !== vz0) { vr.fresh = false; moveHead(P.x, P.z, P.yaw); } else { P.x = vr.head.x; P.z = vr.head.z; } P.yaw = vr.yaw; P.pitch = vr.pitch; const { L, R } = vr, dz = v => Math.abs(v) < .15 ? 0 : v;
  stick.x = dz(L.ax[0]); stick.y = dz(L.ax[1]); keys.run = !!L.b[3] || Math.hypot(...L.ax) > .97; if (Math.abs(R.ax[0]) > .65) { if (!turned) { turned = true; moveHead(P.x, P.z, vr.yaw - Math.sign(R.ax[0]) * PI / 6); P.yaw = vr.yaw; } } else if (Math.abs(R.ax[0]) < .35) turned = false;
  const trig = !!(R.b[0] || L.b[0]); if (open) armed = false; else if (!trig) armed = true; // a trigger pull that closed a menu must be released before it can purge
  if (pressed(R, 0) || pressed(L, 0)) { if (open) clickPanel(); else if (!app.G) use(); buzz(R, .3, 30); } if (!open && pressed(R, 1)) { use(); buzz(R, .3, 30); } if (!open && (pressed(R, 4) || pressed(L, 4))) hands(); if (pressed(R, 5) || pressed(L, 5)) { if (open) { if (open !== 'result') app.closePanel(); } else show('pause', app); } keys.purge = !!app.G && trig && armed; voice.ptt = !!L.b[1] || voice.key; keys.look = false; return true;
}
function vrAfter() { moveHead(P.x, P.z); vx0 = P.x = vr.head.x; vz0 = P.z = vr.head.z; }
function vrCamera(dt) {
  const c = view.cam; c.position.copy(vr.head); c.quaternion.copy(vr.hq); c.updateMatrixWorld(); if (death) { const a = custs.get(death.cid); if (a) { a.x = P.x + Math.sin(death.yaw) * .85; a.z = P.z + Math.cos(death.yaw) * .85; a.q[4] = a.x; a.q[5] = a.z; a.yaw = death.yaw + PI; a.q[6] = a.yaw; } } P.zoom = 0; const h = vr.R.ok ? vr.R : { ray: vr.head, dir: c.getWorldDirection(new V3()) }; U.uLamp.value.set(h.ray.x, h.ray.y, h.ray.z, isPM() ? 0 : .55); U.uLampD.value.copy(h.dir); W.eye = vr.head.clone(); snd.ear.x = P.x; snd.ear.z = P.z; snd.ear.yaw = P.yaw; shake = Math.max(0, shake - dt * 1.6);
}
function vrHeld() {
  const { L, R } = vr, work = !P.dead && W.id !== 'lab' && !isPM(); bits.visible = true; gun.visible = work && R.ok; gloves.R.visible = R.ok && !gun.visible; gloves.L.visible = L.ok; gloves.L.position.copy(L.pos); gloves.L.quaternion.copy(L.rq); gloves.R.position.copy(R.pos); gloves.R.quaternion.copy(R.rq); gun.position.copy(R.pos).add(new V3(0, .055, -.06).applyQuaternion(R.rq)); gun.quaternion.copy(R.rq); gun.lamp.material.uniforms.tint.value.set(P.cool > 0 ? '#ff4a2a' : P.purge > 0 && Math.random() < .6 ? '#ffffff' : '#5cff9a'); if (P.purge > 0) buzz(R, .2 + P.purge * .6, 30);
  tray.visible = work && L.ok; fillTray(); tray.position.copy(L.pos).add(new V3(0, .05, -.03).applyQuaternion(L.rq)); tray.quaternion.setFromEuler(new THREE.Euler(0, new THREE.Euler().setFromQuaternion(L.rq, 'YXZ').y, 0));
}
function purge(dt) {
  P.cool = Math.max(0, P.cool - dt); const pm = isPM(), can = target && app.G && !P.dead && !open && (pm ? pmAge > 12 && P.z < 6 : ![C.ZAP, C.FLEE].includes(target.st)); if (keys.purge && can && P.cool <= 0) { if (!P.purge) sfx('charge'); P.purge += dt / (pm ? .45 : .7); if (P.purge >= 1) { P.purge = 0; P.cool = 2.2; keys.purge = armed = false; act(pm ? 'st' : 'pz', target.id); shake = .6; } } else P.purge = Math.max(0, P.purge - dt * 4);
}

/* ---------- death ---------- */
const rip = $('rip'), rx = rip.getContext('2d'); function clearRip() { rip.width = 288; rip.height = 162; rx.setTransform(.6, 0, 0, .6, 0, 0); rx.clearRect(0, 0, 480, 270); } clearRip(); const skinC = new Human({ seed: me.sd, uniform: '#fff' }).skin;
const CUT = [[.75, 120, 130, -.7, 300, 34], [1.25, 350, 120, .75, 310, 36], [1.7, 240, 200, .1, 420, 40], [2.15, 230, 60, -.15, 460, 44], [2.6, 90, 200, -1.2, 330, 60], [2.95, 390, 180, 1.25, 330, 66], [3.25, 240, 135, -.4, 560, 130]];
function openSide() { // face the most open direction so the attacker never ends up inside a wall or the counter
  let best = P.yaw, bs = -9; for (let i = 0; i < 16; i++) { const a = P.yaw + i * PI / 8; let s = Math.cos(a - P.yaw) * .1; for (const d of [.5, .9, 1.4]) { const x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d; if (W.col.some(r => x > r[0] - .25 && x < r[2] + .25 && z > r[1] - .25 && z < r[3] + .25)) s -= 1; } if (s > bs) { bs = s; best = a; } } return best;
}
function deathFx(dt, t) {
  death.t += dt; const d = death; while (d.n < CUT.length && d.t > CUT[d.n][0]) { sfx('rip'); if (d.n % 2 === 0) sfx('snarl'); shake = 1.4; d.cuts.push({ c: CUT[d.n], t: 0, s: d.n * 77 + 5 }); d.n++; }
  rx.clearRect(0, 0, 480, 270); for (const q of d.cuts) { q.t += dt; const [, x, y, a, L, w] = q.c, o = Math.min(1, q.t * 7), r = rng(q.s), N = 18, ed = Array.from({ length: N + 1 }, () => [r(), r()]); rx.save(); rx.translate(x, y); rx.rotate(a); const shape = (k, g) => { rx.beginPath(); for (let i = 0; i <= N; i++) { const p = i / N, h = Math.sin(p * PI) ** .6 * w * .5 * k * o + ed[i][0] * g * o; rx.lineTo((p - .5) * L * o, -h); } for (let i = N; i >= 0; i--) { const p = i / N, h = Math.sin(p * PI) ** .6 * w * .5 * k * o + ed[i][1] * g * o; rx.lineTo((p - .5) * L * o, h); } rx.closePath(); };
    if (me.gore) { rx.fillStyle = skinC; shape(1.35, 12); rx.fill(); rx.fillStyle = '#3c0806'; shape(1.08, 9); rx.fill(); rx.fillStyle = '#8a1a14'; shape(.86, 8); rx.fill(); rx.save(); shape(.86, 8); rx.clip(); for (let i = 0; i < 46; i++) { rx.fillStyle = i % 3 ? 'rgba(214,92,74,.55)' : 'rgba(60,4,4,.6)'; rx.fillRect(-L / 2 + r() * L, -w + r() * w * 2, 24 + r() * 60, 1.6); } rx.restore(); rx.fillStyle = '#6a0f0b'; for (let i = 0; i < 9; i++) { const X = (r() - .5) * L * .8 * o, l = Math.min(1, q.t * .8) * (14 + r() * 46); rx.save(); rx.translate(X, w * .3); rx.rotate(-a); rx.fillRect(0, 0, 2 + r() * 2, l); rx.restore(); } const f = q.t * 1.5; if (f < 1.6) { rx.translate(-L * .15 + f * 40, -f * 20); rx.rotate(-a * f * .5 - f * .9); rx.translate(0, f * f * 120); rx.fillStyle = skinC; shape(.9, 9); rx.fill(); rx.fillStyle = 'rgba(120,20,16,.75)'; shape(.35, 8); rx.fill(); } }
    else { rx.fillStyle = '#000'; for (const k of [-1, 0, 1]) { rx.save(); rx.translate(0, k * w * .5); shape(.22, 2); rx.fill(); rx.restore(); } } rx.restore(); }
  post.red.value = clamp((d.t - .6) / 3, 0, 1) * (me.gore ? 1 : .4); post.dark.value = clamp((d.t - 3.6) / .9, 0, 1); if (d.t > 5) { death = null; clearRip(); post.red.value = 0; const n = [...avatars.keys()].filter(i => !app.G?.d.includes(i)); post.dark.value = n.length ? 0 : 1; if (n.length) toast('You are dead. Watching the others.', 4000); }
}
function camera(dt, t) {
  const c = view.cam; let fov = 70; P.zoom += ((keys.look && !open && !P.dead ? 1 : 0) - P.zoom) * Math.min(1, dt * 9); shake = Math.max(0, shake - dt * 1.6); const sh = () => (Math.random() - .5) * shake * .06;
  if (!entered) { c.position.set(-3.4 + Math.sin(t * .12) * .5, 1.55, 2.4); c.lookAt(-7, 1.45, 3.1 + Math.sin(t * .17) * .4); fov = 52; }
  else if (death) { const a = custs.get(death.cid), k = clamp(death.t / .45, 0, 1), e = k * k; P.yaw += wrap(death.yaw - P.yaw) * Math.min(1, dt * 14); if (a) { a.x = P.x + Math.sin(P.yaw) * .9; a.z = P.z + Math.cos(P.yaw) * .9; a.q[4] = a.x; a.q[5] = a.z; a.yaw = P.yaw + PI; a.q[6] = a.yaw; a.h.group.position.set(a.x, -.62 * k, a.z); const hp = a.h.b.head.getWorldPosition(new V3()); death.pt = clamp(Math.atan2(hp.y - .04 - (eyeY - 1.25), Math.max(.2, Math.hypot(hp.x - P.x, hp.z - P.z))), .2, 1.35); } c.position.set(P.x, eyeY - e * 1.25, P.z); const pt = P.pitch * (1 - k) + k * ((death.pt || .9) + Math.sin(death.t * 9) * .06); c.rotation.set(0, 0, 0, 'YXZ'); c.rotation.set(pt + sh() * 2, P.yaw + PI + sh() * 2, e * .22 + Math.sin(death.t * 5) * .1, 'YXZ'); fov = 66; }
  else if (P.dead) { const L = [...avatars].filter(([i]) => !app.G?.d.includes(i)); if (L.length) { const a = L[Math.floor(t / 14) % L.length][1]; c.position.lerp(new V3(a.x - Math.sin(a.yaw) * 1.6, 2.1, a.z - Math.cos(a.yaw) * 1.6), Math.min(1, dt * 4)); c.lookAt(a.x + Math.sin(a.yaw) * 2, 1.2, a.z + Math.cos(a.yaw) * 2); } }
  else if (spot) { const k = 1 - Math.exp(-dt * 6), side = innerWidth > 900 && open !== 'mission' ? .55 : 0; c.position.lerp(new V3(...spot.p), k); const q = c.quaternion.clone(); c.lookAt(new V3(...spot.l)); if (side) c.rotateY(-.34); const n = c.quaternion.clone(); c.quaternion.copy(q).slerp(n, k); }
  else { const b = Math.min(1, P.v / 2.3); c.position.set(P.x + Math.cos(P.bob) * .012 * b, eyeY + Math.abs(Math.sin(P.bob)) * -.035 * b, P.z); c.rotation.set(P.pitch + sh(), P.yaw + PI + sh(), Math.cos(P.bob) * .004 * b, 'YXZ'); fov = 70 - P.zoom * 43; }
  if (Math.abs(c.fov - fov) > .05) { c.fov += (fov - c.fov) * Math.min(1, dt * 12); c.updateProjectionMatrix(); } c.updateMatrixWorld(); post.zoom.value = P.zoom; const l = c.getWorldDirection(new V3()); U.uLamp.value.set(c.position.x, c.position.y, c.position.z, P.zoom * .75 + (isPM() ? 0 : .1)); U.uLampD.value.copy(l); W.eye = c.position.clone(); snd.ear.x = c.position.x; snd.ear.z = c.position.z; snd.ear.yaw = P.yaw;
}
let trayKey = ''; function fillTray() { const kk = P.carry.join(); if (kk !== trayKey) { trayKey = kk; tray.clear(); P.carry.forEach((id, i) => { const o = item(id); o.position.set((i - 1) * .13 * .9 + .02, 0, i === 1 ? -.05 : 0); o.scale.setScalar(.85); tray.add(o); }); } }
function held(dt, t) {
  bits.visible = false; const show1 = entered && !P.dead && !open && W.id !== 'lab' && !isPM(); gun.visible = tray.visible = show1; if (!show1) return; const c = view.cam, sw = Math.sin(P.bob) * .008, k = P.zoom, asp = Math.min(1, c.aspect / 1.5); gun.position.set((.25 - k * .06) * asp + sw, -.22 - k * .12 + Math.abs(Math.cos(P.bob)) * .008 + P.purge * .03, -.45 - P.purge * .06).applyMatrix4(c.matrixWorld); gun.quaternion.copy(c.quaternion); gun.rotateY(.1); gun.rotateX(.06 + (P.cool > 1.9 ? (P.cool - 1.9) * 1.2 : 0)); gun.lamp.material.uniforms.tint.value.set(P.cool > 0 ? '#ff4a2a' : P.purge > 0 && Math.random() < .6 ? '#ffffff' : '#5cff9a');
  fillTray(); tray.position.set((-.27 + k * .04) * asp + sw, -.27 - k * .1 + Math.abs(Math.cos(P.bob)) * .006, -.56).applyMatrix4(c.matrixWorld); tray.quaternion.copy(c.quaternion); tray.rotateX(.18);
}

/* ---------- HUD ---------- */
const purgeKey = () => noLock && !touch ? 'Hold F' : 'Hold M1'; // without mouse capture, dragging M1 looks around
let tkKey = '', caKey = '', prKey = '';
function hud(dt) {
  const G = app.G; $('hud').hidden = !entered || open || !!death; $('touch').hidden = vr.on || !touch || !entered || !!open || !!P.dead; $('talk').hidden = !voice.talking; $('tTalk').hidden = voice.mode !== 'ptt'; if ((subT -= dt) < 0) $('sub').textContent = ''; $('clock').hidden = $('stats').hidden = $('carry').hidden = !G; let pr = '', bar = 0;
  const K = (k, s) => vr.on ? `[${{ E: app.G ? 'Right grip' : 'Trigger', Q: 'A', 'Hold F': 'Hold trigger', 'Hold M1': 'Hold trigger' }[k] || k}]${s}\n` : touch ? s + '\n' : `[${k}]${s}\n`; if (aim) { if (aim.kind === 'item' && aim.time && !aim.ok) { if (aim.t0) { pr = ITEMS[aim.item][0] + ' is on the way'; bar = (performance.now() - aim.t0) / aim.time / 1000; } else pr = K('E', aim.label); } else if (aim.kind === 'item' && aim.time) pr = K('E', 'Take ' + ITEMS[aim.item][0].toLowerCase()); else if (aim.kind !== 'bin' || P.carry.length) pr = K('E', aim.label); }
  if (target && G) { if (target.pl) { pr = pmAge > 12 ? K(purgeKey(), 'Skin them') : `Too soon. Blend in for ${Math.ceil(12 - pmAge)} s`; } else if (![C.ZAP, C.FLEE].includes(target.st)) { const d = Math.hypot(target.x - P.x, target.z - P.z); if (!aim && d < 3.1 && wants(target).some(k => P.carry.includes(k))) pr += K('E', 'Serve'); if (!touch || vr.on) { if (d < 5 && (target.st < C.REVEAL || target.st >= C.PM)) pr += K('Q', 'Show me your hands'); pr += K(purgeKey(), 'Purge'); } } }
  if (P.purge > 0) bar = P.purge; $('bar').style.opacity = bar > 0 ? 1 : 0; $('bar').firstElementChild.style.width = clamp(bar, 0, 1) * 100 + '%'; $('bar').firstElementChild.style.background = P.purge > 0 ? 'var(--red)' : ''; $('dot').className = P.purge > 0 ? 'bad' : aim || target ? 'on' : ''; if (pr !== prKey) { prKey = pr; $('prompt').replaceChildren(...pr.trim().split('\n').flatMap(s => { const q = s.match(/^\[(.+?)\](.*)$/); return q ? [el('kbd', {}, q[1]), q[2], el('br')] : [s, el('br')]; })); }
  const lab = !G; $('keys').textContent = !lab ? '' : vr.on ? 'Left stick move, right stick turn\nTrigger use, B menu' : 'WASD move, E use\nEsc menu'; if (!G) { $('note').textContent = W.id === 'lab' ? `Room ${net.code.toUpperCase()}, ${app.players().length} here` : ''; return; }
  const mins = G.c / G.dur * 360, h = Math.floor(mins / 60) || 12; $('time').textContent = `${h}:${String(Math.floor(mins % 60 / 5) * 5).padStart(2, '0')} AM`; $('cash').textContent = '$' + G.m; $('strikes').textContent = G.x ? `Strikes ${G.x} of 3` : ''; $('extra').textContent = G.mo ? `Imposter skins left: ${G.mo.l}` : `Purged ${G.k}`; const pm = isPM();
  const tk = pm ? [] : G.q.filter(q => q[7]); const key = tk.map(q => q[0] + q[7]).join('|'); if (key !== tkKey) { tkKey = key; $('tickets').replaceChildren(...tk.map(q => el('div', { class: 'tk', 'data-i': q[0] }, el('b', {}, 'Register ' + (q[9] ? 2 : 1)), el('i'), q[7].split('.').filter(k => ITEMS[k]).map(k => el('span', {}, el('img', { src: itemPic(k), alt: '' }), ITEMS[k][0]))))); } tk.forEach((q, i) => { const b = $('tickets').children[i]?.children[1]; if (b) b.style.cssText = `--p:${clamp(q[8], 0, 1) * 100}%;--c:${q[8] < .3 ? '#c4281f' : '#3a7a4a'}`; });
  const ck = pm ? 'pm' : P.carry.join(); if (ck !== caKey) { caKey = ck; $('carry').replaceChildren(...(pm ? [] : [0, 1, 2].map(i => el('div', {}, P.carry[i] ? el('img', { src: itemPic(P.carry[i]), alt: ITEMS[P.carry[i]][0] }) : '')))); }
  if (pm) { const c = myCust(); $('note').textContent = c ? 'Hide your mistakes:\n' + c[2].split('.').filter(k => TELLS[k]).map(k => TELLS[k][1]).join('\n') + (c[7] ? '\nYou ordered: ' + and(c[7].split('.').map(k => ITEMS[k] ? ITEMS[k][0].toLowerCase() : '')) : '\nStand at a register to order.') : `Growing a new skin: ${G.mo.w}`; } else $('note').textContent = '';
}

/* ---------- loop ---------- */
let xframe = null, prev = performance.now(), T0 = 0, cctvN = 0, beat = 0, dripT = 0;
function frame(now, xf) {
  xframe = xf; const dt = Math.min(.05, (now - prev) / 1000); prev = now; if (!W) return; T0 += dt; const t = T0; U.uT.value = t % 1000; const V = vr.on && !!vr.s; if (V && !vrStep(dt)) return; if (entered) { move(dt); if (V) vrAfter(); findAim(); purge(dt); if (isPM() && myCust()) pmAge += dt; }
  V ? vrCamera(dt) : camera(dt, t); W.tick(dt, t); syncAvatars(dt, t); syncCust(dt, t); syncPod(dt, t); if (death) deathFx(dt, t); V ? vrHeld() : held(dt, t);
  for (const i of W.inter) if (i.kind === 'item' && i.time) { if (i.t0 && !i.ok && now - i.t0 > i.time * 1000) { i.ok = true; sfx('ding', i.x, i.z); } i.mesh.visible = !!i.ok || !!(i.t0 && (now - i.t0) / i.time > 650); }
  if (W.dolls) { const d = view.cam.getWorldDirection(new V3()); for (const h of W.dolls) { const q = h.group.position.clone().sub(view.cam.position).setY(0).normalize(); if (q.dot(d) < .35) { h.look = view.cam.position.clone(); h.update(dt, 0); h.group.position.y = .14; } } }
  post.stat.value = Math.max(0, post.stat.value - dt * .9); flash = Math.max(0, flash - dt); if (flash > 0) U.uAmb.value.set(.6 + flash, 1 + flash * 2, .7 + flash); else U.uAmb.value.set(...W.amb);
  const G = app.G; if (G && !P.dead && !isPM()) { let risk = 0; for (const c of custs.values()) if (c.tells.length && [C.REVEAL, C.CHASE].includes(c.st)) risk = 1; if (risk) post.stat.value = Math.max(post.stat.value, .3); if (risk || G.c / G.dur > .85) { beat -= dt; if (beat < 0) { sfx('heart'); beat = risk ? .42 : .95; } } }
  if (W.cam && ++cctvN % 5 === 0) { const o = [...custs.values()].filter(c => c.st === C.ORDER || c.st === C.PMO); const i = o.length ? o[Math.floor(t / 4) % o.length].q[9] : Math.floor(t / 6) % 2, x = NAV.reg[i ? 1 : 0]; W.cam.position.set(x + 1.95, 1.25, -.1); W.cam.lookAt(x - .1, .86, -.75); W.monitor.visible = false; W.scene.updateMatrixWorld(); drawTo(cctv, W.scene, W.cam); W.monitor.visible = true; }
  if (W.id === 'lab' && now - scrT > 400) { scrT = now; screens(); if (open === 'mission' || open === 'term') { const k = JSON.stringify([app.players().map(p => p.id + p.n + p.u), app.rooms(), app.cfg(), app.hostId()]); if (k !== panelKey) { panelKey = k; if (document.activeElement?.type !== 'text') show(open, app, true); } } }
  listen(id => { const a = avatars.get(id); if (a) return [a.x, a.z]; for (const c of custs.values()) if (c.q[11] === id) return [c.x, c.z]; return null; }, (id, s) => { const a = avatars.get(id); if (a) a.talk = s; for (const c of custs.values()) if (c.q[11] === id) c.h.babble = s; });
  hud(dt); if (V) { vr.ripping = !!death && death.t > .7; vrUI(dt, open, rip); drawVR(W.scene, over); } else draw(W.scene, over);
}
let panelKey = '';
function keepCode(c) { try { sessionStorage.setItem('ss-room', c); } catch { } } // a reload (for example after allowing the mic) returns to the same room

/* ---------- boot ---------- */
view.h = me.res; resize(); setWorld('lab'); renderer.setAnimationLoop(frame);
connect(async () => { await join(net.code || newCode()); push(); });
let first = newCode(); try { const c = sessionStorage.getItem('ss-room'); if (/^[a-z0-9]{4}$/.test(c || '')) first = c; } catch { } first = invited() || first; if (web() && me.pub) setPublic(1); join(first); keepCode(first);
setTimeout(() => { shots(); const b = $('enter'); b.disabled = false; b.textContent = 'Clock in'; }, 60);
vr.ended = () => { bits.visible = false; stick.x = stick.y = 0; unlockKeys(); voice.ptt = false; if (!open && entered) show('pause', app); };
vrSupported().then(v => { app.canVR = v; $('entervr').hidden = !v; });
$('entervr').onclick = () => { if ($('enter').disabled) return; app.vr(); $('enter').onclick(); };
$('enter').onclick = () => { snd.start(); snd.volume(me.vol); entered = true; $('title').hidden = true; spawnLab(); snd.ambience('lab'); sfx('click'); lock(); push(); if (vr.on || !$('title').hidden) return; if (touch) toast('Left side moves, right side looks.', 4000); else toast('Walk up to the computer, the wardrobe or the shift board and press E.', 5000); };
