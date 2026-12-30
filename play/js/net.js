// Rooms. On claude.ai this uses the page's live room; opened anywhere else it links tabs of one browser.
const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
export const myId = rid(8);
export const newCode = () => rid(4);

class TabRoom {                                   // same calls as a claude.ai room, over BroadcastChannel
  constructor(name) { this.ch = new BroadcastChannel('skinshift-' + name); this.map = new Map(); this.me = {}; this.id = myId; this.ch.onmessage = e => { const { id, p, bye, hi } = e.data; if (bye) this.map.delete(id); else { this.map.set(id, { peer: id, sameTab: false, presence: p, at: Date.now() }); if (hi) this.send(); } }; this.iv = setInterval(() => { this.send(); for (const [k, v] of this.map) if (Date.now() - v.at > 9000) this.map.delete(k); }, 2000); this.bye = () => this.ch.postMessage({ id: this.id, bye: 1 }); addEventListener('pagehide', this.bye); this.send(true); }
  send(hi) { this.ch.postMessage({ id: this.id, p: this.me, hi }); }
  presence(p) { for (const k in p) if (p[k] === null) delete this.me[k]; else this.me[k] = p[k]; if (!this.q) this.q = setTimeout(() => { this.q = 0; if (this.iv) this.send(); }, 30); return Promise.resolve(); }
  peers() { return [{ peer: this.id, sameTab: true, presence: this.me }, ...this.map.values()]; }
  leave() { clearInterval(this.iv); this.iv = 0; this.bye(); removeEventListener('pagehide', this.bye); this.ch.close(); return Promise.resolve(); }
}

