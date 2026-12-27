// The Reference tab and Picture graphics: what they measure on drawn videos with known movement, and what reaches the timeline in both apps
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), R = require('../reference-core.js'), P = require('../parts-core.js'), PR = require('./fake-pr.js'), AE = require('./fake-ae.js');
const near = (a, b, by, why) => assert(Math.abs(a - b) <= by, `${why}: ${a} is not ${b}`), root = globalThis;

// ---------- the study of a reel ----------
{ // three shots of two textures; the last shot is the first one 20% closer
  const make = (w, h, rate) => { const n = Math.round(9 * rate), at = i => { const t = i / rate, b = Buffer.alloc(w * h * 3), z = t < 6 ? 1 : 1.2, other = t >= 3 && t < 6; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = ((x + 0.5) / w - 0.5) / z * 9, v = ((y + 0.5) / h - 0.5) / z * 16, q = other ? Math.sin(u * 2.3 + 1) * Math.cos(v * 1.1) : Math.sin(u * 1.4) * Math.cos(v * 1.9 + u), j = (y * w + x) * 3; b[j] = 110 + 80 * q; b[j + 1] = 100 + (other ? -60 : 60) * q; b[j + 2] = 120 + 50 * Math.cos(v); } return b; }, all = Array.from({ length: n }, (_, i) => at(i)); return { w, h, n, at: i => all[i] }; };
  const s = R.study({ small: make(72, 128, 30), fine: make(216, 384, 6), fps: 30, rate: 6, seat: null }); s.heard = null;
  assert.deepStrictEqual(s.shots.map(q => Math.round(q.from * 10) / 10), [0, 3, 6], 'the cuts'); near(s.pace, 3, 0.2, 'pace');
  const set = R.settings(s, 'Like test', null), base = { name: 'x', a: '#ffffff', b: '#000000', full: {}, number: {}, behind: [], card: {} }; assert(R.told(s).length > 2 && R.told(s).every(t => typeof t === 'string' && !/undefined|NaN/.test(t)), R.told(s).join('\n')); assert(set.hold >= 0.8 && set.hold <= 12 && /^#[0-9a-f]{6}$/i.test(set.main) && set.place > 10 && set.place < 91, JSON.stringify(set));
  const l = R.look(set, base, 'Reference test'); assert.strictEqual(l.name, 'Like test'); assert(!/NaN|undefined/.test(JSON.stringify(l)));
}
// ---------- the parts of a graphic ----------
const w = 180, h = 320, n = 90, back = t => { t = Math.min(1, Math.max(0, t)); const q = t - 1; return q * q * (2.70158 * q + 1.70158) + 1; }, out = t => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3, fr = [];
for (let i = 0; i < n; i++) { // a picture that pops in with a turn, a line of words that slides in, a disc that fades out
  const b = Buffer.alloc(w * h * 3), t = i / 30, k = back((t - 0.3) / 0.5), r = (1 - k) * -18 * Math.PI / 180, W = 110 * k, H = 120 * k, X = -60 + 150 * out((t - 1) / 0.4), o = t > 2.4 ? Math.max(0, 1 - (t - 2.4) / 0.4) : 1, Y = 280 - 20 * out((t - 1.5) / 0.3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = [18, 20, 30 + y / 16]; if (t >= 0.3) { const dx = x + 0.5 - 90, dy = y + 0.5 - 130, u = dx * Math.cos(r) + dy * Math.sin(r), v = dy * Math.cos(r) - dx * Math.sin(r); if (Math.abs(u) < W / 2 && Math.abs(v) < H / 2) { const a = u / W + 0.5, e = v / H + 0.5; c = [120 + 130 * Math.sin(a * 9), 130 + 110 * Math.sin(e * 11 + a * 5), 120 + 120 * Math.cos(a * 6 - e * 8)]; } }
    if (t >= 1) { const dx = x - X + 50, dy = y - 230; if (dx >= 0 && dx < 100 && dy >= 0 && dy < 16 && dx % 12 < 7 && (dy % 8 < 5 || dx % 12 < 3)) c = [250, 210, 30]; } if (t >= 1.5 && o && Math.hypot(x - 40, y - Y) < 14) c = c.map((q, j) => q + ([240, 60, 60][j] - q) * o);
    for (let j = 0; j < 3; j++) b[(y * w + x) * 3 + j] = Math.max(0, Math.min(255, c[j]));
  }
  fr.push(b);
}
const g = P.read({ n, w, h, at: i => fr[i] }, 30), [pic, words, disc] = ['picture', 'text', 'shape'].map(k => g.parts.find(p => p.kind === k)); assert.strictEqual(g.parts.length, 3); assert(pic && words && disc, g.parts.map(p => p.kind).join()); assert(g.back.plain > 0.95);
for (const t of [0.6, 0.7, 1, 2]) { const a = P.at(pic, t), k = back((t - 0.3) / 0.5); near(a[0], 0.5, 0.02, 'x'); near(a[1], 130 / h, 0.02, 'y'); near(a[2], 110 * k / w, 0.03, 'width at ' + t); near(a[3], 120 * k / h, 0.03, 'height at ' + t); }
for (const t of [1.35, 2]) near(P.at(words, t)[0], (-60 + 150 * out((t - 1) / 0.4)) / w, 0.03, 'words at ' + t); near(P.at(disc, 1.9)[1], 260 / h, 0.02, 'disc'); near(P.at(disc, 2.6)[5], 0.5, 0.2, 'fade'); assert(disc.round > 60 && pic.round < 40, 'corners'); assert(disc.to < 2.9 && pic.to === 3); assert.strictEqual(P.at(disc, 2.95), null);
assert(g.parts.every(p => p.keys.length < 12 && p.keys.every((k, i) => k.length === 7 && k.every(Number.isFinite) && (!i || k[0] > p.keys[i - 1][0])))); assert(g.hits.length > 3 && g.hits.every((q, i) => q.at >= 0 && q.at < 3 && (!i || q.at > g.hits[i - 1].at)));
{ const still = Buffer.alloc(w * h * 3, 40), q = P.read({ n: 30, w, h, at: () => still }, 30); assert.strictEqual(q.parts.length, 0); assert.strictEqual(q.hits.length, 0); }

