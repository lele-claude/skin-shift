// Humans (with possible mistakes), hats, items, tools.
import { THREE, Geo, mat } from './psx.js';
import { rng, canvas, toTex, noise, blot, T, m, sign } from './textures.js';

export const TELLS = {
  e_black: ['eyes', 'Eyes were solid black', 0], e_white: ['eyes', 'Eyes had no pupils', 0], e_third: ['eyes', 'Third eye on the forehead', 0],
  e_slit: ['eyes', 'Pupils were sideways slits', 1], e_uneven: ['eyes', 'Eyes were at different heights', 1], e_red: ['eyes', 'Irises were blood red', 1],
  f_long: ['fingers', 'Fingers were twice too long', 0], f_six: ['fingers', 'Six fingers on each hand', 1], f_three: ['fingers', 'Only three fingers on each hand', 1],
  b_neck: ['body', 'Neck was far too long', 0], b_maw: ['body', 'A mouth in the stomach', 0], b_ribs: ['body', 'Ribs were poking through the shirt', 0], b_lump: ['body', 'Something was moving under the shirt', 1],
  l_back: ['legs', 'Knees bent backwards', 0], l_third: ['legs', 'A third leg', 0], l_thin: ['legs', 'Legs were thin as bone', 1], l_long: ['legs', 'Legs were far too long', 0],
  a_long: ['arms', 'Arms reached the knees', 0], a_third: ['arms', 'A third arm', 0], a_elbow: ['arms', 'An extra elbow in each arm', 1], a_uneven: ['arms', 'One arm longer than the other', 1],
};
export function pickTells(r, night) {
  const ks = Object.keys(TELLS), n = night <= 1 ? 2 : night <= 3 ? (r() < .5 ? 2 : 1) : 1, hard = Math.min(.9, .15 + night * .15), out = [];
  while (out.length < n) {
    const want = r() < hard ? 1 : 0, pool = ks.filter(k => TELLS[k][2] === want && !out.some(o => TELLS[o][0] === TELLS[k][0]));
    out.push(pool[r() * pool.length | 0]);
  }
  return out;
}
const S = 2, A = 256;
const R = (x, y, w, h) => [(x + .5) / A, 1 - (y + h - .5) / A, (x + w - .5) / A, 1 - (y + .5) / A];
const RC = { head: R(0, 0, 128, 128), torso: R(128, 0, 128, 128), pants: R(0, 128, 64, 128), sleeve: R(64, 128, 64, 64), skin: R(64, 192, 64, 64), hair: R(128, 128, 64, 64), gore: R(128, 192, 64, 64), shoe: R(192, 128, 64, 64), teeth: R(192, 192, 64, 64) };
const SKIN = ['#e3b797', '#d49f7c', '#b97f58', '#8f5c3c', '#6a4230', '#eac8ae', '#a56e4a', '#54342a'];
const HAIR = ['#1c1613', '#3a2418', '#6a4526', '#a67a3a', '#8d8a84', '#5d2414', '#c9a968'];
const CLOTH = ['#7a2c2c', '#2f4a6e', '#4c5f3a', '#b08a3a', '#5a4a6a', '#30343a', '#a8a08a', '#8a5230', '#3a6a6a', '#8c4a62'];
const PANTS = ['#2a3550', '#3b352d', '#24262a', '#5d5442', '#47515c'];
const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();

