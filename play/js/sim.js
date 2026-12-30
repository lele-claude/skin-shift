// The shift itself. Only the room's host runs this; everyone else draws the snapshots.
import { rng } from './textures.js';
import { NAV, STORES } from './worlds.js';
import { ITEMS, pickTells } from './models.js';
export const C = { IN: 0, BROWSE: 1, QUEUE: 2, ORDER: 3, LEAVE: 4, REVEAL: 5, CHASE: 6, FEED: 7, ZAP: 8, FLEE: 9, PM: 10, PMO: 11, PMK: 12 };
export const SHIFT = 240;
const R2 = v => Math.round(v * 100) / 100, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export class Sim {
  constructor({ mode, store, night, players, monster, dur = SHIFT }) {
    this.id = Date.now().toString(36); this.mode = mode; this.store = store; this.night = night; this.dur = dur; this.t = 0; this.cash = 0; this.strikes = 0; this.kills = 0; this.served = 0; this.cust = []; this.dead = []; this.fx = []; this.fq = 0; this.n = 0; this.next = 3; this.ph = 'play'; this.last = {}; this.r = rng(Date.now() | 0); this.res = null; this.over = 0; this.run = 0; this.starters = players;
    this.mo = mode === 'not' ? { p: monster, l: 3, w: 6 } : null;
  }
  ev(...a) { this.fx.push([++this.fq, ...a]); if (this.fx.length > 12) this.fx.shift(); }
  order() { const it = STORES[this.store].items, n = 1 + (this.r() < .3 + this.night * .1) + (this.night > 2 && this.r() < .35), o = []; while (o.length < n) { const k = it[this.r() * it.length | 0]; if (!o.includes(k)) o.push(k); } return o; }
  spawn() {
    let mon = this.mode === 'reg' && this.n > 0 && this.r() < .4; if (this.mode === 'reg') { if (mon ? this.run >= 2 : this.run <= -2 && this.n > 1) mon = !mon; this.run = mon ? Math.max(1, this.run + 1) : Math.min(-1, this.run - 1); }
    const seed = 1 + this.r() * 99999 | 0, cnt = [0, 1].map(k => this.cust.filter(c => c.reg === k && c.st < 4).length), reg = cnt[0] === cnt[1] ? this.r() * 2 | 0 : cnt[0] < cnt[1] ? 0 : 1;
    const c = { id: ++this.n, seed, tells: mon ? pickTells(this.r, this.night) : [], st: C.IN, x: NAV.out[0] + this.r() * 1.4 - .7, z: NAV.out[1], yaw: Math.PI, o: [], pat: 1, reg, tgt: '', peer: '', h: 0, sp: 1.15 + this.r() * .5, tm: 0, path: [[...NAV.door], [NAV.laneX, NAV.lane]] };
    if (this.r() < .45) { const s = NAV.spots[this.r() * NAV.spots.length | 0]; c.spot = s; c.path.push([s[0], NAV.lane], s); }
    this.cust.push(c);
  }
  leave(c, sp) { c.h = 0; c.st = C.LEAVE; c.sp = sp || c.sp * 1.15; const x = NAV.reg[c.reg]; c.path = c.z < NAV.lane - .4 && Math.abs(c.x - x) < .5 ? [[x + .95, Math.max(c.z, .1)], [x + .95, NAV.lane], [NAV.laneX, NAV.lane], NAV.door, NAV.out] : [[c.x, NAV.lane], [NAV.laneX, NAV.lane], NAV.door, NAV.out]; }
  walk(c, p, dt) { const dx = p[0] - c.x, dz = p[1] - c.z, d = Math.hypot(dx, dz), s = c.sp * dt; if (d <= s) { c.x = p[0]; c.z = p[1]; return true; } c.x += dx / d * s; c.z += dz / d * s; c.yaw = Math.atan2(dx, dz); return false; }
  follow(c, dt) { if (c.path.length && this.walk(c, c.path[0], dt)) c.path.shift(); return !c.path.length; }
  alive(P) { return Object.keys(P).filter(k => !this.dead.includes(k) && !(this.mo && this.mo.p === k)); }
  kill(id, c) { if (this.dead.includes(id)) return; this.dead.push(id); this.ev('kill', id, c.id, c.tells.join('.')); }
  end(w, why) { if (this.res) return; this.res = { w, why }; this.over = w ? .5 : 6; }
  reveal(c, id) { c.h = 0; c.st = C.REVEAL; c.tm = 1.7; c.tgt = id || ''; c.o = []; this.ev('rev', c.id); }
  act(id, a, P) {
    const me = P[id], c = this.cust.find(q => q.id === a[1]), mon = this.mo && this.mo.p === id; if (this.res || this.dead.includes(id)) return;
    if (a[0] === 'sv' && !mon && c && (c.st === C.ORDER || c.st === C.PMO) && typeof a[2] === 'string') { let got = 0; for (const k of a[2].split('.')) { const i = c.o.indexOf(k); if (i >= 0) { c.o.splice(i, 1); got += ITEMS[k][1]; } } if (!got) return; this.cash += got; c.pat = Math.min(1, c.pat + .25); this.ev('sv', c.id, got); if (c.o.length) return; if (c.peer) { c.st = C.PM; c.cool = 14; } else if (c.tells.length) this.reveal(c, id); else { this.served++; const tip = Math.round(c.pat * 4); this.cash += tip; this.ev('ty', c.id, tip); this.leave(c); } }
    if (a[0] === 'hd' && !mon && c) { c.h = 4; }
    if (a[0] === 'pz' && !mon && c && ![C.ZAP, C.FLEE].includes(c.st)) {
      if (c.tells.length) { c.st = C.ZAP; c.tm = 3; c.o = []; this.kills++; this.cash += 25; this.ev('zap', c.id, 1); if (c.peer) { this.mo.l--; this.mo.w = 10; this.ev('mz', c.peer); if (this.mo.l <= 0) this.end(1, 'The imposter ran out of skins.'); } }
      else { this.leave(c, 4.2); c.st = C.FLEE; c.o = []; this.strikes++; this.cash = Math.max(0, this.cash - 20); this.ev('zap', c.id, 0); if (this.strikes >= 3) { this.end(0, 'You purged three real people. You are fired.'); this.over = 2.5; } }
    }
    if (a[0] === 'st' && mon) { const k = this.cust.find(q => q.peer === id && q.st >= C.PM), v = P[a[1]]; if (k && v && k.age > 12 && k.z < 6 && !this.dead.includes(a[1]) && dist(k, v) < 3.4) { k.st = C.PMK; k.tm = 4.5; k.tgt = a[1]; k.x = v.x; k.z = v.z + .75; k.yaw = Math.PI; k.o = []; this.ev('rev', k.id); this.kill(a[1], k); } }
  }
  step(dt, P) {                                   // P: id -> {x,z,yaw,acts}
    if (this.ph === 'end') return;
    for (const id in P) for (const a of P[id].acts || []) if (Array.isArray(a) && a[1] === this.id && a[0] > (this.last[id] || 0)) { this.last[id] = a[0]; this.act(id, a.slice(2), P); }
    const live = this.alive(P); if (this.res) { this.over -= dt; if (this.over <= 0) this.ph = 'end'; } else {
      this.t += dt; if (this.t >= this.dur) this.end(1, this.mo ? 'The workers lasted until 6 AM.' : 'You lasted until 6 AM.');
      if (!live.length) this.end(0, this.mo ? 'Every worker was skinned.' : 'Nobody is left to work the counter.');
      if (this.mo && !P[this.mo.p]) this.end(1, 'The imposter left the building.');
    }
    const cap = Math.min(7, 2 + (this.night > 1) + (this.night > 3) + Math.max(0, live.length - 1)), act = this.cust.filter(c => c.st < 4).length; this.next -= dt;
    if (this.next <= 0 && !this.res && this.t < this.dur - 14) { if (act < cap) { this.spawn(); this.next = Math.max(6, 17 - this.night * 1.6 - live.length * 2) * (.7 + this.r() * .6); } else this.next = 2; }
    if (this.mo && !this.res && P[this.mo.p] && !this.cust.some(c => c.peer)) { this.mo.w -= dt; if (this.mo.w <= 0) { const c = { id: ++this.n, seed: 1 + this.r() * 99999 | 0, tells: pickTells(this.r, 3), st: C.PM, x: NAV.out[0], z: NAV.out[1], yaw: Math.PI, o: [], pat: 1, reg: 0, tgt: '', peer: this.mo.p, h: 0, age: 0, cool: 0, tm: 0 }; this.cust.push(c); this.ev('ms', c.peer, c.id); c.wait = 1; } }
    for (const c of this.cust) {
      c.h = Math.max(0, c.h - dt); const near = () => live.length ? live.reduce((a, b) => dist(P[a], c) < dist(P[b], c) ? a : b) : '';
      switch (c.st) {
        case C.IN: if (c.path.length === 2 + (c.spot ? 2 : 0) && c.z < 6.6 && !c.in) { c.in = 1; this.ev('in', c.id); } if (this.follow(c, dt)) { if (c.spot) { c.st = C.BROWSE; c.tm = 4 + this.r() * 5; c.yaw = this.r() * 6.28; } else { c.st = C.QUEUE; } } break;
        case C.BROWSE: c.tm -= dt; if (c.tm <= 0) { c.st = C.QUEUE; c.path = [[c.x, NAV.lane]]; } break;
        case C.QUEUE: { if (c.path.length) { this.follow(c, dt); break; } const L = this.cust.filter(q => q.reg === c.reg && (q.st === C.QUEUE && !q.path.length || q.st === C.ORDER)); c.qn ??= ++this.qn || (this.qn = 1); const s = L.filter(q => q.qn < c.qn).length, X = NAV.reg[c.reg], Z = NAV.regZ + s * NAV.gap; if (c.z > NAV.lane - .3 && Math.abs(c.x - X) > .05) this.walk(c, [X, NAV.lane], dt); else if (this.walk(c, [X, Z], dt)) { c.yaw = Math.PI; if (!s) { c.st = C.ORDER; c.o = this.order(); this.ev('or', c.id); } } break; }
        case C.ORDER: c.yaw = Math.PI; if (!this.res) c.pat -= dt / (Math.max(34, 78 - this.night * 7) + c.o.length * 8); if (c.pat <= 0) { if (c.tells.length) this.reveal(c, near()); else { this.cash = Math.max(0, this.cash - 5); c.o = []; this.ev('ang', c.id); this.leave(c); } } break;
        case C.LEAVE: case C.FLEE: if (this.follow(c, dt)) c.gone = 1; break;
        case C.REVEAL: c.tm -= dt; { const v = P[c.tgt]; if (v) c.yaw = Math.atan2(v.x - c.x, v.z - c.z); } if (c.tm <= 0) c.st = C.CHASE; break;
        case C.CHASE: if (!live.includes(c.tgt)) c.tgt = near(); if (!c.tgt) { c.gone = !this.res; break; } c.sp = 5.4; { const v = P[c.tgt]; this.walk(c, [v.x, v.z], dt); if (dist(c, v) < 1) { c.st = C.FEED; c.tm = 5; this.kill(c.tgt, c); } } break;
        case C.FEED: c.tm -= dt; if (c.tm <= 0 && live.length) c.gone = 1; break;
        case C.ZAP: c.tm -= dt; if (c.tm <= 0) c.gone = 1; break;
        case C.PM: case C.PMO: { const p = P[c.peer]; if (!p) { c.gone = 1; break; } if (c.wait) { if (p.z > 6.5) c.wait = 0; else break; } c.age += dt; c.cool -= dt; c.x = p.x; c.z = p.z; c.yaw = p.yaw; const k = NAV.reg.findIndex(x => Math.hypot(x - c.x, NAV.regZ - c.z) < .85); if (c.st === C.PM && k >= 0 && c.cool <= 0) { c.reg = k; c.st = C.PMO; c.o = this.order(); c.pat = 1; this.ev('or', c.id); } if (c.st === C.PMO && k < 0 && Math.hypot(NAV.reg[c.reg] - c.x, NAV.regZ - c.z) > 1.6) { c.st = C.PM; c.o = []; c.cool = 3; } break; }
        case C.PMK: c.tm -= dt; if (c.tm <= 0) { c.gone = 1; this.mo.w = 9; } break;
      }
    }
    this.cust = this.cust.filter(c => !c.gone);
  }
  snap() {
    return { id: this.id, ph: this.ph, mode: this.mode, s: this.store, n: this.night, c: R2(this.t), dur: this.dur, m: this.cash, x: this.strikes, k: this.kills, v: this.served, d: this.dead, mo: this.mo && { p: this.mo.p, l: this.mo.l, w: Math.ceil(this.mo.w) }, f: this.fx, r: this.res,
      q: this.cust.map(c => [c.id, c.seed, c.tells.join('.'), c.st, R2(c.x), R2(c.z), R2(c.yaw), c.o.join('.'), R2(c.pat), c.reg, c.tgt, c.peer, c.h > 0 ? 1 : 0]) };
  }
}