// ---------- on the timeline ----------
const tmp = path.join(os.tmpdir(), `cp-remake-${process.pid}.json`), png = path.join(__dirname, '..', 'docs', 'reel.png'), png2 = path.join(__dirname, '..', 'docs', 'text.png'), png3 = path.join(__dirname, '..', 'docs', 'tools.png'), wav = path.join(__dirname, '..', 'sounds', 'pop-01.wav');
const data = AEish => ({ name: 'Graphic', W: 1080, H: 1920, fps: 30, length: 3, at: 2, back: Object.assign({ top: '#101010', bottom: '#202040' }, AEish ? {} : { file: png3 }), sounds: [[wav, 0.4, 0.2, -8]], parts: [
  { name: 'picture 1', kind: 'file', file: png, from: 0.3, to: 3, keys: [[0.3, 540, 900, 20, 20, -18, 100], [0.8, 540, 780, 100, 100, 0, 100], [3, 540, 780, 100, 100, 0, 100]] },
  AEish ? { name: 'Go', kind: 'text', from: 1, to: 3, keys: [], text: { text: 'Go', font: 'Poppins-ExtraBold', size: 90, track: 0, mid: 30, asc: 60, desc: 0, w: 200, fill: ['#ffcc00', '#ffcc00'], light: 'flat', edge: '', keys: [[1, 0, 1400, 100, 100, 0, 100, 0], [1.4, 540, 1400, 100, 100, 0, 100, 0]] } } : { name: 'Go', kind: 'file', file: png2, from: 1, to: 2, keys: [[1, 0, 1400, 100, 40, 0, 0], [2, 540, 1400, 100, 100, 0, 100]] },
  ...(AEish ? [{ name: 'shape 3', kind: 'shape', w: 200, h: 200, round: 100, colour: '#ff0000', from: 1.5, to: 2, keys: [[1.5, 100, 100, 100, 100, 0, 100]] }] : [])] });
{
  const a = AE.open({ w: 1080, h: 1920, seconds: 20 }); fs.writeFileSync(tmp, JSON.stringify(data(true))); const r = a.run(`cpRemake(${JSON.stringify(tmp)})`); assert(r.startsWith('OK'), decodeURIComponent(r));
  const own = a.comp.list.find(l => l.name === 'Graphic'), c = own.source, L = c.list, q = (l, m) => l.tr(m); near(own.startTime, 2, 0.001, 'start'); assert.deepStrictEqual(L.map(l => l.name), ['shape 3', 'Go', 'picture 1', 'Background']); near(L[2].inPoint, 0.3, 0.001, 'in'); near(L[0].outPoint, 2, 0.001, 'out'); assert(a.comp.list.indexOf(own) < a.comp.list.length - 1);
  const pos = q(L[2], 'ADBE Position'); assert.strictEqual(pos.keyed.length, 3); assert.deepStrictEqual(Array.from(pos.at(0.8)).slice(0, 2), [540, 780]); assert.strictEqual(q(L[2], 'ADBE Opacity').keyed || null, null); assert.strictEqual(q(L[0], 'ADBE Position').keyed || null, null);
}
{
  const p = PR.open({ w: 1080, h: 1920, seconds: 20 }); fs.writeFileSync(tmp, JSON.stringify(data(false))); const v = p.add('D:\\f\\shot.mp4', { video: 20, audio: 20, w: 1080, h: 1920 }); p.seq.overwriteClip(v, 0, 0, 0); const before = p.seq.lanes.v[0].clips.length; const r = p.run(`cpRemake(${JSON.stringify(tmp)})`); assert(r.startsWith('OK'), decodeURIComponent(r));
  const find = name => { let hit; p.seq.lanes.v.forEach((l, i) => l.clips.forEach(c => { if (c.item.name === name) hit = [i, c]; })); assert(hit, name); return hit; }, [b, bg] = find('Background'), [m, mine] = find('picture 1'), [z, go] = find('Go'); assert(0 < b && b < m && m < z, 'order'); assert.strictEqual(p.seq.lanes.v[0].clips.length, before);
  near(bg.a, 2, 0.02, 'background'); near(bg.b, 5, 0.02, 'background end'); near(mine.a, 2.3, 0.02, 'picture'); near(mine.b, 5, 0.02, 'picture end'); near(go.b, 4, 0.02, 'words end');
  const M = mine.comps.find(c => c.displayName === 'Motion').list, G = go.comps.find(c => c.displayName === 'Motion').list; assert.strictEqual(M[0].keys.length, 3); near(M[0].keys[1][1][1], 780 / 1920, 0.001, 'height'); near(M[0].keys[1][0] - M[0].keys[0][0], 0.5, 0.001, 'time'); near(M[1].keys[0][1], 20, 0.01, 'size'); assert.strictEqual(M[3].v, true); assert.strictEqual(G[3].v, false); near(G[1].keys[0][1], 40, 0.01, 'height of the words'); assert.strictEqual(go.comps.find(c => c.displayName === 'Opacity').list[0].keys.length, 2);
  assert(p.seq.lanes.a.some(l => l.clips.some(c => c.item.file === wav && Math.abs(c.a - 2.4) < 0.02)), 'sound');
}
fs.unlinkSync(tmp); console.log('Reference checks passed:', g.parts.length, 'parts followed, both apps');