function atlas(o, r) {
  return canvas(A * S, A * S, x => {
    x.scale(S, S); const F = (c, ...q) => { x.fillStyle = c; x.fillRect(...q); };
    const E = (c, a, X, Y, w, h, rot = 0) => { x.globalAlpha = a; x.fillStyle = c; x.beginPath(); x.ellipse(X, Y, w, h, rot, 0, 7); x.fill(); x.globalAlpha = 1; };
    const sk = o.skin, dk = shade(sk, .55), md = shade(sk, .8), lt = shade(sk, 1.14);
    // head
    x.save(); x.beginPath(); x.rect(0, 0, 128, 128); x.clip(); F(sk, 0, 0, 128, 128);
    for (const q of [-1, 1]) {
      E('#8a2a20', .13, 64 + q * 14, 84, 7, 7); E(dk, .3, 64 + q * 9.5, 65, 7.5, 5.5); E(dk, .28, 64 + q * 9.5, 70, 6, 2); E(md, .5, 64 + q * 24, 84, 7, 16, q * .2);
      E(dk, .55, 64 + q * 3, 82.5, 1.7, 1.1); x.strokeStyle = dk; x.globalAlpha = .35; x.lineWidth = 1; x.beginPath(); x.moveTo(64 + q * 5, 83); x.quadraticCurveTo(64 + q * 10, 88, 64 + q * 10, 95); x.stroke(); x.globalAlpha = 1;
    }
    E(lt, .5, 64, 76, 2, 9); E(lt, .35, 64, 42, 12, 6); E(dk, .35, 64, 86, 4, 1.2); E(md, .6, 64, 118, 30, 9); E(lt, .3, 64, 105, 7, 4);
    if (o.age) { x.strokeStyle = dk; x.globalAlpha = .4; x.lineWidth = .8; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(50, 40 + i * 4); x.quadraticCurveTo(64, 38 + i * 4, 78, 40 + i * 4); x.stroke(); } x.globalAlpha = 1; }
    if (o.freck) for (let i = 0; i < 22; i++) F('rgba(110,50,20,.5)', 48 + r() * 32, 74 + r() * 10, 1, 1);
    if (o.stubble) { for (let i = 0; i < 620; i++) { const a = r() * 6.3, q = Math.sqrt(r()); const X = 64 + Math.cos(a) * q * 25, Y = 100 + Math.sin(a) * q * 16; if (Y > 88) { x.globalAlpha = .55; F(o.hairC, X, Y, 1, 1); } } x.globalAlpha = 1; }
    for (const q of [-1, 1]) { x.strokeStyle = shade(o.hairC, .8); x.lineWidth = o.brow; x.beginPath(); x.moveTo(64 + q * 4.5, 57 + o.browA); x.quadraticCurveTo(64 + q * 10, 53, 64 + q * 16, 57 - o.browA * .4); x.stroke(); }
    const lip = o.lip || shade(sk, .68); x.fillStyle = lip; x.beginPath(); x.moveTo(55, 96); x.quadraticCurveTo(61, 92.6, 64, 94); x.quadraticCurveTo(67, 92.6, 73, 96); x.quadraticCurveTo(64, 101.5, 55, 96); x.fill();
    x.strokeStyle = shade(sk, .3); x.lineWidth = 1; x.beginPath(); x.moveTo(54.5, 96); x.quadraticCurveTo(64, 97 + o.smile, 73.5, 96); x.stroke(); E('#fff', .16, 64, 98, 4, .7);
    for (const e of [30, 98]) { E(md, .9, e, 72, 4, 8); E(dk, .5, e, 73, 2, 5); }
    x.restore();
    // torso
    x.save(); x.beginPath(); x.rect(128, 0, 128, 128); x.clip(); const c = o.shirt, X = 128; F(c, X, 0, 128, 128);
    const fold = () => { for (let i = 0; i < 16; i++) { x.globalAlpha = .13; x.strokeStyle = i & 1 ? '#000' : '#fff'; x.lineWidth = 2; const a = X + r() * 128, b = 20 + r() * 90; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 8, b + 12, a + r() * 14 - 7, b + 26); x.stroke(); } x.globalAlpha = 1; };
    const t = o.top;
    if (t === 'plaid') { for (let i = 0; i < 16; i++) { F('rgba(0,0,0,.3)', X + i * 8, 0, 4, 128); F('rgba(0,0,0,.28)', X, i * 8, 128, 4); if (i % 2) { F('rgba(255,240,200,.28)', X + i * 8 + 5, 0, 1, 128); F('rgba(255,240,200,.28)', X, i * 8 + 5, 128, 1); } } F('rgba(0,0,0,.4)', X + 63, 10, 2, 118); for (let i = 0; i < 7; i++) F('#e8e0c8', X + 63, 20 + i * 15, 2, 2); }
    if (t === 'stripe') for (let i = 0; i < 9; i++) F('rgba(240,232,210,.75)', X, 8 + i * 14, 128, 6);
    if (t === 'tee') { const k = r() * 3 | 0; x.fillStyle = 'rgba(240,232,210,.85)'; x.strokeStyle = x.fillStyle; x.lineWidth = 3; x.beginPath(); if (k === 0) { x.arc(X + 64, 48, 11, 0, 7); x.stroke(); F('rgba(240,232,210,.85)', X + 62, 38, 4, 20); } else if (k === 1) { x.moveTo(X + 52, 58); x.lineTo(X + 64, 36); x.lineTo(X + 76, 58); x.fill(); } else { x.fillRect(X + 50, 40, 28, 5); x.fillRect(X + 50, 49, 28, 5); } }
    if (t === 'jacket') { F('#cfc6b0', X + 56, 0, 16, 128); F('rgba(0,0,0,.5)', X + 54, 8, 2, 120); F('rgba(0,0,0,.5)', X + 72, 8, 2, 120); x.fillStyle = shade(c, .7); x.beginPath(); x.moveTo(X + 56, 8); x.lineTo(X + 40, 12); x.lineTo(X + 55, 50); x.fill(); x.beginPath(); x.moveTo(X + 72, 8); x.lineTo(X + 88, 12); x.lineTo(X + 73, 50); x.fill(); F(shade(c, .6), X + 32, 84, 16, 3); F(shade(c, .6), X + 80, 84, 16, 3); }
    if (t === 'hoodie') { F(shade(c, .72), X + 42, 78, 44, 26); F(shade(c, .5), X + 42, 78, 44, 1.5); F('#e6e0d0', X + 58, 18, 1.5, 24); F('#e6e0d0', X + 69, 18, 1.5, 20); F(shade(c, .6), X, 118, 128, 10); }
    if (t === 'suit') { F('#ddd8cc', X + 54, 0, 20, 60); x.fillStyle = '#7a1c22'; x.beginPath(); x.moveTo(X + 61, 12); x.lineTo(X + 67, 12); x.lineTo(X + 68, 54); x.lineTo(X + 64, 60); x.lineTo(X + 60, 54); x.fill(); x.fillStyle = shade(c, .7); x.beginPath(); x.moveTo(X + 54, 6); x.lineTo(X + 38, 18); x.lineTo(X + 63, 72); x.fill(); x.beginPath(); x.moveTo(X + 74, 6); x.lineTo(X + 90, 18); x.lineTo(X + 65, 72); x.fill(); F('rgba(0,0,0,.6)', X + 63.5, 70, 1.5, 58); }
    if (t === 'uniform') {
      F(shade(c, .55), X + 54, 12, 20, 3); F(shade(c, .6), X + 63, 12, 2, 30); F('#f0ead8', X + 63, 20, 2, 2); F('#f0ead8', X + 63, 30, 2, 2);
      const ap = '#26221f'; F(ap, X + 44, 50, 40, 78); F(ap, X + 47, 14, 4, 40); F(ap, X + 77, 14, 4, 40); F('#403932', X + 44, 50, 40, 2); F('#37312b', X + 50, 86, 28, 20); F('#57503f', X + 50, 86, 28, 1.5);
      F('#efe8d6', X + 71, 56, 12, 7); F('#a02020', X + 71, 56, 12, 2.5); F('#333', X + 73, 60, 8, 1); F(ap, X, 82, 128, 6);
    }
    if (t !== 'suit' && t !== 'jacket') F(shade(c, .55), X, 9, 128, 2);
    F(sk, X, 0, 128, 7); fold(); const g = x.createLinearGradient(0, 60, 0, 128); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)'); x.fillStyle = g; x.fillRect(X, 60, 128, 68);
    if (o.maw) { E('#1a0404', 1, X + 64, 82, 21, 9); E('#5a100c', 1, X + 64, 84, 17, 6); x.fillStyle = '#d9cfae'; for (let i = 0; i < 9; i++) for (const q of [-1, 1]) { const a = X + 46 + i * 4.4, d = 9 * Math.sqrt(Math.max(0, 1 - ((a - X - 62) / 21) ** 2)); x.beginPath(); x.moveTo(a, 82 + q * d); x.lineTo(a + 4, 82 + q * d); x.lineTo(a + 2, 82 + q * (d - 6)); x.fill(); } for (let i = 0; i < 7; i++) F('rgba(90,8,6,.7)', X + 46 + i * 6, 88, 1.5, 6 + r() * 18); }
    if (o.ribs) for (let i = 0; i < 5; i++) for (const q of [-1, 1]) { x.strokeStyle = '#4a0c0a'; x.lineWidth = 6; x.beginPath(); x.moveTo(X + 64 + q * 5, 46 + i * 9); x.quadraticCurveTo(X + 64 + q * 20, 41 + i * 9, X + 64 + q * 27, 52 + i * 9); x.stroke(); x.strokeStyle = '#d8ccaa'; x.lineWidth = 3; x.stroke(); }
    x.restore();
    // trousers, sleeve, skin, hair, gore, shoe, teeth
    F(o.pants, 0, 128, 64, 128); for (let i = 0; i < 12; i++) { F('rgba(0,0,0,.15)', r() * 64, 128 + r() * 100, 1.5, 10 + r() * 22); F('rgba(255,255,255,.08)', r() * 64, 128 + r() * 100, 2, 10 + r() * 22); } F('rgba(0,0,0,.35)', 0, 128, 2, 128); F('rgba(255,255,255,.12)', 31, 128, 1, 128); E('#fff', .08, 32, 192, 10, 12); F('rgba(0,0,0,.4)', 0, 250, 64, 6);
    F(c, 64, 128, 64, 64); if (t === 'plaid') for (let i = 0; i < 8; i++) { F('rgba(0,0,0,.3)', 64 + i * 8, 128, 4, 64); F('rgba(0,0,0,.28)', 64, 128 + i * 8, 64, 4); } if (t === 'stripe') for (let i = 0; i < 4; i++) F('rgba(240,232,210,.75)', 64, 132 + i * 16, 64, 6); for (let i = 0; i < 8; i++) F('rgba(0,0,0,.15)', 64 + r() * 60, 128 + r() * 50, 3, 12);
    F(sk, 64, 192, 64, 64); for (let i = 0; i < 6; i++) E(i & 1 ? lt : md, .3, 64 + 8 + r() * 48, 200 + r() * 48, 7, 6);
    F(o.hairC, 128, 128, 64, 64); for (let i = 0; i < 90; i++) F(i % 3 ? 'rgba(0,0,0,.25)' : 'rgba(255,235,200,.17)', 128 + r() * 63, 128 + r() * 40, 1, 12 + r() * 24);
    F('#741a17', 128, 192, 64, 64); for (let i = 0; i < 60; i++) F(i & 1 ? 'rgba(30,0,0,.5)' : 'rgba(235,130,110,.35)', 128 + r() * 63, 192 + r() * 40, 1, 24);
    F(o.shoe, 192, 128, 64, 64); F('#ddd6c4', 192, 184, 64, 8); F('rgba(255,255,255,.5)', 218, 134, 12, 1.5); F('rgba(255,255,255,.5)', 218, 140, 12, 1.5); F('rgba(255,255,255,.5)', 218, 146, 12, 1.5);
    F('#d8cda6', 192, 192, 64, 64); for (let i = 0; i < 30; i++) F('rgba(90,50,10,.3)', 192 + r() * 62, 192 + r() * 40, 1, 24);
    x.setTransform(1, 0, 0, 1, 0, 0); noise(x, A * S, A * S, 15, o.seed + 1);
  });
}
const eyeC = {};
function eyeMat(kind, iris) {
  const k = kind + iris; return eyeC[k] ||= mat(toTex(canvas(64, 64, x => {
    const b = kind === 'e_black' ? '#050505' : '#e2ddd0'; x.fillStyle = b; x.fillRect(0, 0, 64, 64);
    if (kind === 'e_black') { x.fillStyle = '#556'; x.fillRect(24, 20, 5, 5); return; }
    x.strokeStyle = 'rgba(170,40,30,.55)'; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; x.beginPath(); x.moveTo(32 + Math.cos(a) * 32, 32 + Math.sin(a) * 32); x.lineTo(32 + Math.cos(a + .3) * 21, 32 + Math.sin(a + .2) * 21); x.stroke(); }
    if (kind === 'e_white') { x.fillStyle = 'rgba(150,160,165,.5)'; x.beginPath(); x.arc(32, 32, 13, 0, 7); x.fill(); return; }
    const c = kind === 'e_red' ? '#c01210' : iris; x.fillStyle = '#17110d'; x.beginPath(); x.arc(32, 32, 17, 0, 7); x.fill(); x.fillStyle = c; x.beginPath(); x.arc(32, 32, 15, 0, 7); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; x.beginPath(); x.moveTo(32, 32); x.lineTo(32 + Math.cos(a) * 14, 32 + Math.sin(a) * 14); x.stroke(); }
    x.fillStyle = '#040303'; if (kind === 'e_slit') x.fillRect(18, 28, 28, 8); else { x.beginPath(); x.arc(32, 32, 7, 0, 7); x.fill(); } x.fillStyle = '#fff'; x.fillRect(36, 22, 5, 5);
  }), false), { glow: .25 });
}
function eyeGeo(r) { const g = new Geo(), rows = []; for (let j = 0; j <= 6; j++) for (let i = 0; i <= 8; i++) { const a = (i / 8 - .5) * 2.6, b = (j / 6 - .5) * 2.6, X = Math.sin(a) * Math.cos(b), Y = Math.sin(b), Z = Math.cos(a) * Math.cos(b); rows.push(g.v(X * r, Y * r, Z * r, X, Y, Z, X * .5 + .5, Y * .5 + .5)); } for (let j = 0; j < 6; j++) for (let i = 0; i < 8; i++) { const q = j * 9 + i; g.i.push(q, q + 1, q + 10, q, q + 10, q + 9); } return g.build(); }
const EG = eyeGeo(.0175);

