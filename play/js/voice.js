// Proximity voice: 8 kHz 4-bit speech sent through the room, heard like a cheap walkie-talkie.
import { ctx, start, place } from './audio.js';
import { net, put, myId } from './net.js';
const ST = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], IX = [-1, -1, -1, -1, 2, 4, 6, 8];
const cl = (v, a, b) => v < a ? a : v > b ? b : v;
function dec1(s, n) { const st = ST[s.i]; let d = st >> 3; if (n & 4) d += st; if (n & 2) d += st >> 1; if (n & 1) d += st >> 2; s.p = cl(s.p + (n & 8 ? -d : d), -32768, 32767); s.i = cl(s.i + IX[n & 7], 0, 88); return s.p; }
export function encode(f, s) { const u = new Uint8Array(3 + (f.length >> 1)); u[0] = s.p & 255; u[1] = s.p >> 8 & 255; u[2] = s.i; for (let k = 0; k < f.length; k++) { let d = cl(f[k] * 32767 | 0, -32768, 32767) - s.p, n = 0, st = ST[s.i]; if (d < 0) { n = 8; d = -d; } if (d >= st) { n |= 4; d -= st; } if (d >= st >> 1) { n |= 2; d -= st >> 1; } if (d >= st >> 2) n |= 1; dec1(s, n); u[3 + (k >> 1)] |= n << (k & 1) * 4; } return btoa(String.fromCharCode(...u)); }
export function decode(b) { const r = atob(b), s = { p: (r.charCodeAt(0) | r.charCodeAt(1) << 8) << 16 >> 16, i: cl(r.charCodeAt(2), 0, 88) }, o = new Float32Array((r.length - 3) * 2); for (let k = 0; k < o.length; k++) o[k] = dec1(s, r.charCodeAt(3 + (k >> 1)) >> (k & 1) * 4 & 15) / 32768; return o; }
export const voice = { mode: 'off', ptt: false, talking: false, stream: null, err: '' };
const CH = 1600; let buf = [], seq = 0, win = [], st = { p: 0, i: 0 }, hang = 0, node = null, src = null, lp = null, ph = 0;
function stop() { if (voice.stream) voice.stream.getTracks().forEach(t => t.stop()); voice.stream = null; for (const n of [src, lp, node]) try { n && n.disconnect(); } catch { } src = lp = node = null; voice.talking = false; buf = []; }
export async function setMode(m) {
  voice.mode = m; voice.err = ''; if (m === 'off') { stop(); put(net.voice, { d: null }); return true; } if (voice.stream) return true;
  start(); try { const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (voice.mode === 'off') { s.getTracks().forEach(t => t.stop()); return true; } voice.stream = s; }
  catch (e) { voice.mode = 'off'; voice.err = e && e.name === 'NotFoundError' ? 'No microphone found on this device.' : 'Microphone is blocked. If you just allowed it, pick the option again.'; return false; }
  src = ctx.createMediaStreamSource(voice.stream); lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3300; node = ctx.createScriptProcessor(2048, 1, 1); const z = ctx.createGain(); z.gain.value = 0; src.connect(lp); lp.connect(node); node.connect(z); z.connect(ctx.destination);
  node.onaudioprocess = e => { const d = e.inputBuffer.getChannelData(0), k = ctx.sampleRate / 8000; let m2 = 0; for (let i = 0; i < d.length; i++) m2 += d[i] * d[i]; const loud = Math.sqrt(m2 / d.length) > .012; if (loud) hang = 8; else if (hang) hang--; const on = voice.mode === 'open' ? hang > 0 : voice.ptt; if (on !== voice.talking) voice.talking = on; if (!on) { if (buf.length > 400) flush(); buf = []; return; } for (; ph < d.length; ph += k) buf.push(d[ph | 0]); ph -= d.length; while (buf.length >= CH) { const c = buf.splice(0, CH); send(c); } }; return true;
}
function flush() { while (buf.length < CH) buf.push(0); send(buf.splice(0, CH)); }
function send(c) { win.push(encode(c, st)); if (win.length > 3) win.shift(); seq++; put(net.voice, { id: myId, q: seq, d: win.slice() }); }
const heard = new Map();
/** Call often. where(id) -> [x,z] of the speaker. */
export function listen(where, onTalk) {
  if (!net.voice || !ctx || ctx.state !== 'running') return; const now = ctx.currentTime;
  for (const p of net.voice.peers()) { const v = p.presence; if (p.sameTab || !v || typeof v.id !== 'string' || !Array.isArray(v.d) || !Number.isInteger(v.q)) continue; let h = heard.get(v.id); if (!h) { heard.set(v.id, h = { q: v.q, t: 0, o: null }); continue; } const w = where(v.id); if (h.o && w) h.o.move(w[0], w[1]); if (v.q === h.q) continue; const n = Math.min(v.d.length, 3, v.q > h.q ? v.q - h.q : 3); h.q = v.q; if (!h.o) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 260; h.o = place(w ? w[0] : 0, w ? w[1] : 0, 20); const g = ctx.createGain(); g.gain.value = 1.8; f.connect(g); g.connect(h.o); h.f = f; } if (h.t < now + .02) h.t = now + .22; if (h.t > now + 1.2) h.t = now + .3;
    for (const b of v.d.slice(-n)) { if (typeof b !== 'string' || b.length > 1400) continue; let s; try { s = decode(b); } catch { continue; } const a = ctx.createBuffer(1, s.length, 8000); a.copyToChannel(s, 0); const q = ctx.createBufferSource(); q.buffer = a; q.connect(h.f); q.start(h.t); h.t += s.length / 8000; } onTalk(v.id, h.t - now); }
}
