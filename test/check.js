// node test/check.js : caption logic, preset data and the host scripts against stand-ins.
if (!process.execArgv.includes('--expose-internals')) process.exit(require('child_process').spawnSync(process.execPath, ['--expose-internals', __filename], { stdio: 'inherit' }).status); // for es3.js
const assert = require('assert'), fs = require('fs'), path = require('path');
assert.deepStrictEqual(require('./es3.js')(fs.readFileSync(path.join(__dirname, '..', 'host.jsx'), 'utf8')), [], 'Adobe would read host.jsx differently');
const finish = []; // checks that take a moment
const C = require('../captions.js'), S = require('../styles.js'), { premiere, afterEffects } = require('./fake-host.js');
const w = (t, s, e, k) => ({ t, s, e, k });

// The scripts of a page share their names, so one name used twice stops the whole page
for (const page of fs.readdirSync(path.join(__dirname, '..')).filter(f => f.endsWith('.html') && f !== 'panel.html')) {
  const src = [...fs.readFileSync(path.join(__dirname, '..', page), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => fs.readFileSync(path.join(__dirname, '..', m[1]), 'utf8'));
  assert(src.length > 3, page); assert.doesNotThrow(() => new (require('vm').Script)(src.join('\n')), page);
}

// grouping
let g = C.group([w('This', 0, .2), w('is', .2, .3), w('great.', .3, .6), w('Next', .7, .9), w('one', 2, 2.2)], 4);
assert.deepStrictEqual(g.map(c => c.words.map(x => x.t).join(' ')), ['This is great.', 'Next', 'one'], 'breaks after a sentence and at a pause');
assert.strictEqual(g[0].key, 2, 'key word is not a filler word');
g.forEach((c, i) => assert(c.end > c.start && (!g[i + 1] || c.end <= g[i + 1].start), 'captions never overlap'));
assert.strictEqual(C.group([w('big', 0, 1, true), w('elephant', 1, 2)], 4)[0].key, 0, 'a picked key word wins');
assert.strictEqual(C.group([], 4).length, 0);
assert.deepStrictEqual(C.group('one two three four five'.split(' ').map((x, i) => w(x, i / 4, i / 4 + .25)), 4).map(c => c.words.length), [3, 2], 'no lonely last word');
// messy times
const t = C.tidy([w(' a ', 1, 1), w('', 1, 2), w('b', .5, .4), w('c', 1.02, 2)]);
assert.strictEqual(t.map(x => x.t).join(''), 'abc');
t.forEach((x, i) => assert(x.e > x.s && (!i || x.s > t[i - 1].s)));
// letters
assert.strictEqual(C.roman('यो भिडियो SIMPLE छ'), 'yo bhidiyo SIMPLE chha');
assert.strictEqual(C.roman('नमस्ते'), 'namaste');
assert.strictEqual(C.clean('wait,'), 'wait'); assert.strictEqual(C.clean('why?'), 'why?');
assert(C.srt(g).startsWith('1\n00:00:00,000 --> 00:00:00,700\nThis is great.\n'));
// presets
assert(S.PRESETS.length >= 36);
assert.strictEqual(new Set(S.PRESETS.map(p => p.name)).size, S.PRESETS.length);
S.PRESETS.forEach(p => { for (const [k, m] of [['font', S.FONTS], ['side', S.FONTS], ['layout', S.LAYOUTS], ['light', S.LIGHTS], ['box', S.BOXES], ['motion', S.MOTIONS]]) assert(p[k] in m, `${p.name}: ${k}`); });
Object.values(S.FONTS).forEach(f => { assert(fs.existsSync(path.join(__dirname, '../fonts', f.file + '.ttf')), f.file); assert(S.FONTS[f.dev]); });

// host scripts
const ok = r => { assert(r.startsWith('OK\n'), decodeURIComponent(r)); return r.slice(3); };
const err = r => { assert(r.startsWith('ERR\n'), r); return decodeURIComponent(r.slice(4)); };
const media = [{ file: __filename, start: 2, end: 12, from: 5 }];
for (const make of [premiere, afterEffects]) {
  const h = make(media), [head, clip] = ok(h.run('cpInfo()')).split('\n').map(l => l.split('\t').map(decodeURIComponent));
  assert.strictEqual(head[0], h.name); assert.strictEqual(+head[3] / +head[4], 30);
  assert.deepStrictEqual([clip[0], ...clip.slice(1).map(Number)], [__filename, 2, 12, 5, 1]);
}
const me = JSON.stringify(__filename);
let p = premiere(media, { usedTracks: 2, tracks: 2 });
ok(p.run(`cpPlace(${me}, 1.5, 1)`));
assert.deepStrictEqual(p.log, [['track added'], ['alpha', 1], ['place', __filename, 1.5]], 'full timeline gets a new track');
ok(p.run(`cpPlace(${me}, 5, 1)`)); assert.strictEqual(p.video.numTracks, 3, 'a second clip shares that track');
ok(p.run(`cpPlace(${me}, 5.5, 1)`)); assert.strictEqual(p.video.numTracks, 4, 'an overlapping clip does not write over the first');
p = premiere(media, { usedTracks: 1, tracks: 3 });
ok(p.run(`cpPlace(${me}, 0, 1)`)); assert.strictEqual(p.video[1].clips.numItems, 1, 'uses the empty track just above the footage');
ok(p.run(`cpCaptionTrack(${JSON.stringify(__filename)})`)); assert.strictEqual(p.log.pop()[0], 'captions');
p.app.project.activeSequence = null; assert(/Open the sequence/.test(err(p.run('cpInfo()'))));
const a = afterEffects(media);
ok(a.run(`cpPlace(${JSON.stringify(__filename)}, 1.5, 1)`)); assert.strictEqual(a.comp.list[1].startTime, 1.5);
a.app.project.activeItem = null; assert(/composition/.test(err(a.run('cpInfo()'))));
// transitions and sounds
require('../transitions-more.js'); const { TRANSITIONS } = require('../transitions.js'), sounds = JSON.parse(fs.readFileSync(path.join(__dirname, '../sounds/sounds.json'), 'utf8'));
const credits = fs.readFileSync(path.join(__dirname, '../sounds/CREDITS.md'), 'utf8');
assert(TRANSITIONS.length >= 150); assert.strictEqual(new Set(TRANSITIONS.map(x => x.name)).size, TRANSITIONS.length, 'two transitions with one name'); TRANSITIONS.forEach(x => assert([x.move, x.cover, x.pair].filter(Boolean).length === 1, x.name));
TRANSITIONS.forEach(x => assert(sounds.some(s => s.file === x.sound + '.wav'), `${x.name}: no sound ${x.sound}`));
sounds.forEach(s => { assert(fs.existsSync(path.join(__dirname, '../sounds', s.file)), s.file); assert(credits.includes(`| ${s.file} |`), 'no source for ' + s.file); assert(s.peak <= s.length + 0.1); });
const tmp = path.join(require('os').tmpdir(), 'caption-panel-check.json'), T = JSON.stringify(tmp);
const move = cut => fs.writeFileSync(tmp, JSON.stringify({ name: 'x', cuts: [cut], a: [[-0.1, 1, 0, 0, 0, 0], [-0.05, 2, 0.2, 0, 10, 20]], b: [[0, 2, -0.2, 0, -10, 20], [0.1, 1, 0, 0, 0, 0]] }));
p = premiere(media, { seconds: 10 });
assert.deepStrictEqual(ok(p.run('cpCuts()')), '5.4\n5\t2.5');
move(5); assert.strictEqual(ok(p.run(`cpMove(${T})`)), '1\t0\t0');
const [c1, c2] = p.video[0].clips, m1 = c1.components[1].properties, m2 = c2.components[1].properties;
assert.deepStrictEqual(m1[1].keys, [[104.9, 100], [104.95, 200]], 'first clip: keys end at its out point, in source time');
assert.deepStrictEqual(m2[1].keys, [[105, 200], [105.1, 100]]); assert.deepStrictEqual(m1[0].keys[1][1], [0.7, 0.5]); assert.strictEqual(c1.components[2].properties[0].keys.length, 2);
assert.strictEqual(ok(p.run(`cpMove(${T})`)), '0\t1\t0', 'never touches keyframes that are in the way');
{ // every cut: the middle clip moves at both ends
  const q = premiere([0, 3, 6].map(s => ({ file: __filename, start: s, end: s + 3 })), { seconds: 9, real: true }), d = JSON.parse(fs.readFileSync(tmp)); fs.writeFileSync(tmp, JSON.stringify(Object.assign(d, { cuts: [3, 6] })));
  assert.strictEqual(ok(q.run(`cpMove(${T})`)), '2\t0\t0'); const k = q.video[0].clips.map(c => c.components[1].properties[1].keys.map(x => [+x[0].toFixed(2), x[1]])); assert.deepStrictEqual(k, [[[2.9, 100], [2.95, 200]], [[0, 200], [0.1, 100], [2.9, 100], [2.95, 200]], [[0, 200], [0.1, 100]]]); move(5);
}
fs.writeFileSync(tmp, JSON.stringify([[__filename, 4.8, 0.4, 'video'], [__filename, 4.9, 0.5, 'audio']]));
ok(p.run(`cpFiles(${T})`)); assert(p.log.some(l => l[0] === 'audio track added') && p.log.some(l => l[0] === 'sound'), 'sound goes on a free track, not over the voice');
const ae = afterEffects([{ file: 'a', start: 0, end: 5 }, { file: 'b', start: 5, end: 10 }], { seconds: 10 });
assert.deepStrictEqual(ok(ae.run('cpCuts()')), '5.4\n5\t2.5');
move(5); assert.strictEqual(ok(ae.run(`cpMove(${T})`)), '1\t0\t0'); assert(ae.comp.list[2].adjustmentLayer); assert.strictEqual(ok(ae.run('cpCuts()')), '5.4\n5\t2.5', 'the adjustment layer is not a cut');
{ const q = afterEffects([{ file: 'a', start: 0, end: 5 }, { file: 'b', start: 5, end: 10 }], { seconds: 10 }), own = q.comp.layers.add({ file: { fsName: 'D:\\p\\Captions\\Cube 2026-12-26 14-45-00.mov' }, duration: 1 }); own.startTime = 4.5; Object.assign(q.comp.layers.addText('Title'), { hasVideo: true, inPoint: 2, outPoint: 3 }); assert.strictEqual(ok(q.run('cpCuts()')), '5.4\n5\t2.5', 'its own clips and titles are not shots');
  const r = premiere(media, { seconds: 10, tracks: 2 }), mine = { getMediaPath: () => 'D:\\p\\Captions\\Cube 2026-12-26 14-45-00.mov', out: 1 }; [2, 3].forEach(t => r.video[1].overwriteClip(mine, { seconds: t })); assert.strictEqual(ok(r.run('cpCuts()')), '5.4\n5\t2.5', 'nor in Premiere'); }
// effects
const { EFFECTS } = require('../effects-list.js'), { moveAt } = require('../transitions.js');
assert(EFFECTS.length >= 36); assert.strictEqual(new Set(EFFECTS.map(e => e.name)).size, EFFECTS.length);
EFFECTS.forEach(e => {
  assert(!e.sound || sounds.some(s => s.file === e.sound + '.wav'), `${e.name}: no sound ${e.sound}`);
  if (e.move) for (const len of [0.2, e.dur, 10]) for (let f = 0; f <= len * 30; f++) { const m = moveAt({ free: e.free, move: () => e.move(f / 30, len, 1.5) }, 0, 1080, 1920); assert(Object.values(m).every(Number.isFinite) && m.s >= (e.free ? 0.001 : 1), `${e.name} at ${f}`); }
});
// effects that draw the footage anew
const Pi = require('../picture-list.js').LIST; { const all = [...EFFECTS, ...Pi, ...require('../text-moves.js').LIST].map(e => e.name); assert.strictEqual(new Set(all).size, all.length, 'two effects with one name'); }
Pi.forEach(e => {
  assert([e.shot, e.time, e.cover].filter(Boolean).length === 1 && e.dur > 0.2, e.name); assert(!e.sound || sounds.some(s => s.file === e.sound + '.wav'), `${e.name}: no sound ${e.sound}`);
  if (e.time && e.time.warp) for (let i = 0; i <= 200; i++) assert(e.time.warp(i / 200) >= (i ? e.time.warp((i - 1) / 200) : 0) && (i < 200 || e.time.warp(1) === 1), `${e.name} goes back at ${i}`);
});
// Premiere Pro and After Effects 2022 show the panels in Chromium 88
for (const f of fs.readdirSync(path.join(__dirname, '..')).filter(f => /\.(js|css|html)$/.test(f))) {
  const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), late = /structuredClone|Object\.hasOwn|\.findLast|\.at\(-|toSorted|toReversed|toSpliced|withResolvers|createConicGradient|color-mix\(|:has\(|@container|\d[dsl]vh\b|text-wrap|AbortSignal\.(timeout|any)/.exec(s); assert(!late, `${f}: ${late && late[0]} is too new for the older panels`);
}
fs.writeFileSync(tmp, JSON.stringify({ name: 'x', start: 6, length: 1, keys: [[0, 1, 0, 0, 0, 0], [0.5, 1.2, 0, 0, 3, 0]], pr: 'Invert', ae: 'ADBE Invert', set: { ae: { 1: 2 }, pr: { 0: 3 } } }));
p = premiere(media, { seconds: 10 });
assert.deepStrictEqual(ok(p.run('cpAt()')).split('\t').map(Number), [5.4, 10]);
ok(p.run(`cpShift(${T})`)); assert.deepStrictEqual(p.video[0].clips[1].components[1].properties[1].keys, [[106, 100], [106.5, 120]], 'keys count from the source start');
assert(/already has Motion/.test(err(p.run(`cpShift(${T})`))));
{ const was = fs.readFileSync(tmp, 'utf8'), d = JSON.parse(was); d.start = 7; fs.writeFileSync(tmp, JSON.stringify(d)); ok(p.run(`cpShift(${T})`)); assert.deepStrictEqual(p.video[0].clips[1].components[1].properties[1].keys, [[106, 100], [106.5, 120], [107, 120], [107.5, 144]], 'a later movement carries on from the first'); d.start = 6.2; fs.writeFileSync(tmp, JSON.stringify(d)); assert(/already has Motion/.test(err(p.run(`cpShift(${T})`)))); fs.writeFileSync(tmp, was); }
ok(p.run(`cpBuiltIn(${T})`)); assert.strictEqual(p.video[0].clips[1].components[2].properties[0].v, 3);
const count = ae.comp.list.length; ok(ae.run(`cpShift(${T})`)); ok(ae.run(`cpBuiltIn(${T})`)); assert.strictEqual(ae.comp.list.length, count + 2); assert.strictEqual(ae.comp.list[count + 1].outPoint, 7);
// one layer moves by a null object: in and out on the same layer share it, and the layer's own keyframes stay
{
  const a2 = afterEffects(media, { seconds: 10 }), l = a2.comp.list.find(x => x.inPoint <= 6 && x.outPoint > 6), send = o => fs.writeFileSync(tmp, JSON.stringify(Object.assign({ name: 'Pop in', free: true, start: 6, keys: [[0, 0.001, 0, 0, 0, 0], [0.5, 1, 0.1, 0, 5, 20]] }, o)));
  send({}); ok(a2.run(`cpShift(${T})`)); const n = l.parent, tr = n.property('ADBE Transform Group'); assert(/^Move /.test(n.name)); assert.deepStrictEqual(tr.property('ADBE Position').keys, [[6, 6.5], [[540, 960], [648, 960]]]); assert.deepStrictEqual(tr.property('ADBE Scale').keys[1][1], [100, 100]);
  send({ start: 7 }); ok(a2.run(`cpShift(${T})`)); assert.strictEqual(l.parent, n, 'the same null is used again');
  l.parent = { name: 'My logo' }; assert(/already attached/.test(err(a2.run(`cpShift(${T})`)))); l.parent = null; l.threeDLayer = true; assert(/2D layers/.test(err(a2.run(`cpShift(${T})`))));
}
// colour grading: made-up shots with known faults must come out neutral, brighter and separate
const G = require('../grade-core.js');
const pic = (tint, k, base) => { const o = new Uint8Array(64 * 36 * 3); for (let i = 0; i < 64 * 36; i++) { const v = base + k * ((i * 37) % 101) / 100, skin = i % 64 < 12; [1, 0.72, 0.56].forEach((s, c) => { o[i * 3 + c] = Math.min(255, 255 * v * (skin ? s : 1) * tint[c]); }); } return o; };
const meter = G.Meter(30), feed = (n, ...a) => { const p = pic(...a); for (let i = 0; i < n; i++) meter.add(p); };
feed(40, [1, 1, 1], 0.9, 0.05); feed(40, [0.8, 0.95, 1.2], 0.6, 0.1); feed(40, [1, 1, 1], 0.2, 0.02); meter.add(pic([1, 1, 1], 0.1, 0.9)); feed(30, [1, 1, 1], 0.2, 0.02);
assert.deepStrictEqual(meter.shots.slice(0, 3).map(x => x.from), [0, 40, 80], 'finds each cut'); assert(meter.shots.length <= 4, 'a camera flash is not many shots');
const [good, blue, darkShot] = meter.shots.map(G.correction), natural = G.LOOKS[0];
const grey = (p, c) => G.grader(p, natural, 1)(...c), cast = c => Math.abs(c[2] - c[0]);
assert(cast(grey(good, [0.5, 0.5, 0.5])) < 0.02, 'a neutral shot stays neutral');
assert(cast(grey(blue, [0.32, 0.38, 0.48])) < 0.08, 'most of the blue tint is gone'); assert(/blue/.test(blue.note));
assert(G.luma(...grey(darkShot, [0.12, 0.12, 0.12])) > 0.2, 'a dark shot is lifted'); assert(/brightened/.test(darkShot.note));
for (const l of G.LOOKS) { const fn = G.grader(good, l, 1); let was = -1; for (let i = 0; i <= 32; i++) { const c = fn(i / 32, i / 32, i / 32); assert(c.every(v => v >= 0 && v <= 1), l.name); assert(G.luma(...c) >= was - 1e-6, l.name + ' reverses brightness'); was = G.luma(...c); } }
assert.strictEqual(G.cube((r, g, b) => [r, g, b], 3).split('\n')[2], '0.50000 0.00000 0.00000', 'red changes fastest');
p = premiere([{ file: __filename, start: 0, end: 5 }, { file: __filename, start: 5, end: 10, from: 5 }], { seconds: 10, tracks: 2, usedTracks: 1, real: true });
p.video[1].clips.push({ projectItem: { getMediaPath: () => 'C:\\x\\Captions\\a.mov' }, start: { seconds: 0 }, end: { seconds: 9 }, inPoint: { seconds: 0 }, components: { numItems: 0 } }); p.video[1].clips.numItems = 1;
const feet = ok(p.run('cpFootage()')).split('\n').map(l => l.split('\t')); assert.strictEqual(feet.length, 3, 'captions are not footage'); assert.strictEqual(+feet[2][4], 5);
{ // what is under a graphic: every frame knows where the clip is
  const under = ok(p.run('cpUnder(4, 4, 0.5)')).split('\n').map(l => l.split('\t')), near = (a, b) => a.split(' ').map(Number).forEach((v, i) => assert(Math.abs(v - b[i]) < 0.001, a));
  assert.deepStrictEqual(under.map(r => [r[1], r[3], r[4], r[5]].map(Number)), [[0, 1, 0, 2], [2, 1, 0, 2]]); assert(Math.abs(under[1][2] - 5) < 0.01); near(under[0][6], [1, 0, 0, 1, 540, 960, 0.5, 0.5]);
  const q = p.video[0].clips[0].components[1].properties; q[1].v = 200; q[4].vary = true; q[4].keys = [[4, 0], [4.5, 90]];
  const v = ok(p.run('cpUnder(4, 2, 0.5)')).split('\t')[6].split(' '); assert.strictEqual(v.length, 16); near(v.slice(0, 8).join(' '), [2, 0, 0, 2, 540, 960, 0.5, 0.5]); near(v.slice(8).join(' '), [0, 2, -2, 0, 540, 960, 0.5, 0.5]);
  q[1].v = 100; q[4].vary = false; q[4].keys = [];
  const a3 = afterEffects([{ file: 'a', start: 0, end: 5 }], { seconds: 10 }), l = a3.comp.list[0], up = a3.run('app.project.activeItem').layers.addNull(), t = up.property('ADBE Transform Group');
  t.property('ADBE Scale').value = [50, 50]; t.property('ADBE Rotate Z').value = 90; l.parent = up; l.property('ADBE Transform Group').property('ADBE Position').value = [640, 960]; near(ok(a3.run('cpUnder(1, 3, 0.1)')).split('\t')[6], [0, 0.5, -0.5, 0, 540, 1010, 0.5, 0.5]);
}
const src = p.video[0].clips[1].components[1].properties; src[1].v = 140; src[4].vary = true; src[4].keys = [[6, 0], [7, 9]];
fs.writeFileSync(tmp, JSON.stringify([{ id: 0, path: __filename, start: 0, end: 5 }, { id: 0, path: __filename, start: 5, end: 10 }]));
ok(p.run(`cpGraded(${T})`)); assert.strictEqual(p.video.numTracks, 3); assert.strictEqual(p.video[1].clips.numItems, 2, 'new track sits between footage and captions'); assert(/Captions/.test(p.video[2].clips[0].projectItem.getMediaPath()));
const copy = p.video[1].clips[1].components[0].properties; assert.strictEqual(copy[1].v, 140); assert.deepStrictEqual(copy[4].keys, [[1, 0], [2, 9]], 'keyframes follow');
fs.writeFileSync(tmp, JSON.stringify([{ id: 2, path: __filename, start: 5, end: 10 }]));
const ae2 = afterEffects([{ file: 'a', start: 0, end: 5 }, { file: 'b', start: 5, end: 10, from: 2 }], { seconds: 10 });
assert.strictEqual(+ok(ae2.run('cpFootage()')).split('\n')[2].split('\t')[4], 2); ok(ae2.run(`cpGraded(${T})`)); assert.strictEqual(ae2.comp.list[2].parent, ae2.comp.list[1]); assert.strictEqual(ae2.comp.list[2].above, ae2.comp.list[1]);
// auto-edit: beat, moments, plans
const Au = require('../auto-core.js'), trans = TRANSITIONS.map(x => x.name), effs = EFFECTS.map(x => x.name), { PRESETS: PS } = require('../styles.js');
for (const bpm of [92, 128, 140]) {
  const rate = 11025, n = rate * 40, s = new Float32Array(n), step = 60 / bpm; let seed = 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5;
  for (let i = 0; i < n; i++) s[i] = rnd() * 0.03;
  for (let k = 0; 0.2 + k * step < 39; k++) { const at = Math.round((0.2 + k * step) * rate), loud = 0.2 + k * step > 20 ? 0.9 : 0.35; for (let i = 0; i < 1500; i++) s[at + i] += loud * Math.sin(i * 0.035) * Math.exp(-i / 400); }
  const g = Au.beat(s, rate), k = g.every / step; assert(Math.abs(k - Math.round(k)) < 0.01, `${bpm} bpm read as ${60 / g.every}`);
  const off = ((g.first - 0.2) / step % 1 + 1) % 1; assert(Math.min(off, 1 - off) < 0.07, `${bpm}: beats are off by ${off}`);
  const drop = Au.songStart(g, 8, 12) + 8 * g.every; assert(Math.abs(drop - 20) < 1.1, `${bpm}: drop at ${drop}`);
}
const film = (len, cutAt) => { const c = Au.Scan(64, 36, 10); for (let f = 0; f < len * 10; f++) c.add(pic([1, 1, 1], 0.6, f / 10 < cutAt ? 0.1 : 0.4)); return { len, scan: c }; };
const reel = [film(8, 4), film(3, 99), { len: Infinity, scan: film(0.1, 9).scan }];
Au.TEMPLATES.forEach(x => {
  [x.title || 'Poster', x.caps || 'Poster'].forEach(n => assert(PS.some(q => q.name === n), `${x.name}: no text style ${n}`)); [x.look, x.early || x.look].forEach(n => assert(G.LOOKS.some(l => l.name === n), n));
  x.cuts.concat(x.at || '').filter(Boolean).forEach(n => assert(trans.includes(n) || effs.includes(n), `${x.name}: no transition ${n}`)); (x.fx || []).concat(x.over || []).forEach(f => assert(effs.includes(f[0]), f[0]));
  if (x.kind === 'Talking') return;
  for (const len of [10, 15, 60]) {
    const plan = Au.montage(x, reel, { fps: 30, every: 0.47, length: len }); let at = 0;
    plan.shots.forEach(q => { assert.strictEqual(q.from, at, x.name + ': shots must touch'); assert(q.frames > 0 && q.map.length === q.frames && q.map.every((v, i) => v >= 0 && v < 1 && (!i || v >= q.map[i - 1]))); at += q.frames; if (q.clip === 0) assert(!(q.at < 3.9 && q.at + q.span > 4.15) || q.span > 3.9, x.name + ': shot crosses a cut'); if (isFinite(reel[q.clip].len)) assert(q.at + q.span <= reel[q.clip].len + 0.01); });
    assert.strictEqual(at, len * 30); assert.strictEqual(plan.shots.filter(q => q.drop).length, 1);
  }
});
const said = [['Hello', 1, 1.4], ['um', 1.5, 1.7], ['there', 1.75, 2.1], ['friends', 5, 5.6], ['bye', 5.7, 6]].map(([t, s, e]) => ({ t, s, e, clip: 0 }));
const chat = Au.talk(Au.TEMPLATES.find(x => x.name === 'Bold business'), reel, said, { fps: 30, length: 30 });
assert.strictEqual(chat.shots.length, 3, 'pause and filler removed'); assert(chat.total < 75); assert.deepStrictEqual(chat.shots.flatMap(q => q.words.map(w => w.t)), ['Hello', 'there', 'friends', 'bye']);
chat.shots.forEach(q => q.words.forEach(w => assert(w.s >= q.from / 30 - 0.001 && w.e <= (q.from + q.frames) / 30 + 0.04, 'words stay inside their shot')));
{ // a voice that was not understood stays in the edit: only silence and "um" are cut, and nothing at all when the user wants it whole
  const Sc = require('../script.js'), t = Au.TEMPLATES.find(x => x.name === 'Bold business'), voice = [[0.4, 30.5], [31, 38], [39.5, 47.1]], len = 47.2;
  const late = Array.from({ length: 40 }, (_, i) => ({ t: 'w' + i, s: 31.1 + i * 0.4, e: 31.45 + i * 0.4, clip: 0 })).filter(w => w.e < 38 || w.s > 39.5), edit = (words, o, v = voice) => Au.talk(t, [{ len, voice: v }], words, Object.assign({ fps: 30, length: 999 }, o));
  const cut = edit(late), all = edit(late, { keep: true }); assert(cut.total / 30 > 44.6 && cut.total / 30 < 45.8, 'the voice without words stays: ' + cut.total / 30); assert(Math.abs(all.total / 30 - len) < 0.3, 'whole: ' + all.total / 30);
  [cut, all].forEach(p => { assert.strictEqual(p.shots.flatMap(s => s.words).length, late.length); p.shots.forEach((s, i) => { assert(s.frames <= (t.max + 1.3) * 30 && s.at + s.span <= len + 0.05, 'shot ' + i); assert(!i || s.at >= p.shots[i - 1].at + p.shots[i - 1].span - 0.05, 'no part comes twice'); }); });
  assert.deepStrictEqual(Sc.missing(late, voice).map(p => p.map(Math.round)), [[0, 31]]); assert.deepStrictEqual(edit(said, {}, [[1, 2.1], [5, 6]]).shots.map(s => s.words.map(w => w.t).join(' ')), ['Hello', 'there', 'friends bye'], 'um goes with its sound');
}
{ // an edit in layers: a new timeline, and on the open one above and beside everything that is there
  const at = f => path.join(__dirname, f), [s1, s2, look, word, voice, pop] = ['shell.js', 'check.js', 'gallery.html', 'fake-ae.js', 'fake-pr.js', 'es3.js'].map(at), here = v => fs.writeFileSync(tmp, JSON.stringify({ name: 'E', W: 1080, H: 1920, fps: 30, length: 3, here: v, video: [{ name: 'Shots', clips: [[s1, 0, 1, 'Shot 1'], [s2, 1, 2, 'Shot 2']] }, { name: 'Look', clips: [[look, 0, 3, 'Shade']] }, { name: 'Words', clips: [[word, 0.2, 0.5, 'hello'], [word, 1, 0.5, 'hello']] }], audio: [{ name: 'Voice', clips: [[voice, 0, 3, 'Voice']] }, { name: 'Sounds', clips: [[pop, 0.5, 0.2, 'Pop'], [pop, 2, 0.2, 'Pop']] }] }));
  here(0); p = premiere(media, { usedTracks: 1 }); ok(p.run(`cpBuild(${T})`)); assert.deepStrictEqual([p.video.numTracks, p.audio.numTracks], [3, 2]); const lie = l => Array.from(l).map(t => Array.from(t.clips).map(c => [path.win32.basename(c.projectItem.getMediaPath()), c.start.seconds].join(' ')));
  assert.deepStrictEqual(lie(p.video).slice(1), [['gallery.html 0'], ['fake-ae.js 0.2', 'fake-ae.js 1']]); assert.deepStrictEqual(lie(p.audio), [['fake-pr.js 0'], ['es3.js 0.5', 'es3.js 2']]); assert.strictEqual(p.log.filter(l => l[0] === 'alpha').length, 2, 'only the layers over the shots are see-through');
  here(1); p = premiere(media, { usedTracks: 2, tracks: 3, w: 540, h: 960 }); p.head.seconds = media[0].start + 0.5; const was = lie(p.video), t0 = p.head.seconds; ok(p.run(`cpBuild(${T})`)); assert.deepStrictEqual(lie(p.video).slice(0, 2), was.slice(0, 2), 'the clips of the user stay as they are'); assert.deepStrictEqual(lie(p.video)[2], [`shell.js ${t0}`, `check.js ${t0 + 1}`]); assert.deepStrictEqual([p.video.numTracks, p.audio.numTracks], [5, 3]); assert.strictEqual(p.video[2].clips[0].components[0].properties[1].v, 50, 'fits a smaller sequence'); assert(!p.log.some(l => l[0] === 'sequence'));
  here(0); const q = afterEffects(media); ok(q.run(`cpBuild(${T})`)); const comps = q.log.filter(l => l[0] === 'comp').map(l => l[1]); assert.deepStrictEqual(comps.map(c => [c.name, c.list.length]), [['E', 6], ['Sounds', 2], ['Words', 2]]); assert.deepStrictEqual(comps[0].list.map(l => l.name), ['Sounds', 'Voice', 'Shot 2', 'Shot 1', 'Look', 'Words']); assert.strictEqual(q.comp.list.length, media.length, 'the open composition is not touched');
  here(1); const r = afterEffects(media), n = r.comp.list.length, t1 = r.comp.time; ok(r.run(`cpBuild(${T})`)); assert.deepStrictEqual(r.comp.list.slice(n).map(l => [l.name, l.startTime]), ['Sounds', 'Voice', 'Shots', 'Look', 'Words'].map(x => [x, t1]));
}
// own script: words keep the editor's spelling and land on the voice, heard or not
const Sc = require('../script.js');
{
  const rate = 16000, talk = [[0.5, 1.7], [2.6, 4.2], [5, 5.9]], v = new Float32Array(rate * 7); for (let i = 0; i < v.length; i++) { const t = i / rate; v[i] = (Math.sin(i * 7.77) * 0.002) + (talk.some(p => t >= p[0] && t < p[1]) ? Math.sin(i * 0.09) * 0.3 : 0); }
  const parts = Sc.voiced(v, rate); assert.strictEqual(parts.length, 3); parts.forEach((q, i) => assert(Math.abs(q[0] - talk[i][0]) < 0.05 && Math.abs(q[1] - talk[i][1]) < 0.05, 'pauses found'));
  const text = 'आज हामी सिक्छौँ, नेपालमा राम्रो भिडियो कसरी बनाउने। सुरु गरौँ!', alone = Sc.fit(text, [], parts, 7);
  assert.strictEqual(alone.words.map(w => w.t).join(' '), text); assert.strictEqual(alone.matched, 0);
  const at = t => alone.words.find(w => w.t.startsWith(t)); assert(Math.abs(at('नेपालमा').s - 2.6) < 0.06, 'second phrase starts after the first pause'); assert(Math.abs(at('सुरु').s - 5) < 0.06, 'third phrase starts after the second pause');
  alone.words.forEach(w => assert(talk.some(q => w.s >= q[0] - 0.06 && w.e <= q[1] + 0.06), w.t + ' sits in a pause'));
  assert.deepStrictEqual(Sc.split('🔥 Stop scrolling\n💰 💵 Save money ❤️ now 🎉'), ['🔥Stop', 'scrolling', '💰💵Save', 'money❤️', 'now🎉']); // an emoji in a script is no word, but it stays
  const smile = Sc.fit('Save money 💰. Buy Brand™ now', [], [[0, 3]], 3); assert.deepStrictEqual([smile.total, smile.words.map(w => w.t)], [5, ['Save', 'money.', '💰', 'Buy', 'Brand™', 'now']]); smile.words.slice(1).forEach((w, k) => assert(w.s > smile.words[k].s));
  const heard = [['aja', 0.5, 0.8], ['hami', 0.8, 1.2], ['sikchau', 1.2, 1.7], ['nepalma', 2.6, 3.1], ['video', 3.4, 3.7], ['banaune', 3.9, 4.2]].map(([t, s, e]) => ({ t, s, e })), both = Sc.fit(text, heard, parts, 7);
  assert(both.matched >= 5, 'Latin and Devanagari spellings match: ' + both.matched); assert.strictEqual(both.words.map(w => w.t).join(' '), text); both.words.forEach((w, i) => assert(!i || w.s >= both.words[i - 1].s, 'in order'));
}
// graphics: unique names, every field has a value, numbers keep the way they were typed
const Gx = require('../graphics-list.js'), Pp = require('../graphics-paper.js'), Ca = require('../carousel-core.js');
const page = f => [...fs.readFileSync(path.join(__dirname, '..', f), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]), Ic = require('../icons.js'), Mp = require('../graphics-maps.js'); page('graphics.html').filter(f => /^graphics-/.test(f)).forEach(f => require('../' + f));
assert.deepStrictEqual(page('test/graphics.html').filter(f => /^graphics-|^icons/.test(f)), page('graphics.html').filter(f => /^graphics-|^icons/.test(f)), 'the test page draws every list');
assert.strictEqual(new Set(Gx.LIST.map(e => e.name)).size, Gx.LIST.length);
// paper: the marker finds the typed words whatever their punctuation, and a zoom through letters ends in a hole
{ const w = 'Everybody starts. The ones who keep going, win! सानो काम गर्ने मान्छे।'.split(' '); assert.deepStrictEqual([Pp.marked(w, 'the ones who'), Pp.marked(w, 'going win'), Pp.marked(w, 'काम गर्ने मान्छे'), Pp.marked(w, 'not there'), Pp.marked(w, '')], [[2, 5], [6, 8], [9, 12], [0, 12], [0, 12]]);
  const ring = (x, y) => { const d = Math.hypot(x - 50, y - 50); return d > 20 && d < 34; }, [x, y] = Pp.deepest(ring, 100, 100); assert(ring(x, y) && Math.abs(Math.hypot(x - 50, y - 50) - 27) < 4, 'inside the stroke: ' + [x, y]); }
Gx.LIST.forEach(e => { if (e.check) assert(!e.check(e.v), `${e.name}: ${e.check(e.v)}`); e.ask.forEach(([k]) => assert(k in e.v, e.name + ' ' + k)); if (e.sound) assert(fs.existsSync(path.join(__dirname, '../sounds', e.sound + '.wav')), e.name + ' sound'); });
// maps, flags and icons: places are found however they are typed, Nepal has its official border, nothing points at a missing file
{ const at = s => { const p = Mp.place(s); return p && p.at.map(v => Math.round(v)).join(' '); }; assert.deepStrictEqual(['Pokhara', 'पोखरा', 'Birmingham, UK', '27.7, 85.3', 'काठमाडौं', 'no such place'].map(at), ['84 28', '84 28', '-2 52', '85 28', '85 28', null]);
  assert.deepStrictEqual(['USA', 'uk', 'नेपाल', 'भारत'].map(s => Mp.country(s).id), ['USA', 'GBR', 'NPL', 'IND']); const inside = (rings, x, y) => rings.reduce((n, r) => { let on = false; r.forEach(([a, b], i) => { const [c, d] = r[(i + 1) % r.length]; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) on = !on; }); return n !== on; }, false);
  assert(inside(Mp.country('Nepal').rings, 80.6, 30.45), 'Limpiyadhura is in Nepal'); assert(!inside(Mp.country('India').rings, 80.6, 30.45) && !inside(Mp.country('China').rings, 80.6, 30.45), 'and in no other country');
  const D = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/maps.json'), 'utf8')), flags = new Set(fs.readdirSync(path.join(__dirname, '../data/flags'))); D.world.forEach(w => assert(!w.a2 || flags.has(w.a2.toLowerCase() + '.svg'), 'no flag for ' + w.name)); assert.strictEqual(D.districts.length, 77);
  Object.entries(Ic.SAID).forEach(([k, n]) => assert(Ic.find(n) === n, `${k}: no icon ${n}`)); Ic.names().forEach(n => assert.strictEqual(Ic.find(n), n, 'an icon in the list that draws another one')); assert.deepStrictEqual([Ic.find('money'), Ic.brand('fb'), Ic.brand('googlemaps'), Ic.logo('apple'), Ic.logo('snap'), Ic.known('🔥'), Ic.known('qqqq')], ['banknote', 'Facebook', 'Google Maps', 'Apple', null, true, false]);
  const copied = /foreach \(\$item in ([^)]+)\)/.exec(fs.readFileSync(path.join(__dirname, '../install.ps1'), 'utf8'))[1]; ['CSXS', 'fonts', 'sounds', 'music', 'data'].forEach(d => assert(copied.includes(`'${d}'`), 'the installer leaves out ' + d)); }
assert.strictEqual(Gx.format('Rs. 1,25,000+').write(98765), 'Rs. 98,765+'); assert.strictEqual(Gx.format('४८,२५०').write(1234), '१,२३४'); assert.strictEqual(Gx.format('4.5%').write(3), '3.0%');
assert.deepStrictEqual(Gx.rows('Jan 20\nTwo words: 1,200\n-4').map(r => [r.name, r.v]), [['Jan', 20], ['Two words', 1200], ['', -4]]);
// carousels: every card has a real place at any time, and only existing photos are used
Ca.TEMPLATES.forEach(t => [1, 3, 9].forEach(n => [0, 1.3, 47].forEach(s => Ca.cards(t, n, s, Ca.start(t)).forEach(c => { ['x', 'y', 'z', 'rx', 'ry', 'rz', 'a'].forEach(k => assert(Number.isFinite(c[k]), t.name + ' ' + k)); assert(c.photo >= 0 && c.photo < n, t.name + ' photo'); }))));
// layouts that go around a person: the front card is at 0 and the far side is twice R behind it
{ const round = Ca.TEMPLATES.filter(t => t.place.R); assert.strictEqual(round.length, 13); round.forEach(t => { const o = Ca.start(t), m = Math.max(t.min, 4), r = t.place.R(m); let near = -9, far = 9; for (let s = 0; s < 40; s += 0.1) Ca.cards(t, 4, s, o).forEach(c => { near = Math.max(near, c.z); far = Math.min(far, c.z); }); assert(near <= 0.001 && near > -0.05 && Math.abs(far + 2 * r) < 0.2, t.name); }); }
// movements for one clip: in ends at rest, out ends out of sight, moving starts and ends at rest
EFFECTS.filter(e => e.free).forEach(e => { const at = p => Object.assign({ s: 1, x: 0, y: 0, r: 0 }, e.move(p * e.dur, e.dur, 1)), rest = m => Math.abs(m.s - 1) < 0.02 && Math.abs(m.x) < 0.01 && Math.abs(m.y) < 0.01 && Math.abs(m.r % 360) < 0.5, away = m => m.s < 0.01 || Math.abs(m.x) > 1 || Math.abs(m.y) > 1; if (e.cat !== 'Clip out') assert(rest(at(1)), e.name + ' ends at rest'); else assert(away(at(1)) && rest(at(0)), e.name); if (e.cat === 'Clip in') assert(away(at(0)) || at(0).s > 3, e.name + ' starts away'); });
{ // letter animations: every letter moves in After Effects as in the preview, they start away and end at rest, and your own animators stay
  const Tm = require('../text-moves.js'), ae = require('./fake-ae.js'), f = path.join(require('os').tmpdir(), 'cp-letters.json'), names = EFFECTS.concat(Tm.LIST).map(e => e.name); assert.strictEqual(new Set(names).size, names.length);
  const send = (a, d) => { fs.writeFileSync(f, JSON.stringify(d)); const [s, r] = a.run(`cpLetters(${JSON.stringify(f)})`).split('\n'); return [s, ...r.split('\t').map(decodeURIComponent)]; };
  // After Effects' range selector, worked out from the settings on the layer. The curve is found by walking along it.
  const amount = (sel, i, n, t) => {
    const at = m => sel.property('ADBE Text ' + m).valueAtTime(t), more = m => sel.property('ADBE Text Range Advanced').property('ADBE Text ' + m).value, s = (at('Percent Start') + at('Percent Offset')) / 100 * n, e = (at('Percent End') + at('Percent Offset')) / 100 * n;
    const x = Math.max(0, Math.min(1, 0.5 / (e - s) + (i - s) / (e - s))), v = [0, 0, x, 1 - x, x < 0.5 ? 2 * x : 2 - 2 * x, 0, (1 + Math.cos(Math.PI + 2 * Math.PI * x)) / 2][more('Range Shape')], a = more('Levels Min Ease') / 100, c = 1 - more('Levels Max Ease') / 100; let best = 9, y = 0;
    for (let k = 0; k <= 4000; k++) { const u = k / 4000, d = Math.abs(3 * (1 - u) * (1 - u) * u * a + 3 * (1 - u) * u * u * c + u * u * u - v); if (d < best) { best = d; y = 3 * (1 - u) * u * u + u * u * u; } } return y;
  };
  for (const e of Tm.LIST.filter(e => e.parts.length && !e.shake)) for (const out of e.loop || e.only ? [false] : [false, true]) {
    const a = ae.open(), l = a.comp.layers.addText('Sell more'), T = l.property('ADBE Text Properties'), all = T.property('ADBE Text Animators'); all.addProperty('ADBE Text Animator').name = 'My own'; l.selected = true;
    const len = 1.5, o = { len, s: 1, a: '#ff0000', by: e.by, out }, q = Tm.plan(e, o), n = 7, d = Object.assign({ start: 2 }, q); assert.deepStrictEqual(send(a, d), ['OK', '', 'Sell more'], e.name); send(a, d); // twice: the second takes the place of the first
    assert.strictEqual(all.numProperties, 1 + q.parts.length, e.name); assert.deepStrictEqual(ae.REFUSED, []);
    q.parts.forEach((p, k) => {
      const sel = all.property(k + 2).property('ADBE Text Selectors').property(1), away = p.shape < 4, want = t => away ? (q.tag === 'in' ? +(t < 1) : +(t > 1)) : 0;
      for (let i = 0; i < n; i++) { for (const t of [0, 0.3, 0.71, 1.1, 1.5]) assert(Math.abs(amount(sel, i, n, 2 + t) - Tm.pull(p, i, n, t)) < 0.01, `${e.name} ${k} ${i} ${t}`); [0, len].forEach(t => assert(Math.abs(amount(sel, i, n, 2 + t) - want(t)) < 0.01, `${e.name} at ${t}`)); if (e.loop) assert(Math.abs(amount(sel, i, n, 2 + len * 1.4) - amount(sel, i, n, 2 + len * 0.4)) < 0.01, e.name + ' repeats'); }
    });
    if (e === Tm.LIST[4] && !out) { const w = Tm.plan(Tm.LIST[2], Object.assign({}, o, { by: 3, out: true })); send(a, Object.assign({ start: 4 }, w)); assert.strictEqual(all.numProperties, 1 + q.parts.length + 1, 'in and out stay side by side'); send(a, Object.assign({ start: 0 }, Tm.plan(Tm.LIST[Tm.LIST.length - 1], o))); assert.strictEqual(all.numProperties, 1); assert.strictEqual(all.property(1).name, 'My own'); }
  }
  const b = ae.open(), q = Object.assign({ start: 1 }, Tm.plan(Tm.LIST[1], { len: 1, s: 1, by: 2 })); assert(/Select a text layer/.test(send(b, q)[1])); const l = b.comp.layers.addText('पढ्न जाने'); assert.deepStrictEqual(send(b, q), ['OK', '1', 'पढ्न जाने']); // under the playhead, word by word
  assert.strictEqual(l.property('ADBE Text Properties').property('ADBE Text Animators').property(1).property('ADBE Text Selectors').property(1).property('ADBE Text Range Advanced').property('ADBE Text Range Type2').value, 3);
  assert.strictEqual(send(b, Object.assign({ start: 1 }, Tm.plan(Tm.LIST.find(e => e.shake), { len: 1, s: 1, by: 2 })))[0], 'OK'); fs.unlinkSync(f);
}
// colours: same shading, your colour; subtitle files read back the same
const { tint } = require('../styles.js'); assert.deepStrictEqual(tint(['#ff3b6b', '#ff3b6b'], '#00aa00'), ['#00aa00', '#00aa00']); assert(tint(['#ff9ad5', '#ff4fae'], '#0000ff')[0] !== '#0000ff');
{ const w = C.fromSrt('1\r\n00:00:01,000 --> 00:00:02,000\r\n<i>नमस्ते</i> friends\r\n\r\n2\r\n00:01:00,500 --> 00:01:01,000\r\nBye'); assert.deepStrictEqual(w.map(x => x.t), ['नमस्ते', 'friends', 'Bye']); assert.strictEqual(w[2].s, 60.5); assert(Math.abs(w[1].e - 2) < 0.01); }
// caption colours from a logo
{
  const Lo = require('../logo.js'), N = 80, draw = f => { const d = new Uint8ClampedArray(N * N * 4); for (let i = 0; i < N * N; i++) d.set(f(i % N, Math.floor(i / N)), i * 4); return Lo.read(d, N, N); }, clear = [0, 0, 0, 0], ring = (x, y) => Math.hypot(x - 40, y - 40), near = (a, b, why) => assert([1, 3, 5].every(i => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) < 14), `${why}: ${a}, not ${b}`);
  const two = draw((x, y) => ring(x, y) > 34 ? clear : y > 40 ? [12, 38, 92, 255] : x > 40 ? [255, 164, 27, 255] : [255, 255, 255, 255]); near(two.main, '#ffa41b', 'orange'); near(two.second, '#0c265c', 'navy');
  const paper = draw((x, y) => ring(x, y) > 30 ? [254, 254, 253, 255] : [226, 34, 40, 255]); near(paper.main, '#e22228', 'white paper is not a logo colour'); near(draw((x, y) => ring(x, y) > 20 ? [14, 120, 70, 255] : [255, 255, 255, 255]).main, '#0e7846', 'a coloured ground is');
  const sun = draw(x => [250 - x * 1.2, 180 - x * 1.7, 40 + x * 2, 255]); assert(sun.own && !two.own && !paper.own, 'finds a gradient'); const grey = draw((x, y) => ring(x, y) > 30 ? [255, 255, 255, 255] : [17, 17, 17, 255]); assert(grey.mono);
  for (const p of [two, paper, sun, grey, Object.assign({}, two, { main: '#0c265c', edge: '#ffffff' })]) { const k = Lo.paints(p); assert(Lo.contrast(k.edge.fill[0], k.edge.edge) >= 2.9, 'a stroke stands out from its letters: ' + [k.edge.fill[0], k.edge.edge]); [k.blend, k.plain, k.second].forEach(q => q.fill.forEach(c => assert(Lo.contrast(c, '#15181d') > 4, c + ' is too dark for a video'))); assert(Lo.contrast(k.box.ink, p.main) >= 2.3); }
  { // a reel style in the colours of a logo: as easy to read as in its own
    const bright = { a: '#f7b733', b: '#ffffff', ink: '#ffffff', card: '#120d05' }, deep = { a: '#17407c', b: '#58a9de', c: '#f68b1d', ink: '#17407c', card: '#ffffff' };
    for (const p of [two, paper, sun, grey]) { const x = Lo.wear(bright, p), y = Lo.wear(deep, p); assert(Lo.contrast(x.a, '#15181d') > 4 && !x.ink && Lo.contrast(x.card, '#ffffff') > 12, 'bright style: ' + JSON.stringify(x)); assert(Lo.contrast(y.a, '#ffffff') >= 3 && Lo.contrast(y.ink, '#ffffff') >= 3 && !y.card && y.c, 'deep style: ' + JSON.stringify(y)); }
    assert(!Lo.wear(Object.assign({ turn: 'mood' }, bright), two).b, 'red stays a warning'); assert.deepStrictEqual(Object.keys(Lo.dye({ a: '#ffffff', b: '#ff8a3c' }, two)), ['b'], 'a white flash stays white'); assert.deepStrictEqual(Lo.dye({}, two), {});
  }
  const said = C.group('We help you grow your business fast. Save 5,000 rupees today! It is FREE for every student. Learn editing with real projects and build something people remember forever now'.split(' ').map((x, i) => w(x, i * 0.4, i * 0.4 + 0.35)), 4), kinds = (p, y) => Lo.roles(said, p, y).map((r, i) => r[said[i].key]), all = kinds(two);
  ['blend', 'plain', 'edge'].forEach(k => assert(all.includes(k), k + ' is never used: ' + all)); all.forEach((k, i) => assert(i < 2 || k !== all[i - 1] || k !== all[i - 2], 'three the same: ' + all)); assert.strictEqual(all[said.findIndex(c => /5,000/.test(c.words[c.key].t))], 'plain', 'a number is plain');
  const under = Array.from({ length: 40 }, () => [0.1, 0.1, 0.1, 0.1, 0.1, 0.9, 0.1, 0.1, 0, 0, 0, 0, 0, 0, 0.4, 0]); assert(kinds(Object.assign({ under }, two), 0.7).every(k => k === 'edge'), 'bright picture: stroke'); assert(kinds(Object.assign({ under }, two), 0.8).every(k => k === 'edge'), 'busy picture: stroke'); assert.deepStrictEqual(kinds(Object.assign({ under }, two), 0.2), all, 'a calm part of the same picture changes nothing');
  said[0].words[0].look = 'edge'; assert.strictEqual(Lo.roles(said, two)[0][0], 'edge', 'your own choice for a word wins'); assert(kinds(Object.assign({ use: 'plain' }, two)).every(k => k === 'plain'));
  const a = require('./fake-ae.js').open(), f = path.join(require('os').tmpdir(), 'cp-logo.json'), word = { text: 'Go', font: 'X', size: 100, track: 0, mid: 30, asc: 70, desc: 0, w: 120, light: 'glow', depth: '#000000', glow: '', start: 0, end: 1, keys: [[0, 300, 400, 100, 100, 0, 100, 0]] };
  fs.writeFileSync(f, JSON.stringify([Object.assign({}, word, { fill: ['#ff0000', '#0000ff'], across: true, edge: '' }), Object.assign({}, word, { fill: ['#ffffff', '#ffffff'], edge: '#0c265c' }), { box: 'solid', color: '#ff0000', to: '#0000ff', x: 300, y: 400, w: 100, h: 50, size: 80, tilt: 0, start: 0, end: 1 }])); assert(a.run(`cpLayers(${JSON.stringify(f)})`).startsWith('OK'), 'After Effects layers'); assert.deepStrictEqual(require('./fake-ae.js').REFUSED, []); fs.unlinkSync(f);
}
// the reel editor: what goes where, from the words alone
{
  const Di = require('../director.js'), Sc = require('../script.js'), IC = require('../icons.js'), at = r => r.words.map(w => w.t).join(' '), look = { max: 3, wide: 18, menu: { behind: 6, card: 11, top: 5, icons: 4, number: 5 }, number: { kind: 'big' }, icon: { kind: 'tile', where: 'above' } };
  let t = 0; const say = text => { t = 0; return text.split(' ').map((x, id) => { const d = 0.12 + x.length * 0.045, o = { t: x, s: t, e: t + d, id }; t += d + (/[.?!।]$/.test(x) ? 0.35 : /,$/.test(x) ? 0.12 : 0.02); return o; }); };
  const { nepali, english } = require('./scripts.json');
  const [ne, en] = [nepali, english].map(x => Di.plan(say(x), look, { media: [{ name: 'pokhara 2.jpg', path: 'a' }, { name: 'nothing.mp4', path: 'b' }] }));
  [[ne, nepali], [en, english]].forEach(([rows, text]) => {
    assert.strictEqual(rows.map(at).join(' '), text, 'every word once, in order');
    rows.forEach((r, i) => { assert(r.to > r.from && r.words.length <= 4 && r.words[r.key], at(r)); assert(!i || r.from >= rows[i - 1].to - 1e-6, 'phrases do not overlap'); assert(!/^(को|मा|ले|लाई|पनि|छ|गर्नुहोस्)$/.test(r.words[0].t), 'a phrase starts with an ending: ' + at(r)); });
    const g = rows.filter(r => r.graphic).map(r => r.graphic); g.forEach((x, i) => assert(x.to > x.from && (!i || x.from >= g[i - 1].to - 1e-6), 'graphics do not overlap'));
    const all = Di.sounds(rows, look, { joins: [3.2], end: 40 }); assert(all.length > rows.length / 2); all.forEach((h, i) => { assert(fs.existsSync(path.join(__dirname, '../sounds', h.id + '.wav')), h.id); assert(!i || h.at >= all[i - 1].at); });
  });
  const kinds2 = rows => rows.filter(r => r.graphic && r.graphic.text).map(r => r.graphic.text), kinds = rows => rows.filter(r => r.graphic).map(Di.what), has = (rows, x) => assert(kinds(rows).some(k => k.startsWith(x)), `${x} is missing: ${kinds(rows)}`);
  ['swap:a', 'list', 'number', 'cta:call'].forEach(x => has(ne, x)); ['top:step', 'list', 'number', 'cta:follow'].forEach(x => has(en, x)); assert(kinds(en).concat(kinds(ne)).some(k => k.endsWith(':b')), 'a picture that is never named is used too');
  assert.strictEqual(en[0].style, 'behind', 'the first words are big'); assert.deepStrictEqual(en.find(r => /captions,/.test(at(r))).graphic.items.map(x => x.t), ['captions', 'transitions', 'sound effects', 'color grading']); // also when the phrases are so short that an item is cut in two
  assert.deepStrictEqual(Di.plan(say(english), Object.assign({}, look, { max: 2, wide: 14 })).find(r => r.graphic && r.graphic.items).graphic.items.map(x => x.t), ['captions', 'transitions', 'sound effects', 'color grading']); assert.deepStrictEqual(ne.find(r => r.graphic && r.graphic.items).graphic.items.map(x => x.t), ['Old phone छ', 'slow laptop छ', 'without camera']);
  assert(!Di.plan(say('If you edit, and you like it, you should try this.'), look).some(r => r.graphic && r.graphic.items), 'commas alone do not make a list'); assert(kinds2(en).some(k => /open the panel/.test(k)), 'a step shows its whole sentence');
  assert.strictEqual(Di.plan(say('this is *really* very good'), look)[0].words.concat(Di.plan(say('this is *really* very good'), look)[1].words).find(w => w.k).t, 'really', 'stars choose the big word');
  // every choice in the plan can be made, and is read back the same
{ // emoji: from the strongest word that has one, in Nepali and Roman letters too, never twice running, and a typed one stays with its word
  const say = (t, auto = true) => Di.dress(C.group(t.split(' ').map((x, i) => w(x, i * 0.4, i * 0.4 + 0.35)), 4), auto).map(c => c.words.map(x => x.t).join(' ') + (c.emoji ? ' ' + c.emoji.t : ''));
  assert.deepStrictEqual(say('पैसा कमाउन गाह्रो छैन'), ['पैसा कमाउन गाह्रो छैन 💰']); assert.deepStrictEqual(say('paisa kamauna garo chaina'), ['paisa kamauna garo chaina 💰']);
  assert.deepStrictEqual(say('you will be happy and happy again'), ['you will be happy 😊', 'and happy again']); assert.deepStrictEqual(say('this is fire 🚀 bro', false), ['this is fire 🚀', 'bro']); assert.deepStrictEqual(say('🔥'), ['🔥']);
  assert.deepStrictEqual([...new Set(Di.ICON.map(x => x[1]))].filter(k => !Di.EMOJI[k]), [], 'every icon has an emoji');
}
  [['हरेक हप्ता 2 वटा mock test हुन्छ।', 'mock test'], ['MCQ र question को practice', 'MCQ'], ['Post three times a week', 'week'], ['24', '24']].forEach(([t, want]) => assert.strictEqual(Di.title(t.split(' ').map(x => ({ t: x }))), want, 'the title of a step'));
  ['none', 'icons:clock', 'icons:brand:youtube', 'number', 'number:down', 'list', 'top:search', 'top:step', 'roll:a', 'window:b', 'cta:save'].forEach(v => { const rows = Di.plan(say(english), look), i = rows.findIndex(r => /200/.test(at(r))); Di.give(rows, i, v, [{ name: 'a', path: 'a' }, { name: 'b', path: 'b' }]); Di.time(rows, 30, t, look); assert.strictEqual(Di.what(rows[i]), v); });
  Di.plain(en, look).forEach(r => assert(!/behind|stage/.test(r.style) && !(r.graphic && /swap|window/.test(r.graphic.kind)), 'without a cut-out nothing goes behind the person'));
  // shots never cut a phrase in two, and words keep what is known about them
  const said = Di.phrases(say(english).map(w => Object.assign(w, { clip: 0 })), look), shots = Au.talk({ kind: 'Talking', cuts: ['', ''], zoom: [1, 1.2], push: 0.3, max: 2.4, look: 'Vivid', strength: 0.5 }, [{ len: t }], said, { fps: 30, length: 999 });
  { const calm = Au.talk({ kind: 'Talking', calm: true, cuts: ['White flash', 'Zoom in'], zoom: [1], push: 0, max: 1.5, look: 'Vivid', strength: 0.5 }, [{ len: t }], said, { fps: 30, length: 999 }).joins.map(j => j.name); assert(calm.filter(n => n === 'White flash').length === 1 && calm.filter(n => n === 'Zoom in').length > 2, 'one flash in a video: ' + calm); }
  const back = shots.shots.flatMap(s => { assert(s.words[0].first !== false, 'a shot starts inside a phrase'); return s.words; }); assert.strictEqual(back.map(w => w.t).join(' '), english); assert(back.every(w => w.id !== undefined));
  // icons and transcripts
  'visa college money hours youtube विद्यार्थी समय परीक्षा'.split(' ').forEach(w => { const k = Di.icon(w); assert(k && (k.startsWith('brand:') ? IC.brand(k.slice(6)) : IC.find(k)), w + ': ' + k); }); new Set(Di.ICON.map(r => r[1])).forEach(n => assert(IC.find(n), 'no icon ' + n));
  assert.strictEqual(Sc.spoken('1\n00:00:01,000 --> 00:00:02,000\nनमस्ते [music]\n\n2\n00:00:03,000 --> 00:00:04,000\n<i>hello</i> again').replace(/\s+/g, ' '), 'नमस्ते hello again'); assert.strictEqual(Sc.spoken('0:00\nso today\n0:05 we go').replace(/\s+/g, ' '), 'so today we go');
  const beds = JSON.parse(fs.readFileSync(path.join(__dirname, '../music/music.json'), 'utf8')), from = fs.readFileSync(path.join(__dirname, '../music/CREDITS.md'), 'utf8'), looks = fs.readFileSync(path.join(__dirname, '../reel-list.js'), 'utf8');
  beds.forEach(b => assert(fs.existsSync(path.join(__dirname, '../music', b.file)) && from.includes(`| ${b.file} |`), b.file)); const used = [...looks.matchAll(/music: '([^']+)'/g)].map(m => m[1]); assert.strictEqual(used.length, 10); used.forEach(m => assert(beds.some(b => b.file === m + '.ogg'), m));
}
// a clip changed later: the new file takes the old one's place, in both apps
for (const make of [premiere, afterEffects]) {
  const h = make([], { tracks: 2, seconds: 20 }), pr = h.name === 'PPRO', [A, B, C, D] = ['Bars', 'Pie', 'Long', 'Late'].map(n => `D:\\f\\Graphics\\${n}.mov`), q = JSON.stringify, rows = r => ok(r).split('\n').filter(Boolean).map(x => x.split('\t')).map(([f, t]) => [decodeURIComponent(f), +t]);
  const go = t => { if (pr) h.head.seconds = t; else h.comp.time = t; }, ours = () => (pr ? [].concat(...h.video).length && [].concat(...h.video.map(t => [...t.clips])).filter(c => /Graphics/.test(c.projectItem.path)).map(c => ({ c, file: c.projectItem.path, from: c.start.seconds, to: c.end.seconds })) : h.comp.list.filter(l => l.source && /Graphics/.test(l.source.file.fsName)).map(c => ({ c, file: c.source.file.fsName, from: c.startTime, to: c.outPoint }))).sort((x, y) => x.from - y.from);
  const shape = () => ours().map(o => [path.win32.basename(o.file, '.mov'), +o.from.toFixed(3), +o.to.toFixed(3)]);
  if (pr) h.video = h.video.map((t, i) => Object.assign(t, { i })); fs.writeFileSync(tmp, JSON.stringify([[A, 2, 1, 'video'], [A, 12, 1, 'video']])); ok(h.run(`cpFiles(${T})`)); if (!pr) ours().forEach(o => { o.c.outPoint = o.from + 1; });
  assert.deepStrictEqual(shape(), [['Bars', 2, 3], ['Bars', 12, 13]]);
  go(2.5); assert.deepStrictEqual(rows(h.run('cpHere()'))[0], [A, 2], h.name + ': the clip at the playhead'); assert(!rows(h.run('cpHere()')).some(r => r[1] === 12));
  { const far = ours()[1].c; far.picked = far.selected = true; assert.deepStrictEqual(rows(h.run('cpHere()')).slice(0, 2), [[A, 12], [A, 2]], 'a selected clip comes first'); far.picked = far.selected = false; }
  go(12.5); assert.deepStrictEqual(rows(h.run(`cpHere(${q(A)})`)), [[A, 12], [A, 2]], 'every place a file is used, the playhead first'); assert.deepStrictEqual(rows(h.run('cpHere("nothing.mov")')), []);
  assert.strictEqual(ok(h.run(`cpSwap(${q(A)}, ${q(B)}, 1, 3, 0)`)), '2'); assert.deepStrictEqual(shape(), [['Pie', 2, 5], ['Pie', 12, 15]], 'whole clips get the new length'); assert.strictEqual(h.log.filter(l => l[0] === 'relink').length, 1);
  { const cut = ours()[0].c; if (pr) cut.end = { seconds: 3.5 }; else cut.outPoint = 3.5; } // the user cut this one shorter
  assert.strictEqual(ok(h.run(`cpSwap(${q(B)}, ${q(C)}, 3, 4, 0)`)), '2'); assert.deepStrictEqual(shape(), [['Long', 2, 3.5], ['Long', 12, 16]], 'a cut clip stays as it was cut');
  ok(h.run(`cpSwap(${q(C)}, ${q(D)}, 4, 1, 1.5)`)); assert.deepStrictEqual(shape(), [['Late', 2, 3.5], ['Late', 13.5, 14.5]], 'a transition stays in the middle of its cut');
  assert(/no longer in the project/.test(err(h.run(`cpSwap(${q(A)}, ${q(B)}, 1, 1, 0)`))));
  // footage under a cutout: off and on again, and a clip that goes on outside that part is left alone
  const f = make([{ file: 'D:\\r\\a.mp4', start: 0, end: 5 }, { file: 'D:\\r\\b.mp4', start: 5, end: 10 }], { seconds: 10, real: true }), hide = (a, z, on) => { fs.writeFileSync(tmp, JSON.stringify({ files: ['D:\\r\\a.mp4', 'D:\\r\\b.mp4'], start: a, end: z, hide: on })); return +ok(f.run(`cpHide(${T})`)); }, off = () => (pr ? [...f.video[0].clips].map(c => !!c.disabled) : f.comp.list.map(l => !l.enabled));
  assert.strictEqual(hide(0, 7, 1), 1); assert.deepStrictEqual(off(), [true, false]); hide(0, 7, 0); assert.deepStrictEqual(off(), [false, false]); assert.strictEqual(hide(0, 10, 1), 0); assert.deepStrictEqual(off(), [true, true]);
}
// the user's own templates
{
  const h = premiere(media, { tracks: 1, seconds: 10 }); assert.strictEqual(decodeURIComponent(ok(h.run('cpTemplate("D:\\\\t\\\\Title.mogrt")'))), 'Title.mogrt');
  const [, file, v, s] = h.log.find(l => l[0] === 'template'); assert.deepStrictEqual([file, v], ['D:\\t\\Title.mogrt', 1], 'above the footage'); assert.strictEqual(s, 1, 'not over the voice'); assert.strictEqual(h.video[1].clips[0].start.seconds, 5.4);
  assert(/could not add/.test(err(h.run('cpTemplate("D:\\\\t\\\\Title.txt")')))); h.head.seconds = 99; assert.strictEqual(ok(h.run('cpAt()')), '99\t1000000000', 'a title can go where there is no clip');
  const a = afterEffects(media, { seconds: 10 }); assert.strictEqual(decodeURIComponent(ok(a.run('cpTemplate("D:\\\\t\\\\Promo.aep")'))), 'Main Comp', 'the composition nothing else uses'); const l = a.comp.list[a.comp.list.length - 1]; assert.deepStrictEqual([l.source.name, l.startTime, l.top], ['Main Comp', 5.4, true]);
  assert(/no composition/.test(err(a.run('cpTemplate("D:\\\\t\\\\empty.aep")')))); assert(/cannot open/.test(err(a.run('cpTemplate("D:\\\\t\\\\Title.mogrt")'))));
}
// sounds and photos: levels, still pictures, what is on the timeline, and which sound goes where
{
  const Fo = require('../foley.js'), On = require('../online.js'), media = [{ file: 'D:\\t\\a.mp4', start: 0, end: 5 }, { file: 'D:\\t\\b.mp4', start: 5, end: 10 }], W = path.join(__dirname, '../sounds/whoosh-01.wav'), send = d => { fs.writeFileSync(tmp, JSON.stringify(d)); return `cpFiles(${T})`; };
  const h = premiere(media, { tracks: 2, seconds: 10 }), s = h.app.project.activeSequence; ok(h.run(send([[W, 3, 1, 'audio', -10, 2], ['D:\\t\\p.jpg', 2, 1.5, 'video', 0, 0, 80]])));
  const heard = [...Array(s.audioTracks.numTracks).keys()].flatMap(i => [...Array(s.audioTracks[i].clips.numItems).keys()].map(j => [i, s.audioTracks[i].clips[j]])).filter(([, c]) => c.projectItem.getMediaPath() === W);
  assert.strictEqual(heard.length, 1); assert(heard[0][0] >= 2, 'the track that was asked for, or lower'); assert(Math.abs(20 * Math.log10(heard[0][1].components[0].properties[1].getValue()) + 15 - -10) < 0.01, '-10 dB on Premiere\'s own scale');
  const rows = () => ok(h.run('cpItems()')).split('\n').map(l => l.split('\t')), pic = rows().find(r => /p\.jpg/.test(r[6])); assert.deepStrictEqual([+pic[2], +pic[3]], [2, 3.5], 'a photo gets the length that was asked for'); assert(rows().some(r => r[0] === 'a' && /whoosh-01/.test(r[6])));
  ok(h.run('cpGo(4.25)')); assert.strictEqual(ok(h.run('cpAt()')).split('\t')[0], '4.25'); assert.strictEqual(ok(h.run('cpFolderPick("x")')), '');
  const a = afterEffects(media, { seconds: 10 }); ok(a.run(send([[W, 3, 1, 'audio', -6], ['D:\\t\\p.jpg', 2, 1.5, 'video', 0, 0, 80]]))); const said = ok(a.run('cpItems()')).split('\n').map(l => l.split('\t')), p2 = said.find(r => /p\.jpg/.test(r[6])); assert.deepStrictEqual([+p2[2], +p2[3]], [2, 3.5]); assert(said.some(r => r[0] === 'a' && /whoosh-01/.test(r[6]) && +r[2] === 3)); ok(a.run('cpGo(1.5)')); assert.strictEqual(a.comp.time, 1.5);

  Object.values(Fo.KITS).forEach(k => Object.values(k).flat().forEach(id => assert(sounds.some(x => x.file === id + '.wav'), 'no sound ' + id))); sounds.forEach(x => assert(x.cat in Fo.LOUD, x.cat)); assert.strictEqual(new Set(sounds.map(x => x.name)).size, sounds.length, 'two sounds have the same name');
  const cut = t => ({ t, kind: 'cut', why: 'Cut' }), come = t => ({ t, kind: 'appear', why: 'Text' }), go = t => ({ t, kind: 'move', why: 'Fast' }), many = [cut(1), cut(1.2), come(2), cut(3), go(3.6), cut(5), come(11), go(12)];
  Object.keys(Fo.KITS).forEach(feel => Object.keys(Fo.GAP).forEach(amount => { const got = Fo.place(many, sounds, { feel, amount, busy: [5.1], voice: [[2.5, 3.5]] }), real = got.filter(x => x.why !== 'Builds up to the next one'); assert(real.length); got.forEach(x => assert(Math.abs(x.at + x.sound.peak - x.t) < 0.02 || x.at === 0, 'the loudest moment falls on the picture')); real.forEach((x, i) => { assert(!i || x.t - real[i - 1].t >= Fo.GAP[amount] - 1e-6); assert(x.t !== 5, 'that cut has a sound already'); }); assert(real.some(x => x.t === 2)); }));
  const loud = Fo.place([cut(1), cut(3)], sounds, { voice: [[2.5, 3.5]] }); assert.strictEqual(loud[1].db - loud[0].db, Fo.LOUD[loud[1].sound.cat] - Fo.LOUD[loud[0].sound.cat] - 5, 'quieter under speech'); assert(Fo.place(many, sounds, { feel: 'Cinematic' }).some(x => x.t === 11 && x.sound.cat === 'riser')); assert.notStrictEqual(loud[0].sound, loud[1].sound); assert.strictEqual(Fo.place([{ t: 4, kind: 'appear', why: 'x', id: 'paper-12.wav' }], sounds)[0].sound.file, 'paper-12.wav');
  const still = Array.from({ length: 120 }, (_, i) => 1 + (i % 3) * 0.2), near = still.slice(), far = still.map(v => v * 2); near[60] = 60; far[60] = far[61] = far[62] = 60; for (let i = 90; i < 100; i++) far[i] = 20 - Math.abs(i - 95) * 3; assert.deepStrictEqual(Fo.scan(near, far, 30), { cuts: [60], moves: [95] }); assert.deepStrictEqual(Fo.scan(still, still, 30), { cuts: [], moves: [] });
  const tone = db => Float32Array.from({ length: 8000 }, (_, i) => Math.sin(i / 5) * Math.SQRT2 * 10 ** (db / 20)); assert(Math.abs(Fo.level(tone(-18), 8000, [[0, 1]])) < 0.1); assert(Math.abs(Fo.level(tone(-28), 8000, [[0, 1]]) + 10) < 0.1); assert.strictEqual(Fo.level(tone(-18), 8000, []), 0);

  const o = On.SITES.openverse, c = On.SITES.commons; assert(/license=cc0%2Cpdm&/.test(o.address('photos', 'a b', true, 'tall')) && /aspect_ratio=tall/.test(o.address('photos', 'a b', true, 'tall')) && /\/audio\//.test(o.address('sounds', 'x', false)));
  const ov = o.read({ results: [{ title: 'Peak_one.jpg', creator: 'A <b>B</b>', license: 'by', license_version: '2.0', attribution: '"Peak" by A is licensed under CC BY 2.0.', foreign_landing_url: 'https://e.org/1', url: 'https://e.org/1.jpg', thumbnail: 'https://e.org/t', width: 2000, height: 3000 }, { title: null, license: 'cc0', url: 'https://e.org/2.mp3', duration: 1500 }, { title: 'no file' }] });
  assert.deepStrictEqual([ov.length, ov[0].name, ov[0].by, ov[0].licence, ov[1].licence, ov[1].credit, ov[1].length], [2, 'Peak one', 'A B', 'CC BY 2.0', 'CC0', '', 1.5]); assert(/licensed/.test(ov[0].credit));
  const page = (index, code, w, h) => ({ index, title: `File:Pic_${index}.jpg`, imageinfo: [{ url: `https://e.org/${index}.jpg`, descriptionurl: `https://e.org/d${index}`, thumburl: 'https://e.org/t', width: w, height: h, extmetadata: { License: { value: code }, LicenseShortName: { value: code.toUpperCase() }, Artist: { value: '<a href="x">Some &amp; One</a>' } } }] }), answer = { query: { pages: [page(3, 'cc-by-sa-4.0', 2000, 1000), page(2, 'cc-by-4.0', 1000, 2000), page(1, 'pd', 2000, 1000)] } };
  assert.deepStrictEqual(c.read(answer, false, '').map(x => x.name), ['Pic 1', 'Pic 2'], 'share-alike is left out'); assert.deepStrictEqual(c.read(answer, true, '').map(x => x.credit), ['']); assert.deepStrictEqual(c.read(answer, false, 'tall').map(x => x.by), ['Some & One']); assert.throws(() => c.read({ error: {} }), /busy/); assert.deepStrictEqual(c.read({}, false, ''), []);
  finish.push((async () => {
    const real = On.get, asked = []; await assert.rejects(On.get('file:///C:/Windows/win.ini'), /web address/);
    On.get = async u => { asked.push(u); if (/openverse/.test(u)) throw Object.assign(new Error('enough'), { status: 429 }); return Buffer.from(JSON.stringify(answer)); };
    assert.strictEqual((await On.search('photos', 'hill', false)).length, 2, 'one site used up, the other answers'); await On.search('photos', 'hill', false); assert.strictEqual(asked.length, 4, 'half an answer is asked for again');
    On.get = async u => { asked.push(u); return Buffer.from(JSON.stringify(/openverse/.test(u) ? { results: [] } : answer)); }; await On.search('photos', 'hill', false); await On.search('photos', 'Hill', false); assert.strictEqual(asked.length, 6, 'a full answer is kept');
    On.get = async () => { throw new Error('No answer'); }; await assert.rejects(On.search('sounds', 'x', true), /No answer/); On.get = real;
  })());
}
// the manifest opens the one window, its tabs are the pages there are, and every page loads files that exist
{
  const manifest = fs.readFileSync(path.join(__dirname, '../CSXS/manifest.xml'), 'utf8'), bar = fs.readFileSync(path.join(__dirname, '../common.js'), 'utf8'), pages = fs.readdirSync(path.join(__dirname, '..')).filter(f => f.endsWith('.html') && f !== 'panel.html'), shell = fs.readFileSync(path.join(__dirname, '../panel.html'), 'utf8'), names = s => /const TOOLS = ({[^}]+})/.exec(s)[1], list = s => Object.entries(new Function('return ' + names(s))()).sort();
  assert(manifest.includes('<MainPath>./panel.html</MainPath>')); assert.deepStrictEqual(list(shell), list(bar), 'both lists of tools are the same');
  pages.forEach(f => { const id = f === 'index.html' ? 'main' : f.slice(0, -5); assert(names(shell).includes(`${id}: '`), f); assert(new RegExp(`\\b${id}: '`).test(bar), id); [...fs.readFileSync(path.join(__dirname, '..', f), 'utf8').matchAll(/(?:src|href)="([^"#]+)"/g)].forEach(m => assert(fs.existsSync(path.join(__dirname, '..', m[1])), `${f}: ${m[1]}`)); });
  assert.strictEqual(pages.length, 13);
  const blame = new Function('path', bar.match(/^function blame[\s\S]*?\n}/m)[0] + '; return blame;')(path); // which file is the reason
  assert.strictEqual(blame('[in#0 @ 01] Error opening input: No such file or directory\nError opening input file D:/no folder/a. b.mp4.\r\nError opening input files: No such file or directory'), '"a. b.mp4" was not found. It may have been moved, renamed or deleted.');
  assert.strictEqual(blame('[mov @ 01] moov atom not found\nC:/x/broken.mp4: Invalid data found when processing input\n'), '"broken.mp4" cannot be read. It may be damaged.'); assert.strictEqual(blame('one\ntwo\nthree\nfour\n'), 'two three four');
}
{ // recordings lined up by their sound, and mistakes in an edit
  const T = require('../timing.js'), rate = 8000; let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, src = new Float32Array(rate * 30);
  for (let t = 0; t < 30; t += 0.08 + rnd() * 0.5) { const at = Math.floor(t * rate), f = 200 + rnd() * 900, a = 0.2 + rnd(); for (let i = 0; i < 1200 && at + i < src.length; i++) src[at + i] += a * Math.sin(i * f * 6.283 / rate) * Math.exp(-i / 300); }
  const take = (a, b, loud, hiss) => T.onsets(src.slice(a * rate, b * rate).map(x => x * loud + (rnd() - 0.5) * hiss), rate);
  [[0, 30, 10, 18], [5, 15, 0, 30], [10, 28, 3.21, 18]].forEach(([a, b, c, d]) => assert(Math.abs(T.offset(take(a, b, 1, 0.05), take(c, d, 0.05, 0.004)) - (c - a)) < 0.011, `${c} against ${a}`)); assert.strictEqual(T.offset(take(0, 10, 1, 0.05), take(18, 28, 1, 0.05)), null, 'two different moments');
  const v = (from, to, path = '') => ({ kind: 'v', from, to, path, name: 'Shot' }), a = (from, to) => ({ kind: 'a', from, to, path: '', name: 'Music' }), told = (...q) => T.problems(...q).map(p => p.text);
  assert.deepStrictEqual(told([v(0, 4), v(4, 9), a(0, 9)], 30), []); assert.deepStrictEqual(told([v(1, 4), v(3, 5), v(5.5, 5.5 + 1 / 30), a(0, 7)], 30), ['Black for 1 s', 'Black for 0.5 s', '"Shot" shows for a single frame', 'The sound goes on 1.5 s after the picture']);
  assert.deepStrictEqual(told([v(0, 4, 'x'), v(4, 5, 'x'), a(0, 3)], 30, 6, () => false), ['The file of "Shot" is missing', 'No sound for the last 2 s', 'Black for the last 1 s of the composition']); assert.deepStrictEqual(told([a(0, 3)], 30), ['There is no picture on the timeline']);
}
require('./tools-check.js'); require('./shapes-check.js'); require('./taste-check.js');
fs.unlinkSync(tmp);
Promise.all(finish).then(() => require('./stock-check.js')).then(() => console.log('All checks passed:', S.PRESETS.length, 'styles,', Object.keys(S.FONTS).length, 'fonts,', TRANSITIONS.length, 'transitions,', EFFECTS.length + Pi.length, 'effects,', require('../text-moves.js').LIST.length, 'text moves,', G.LOOKS.length, 'grades,', Au.TEMPLATES.length, 'templates,', sounds.length, 'sounds,', Gx.LIST.length, 'graphics,', Ca.TEMPLATES.length, 'carousels')).catch(e => { console.error(e); process.exit(1); });