export function hatMesh(id) {
  const g = {}, G = n => g[n] ||= new Geo(), W = c => G('white').color(c);
  const band = (c, y, r) => W(c).at(0, y, 0).loft([[0, r, r * 1.16], [.02, r, r * 1.16]], 14);
  const dome = (c, h = .1, r = .088, n = 'cloth') => G(n).color(c).at().loft([[-.01, r, r * 1.17], [h * .5, r * .97, r * 1.12], [h * .85, r * .62, r * .7], [h, .001, .001]], 14);
  switch (id) {
    case 'cap': dome('#b02a26'); G('cloth').color('#7c1a18').at(0, 0, .09, .12).box(0, -.006, .045, .13, .012, .1); W('#f0e6cc').at(0, .045, .1, -.35).box(0, 0, 0, .05, .03, .006); break;
    case 'paper': G('cloth').color('#efe9da').at().box(0, -.005, 0, .13, .075, .23); G('cloth').color('#c4342c').at().box(0, .012, 0, .134, .018, .234); break;
    case 'beanie': dome('#3d6a5a', .13); G('cloth').color('#2a4a40').at().loft([[-.02, .092, .107], [.025, .093, .108]], 14); G('cloth').color('#d9cfae').at().ball(0, .14, 0, .025, 8, 5); break;
    case 'cowboy': G('cloth').color('#7a4e28').at().loft([[0, .16, .2], [.004, .155, .195], [.006, .09, .1], [.07, .078, .095], [.12, .06, .085], [.105, .001, .001]], 16); G('cloth').color('#6a4020').at().loft([[0, .16, .2], [-.004, .08, .09]], 16); band('#2a1a10', .008, .091); break;
    case 'tophat': G('cloth').color('#17151a').at().loft([[0, .14, .155], [.008, .14, .155], [.01, .085, .098], [.19, .092, .105], [.192, .001, .001]], 16); G('cloth').at().loft([[0, .14, .155], [-.003, .08, .09]], 16); band('#8a1c22', .012, .088); break;
    case 'cone': G('white').color('#e0601c').at().box(0, -.01, 0, .24, .018, .24); G('white').at().loft([[.008, .1, .1], [.3, .014, .014], [.302, .001, .001]], 12); W('#f4efe2').at().loft([[.1, .072, .072], [.16, .054, .054]], 12); break;
    case 'crown': G('metal').color('#f2c23a').at().loft([[0, .09, .104], [.05, .095, .11]], 14); G('metal').at().loft([[.05, .09, .105], [0, .085, .1]], 14); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; G('metal').at(Math.sin(a) * .092, .045, Math.cos(a) * .107, 0, a).loft([[0, .02, .005], [.05, .001, .001]], 4); W(i & 1 ? '#c02030' : '#2a60c0').at(Math.sin(a) * .097, .025, Math.cos(a) * .112).ball(0, 0, 0, .009, 5, 4); } break;
    case 'chef': G('cloth').color('#f2efe6').at().loft([[-.005, .088, .102], [.06, .088, .102], [.09, .12, .13], [.15, .125, .135], [.18, .08, .09], [.185, .001, .001]], 12); break;
    case 'party': W('#d83a7c').at().loft([[0, .075, .085], [.2, .001, .001]], 10); W('#f5e04a').at(0, .2, 0).ball(0, 0, 0, .02, 6, 4); for (let i = 0; i < 6; i++) { const a = i * 1.05; W(['#58c8f0', '#f5e04a'][i & 1]).at(Math.sin(a) * .052, .06 + (i % 3) * .02, Math.cos(a) * .058).ball(0, 0, 0, .01, 5, 3); } break;
    case 'pumpkin': G('white').color('#d9731c').at(0, -.09, 0).loft([[-.06, .06, .06], [-.02, .125, .13], [.06, .145, .15], [.13, .13, .135], [.18, .06, .06], [.175, .001, .001]], 16, { disp: (a, y, P) => { const k = 1 - .07 * Math.abs(Math.sin(a * 4)); P[0] *= k; P[2] *= k; } }); W('#4a6a2a').at(0, .08, 0, .2).cyl(0, 0, 0, .014, .05, 6); W('#120804'); for (const q of [-1, 1]) G('white').at(q * .055, -.035, .142, 0, q * .35).loft([[0, .026, .008], [.035, .001, .001]], 4); G('white').at(0, -.095, .143).box(0, 0, 0, .11, .02, .014); break;
    case 'halo': G('light').color('#ffe98a').at(0, .09, 0); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; G('light').at(Math.sin(a) * .1, .1, Math.cos(a) * .1, 0, a).box(0, 0, 0, .05, .012, .014); } break;
    case 'bucket': G('metal').color('#a8b0b4').at(0, -.03, 0).loft([[0, .115, .128], [.17, .09, .1], [.171, .001, .001]], 14); G('metal').at(0, -.03, 0).loft([[.01, .112, .125], [0, .115, .128]], 14); break;
  }
  const o = new THREE.Group(); for (const n in g) o.add(g[n].mesh(m(n, n === 'light' ? { glow: 1 } : { two: true }))); return o;
}
export function faceMesh(id) {
  const g = new Geo(), l = new Geo(), o = new THREE.Group(), frame = (c) => { g.color(c); for (const q of [-1, 1]) { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; g.at(q * .034 + Math.cos(a) * .023, .125 + Math.sin(a) * .02, .099, 0, 0, a + 1.57).box(0, -.003, 0, .016, .005, .005); } g.at(q * .073, .125, .05).box(0, 0, 0, .004, .005, .1); } g.at(0, .127, .1).box(0, 0, 0, .024, .005, .005); };
  if (id === 'glasses') frame('#1a1614');
  if (id === 'shades') { frame('#111'); l.color('#0c0c12'); for (const q of [-1, 1]) l.at(q * .034, .106, .101).box(0, 0, 0, .044, .036, .003); }
  if (id === 'mask') { g.color('#9ec4c8').at(0, .025, .012).loft([[0, .058, .078], [.03, .071, .1], [.07, .076, .092]], 10, { a0: -1.3, a1: 1.3 }); }
  if (id === 'stache') { g.color('#20140c'); for (const q of [-1, 1]) g.at(q * .014, .066, .098, 0, 0, -q * .35).box(0, 0, 0, .034, .012, .012); }
  if (id === 'patch') { g.color('#15120f').at(.034, .108, .092, 0, .3).box(0, 0, 0, .04, .036, .008); g.at(0, .145, 0, .1, 0, -.12).loft([[0, .082, .098], [.006, .082, .098]], 14); }
  if (id === 'nose') g.color('#d0221c').at(0, .09, .118).ball(0, 0, 0, .021, 8, 6);
  if (g.p.length) o.add(g.mesh(m('white', { two: true }))); if (l.p.length) o.add(l.mesh(m('white'))); return o;
}
export const HATS = [['none', 'No hat'], ['cap', 'Shift cap'], ['paper', 'Paper hat'], ['beanie', 'Beanie'], ['chef', 'Chef hat'], ['cowboy', 'Cowboy'], ['tophat', 'Top hat'], ['crown', 'Crown'], ['cone', 'Traffic cone'], ['party', 'Party hat'], ['pumpkin', 'Pumpkin'], ['bucket', 'Bucket'], ['halo', 'Halo']];
export const FACES = [['none', 'Nothing'], ['glasses', 'Glasses'], ['shades', 'Shades'], ['mask', 'Face mask'], ['stache', 'Moustache'], ['patch', 'Eye patch'], ['nose', 'Clown nose']];

