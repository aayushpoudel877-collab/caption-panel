// Builds every look on every kind of drawing in a strict stand-in for After Effects, and compares it with what the panel worked out.
if (!process.execArgv.includes('--expose-internals')) process.exit(require('child_process').spawnSync(process.execPath, ['--expose-internals', __filename], { stdio: 'inherit' }).status); // for es3.js
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { open, mask, clip, REFUSED, USED } = require('./fake-ae.js'), { premiere } = require('./fake-host.js'), { Shapes } = require('../shapes-list.js'), { Looks } = require('../looks-gl.js');
const file = path.join(os.tmpdir(), `cp-look-check-${process.pid}.json`), ok = r => { const [s, ...t] = r.split('\n'); assert.strictEqual(s, 'OK', decodeURIComponent(t.join('\n'))); return t.join('\n'); };
const near = (a, b) => Array.isArray(b) ? b.slice(0, 2).every((x, i) => near(a[i], x)) : Math.abs(a - b) <= 0.02 + Math.abs(b) * 1e-3;

// A drawing: a scaled, turned rectangle in a parent, a circle, a pen path, a text and a mask on a picture
const DRAW = {
  rect(a) { const S = a.comp.layers.addShape(), holder = a.comp.layers.addShape(); holder.name = 'Holder'; holder.property('ADBE Transform Group').property('ADBE Position').setValue([140, 60]); const g = S.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group'); g.name = 'Rectangle "1"'; const c = g.property('ADBE Vectors Group'), r = c.addProperty('ADBE Vector Shape - Rect'); r.property('ADBE Vector Rect Size').setValue([300, 180]); r.property('ADBE Vector Rect Position').setValue([20, -10]); c.addProperty('ADBE Vector Graphic - Stroke'); c.addProperty('ADBE Vector Graphic - Fill'); S._parent = holder; const t = S.property('ADBE Transform Group'); t.property('ADBE Position').setValue([400, 900]); t.property('ADBE Scale').setValue([200, 200]); t.property('ADBE Rotate Z').setValue(12); return S; },
  circle(a) { const S = a.comp.layers.addShape(); S.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group').property('ADBE Vectors Group').addProperty('ADBE Vector Shape - Ellipse').property('ADBE Vector Ellipse Size').setValue([420, 420]); return S; },
  path(a) { const S = a.comp.layers.addShape(); S.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group').property('ADBE Vectors Group').addProperty('ADBE Vector Shape - Group').property('ADBE Vector Shape').setValue({ vertices: [[-200, 0], [0, -160], [220, 40], [60, 200], [-90, 150]], inTangents: Array(5).fill([0, 0]), outTangents: Array(5).fill([0, 0]), closed: true }); return S; },
  text(a) { return a.comp.layers.addText('SALE'); },
  mask(a) { const l = a.comp.layers.addSolid([0.2, 0.3, 0.4], 'Clip', 1080, 1920); mask(l, [[200, 500], [800, 500], [800, 900], [200, 900]]); return l; },
};
const only = S => S.comp.list.forEach(l => { l.selected = l === S; });
let built = 0, worked = 0;
for (const version of [22, 24]) for (const kind of Object.keys(DRAW)) for (const [n, look] of Shapes.LOOKS.entries()) {
  if (version === 22 && n % 5) continue; // the old matte way needs only a sample
  if (kind === 'text' && look.noText) continue;
  const a = open({ version }), S = DRAW[kind](a); a.comp.time = 1.5; S.inPoint = 0.5; S.outPoint = 6; only(S);
  const before = JSON.stringify(a.comp.list.map(l => l.plain())), rows = ok(a.run('cpShapes()')).split('\n').map(r => r.split('\t')), [W, H] = rows[0].map(Number), [at, is, cx, cy, w, h, turn, start, end] = rows[1].map((x, i) => i === 1 ? x : +x);
  assert.strictEqual(is, { rect: 'rect', circle: 'circle', path: 'path', text: 'text', mask: 'rect' }[kind]);
  const how = Shapes.ARRIVE[n % 4], now = { W, H, u: Math.min(W, H) / 1080, t: 1.5 - start, length: end - start, set: look.set, colours: look.colours, box: { cx, cy, w, h, turn }, round: is === 'rect' ? 24 : 0 };
  const want = Shapes.forApp(Shapes.arrive(look, how), now); fs.writeFileSync(file, JSON.stringify({ name: look.name, items: [Object.assign({ layer: at }, want)], media: look.kind === 'Picture' ? 'D:/x/photo.jpg' : '' }));
  assert.strictEqual(ok(a.run(`cpLook(${JSON.stringify(file)})`)), '', look.name); built++; assert.deepStrictEqual(REFUSED, [], look.name);
  // Every expression works, at several times, and gives what the panel worked out
  const where = `${look.name} on ${kind} in ${version}`, comps = a.project.list.filter(i => i.list), D = kind === 'mask' ? a.comp.list.find(l => l.name === 'Clip shape') : S; assert(D.adjustmentLayer && D.selected, where);
  for (const c of comps) for (const l of c.list) { const each = g => g.kids ? g.kids.forEach(each) : g.expr && [0, 0.6, 1.5, 5.9, 8].forEach(t => { assert(!g.wrong, where + ': ' + g.wrong); g.at(t); worked++; }); l.groups.forEach(each); }
  const twins = a.comp.list.filter(l => l !== D && l.enabled && l.comment.startsWith('part of')).reverse(); assert.strictEqual(twins.length, want.parts.length, where); assert(twins.every(l => l.locked && l.shy && l.index > D.index), where);
  want.parts.forEach((p, i) => {
    const l = twins[i], fx = l.group('ADBE Effect Parade').kids; assert.strictEqual(l.blendingMode, p.mode); assert.strictEqual(l.adjustmentLayer, p.kind === 'lens'); assert.strictEqual(!!l.matte, p.clip); if (p.clip) assert(l.matte.index === l.index - 1 && !l.matte.enabled, where);
    assert.strictEqual(fx.length, p.fx.length); p.fx.forEach(([name, set], j) => { assert(Looks.KNOWS(name), name); assert.strictEqual(fx[j].match, name); set.forEach(([k, v]) => { if (typeof v === 'string') return assert(fx[j].kids[k - 1].value.source.list, where); const got = fx[j].kids[k - 1].at(1.5), hope = v && v.f ? v.v : v; assert(near(got, hope), `${where}: ${name} ${k} is ${got}, the panel says ${hope}`); }); });
    assert(near(l.tr('ADBE Opacity').at(1.5), p.opacity.v), where); assert.strictEqual(l.tr('ADBE Opacity').at(0.1), 0); assert.strictEqual(l.tr('ADBE Opacity').at(6), 0);
    if (l.shape && !p.out && !p.corners && !p.place) { const x = l.outline(1.5)[0].points, y = D.outline(1.5)[0].points; x.forEach((q, k) => assert(near(l.toFrame(q, 1.5), D.toFrame(y[k], 1.5)), where)); } // the copy lies on the drawing
  });
  assert.strictEqual(comps.length, 1 + want.maps.length);
  { ok(a.run('cpLookOff()')); only(S); assert.strictEqual(JSON.stringify(a.comp.list.map(l => l.plain())), before, where + ': removing leaves the drawing as it was'); assert.strictEqual(a.project.list.filter(i => i.list).length, 1); }
}
{ const a = open(); assert.strictEqual(ok(a.run('cpShapes()')).split('\n').length, 1); } // nothing drawn: the panel makes a new shape
// Two clips that meet at a cut, with a title over them
const two = () => { const a = open(); clip(a.comp, { file: 'D:/f/one.mp4', start: 0, end: 4 }); clip(a.comp, { file: 'D:/f/two.mp4', start: 4, end: 10 }); const title = a.comp.layers.addText('SALE'); title.name = 'Title'; title.selected = false; a.comp.time = 1.5; return a; }, names = a => a.comp.list.map(l => l.name);
{ // glass behind the person: each clip shows once more above the glass, cut to the shape's time, and goes away with the look
  const a = two(), S = DRAW.rect(a), look = Shapes.LOOKS[0]; S.inPoint = 1; S.outPoint = 6; only(S); const before = JSON.stringify(a.comp.list.map(l => l.plain())), files = a.comp.list.slice(-2).map(l => l.source.file.fsName), row = ok(a.run('cpShapes()')).split('\n')[1].split('\t');
  const now = { W: 1080, H: 1920, u: 1, t: 0.5, length: 5, set: look.set, colours: look.colours, box: { cx: 540, cy: 900, w: 700, h: 300, turn: 0 }, round: 24 }; fs.writeFileSync(file, JSON.stringify({ name: look.name, items: [Object.assign({ layer: +row[0], front: { path: 'D:/f/matte.mov', start: 1, files } }, Shapes.forApp(look, now))], media: '' }));
  assert.strictEqual(ok(a.run(`cpLook(${JSON.stringify(file)})`)), ''); const over = a.comp.list.filter(l => / person$/.test(l.name)); assert.deepStrictEqual(over.map(l => [l.source.file.fsName, l.inPoint, l.outPoint]).sort(), [[files[0], 1, 4], [files[1], 4, 6]]);
  for (const l of over) assert(l.index < S.index && l.enabled && !l.audioEnabled && l.matte && l.matte.index === l.index - 1 && l.matteType === 'LUMA' && !l.matte.enabled && l.matte.startTime === 1);
  assert(a.comp.list.filter(l => l.comment.startsWith('part of') && !/ person/.test(l.name)).every(l => l.index > Math.max(...over.map(o => o.index))), 'the person is above every part of the glass'); assert(a.comp.list.filter(l => /^(one|two).mp4$/.test(l.name)).every(l => l.enabled && !l.comment && l.index > S.index)); ok(a.run('cpLookOff()')); only(S); assert.strictEqual(JSON.stringify(a.comp.list.map(l => l.plain())), before);
}
{ // a cutout goes right above the clips it was made from, under the title, and switches off only clips that lie fully inside it
  const put = (a, d) => { fs.writeFileSync(file, JSON.stringify(d)); return +ok(a.run(`cpAbove(${JSON.stringify(file)})`)); }, a = two(), files = a.comp.list.slice(-2).map(l => l.source.file.fsName);
  assert.strictEqual(put(a, { path: 'D:/f/Cutouts/a.mov', start: 0, end: 6, files, hide: 1 }), 1, 'the second clip goes on after the cutout, so it stays on'); assert.deepStrictEqual(names(a), ['Title', 'a.mov', 'one.mp4', 'two.mp4']); assert.deepStrictEqual(a.comp.list.map(l => l.enabled), [true, true, false, true]);
  assert.strictEqual(put(a, { path: 'D:/f/Cutouts/b.mov', start: 1, end: 3, files, hide: 0 }), 0); assert.deepStrictEqual(names(a).slice(0, 3), ['Title', 'b.mov', 'a.mov'], 'the newest cutout is on top of the older one'); assert(a.comp.list[1].source.mainSource.alphaMode && a.comp.list[1].startTime === 1);
  const p = premiere([{ file: 'D:/f/one.mp4', start: 0, end: 10 }, { file: 'D:/f/two.mp4', start: 10, end: 20 }], { usedTracks: 1, tracks: 2, seconds: 20, real: true }), paths = p.video[0].clips.map(c => c.projectItem.getMediaPath()); assert.strictEqual(put(p, { path: 'D:/f/Cutouts/a.mov', start: 2, end: 14, files: paths, hide: 1 }), 2); assert.deepStrictEqual(p.log.filter(l => l[0] === 'place').map(l => l[2]), [2]); assert.strictEqual(p.video[1].clips.length, 1); assert(p.video[0].clips.every(c => !c.disabled));
  assert.strictEqual(put(p, { path: 'D:/f/Cutouts/b.mov', start: 0, end: 20, files: paths, hide: 1 }), 0); assert(p.video[0].clips.every(c => c.disabled) && p.video[2].clips.length === 1, 'the next cutout gets a track of its own'); assert(/changed/.test(decodeURIComponent(premiere([{ file: 'D:/f/one.mp4', start: 0, end: 10 }, { file: 'D:/f/two.mp4', start: 10, end: 20 }], { real: true }).run(`cpAbove(${JSON.stringify((fs.writeFileSync(file, JSON.stringify({ path: 'D:/f/c.mov', start: 0, end: 2, files: ['D:/f/other.mp4'] })), file))})`))), 'no clip, no guess');
}
fs.unlinkSync(file);
assert.deepStrictEqual([...USED].flatMap(require('./es3.js')), [], 'After Effects would read these expressions differently');
console.log(`shapes ok: ${built} looks built, ${worked} expressions worked out`);