/* ---- the public website: browsers talk directly over WebRTC, introduced by the free PeerJS server ---- */
let lib = null; const load = () => lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('./peerjs.min.js', import.meta.url).href; s.onload = ok; s.onerror = () => { lib = null; no(); }; document.head.append(s); });
const query = new URLSearchParams(location.search), localTest = location.hostname === 'localhost' && query.get('peer');
const opts = () => localTest ? { host: 'localhost', port: +localTest, path: '/', debug: 0 } : { debug: 0 };
class Hub {                                       // whoever arrives first in a room relays for everyone else in it
  constructor(name, chans, cap) { this.name = 'skinshift-game-' + name; this.cap = cap; this.me = {}; this.map = {}; for (const c of chans) { this.me[c] = {}; this.map[c] = new Map(); } this.conns = new Map(); this.key = myId; this.dirty = new Set(); this.ready = new Promise(r => this.ok = r); this.iv = setInterval(() => this.beat(), 2500); this.gone = () => this.close(); addEventListener('pagehide', this.gone); this.up(); }
  retry(ms = 700 + Math.random() * 1300) { if (this.dead || this.again) return; this.reset(); this.again = setTimeout(() => { this.again = 0; this.up(); }, ms); }
  reset() { this.on = false; this.hub = false; clearTimeout(this.wait); for (const m of Object.values(this.map)) m.clear(); this.conns.clear(); this.link = null; const p = this.p; this.p = null; if (p) try { p.destroy(); } catch { } }
  live() { this.on = true; clearTimeout(this.wait); this.ok(true); }
  async up() { try { await load(); } catch { return this.retry(6000); } if (this.dead) return; const p = this.p = new window.Peer(this.name, opts()); this.wait = setTimeout(() => this.p === p && this.retry(), 12000);
    p.on('open', () => { if (this.p === p) { this.hub = true; this.live(); } }); p.on('connection', c => this.p === p && this.accept(c)); p.on('disconnected', () => setTimeout(() => { if (this.p === p && !p.destroyed) try { p.reconnect(); } catch { } }, 3000));
    p.on('error', e => { if (this.p !== p) return; if (e.type === 'unavailable-id' && !this.on) { clearTimeout(this.wait); this.p = null; p.destroy(); this.client(); } else if (!this.on) this.retry(5000); }); }
  client() { if (this.dead) return; const p = this.p = new window.Peer(opts()); this.wait = setTimeout(() => this.p === p && !this.on && this.retry(), 12000); const lost = () => { if (this.p === p) this.retry(); };
    p.on('open', () => { if (this.p !== p || this.link) return; const c = this.link = p.connect(this.name, { reliable: true, serialization: 'json' }); c.on('open', () => { this.seen = Date.now(); this.live(); for (const k in this.me) this.push(k); }); c.on('data', d => { this.seen = Date.now(); this.got(d, d && d.i); }); c.on('close', lost); c.on('error', lost); }); p.on('error', e => { if (!this.on || e.type === 'peer-unavailable') lost(); }); }
  accept(c) { c.on('open', () => { if (this.conns.size >= this.cap) { c.close(); return; } c.at = Date.now(); this.conns.set(c.peer, c); for (const k in this.me) { c.send({ c: k, i: 'hub', p: this.me[k] }); for (const [i, v] of this.map[k]) c.send({ c: k, i, p: v.presence }); } }); c.on('data', d => { if (this.conns.get(c.peer) !== c) return; c.at = Date.now(); if (this.got(d, c.peer)) this.fan({ c: d.c, i: c.peer, p: d.p }, c.peer); }); const bye = () => { if (this.conns.get(c.peer) === c) { this.conns.delete(c.peer); for (const k in this.map) this.map[k].delete(c.peer); this.fan({ i: c.peer, bye: 1 }, c.peer); } }; c.bye = bye; c.on('close', bye); c.on('error', bye); }
  got(d, i) { if (!d || typeof d !== 'object' || typeof i !== 'string') return false; if (d.bye) { if (!this.hub) for (const k in this.map) this.map[k].delete(i); return false; } const m = Object.hasOwn(this.map, d.c) && this.map[d.c]; if (!m || !d.p || typeof d.p !== 'object' || (this.hub && JSON.stringify(d.p).length > 6000)) return false; if (i === this.p?.id) return false; m.set(i, { peer: i, sameTab: false, presence: d.p }); return true; }
  fan(msg, not) { for (const [i, c] of this.conns) if (i !== not && c.open) { if (c.dataChannel && c.dataChannel.bufferedAmount > 200000) continue; c.send(msg); } }
  push(k) { const p = this.me[k]; if (!this.on) return; if (this.hub) this.fan({ c: k, i: 'hub', p }); else if (this.link && this.link.open) this.link.send({ c: k, p }); }
  beat() { if (!this.on) return; const now = Date.now(); if (this.hub) for (const c of [...this.conns.values()]) if (now - c.at > 11000) { c.close(); c.bye(); } if (!this.hub && now - this.seen > 11000) return this.retry(); for (const k in this.me) this.push(k); }
  chan(k) { const h = this; return { presence(p) { for (const f in p) if (p[f] === null) delete h.me[k][f]; else h.me[k][f] = p[f]; if (!h.dirty.has(k)) { h.dirty.add(k); setTimeout(() => { h.dirty.delete(k); h.push(k); }, 30); } return Promise.resolve(); }, peers: () => [{ peer: h.key, sameTab: true, presence: h.me[k] }, ...h.map[k].values()], leave() { h.close(); return Promise.resolve(); } }; }
  close() { if (this.dead) return; this.dead = true; removeEventListener('pagehide', this.gone); clearInterval(this.iv); clearTimeout(this.again); this.ok(false); this.reset(); }
}
export const web = () => net.kind === 'web';
/** The public room list is opt-in on the website. */
export function setPublic(v) { if (!web()) return; if (v && !net.lobby) net.lobby = new Hub('lobby', ['l'], 60).chan('l'); if (!v && net.lobby) { net.lobby.leave(); net.lobby = null; } }
export const inviteLink = () => location.origin + location.pathname + '?room=' + net.code;
export const invited = () => { const c = (query.get('room') || '').toLowerCase(); return /^[a-z0-9]{4}$/.test(c) ? c : ''; };
export const net = { kind: 'tabs', live: null, lobby: null, room: null, voice: null, code: '' };
const quiet = p => p && p.catch && p.catch(() => {});
export async function connect(onLive) {
  if (!window.claude?.use && /^http/.test(location.protocol) && window.RTCPeerConnection && !query.has('tabs')) { net.kind = 'web'; return; }
  net.lobby = new TabRoom('lobby'); if (!window.claude?.use) return;
  try { const r = await window.claude.use('room'); if (!r) return; const up = () => { if (net.live) return; net.live = r; net.kind = 'live'; net.lobby.leave(); net.lobby = r; onLive(); }; if (r.connected()) up(); else r.onConnection(c => c && up()); } catch { }
}
let turn = 0;
export async function join(code) {
  const my = ++turn; for (const k of ['room', 'voice']) { if (net[k]) quiet(net[k].leave()); net[k] = null; }
  let a, b;
  if (net.live) { try { [a, b] = await Promise.all([net.live.join('g-' + code), net.live.join('v-' + code)]); } catch (e) { if (my === turn) { net.code = code; net.room = new TabRoom('solo-' + rid(6)); } return false; } }
  else if (web()) { const h = new Hub(code, ['g', 'v'], 7); a = h.chan('g'); b = h.chan('v'); net.room = a; net.voice = b; net.code = code; try { const u = new URL(location.href); u.searchParams.set('room', code); history.replaceState(null, '', u); } catch { } return Promise.race([h.ready, new Promise(r => setTimeout(r, 9000, false))]); }
  else { a = new TabRoom('g-' + code); b = new TabRoom('v-' + code); }
  if (my !== turn) { quiet(a.leave()); quiet(b.leave()); return false; }
  net.room = a; net.voice = b; net.code = code; return true;
}
export const put = (r, p) => { if (r) quiet(r.presence(p)); };
export const others = r => r ? r.peers().filter(p => !p.sameTab && p.presence && typeof p.presence.id === 'string').map(p => p.presence) : [];