const lerp = (a, b, t) => a + (b - a) * t;
export class Human {
  constructor({ seed = 1, tells = [], uniform = null, hat = 'none', face = 'none' } = {}) {
    const r = rng(seed * 7919 + 13), has = k => tells.includes(k), pick = a => a[r() * a.length | 0];
    const o = { seed, skin: pick(SKIN), hairC: pick(HAIR), age: r() < .35, freck: r() < .25, stubble: r() < .3, brow: 1.6 + r() * 1.8, browA: r() * 4 - 2, smile: r() * 4 - 1.5, lip: r() < .3 ? pick(['#9a3a3c', '#7a2630', '#a8564e']) : null, shirt: pick(CLOTH), pants: pick(PANTS), shoe: pick(['#2a2422', '#8a8478', '#5a2a22', '#1c2430']), top: pick(['tee', 'plaid', 'stripe', 'jacket', 'hoodie', 'suit', 'tee']), maw: has('b_maw'), ribs: has('b_ribs') };
    if (uniform) { o.shirt = uniform; o.top = 'uniform'; o.pants = '#24262a'; o.shoe = '#1a1817'; }
    this.tells = tells; this.seed = seed; this.skin = o.skin; const wide = .92 + r() * .26, tall = .93 + r() * .13, shortSl = uniform || (['tee', 'stripe'].includes(o.top)), iris = pick(['#4a2f1a', '#3a6a8a', '#4f7a3a', '#6a5a3a', '#2a1c12']);
    this.tex = toTex(atlas(o, r), false); const MT = this.mat = mat(this.tex), root = this.group = new THREE.Group(), B = this.b = {};
    const bone = (n, p, x, y, z) => { const b = B[n] = new THREE.Object3D(); b.position.set(x, y, z); p.add(b); return b; };
    const M2 = this.mat2 = mat(this.tex, { two: true }), put = (b, f, mm) => { const g = new Geo(); f(g); const q = g.mesh(mm || MT); b.add(q); return q; };
    const legK = has('l_long') ? 1.38 : 1, hipY = .92 * legK; this.hipY = hipY; this.legK = legK; root.scale.setScalar(tall);
    const hips = bone('hips', root, 0, hipY, 0), spine = bone('spine', hips, 0, 0, 0);
    // torso
    const TR = [[-.05, .148, .1], [.04, .162, .115], [.15, .146, .106], [.24, .155, .112, 0, .004], [.34, .178, .12, 0, .006], [.42, .19, .112], [.47, .182, .1], [.505, .11, .074], [.545, .055, .055, 0, -.004]].map(q => [q[0], q[1] * wide, q[2] * (wide * .5 + .5), q[3], q[4]]);
    put(spine, g => { g.uv(RC.torso).loft(TR, 16, { sq: .9 }); g.uv(RC.pants).loft([[-.1, .11, .085], [-.05, .15 * wide, .102]], 12); });
    if (o.top === 'hoodie') put(spine, g => g.uv(RC.sleeve).at(0, .5, -.055).ball(0, 0, 0, [.12, .05, .06], 10, 5));
    if (o.ribs) put(spine, g => { g.uv(RC.teeth); for (let i = 0; i < 4; i++) for (const q of [-1, 1]) g.at(q * .055, .2 + i * .045, .105, .3, q * .7, q * .25).box(0, 0, .012, .1, .014, .026); });
    if (has('b_lump')) this.lump = put(spine, g => g.uv(RC.sleeve).ball(0, 0, 0, [.05, .042, .036], 9, 6));
    // neck and head
    const nk = has('b_neck') ? .3 : .075, neck = bone('neck', spine, 0, .52, -.004), head = bone('head', neck, 0, nk, .008); this.neckTell = has('b_neck');
    put(neck, g => { g.uv(RC.skin); const n = has('b_neck') ? 7 : 2, q = []; for (let i = 0; i <= n; i++) q.push([(nk + .05) * i / n - .02, .05 + (i % 2 && n > 2 ? .006 : 0), .052]); g.loft(q, 10); });
    const jaw = .92 + r() * .16, hw = .95 + r() * .1, nose = .75 + r() * .6;
    put(head, g => {
      g.uv(RC.head).loft([[-.012, .036, .04, 0, .002], [0, .05, .058, 0, .008], [.018, .06, .073, 0, .009], [.045, .068, .083, 0, .006], [.07, .073, .088, 0, .003], [.09, .0755, .09, 0, .002], [.108, .077, .091], [.125, .078, .0915], [.145, .0795, .094, 0, -.002], [.175, .079, .094, 0, -.005], [.2, .072, .087, 0, -.008], [.225, .054, .066, 0, -.01], [.242, .028, .034, 0, -.012], [.247, .001, .001, 0, -.012]].map(q => [q[0], q[1] * hw * (q[0] < .06 ? jaw : 1), q[2], q[3], q[4]]), 24, {
        vf: y => Math.max(0, Math.min(1, y / .247)), disp: (a, y, P) => {
          const k = Math.abs(a) < .1 ? 1 : Math.abs(a) < .3 ? .32 : 0; const N = { .07: .012, .09: .025, .108: .016, .125: .008, .145: .005 }[y] || 0; P[2] += k * N * nose; if (y === .07 && k === 1) P[1] += .008;
          if ((y === .125 || y === .108) && Math.abs(a) > .2 && Math.abs(a) < .75) P[2] -= .007; if (y === .045 && k) P[2] += .004; if (y === 0 && k) P[2] += .005;
        }
      });
      for (const q of [-1, 1]) g.uv(RC.skin).at(q * .078 * hw, .108, -.006, 0, q * .45, q * .08).ball(0, 0, 0, [.008, .028, .018], 8, 5);
    });
    // eyes
    const ek = tells.find(k => k[0] === 'e'), EM = eyeMat(['e_black', 'e_white', 'e_slit', 'e_red'].includes(ek) ? ek : 'n', iris); this.eyes = []; this.lids = [];
    const eye = (x, y, z, s = 1) => {
      const b = new THREE.Object3D(); b.position.set(x, y, z); b.scale.setScalar(s); head.add(b); const e = new THREE.Mesh(EG, EM); b.add(e); this.eyes.push(e);
      const lid = new THREE.Object3D(); b.add(lid); const g = new Geo().uv(RC.skin); g.ball(0, 0, 0, .0192, 10, 4, { part: .5, from: Math.PI / 2 }); lid.add(g.mesh(MT)); this.lids.push(lid);
      const low = new Geo().uv(RC.skin).at(0, 0, 0, 3.72).ball(0, 0, 0, .0188, 10, 4, { part: .5, from: Math.PI / 2 }); b.add(low.mesh(MT));
    };
    const ex = .033 * hw; eye(-ex, .125 + (ek === 'e_uneven' ? .024 : 0), .069); eye(ex, .125 - (ek === 'e_uneven' ? .012 : 0), .069, ek === 'e_uneven' ? 1.25 : 1); if (ek === 'e_third') eye(0, .172, .072, 1.25);
    // hair
    const hs = uniform ? r() * 5 | 0 : r() * 8 | 0; this.hair = null; const big = ['pumpkin', 'bucket'].includes(hat);
    if (hs !== 7 && !big) this.hair = put(head, g => {
      g.uv(RC.hair); const top = [[.17, .083, .1, 0, -.006], [.2, .078, .094, 0, -.01], [.228, .06, .073, 0, -.012], [.25, .03, .036, 0, -.014], [.256, .001, .001, 0, -.014]], back = (y0, w = 1, a = 1.35) => { g.loft([[y0, .072 * w, .088 * w, 0, -.012], [y0 * .5 + .085, .083 * w, .099 * w, 0, -.01], [.172, .083, .1, 0, -.006]], 14, { a0: a, a1: Math.PI * 2 - a, fullU: true }); };
      const fringe = k => ({ disp: (a, y, P) => { if (y === .17 && Math.abs(a) < 1) P[1] += k * (1 - Math.abs(a) * .6); } });
      if (hs === 0) { g.loft(top, 14, fringe(.022)); back(.07); }
      else if (hs === 1) { g.loft(top, 14, fringe(-.004)); back(-.05, 1.14, 1.05); }
      else if (hs === 2) { g.loft(top, 14, fringe(.028)); back(.05); g.at(0, .2, -.115).ball(0, 0, 0, .042, 9, 6); g.at(); }
      else if (hs === 3) { g.loft([[.155, .087, .104, 0, -.01], [.19, .1, .118, 0, -.012], [.235, .092, .108, 0, -.014], [.275, .06, .07, 0, -.014], [.29, .001, .001, 0, -.014]], 14, fringe(.03)); back(.06, 1.1, 1.3); }
      else if (hs === 4) { g.loft(top, 14, fringe(.03)); back(.09, 1, 1.5); }
      else if (hs === 5) { for (let i = 0; i < 6; i++) g.at(0, .2 + Math.sin(i / 5 * 2.6) * .055, .07 - i * .034, -.5 + i * .3).box(0, 0, 0, .026, .055, .04); g.at(); }
      else { g.loft(top, 14, fringe(.01)); back(.03, 1.06, 1.15); g.at(0, .15, -.125, -.35).loft([[.03, .02, .02], [0, .03, .028], [-.12, .026, .022], [-.22, .004, .004]], 8); g.at(); }
    }, M2);
    if (hat && hat !== 'none') { const h = hatMesh(hat); h.position.set(0, hs === 3 && !big ? .215 : .19, -.007); if (hs === 3 && this.hair && !['halo', 'party'].includes(hat)) this.hair.scale.y = .86; h.scale.setScalar(1.06); head.add(h); this.hat = h; }
    if (face && face !== 'none') head.add(faceMesh(face)); else if (!uniform && !ek && r() < .16) head.add(faceMesh('glasses'));
    // arms
    const thumbs = [], armL = has('a_long') ? 1.42 : 1;
    this.arms = []; const arm = (q, y = .455, x = .185 * wide + .012, small = 1, k = armL) => {
      const n = 'arm' + this.arms.length, sh = bone(n, spine, q * x, y, 0); sh.scale.setScalar(small); const U1 = .275 * k, U2 = .245 * k;
      put(sh, g => { g.uv(RC.sleeve).loft([[.03, .008, .01], [.022, .032, .04], [-.015, .049, .056], [-.1, .05, .052], shortSl ? [-.17, .056, .056] : [-U1 - .01, .043, .045]], 10); if (shortSl) g.uv(RC.skin).loft([[-.12, .045, .045], [-U1 * .6, .044, .044], [-U1 - .01, .036, .038]], 10); });
      const el = bone(n + 'e', sh, 0, -U1, 0), sk2 = shortSl ? RC.skin : RC.sleeve;
      put(el, g => { g.uv(sk2).loft([[.025, .03, .032], [0, .038, .04], [-U2 * .3, .042, .042], [-U2, shortSl ? .025 : .036, shortSl ? .022 : .034]], 10); if (!shortSl) g.uv(RC.sleeve).loft([[-U2, .036, .034], [-U2 + .002, .01, .01]], 8); });
      let end = el, ey = -U2; if (has('a_elbow') && small === 1) { const e2 = bone(n + 'x', el, 0, -U2, 0); put(e2, g => g.uv(RC.skin).loft([[.02, .026, .026], [0, .036, .036], [-.08, .032, .032], [-.17, .023, .021]], 9)); end = e2; ey = -.17; this.xel = true; }
      const hand = bone(n + 'h', end, 0, ey, 0), nf = has('f_six') ? 6 : has('f_three') ? 3 : 4, fl = has('f_long') ? 2.1 : 1;
      put(hand, g => {
        g.uv(RC.skin).loft([[.015, .021, .018], [-.02, .034, .017], [-.055, .043, .0165], [-.092, .041, .013], [-.098, .03, .006]], 10, { sq: .75 });
        const W = nf === 6 ? .088 : .078; for (let i = 0; i < nf; i++) { const t = nf === 1 ? .5 : i / (nf - 1), X = (t - .5) * W * (nf === 3 ? 1.05 : 1), L = (.07 + .016 * Math.sin(t * Math.PI)) * fl, rr = nf === 6 ? .0088 : nf === 3 ? .0125 : .0102; g.at(X, -.088, 0, .1, 0, (t - .5) * .3).loft([[.008, rr, rr], [-L * .45, rr * 1.03, rr], [-L * .5, rr * .92, rr * .9], [-L * .92, rr * .85, rr * .8], [-L, .002, .002]], 6); g.color('#ffe9dc').at(X + (t - .5) * -.0, -.088, 0, .1, 0, (t - .5) * .3).box(0, -L * .97, -rr * .8, rr * 1.2, .013, .003); g.color('#fff'); }
        g.at(-q * .034, -.03, .006, .15, 0, -q * .75).loft([[.01, .013, .013], [-.035, .0125, .012], [-.068 * (fl > 1 ? 1.6 : 1), .002, .002]], 6); g.at();
      });
      this.arms.push({ sh, el, hand, q, small, x: end === el ? null : end });
    };
    const uneven = has('a_uneven'); arm(1, .455, undefined, 1, armL); arm(-1, .455, undefined, 1, uneven ? 1.32 : armL); if (has('a_third')) arm(1, .26, .14 * wide, .82, 1);
    // legs
    const lt2 = has('l_thin') ? .46 : 1; this.legs = []; const leg = (q, x = .085 * wide, z = 0) => {
      const n = 'leg' + this.legs.length, hp = bone(n, hips, q * x, -.03, z), T1 = .42 * legK, T2 = .4 * legK;
      put(hp, g => g.uv(RC.pants).loft([[.05, .07, .08], [0, .088, .098], [-T1 * .5, .074 * lt2, .08 * lt2], [-T1 - .01, .058 * lt2, .062 * lt2]], 12));
      const kn = bone(n + 'k', hp, 0, -T1, 0); put(kn, g => g.uv(RC.pants).loft([[.03, .045 * lt2, .05 * lt2], [0, .06 * lt2, .064 * lt2], [-T2 * .35, .061 * lt2, .066 * lt2, 0, -.008], [-T2 + .02, .052 * lt2, .056 * lt2], [-T2 - .01, .057 * lt2, .062 * lt2], [-T2 - .008, .02, .02]], 12));
      const ft = bone(n + 'f', kn, 0, -T2, 0); put(ft, g => g.uv(RC.shoe).at(0, -.07, .045).loft([[0, .047, .13], [.018, .049, .132], [.04, .044, .115, 0, -.008], [.065, .038, .07, 0, -.035], [.085, .034, .045, 0, -.045]], 12, { sq: .85 })); this.legs.push({ hp, kn, ft, q });
    };
    leg(1); leg(-1); if (has('l_third')) leg(0, 0, -.06); this.back = has('l_back');
    // monster parts, hidden until reveal
    const maw = this.maw = new THREE.Group(); maw.position.set(0, .06, .05); head.add(maw); maw.visible = false;
    { const g = new Geo().uv(RC.gore); g.at(0, 0, .02, Math.PI / 2).loft([[0, .02, .03], [.02, .055, .085], [.06, .066, .1]], 14); g.at(0, 0, .02, Math.PI / 2).loft([[.061, .07, .104], [.02, .06, .09]], 14); g.uv(RC.teeth); for (let k = 0; k < 2; k++) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + k * .2, rx = k ? .045 : .063, ry = k ? .068 : .097; g.at(Math.sin(a) * rx, -Math.cos(a) * ry, k ? .055 : .08, 0, 0, a).loft([[0, .008, .006], [.036 + (i % 3) * .012, .001, .001]], 4); } g.uv(RC.gore).at(0, -.05, .06, 1.1, 0, .15).loft([[0, .022, .01], [.12, .018, .008], [.22, .004, .003]], 7); maw.add(g.mesh(mat(this.tex, { two: true }))); }
    const sp = this.spikes = put(spine, g => { g.uv(RC.teeth); for (let i = 0; i < 6; i++) g.at(0, .1 + i * .075, -.09, -1.9 + i * .1).loft([[0, .02, .025], [.08, .013, .015], [.17 - i * .012, .001, .001]], 5); g.uv(RC.gore); for (let i = 0; i < 3; i++) for (const q of [-1, 1]) g.at(q * .1, .2 + i * .09, .1, .2, q * .5, q * .5).box(0, 0, 0, .11, .02, .025); }); sp.visible = false;
    this.ph = r() * 9; this.sp = 0; this.rv = 0; this.up = 0; this.ct = 0; this.bl = r() * 4; this.look = null; this.pose = 'idle'; this.speed = 0; this.dead = 0; this.babble = 0;
  }
  setRedMat() { this.mat.uniforms.tint.value.set('#d9a8a0'); }
  update(dt, t) {
    const B = this.b, ps = this.pose, k = 1 - Math.exp(-dt * 9); this.sp = lerp(this.sp, this.speed, k); this.ph += dt * this.sp * 4.4 / this.legK; this.up = lerp(this.up, ps === 'hands' ? 1 : 0, k); this.ct = lerp(this.ct, ps === 'counter' ? 1 : 0, k); this.rv = Math.max(0, Math.min(1, this.rv + (ps === 'reveal' || ps === 'attack' ? dt * 1.1 : -dt * 3)));
    this.dead = lerp(this.dead, ps === 'dead' ? 1 : 0, 1 - Math.exp(-dt * 5));
    const st = v => Math.round(v * 24) / 24, ph = st(this.ph), w = Math.min(1, this.sp / 1.2), br = Math.sin(t * 1.7 + this.seed), rv = this.rv, at = ps === 'attack' ? 1 : 0, jit = rv > 0 ? (Math.random() - .5) * .16 * rv : 0;
    B.hips.position.y = this.hipY - Math.abs(Math.sin(ph)) * .03 * w - rv * .035 * this.legK - this.dead * (this.hipY - .14) - (this.back ? .05 : 0); B.hips.rotation.set(-this.dead * 1.5 + rv * .15, 0, Math.sin(ph) * .035 * w);
    B.spine.rotation.set(.03 * w + rv * .4 + (this.back ? .1 : 0) + jit * .5, Math.sin(ph) * .07 * w, jit); B.spine.scale.set(1 + br * .006, 1, 1 + br * .02);
    let hy = 0, hx = 0; if (this.look && !this.dead) { const p = B.head.getWorldPosition(new THREE.Vector3()), d = this.look.clone().sub(p), yaw = Math.atan2(d.x, d.z) - this.group.rotation.y; hy = Math.atan2(Math.sin(yaw), Math.cos(yaw)); hx = -Math.atan2(d.y, Math.hypot(d.x, d.z)); }
    const cy = Math.max(-.95, Math.min(.95, hy)), cx = Math.max(-.6, Math.min(.6, hx));
    B.neck.rotation.set(rv * -.25 + cx * .3, cy * .35, this.neckTell ? Math.sin(t * .9 + this.seed) * .16 : 0);
    B.head.rotation.x = lerp(B.head.rotation.x, cx * .7 + jit - (this.babble > 0 ? Math.abs(Math.sin(t * 16)) * .05 : 0), k); B.head.rotation.y = lerp(B.head.rotation.y, cy * .65 + jit, k); B.head.rotation.z = Math.sin(t * .6 + this.seed) * .04 + rv * Math.sin(t * 23) * .2;
    this.babble = Math.max(0, this.babble - dt);
    this.bl -= dt; if (this.bl < -.14) this.bl = 1.5 + Math.random() * 4; const lid = this.bl < 0 ? .55 : -.5; for (const l of this.lids) l.rotation.x = lid - rv * .5; for (const e of this.eyes) e.rotation.set(Math.max(-.35, Math.min(.35, hx - cx * .9)), Math.max(-.45, Math.min(.45, hy - cy * .9)), 0);
    this.arms.forEach((a, i) => {
      const s = i % 2 ? -1 : 1, sw = Math.sin(ph + (i % 2 ? Math.PI : 0)) * .55 * w; let sx = -sw, sz = a.q * .09, ex = -.18 - Math.max(0, sw) * .4, h = 0, sy = 0, hxr = 0;
      const mix = (v, T) => { sx = lerp(sx, T[0], v); sz = lerp(sz, T[1], v); ex = lerp(ex, T[2], v); hxr = lerp(hxr, T[3], v); sy = lerp(sy, T[4] || 0, v); };
      if (this.ct > .01) mix(this.ct, [-.62, a.q * .06, -1.02, .12, -a.q * .3]);
      if (this.up > .01) mix(this.up, [-.75, a.q * .28, -1.95, -.25, a.q * .1]);
      if (rv > 0) mix(rv, at ? [-1.7 + Math.sin(t * 19 + i * 2.2) * .85, a.q * .35, -.5 + Math.sin(t * 19 + i) * .4, -.3] : [-.9 + jit, a.q * .75, -.9 + jit * 2, .4]);
      if (this.dead > .01) mix(this.dead, [.3 + (this.thrash ? Math.sin(t * 17 + i) * 1 : 0), a.q * 1.1, -.4, 0]);
      a.sh.rotation.set(sx, sy, sz); a.el.rotation.x = ex * (a.x ? .55 : 1); if (a.x) a.x.rotation.x = -ex * -.35 + .15 * Math.sin(t * 1.3); a.hand.rotation.set(hxr, this.up > .5 ? 0 : -a.q * 1.2 * (1 - this.ct) * (1 - rv), 0); a.sh.scale.set(a.small, a.small * (1 + rv * .35), a.small); a.hand.scale.set(1 + rv * .25, 1 + rv * .9, 1);
      if (a.small < 1 && !rv) { a.sh.rotation.set(-.5 + Math.sin(t * 1.1) * .15, 0, .5); a.el.rotation.x = -1.1; }
    });
    this.legs.forEach((l, i) => { const p = ph + (i === 1 ? Math.PI : i === 2 ? 1.5 : 0), sw = Math.sin(p) * .5 * w, bend = Math.max(0, Math.cos(p)) * .85 * w + rv * .35; if (this.back) { l.hp.rotation.x = sw + .42; l.kn.rotation.x = -(.85 + bend * .4); l.ft.rotation.x = .43; } else { l.hp.rotation.x = -sw - rv * .2 + this.dead * (this.thrash ? Math.sin(t * 13 + i * 2) * .4 : -.1); l.kn.rotation.x = bend; l.ft.rotation.x = -Math.min(.3, bend * .3); } l.hp.rotation.z = l.q * .03; });
    if (this.lump) { this.lump.position.set(Math.sin(t * .9 + this.seed) * .085, .2 + Math.sin(t * 1.43) * .09, .1); this.lump.scale.setScalar(1 + Math.sin(t * 5) * .16); }
    this.maw.visible = this.spikes.visible = rv > .05; if (rv > .05) { this.maw.scale.setScalar(.3 + rv * (1 + Math.sin(t * 14) * .14)); this.spikes.scale.z = rv; for (const e of this.eyes) e.scale.setScalar(1 + rv * .35); this.mat.uniforms.tint.value.setRGB(1 - rv * .25, 1 - rv * .5, 1 - rv * .52); }
  }
  dispose() { this.group.traverse(o => { if (o.geometry && o.geometry !== EG) o.geometry.dispose(); }); this.tex.dispose(); this.mat.dispose(); }
}

/* ---------- items ---------- */
export const ITEMS = {
  burger: ['Burger', 9], fries: ['Fries', 5], soda: ['Soda', 4], nuggets: ['Nuggets', 7], shake: ['Milkshake', 6], pie: ['Hot pie', 5],
  chips: ['Chips', 5], cola: ['Cola', 4], energy: ['Energy drink', 6], candy: ['Candy bar', 3], hotdog: ['Hot dog', 6], coffee: ['Coffee', 5], oil: ['Motor oil', 14],
  redtee: ['Red tee', 18], bluetee: ['Blue tee', 18], hoodie: ['Hoodie', 35], jeans: ['Jeans', 30], sneakers: ['Sneakers', 45], scarf: ['Scarf', 15],
};
const lab = (k, bg, fg, t, w = 64, h = 64, sz = 18) => sign('i' + k, w, h, x => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(4, 0, 6, h); x.save(); x.translate(w / 2, h / 2); x.rotate(-.16); x.fillStyle = fg; x.font = `900 ${sz}px Arial`; x.fillText(t, 0, 0); x.restore(); noise(x, w, h, 14, 2); });
const lm = {}; const L = (...a) => lm[a[0]] ||= mat(lab(...(['fries', 'soda', 'shake', 'cola', 'energy', 'coffee'].includes(a[0]) ? [a[0], a[1], a[2], a[3], 128, 64, 17] : a[0] === 'chips' ? [a[0], a[1], a[2], a[3], 128, 96, 15] : a)));
const pz = {};
export function item(id) {
  if (pz[id]) return pz[id].clone();
  const o = new THREE.Group(), a = new Geo(), W = c => a.color(c); let P = [];
  const lb = (mt, f) => { const g = new Geo(); f(g); P.push(g.mesh(mt)); };
  switch (id) {
    case 'burger': W('#c98a42').at().loft([[0, .055, .055], [.004, .066, .066], [.02, .066, .066], [.022, .001, .001]], 14); W('#4a2614').at(0, .021, 0).cyl(0, 0, 0, .068, .018, 12); W('#eab22c').at(0, .038, 0, 0, .5).box(0, 0, 0, .12, .004, .12); W('#5fa034').at(0, .042, 0).loft([[0, .07, .07], [.006, .076, .076], [.012, .066, .066]], 16, { disp: (q, y, p) => p[1] += Math.sin(q * 6) * .004 }); W('#c23a24').at(0, .05, 0).cyl(0, 0, 0, .06, .008, 12); W('#d69a4c').at(0, .056, 0).loft([[0, .068, .068], [.018, .067, .067], [.036, .05, .05], [.046, .02, .02], [.047, .001, .001]], 14); W('#f5e6bc'); for (let i = 0; i < 12; i++) { const q = i * 2.4, s = .012 + (i % 4) * .011; a.at(Math.sin(q) * s, .1 - s * s * 9, Math.cos(q) * s).box(0, 0, 0, .006, .003, .004); } break;
    case 'fries': lb(L('fries', '#b8241e', '#f6c83a', 'GRIN'), g => g.loft([[0, .034, .02], [.075, .048, .03]], 10, { sq: .6, disp: (q, y, p) => { if (y > .05) p[1] += Math.abs(q) < 1 ? -.012 : .006; } })); W('#7c1612').at().loft([[.07, .044, .027], [.045, .038, .022], [.044, .001, .001]], 10, { sq: .6 }); for (let i = 0; i < 17; i++) { W(i % 3 ? '#eec05a' : '#d99a34').at(-.034 + (i % 6) * .0135, .035, -.014 + (i % 3) * .013, (i % 3 - 1) * .1, 0, (2.5 - i % 6) * .06).box(0, 0, 0, .009, .06 + (i * 7 % 5) * .008, .009); } break;
    case 'soda': case 'shake': { const s = id === 'soda'; lb(s ? L('soda', '#c4281f', '#fff', 'FIZZ') : L('shake', '#e7a5b4', '#6a2338', 'SHAKE', 64, 64, 15), g => g.loft([[0, .03, .03], [.115, .042, .042]], 12)); if (s) W('#e8e6de').at(0, .113, 0).cyl(0, 0, 0, .045, .008, 12); else W('#f4e4da').at(0, .112, 0).loft([[0, .043, .043], [.02, .038, .038], [.035, .024, .024], [.055, .001, .001]], 10); W(s ? '#f3f0ea' : '#d43a50').at(.012, .1, 0, 0, 0, -.14).cyl(0, 0, 0, .0045, .1, 6); if (!s) W('#c01c28').at(0, .168, 0).ball(0, 0, 0, .012, 7, 5); break; }
    case 'nuggets': lb(L('nug', '#e3b22c', '#8a1c16', 'NUGS'), g => g.box(0, 0, 0, .12, .035, .085)); for (let i = 0; i < 7; i++) W(i & 1 ? '#c98434' : '#b26c24').at(-.036 + (i % 4) * .025, .04, -.018 + (i % 2) * .034, i, i * 2).ball(0, 0, 0, [.021, .014, .017], 7, 5); break;
    case 'pie': lb(L('pie', '#3a7a4a', '#f7ebc8', 'PIE', 64, 32, 18), g => g.box(0, 0, 0, .13, .032, .06)); W('#c98a3e').at(.07, .004, 0).box(0, 0, 0, .02, .024, .05); break;
    case 'chips': lb(L('chips', '#d9822a', '#fff6d0', 'KRUNCH', 64, 96, 15), g => g.loft([[0, .055, .003], [.012, .056, .008], [.075, .055, .03], [.145, .056, .008], [.158, .055, .003]], 12, { vf: y => y / .158 })); break;
    case 'cola': case 'energy': { const c = id === 'cola'; W('#c4c8ca').at().loft([[0, .022, .022], [.008, .027, .027]], 12); lb(c ? L('cola', '#a3161c', '#fff', 'KOLA') : L('energy', '#15181c', '#7cf03a', 'VOLT'), g => g.loft([[.008, .027, .027], [c ? .1 : .13, .027, .027]], 12)); W('#c4c8ca').at(0, c ? .1 : .13, 0).loft([[0, .027, .027], [.008, .022, .022], [.006, .001, .001]], 12); W('#8f9496').at(0, c ? .107 : .137, .006).box(0, 0, 0, .008, .002, .016); break; }
    case 'candy': lb(L('candy', '#5a2a86', '#ffd84a', 'NUTTO', 96, 32, 20), g => g.box(0, .004, 0, .12, .02, .038)); W('#8a4ab8').at().box(-.068, .008, 0, .016, .008, .042).box(.068, .008, 0, .016, .008, .042); break;
    case 'hotdog': W('#e8e2d2').at().box(0, 0, 0, .15, .008, .06); W('#d09a50').at(0, .02, .014, 0, 0, 1.571).loft([[-.068, .004, .004], [-.06, .017, .014], [.06, .017, .014], [.068, .004, .004]], 8); a.at(0, .02, -.014, 0, 0, 1.571).loft([[-.068, .004, .004], [-.06, .017, .014], [.06, .017, .014], [.068, .004, .004]], 8); W('#a8402a').at(0, .032, 0, 0, 0, 1.571).loft([[-.08, .002, .002], [-.074, .013, .013], [.074, .013, .013], [.08, .002, .002]], 8); W('#f0c020'); for (let i = 0; i < 11; i++) a.at(-.06 + i * .012, .044, (i & 1 ? .005 : -.005), 0, i & 1 ? .7 : -.7).box(0, 0, 0, .015, .004, .005); break;
    case 'coffee': lb(L('coffee', '#e8e0cc', '#5a3416', 'JOE'), g => g.loft([[0, .027, .027], [.095, .038, .038]], 12)); W('#7c4c26').at().loft([[.03, .0325, .0325], [.07, .0375, .0375]], 12); W('#2a211c').at(0, .094, 0).loft([[0, .041, .041], [.012, .039, .039], [.014, .001, .001]], 12); break;
    case 'oil': lb(L('oil', '#23262c', '#f0a01c', 'SLICK', 64, 64, 17), g => g.box(0, 0, 0, .1, .12, .05)); W('#1a1c20').at(0, .12, 0).loft([[0, .048, .024], [.025, .02, .018]], 8); W('#d8901a').at(.0, .145, 0).cyl(0, 0, 0, .017, .02, 8); W('#1a1c20').at(-.055, .06, 0).box(0, 0, 0, .012, .06, .02); break;
    case 'redtee': case 'bluetee': case 'hoodie': case 'jeans': { const c = { redtee: '#a02a2a', bluetee: '#2c5494', hoodie: '#5a6a4a', jeans: '#34456a' }[id], d = '#' + new THREE.Color(c).multiplyScalar(.65).getHexString(), h = id === 'hoodie' ? .05 : .034; const g = new Geo(); g.color(c).box(0, 0, 0, .19, h, .15, { s: .1 }).color(d).box(0, h * .5, .002, .192, .004, .152); if (id === 'jeans') { g.color(d).box(.04, h, .02, .06, .003, .06); g.color('#c99a3a').box(.04, h + .003, .045, .05, .001, .003); g.color('#7a4a24').box(-.06, h, -.05, .04, .003, .02); } else { g.color(d).at(0, h, -.045).loft([[0, .035, .02], [.006, .032, .018], [.007, .001, .001]], 10).at(); if (id === 'hoodie') g.color(c).at(0, h + .004, -.045).ball(0, 0, 0, [.055, .016, .03], 9, 5).at(); else g.color('#efe6cc').box(0, h, .02, .05, .001, .04); } P.push(g.mesh(m('cloth'))); break; }
    case 'sneakers': for (const q of [-1, 1]) { W('#f0ece0').at(q * .042, 0, 0).loft([[0, .032, .082], [.016, .033, .083]], 12, { sq: .85 }); W(q > 0 ? '#c23a2a' : '#c23a2a').at(q * .042, .016, 0).loft([[0, .031, .08], [.025, .028, .068, 0, -.006], [.05, .023, .04, 0, -.03], [.062, .021, .032, 0, -.034]], 12); W('#f6f2e8'); for (let i = 0; i < 4; i++) a.at(q * .042, .04 + i * .007, .036 - i * .013, .5).box(0, 0, 0, .034, .004, .005); W('#1a1412').at(q * .042, .06, -.034).box(0, 0, 0, .03, .003, .05); } break;
    case 'scarf': { const g = new Geo(); for (let i = 0; i < 6; i++) g.color(i & 1 ? '#d8c69a' : '#8a3a2a').box(-.07 + i * .028, 0, 0, .028, .03, .11, { s: .1 }); g.color('#d8c69a').box(0, .03, 0, .15, .012, .07, { s: .1 }); for (let i = 0; i < 9; i++) g.color('#8a3a2a').box(-.07 + i * .017, .002, .065, .006, .004, .025); P.push(g.mesh(m('cloth'))); break; }
  }
  if (a.p.length) P.push(a.mesh(m('white'))); P.forEach(p => o.add(p)); pz[id] = o; return o.clone();
}
/** The purge gun held by workers (first person). */
export function purger() {
  const o = new THREE.Group(), g = new Geo(), d = new Geo(), l = new Geo(), h = new Geo();
  g.color('#c9cfcc').box(0, 0, 0, .05, .06, .2).at(0, .03, -.1, -Math.PI / 2).loft([[0, .02, .02], [.1, .017, .017], [.105, .03, .03], [.13, .032, .032]], 10).at();
  d.color('#fff').box(0, -.1, .06, .034, .11, .045).box(0, .058, .02, .02, .012, .1).box(.028, .015, 0, .01, .03, .12);
  g.color('#c4922a').box(-.027, .01, 0, .006, .036, .15);
  l.color('#5cff9a').at(0, .072, .03).ball(0, 0, 0, [.017, .02, .017], 8, 5).at(0, .03, -.226).box(0, -.012, 0, .024, .024, .006);
  h.color('#4a6a78').at(0, -.055, .075, 0, 0, 0).ball(0, 0, 0, [.034, .045, .042], 9, 6); for (let i = 0; i < 4; i++) h.at(-.018, -.03 - i * .02, .045, 0, .2, 1.45).loft([[-.02, .011, .011], [.03, .01, .01]], 6); h.at(.005, -.09, .12, 1.15).loft([[0, .034, .036], [.3, .05, .05]], 9);
  o.add(g.mesh(m('metal')), d.mesh(m('dark')), h.mesh(m('cloth'))); o.lamp = l.mesh(mat(T('white'), { glow: 1 })); o.add(o.lamp); return o;
}
