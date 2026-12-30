// The Reel Editor: a raw video and its transcript in, a finished edit out. What goes where is decided by rules (director.js); the learned parts are the model that finds the person and the two small networks of the Feedback tab (taste.js).
const LOOKS = Reel.LOOKS, LOOKS_PER_SECOND = 2, FIELDS = { name: 'Name', topic: 'Topic', line1: 'Contact line 1', line2: 'Contact line 2', line3: 'Contact line 3', button: 'Button' };
const COLOURS = { a: 'Main', b: 'Second', c: 'Third', ink: 'Words', card: 'Cards' }, BEDS = JSON.parse(fs.readFileSync(path.join(HERE, 'music', 'music.json'), 'utf8'));
const kept = Object.assign({ colours: {}, brand: {}, look: 'Teal and gold' }, JSON.parse(localStorage.getItem('reel') || '{}')), keep = () => localStorage.setItem('reel', JSON.stringify(kept));
let now = 0, look = null, media = [], logo = null, own = null; // own: the user's song
const wishes = new Map(); // what the user chose for a phrase, by its first word, so that it survives a new style
let words = null, rows = [], plan = null, end, show = null, small = null, at = -1, from = 0, working = false; // end: when the last card starts, or undefined
const size = () => { const [W, H] = $('shape').value.split('x').map(Number); return { W, H }; };
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const canvas = (W, H) => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };

// ---------- a stand-in person, until there is a video ----------
const FIGURE = {};
function figure(W, H) {
  const id = W + 'x' + H; if (FIGURE[id]) return FIGURE[id];
  const room = canvas(W, H), person = canvas(W, H), r = room.getContext('2d'), p = person.getContext('2d'), u = Math.min(W, H * 0.62), wall = r.createLinearGradient(0, 0, W, H);
  wall.addColorStop(0, '#8b9196'); wall.addColorStop(1, '#4d545b'); r.fillStyle = wall; r.fillRect(0, 0, W, H); r.fillStyle = 'rgba(255,255,255,.16)'; r.fillRect(W * 0.08, H * 0.08, W * 0.3, H * 0.3); r.fillStyle = 'rgba(0,0,0,.14)'; r.fillRect(0, H * 0.8, W, H * 0.2);
  p.translate(W / 2, H); const oval = (x, y, a, b, c) => { p.fillStyle = c; p.beginPath(); p.ellipse(x * u, y * u, a * u, b * u, 0, 0, 7); p.fill(); }, top = -H / u;
  const y = top * 0.62; oval(0, y - 0.02, 0.155, 0.19, '#2b2422'); p.fillStyle = '#39434f'; p.beginPath(); p.moveTo(-0.44 * u, 0); p.bezierCurveTo(-0.44 * u, (y + 0.42) * u, -0.3 * u, (y + 0.29) * u, -0.09 * u, (y + 0.25) * u); p.lineTo(0.09 * u, (y + 0.25) * u); p.bezierCurveTo(0.3 * u, (y + 0.29) * u, 0.44 * u, (y + 0.42) * u, 0.44 * u, 0); p.fill();
  p.fillStyle = '#b98d74'; p.fillRect(-0.055 * u, (y + 0.1) * u, 0.11 * u, 0.18 * u); oval(0, y + 0.02, 0.115, 0.155, '#c99c82');
  return FIGURE[id] = { room, person, seat: { x: 0.5, top: 1 + (y - 0.2) * u / H, chin: 1 + (y + 0.18) * u / H } };
}
const DEMO = {};
function demo(L, W, H) { // four moments of a look, drawn on the stand-in
  const id = JSON.stringify(L) + W; if (DEMO[id]) return DEMO[id]; let t = 0.05;
  const list = [['Stop scrolling', 'behind', 'none'], ['this one trick', 'chest', 'icons:sparkles'], ['gets 45% more', 'chest', 'number'], ['every single time', 'card', 'none']];
  const all = Director.plan(list.flatMap(([s]) => { const ws = s.split(' ').map((x, i) => ({ t: x, s: t + i * 0.26, e: t + i * 0.26 + 0.24, first: !i })); t += ws.length * 0.26 + 0.75; return ws; }), L); list.forEach(([, style, g], i) => { all[i].part = i; const calm = (L.mix ? L.mix[i % L.mix.length] : L).calm || Motion.CALM; all[i].style = style; all[i].motion = i === 1 ? calm[0] : i === 3 ? calm[1] : null; if (i === 1 && !Director.SOFT.includes(calm[0])) g = 'none'; Director.give(all, i, g); });
  return DEMO[id] = { total: t + 0.3, show: Reel.make(L, Director.time(all, FPS, t + 0.3, L), W, H, { seat: () => figure(W, H).seat, media: () => null, brand: {} }) };
}
// The footage, what lies behind the person, the person, and what lies in front
const under = {};
function compose(g, W, H, L, what, t, footage, person) {
  const c = under[W + 'x' + H] = under[W + 'x' + H] || canvas(W, H), b = c.getContext('2d'); g.clearRect(0, 0, W, H); footage(g); Reel.shade(g, W, H, L);
  b.clearRect(0, 0, W, H); what.paint('back', b, t); b.save(); b.globalCompositeOperation = 'destination-out'; person(b); b.restore(); g.drawImage(c, 0, 0); what.paint('front', g, t);
}
function drawDemo(L, g, W, H, sec) { const d = demo(L, W, H), f = figure(W, H); compose(g, W, H, L, d.show, sec === null ? 0.75 : sec % d.total, x => x.drawImage(f.room, 0, 0) || x.drawImage(f.person, 0, 0), x => x.drawImage(f.person, 0, 0)); }

// ---------- choosing ----------
const paletteOf = l => { const k = kept.colours[l.name] || {}, p = inked() || { main: l.a, second: l.b, colours: [] }; return Object.assign({}, p, { main: k.a || p.main, second: k.b || p.second }); };
const coloured = l => l.mix ? Reel.blend(l, paletteOf(l)) : Object.assign({}, l, inked() && Logo.wear(l, inked()), kept.colours[l.name]);
const worn = i => Taste.apply(coloured(LOOKS[i]), Feedback.tune()); // with what the user asked for in the Feedback tab
function choose(i) {
  now = i; look = worn(i); kept.look = look.name; keep(); tiles.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); $('about').textContent = `${look.name}. ${look.about}`; stillPicture(); showColours();
  if (words) arrange(); // the words are already timed, so a new style is planned at once
}
function stillPicture() { made = plan && { plan }; $('add').hidden = true; $('result').hidden = true; $('result').pause(); $('preview').hidden = false; from = performance.now(); }
function showColours() {
  const box = $('colours'); box.textContent = '';
  Object.entries(COLOURS).filter(([k]) => LOOKS[now][k] && (!look.mix || k === 'a' || k === 'b')).forEach(([k, name]) => { const n = el('input', { type: 'color', value: look[k] }); n.oninput = () => { kept.colours[look.name] = Object.assign({}, kept.colours[look.name], { [k]: n.value }); keep(); look = worn(now); stillPicture(); if (plan) remake(); }; box.append(el('label', {}, name, n)); });
  if (kept.colours[look.name]) box.append(el('button', { textContent: 'Undo colours', onclick: () => { delete kept.colours[look.name]; choose(now); } }));
}
function forget() { Feedback.fresh(); Clips.forgotten(); words = plan = show = small = null; rows = []; wishes.clear(); at = -1; stillPicture(); listRows(); } // the video or the transcript changed
function listClips() { $('have').textContent = clips.length ? clips.map(c => path.basename(c.file)).join(', ') : 'No video yet'; $('pick').textContent = clips.length ? 'Change raw video' : 'Add raw video'; }
const VIDEOS = 'Videos:*.mp4;*.mov;*.m4v;*.mkv;*.avi;*.webm;*.mts,All files:*.*';
function use(files) { if (!files.length) return; clips.forEach(c => c.body && c.body.close()); clips = [...new Set(files)].map(file => ({ file })); forget(); listClips(); }
$('pick').onclick = () => busy(async () => use(await ask('Choose your raw video. Several files are joined in this order.', VIDEOS, true)));
$('mine').onclick = () => busy(async () => { const files = (await host('cpFootage()')).split('\n').slice(1).map(l => decodeURIComponent(l.split('\t')[1])); if (!files.length) throw new Error('No video clips on this timeline.'); use(files.reverse()); });
$('open').onclick = () => busy(async () => { const [f] = await ask('Choose the transcript', 'Text and subtitles:*.txt;*.srt;*.vtt,All files:*.*', false); if (f) { $('script').value = Script.spoken(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); $('script').oninput(); } });
$('script').value = localStorage.getItem('script') || ''; $('script').oninput = () => { localStorage.setItem('script', $('script').value); if (clips.some(c => c.said)) { clips = []; listClips(); forget(); } else if (words) forget(); }; // a reel from text belongs to its text
$('model').onchange = () => { $('spoken').hidden = $('model').value === 'none'; if (words) forget(); }; $('language').onchange = () => { if (words) forget(); };
$('shape').onchange = () => { const { W, H } = size(); $('preview').width = Math.round(960 * Math.min(1, W / H)); $('preview').height = Math.round($('preview').width * H / W); if (words) arrange(); };
$('motion').value = kept.motion || 'full'; $('motion').addEventListener('change', () => { kept.motion = $('motion').value; keep(); });
$('pauses').value = kept.pauses || 'cut'; $('pauses').addEventListener('change', () => { kept.pauses = $('pauses').value; keep(); });
$('behind').onchange = $('motion').onchange = $('ending').onchange = $('pauses').onchange = () => { if (words) { stillPicture(); arrange(); } };
$('add-media').onclick = () => busy(async () => {
  for (const file of await ask('Choose pictures and videos', 'Pictures and videos:*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.mp4;*.mov;*.m4v;*.mkv;*.webm,All files:*.*', true)) if (!media.some(m => m.path === file)) { const m = await mediaFrames(file, FPS, 720); try { media.push({ path: file, name: path.basename(file), pic: toCanvas(await m.at(0)) }); } finally { m.close(); } }
  listMedia(); if (words) arrange();
});
function listMedia() { const box = $('clips'); box.textContent = ''; media.forEach((m, i) => box.append(el('li', {}, el('span', { textContent: m.name }), el('button', { textContent: 'Remove', ariaLabel: 'Remove ' + m.name, onclick: () => { media.splice(i, 1); listMedia(); if (words) arrange(); } })))); }
Object.entries(FIELDS).forEach(([k, name]) => { const n = el('input', { type: 'text', value: kept.brand[k] || '', maxLength: 60 }); n.oninput = () => { kept.brand[k] = n.value; keep(); }; n.onchange = () => { if (words) { stillPicture(); arrange(); } }; $('brand').append(el('label', {}, name, n)); });
const picture = file => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('This logo could not be read: ' + path.basename(file))); i.src = 'file:///' + encodeURI(file.replace(/\\/g, '/')).replace(/#/g, '%23'); });
const inked = () => kept.palette && logo && kept.tint !== false ? kept.palette : null; // the logo's colours, while they are used
function recolour() { dye = inked(); redraw(); choose(now); }
async function loadLogo(file) {
  logo = file ? await picture(file) : null; if (file !== kept.brand.logo || !kept.palette) kept.palette = file ? await Logo.load(file) : null;
  kept.brand.logo = file || ''; keep(); const has = !!file; $('logo').textContent = has ? 'Remove logo' : 'Add your logo'; $('mark-pic').hidden = $('mark-use').hidden = !has; $('mark-note').hidden = has; if (has) { $('mark-pic').src = logo.src; $('mark-pic').title = path.basename(file); }
}
$('logo').onclick = () => busy(async () => {
  if (logo) { await loadLogo(''); recolour(); return; }
  const [f] = await ask('Choose your logo', 'Pictures:*.png;*.jpg;*.jpeg;*.webp;*.svg,All files:*.*', false); if (!f) return;
  await loadLogo(f); const mine = Object.keys(kept.colours).length; kept.colours = {}; kept.tint = $('tint').checked = true; keep(); recolour();
  say(`Every style now uses your logo's colours, in the captions, the animations and the effects.${mine ? ' The colours you had picked by hand were replaced.' : ''} You can still change a colour below the logo.`);
});
$('tint').onchange = () => { kept.tint = $('tint').checked; keep(); recolour(); };
[['', 'No music'], ['look', 'Match the style'], ...BEDS.map(b => [b.file, b.name]), ['own', 'My own song']].forEach(([v, n]) => $('music').add(new Option(n, v))); $('music').value = 'look';
$('music').onchange = () => { if ($('music').value !== 'own') return; busy(async () => { const [f] = await ask('Choose a song', 'Songs:*.mp3;*.wav;*.m4a;*.aac;*.flac;*.ogg,All files:*.*', false); if (f) { own = f; $('music').options[$('music').options.length - 1].textContent = path.basename(f); } else if (!own) $('music').value = 'look'; }); };
const brand = () => { const b = kept.brand; return { name: b.name, topic: b.topic, lines: [b.line1, b.line2, b.line3], button: b.button, logo }; };

// ---------- the raw video ----------
// Where the head is: { x, top, chin }, as parts of the raw picture, smoothed over about a second
function heads(c) {
  const list = [];
  for (let f = 0; f < c.looks; f++) {
    const m = c.body.cut(f), w = m.width, h = m.height, d = m.getContext('2d').getImageData(0, 0, w, h).data, rows = [];
    for (let y = 0; y < h; y++) { let n = 0, sum = 0; for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 128) { n++; sum += x; } rows.push([n, n ? sum / n : 0]); }
    const top = rows.findIndex(r => r[0] > w * 0.05); if (top < 0) continue;
    const some = rows.slice(top + Math.round(h * 0.02), top + Math.round(h * 0.08)).filter(r => r[0]), wide = some.map(r => r[0]).sort((a, b) => a - b)[some.length >> 1] || w * 0.2, chin = Math.min(h * 0.8, top + Math.max(h * 0.05, Math.min(h * 0.24, wide * 1.15))), face = rows.slice(top, Math.round(chin)).filter(r => r[0]);
    list.push({ t: f / LOOKS_PER_SECOND, x: face.reduce((a, r) => a + r[1], 0) / face.length / w, top: top / h, chin: chin / h });
  }
  const at = t => { const o = { x: 0, top: 0, chin: 0 }; let k = 0; for (const s of list) { const g = Math.exp(-((s.t - t) ** 2) * 1.6) + 1e-9; k += g; for (const n in o) o[n] += s[n] * g; } for (const n in o) o[n] /= k; return o; }; at.list = list; return at;
}
async function findBody(c) { // a quick look at the whole clip, twice a second
  c.looks = Math.max(1, Math.floor(c.len * LOOKS_PER_SECOND));
  c.body = await tryPerson(() => findPerson([{ n: c.looks, args: (w, h) => ['-i', c.file, '-filter_complex', `[0:v:0]${c.hdr}fps=${LOOKS_PER_SECOND},scale=${w}:${h}:in_color_matrix=${c.matrix},setsar=1,tpad=stop_mode=clone:stop=-1[p]`] }], c.w, c.h, c.looks, undefined, { grid: 384 }));
  c.seat = c.body ? heads(c) : null; c.note = personNote; c.looked = true;
}
// The same for the many short clips of a reel from text, in one go. Each picture is put in a square, so that all have one size
async function findBodies() {
  const list = clips.filter(c => !c.looked); if (!list.length) return; list.forEach(c => { c.looks = Math.max(1, Math.floor(c.len * LOOKS_PER_SECOND)); }); const total = list.reduce((n, c) => n + c.looks, 0);
  const all = await tryPerson(() => findPerson(list.map(c => ({ n: c.looks, args: (w, h) => ['-i', c.file, '-filter_complex', `[0:v:0]${c.hdr}fps=${LOOKS_PER_SECOND},scale=${w}:${h}:force_original_aspect_ratio=decrease:in_color_matrix=${c.matrix},setsar=1,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,tpad=stop_mode=clone:stop=-1[p]`] })), 1080, 1080, total, undefined, { grid: 384 })); let base = 0;
  list.forEach(c => { const from = base; base += c.looks; c.looked = true; c.note = ''; c.body = c.seat = null; if (!all) return; const k = Math.min(1 / c.w, 1 / c.h); c.body = { close() {}, cut: f => { const m = all.cut(from + f), w = m.width * c.w * k, h = m.height * c.h * k, o = canvas(Math.round(w), Math.round(h)); o.getContext('2d').drawImage(m, (m.width - w) / 2, (m.height - h) / 2, w, h, 0, 0, o.width, o.height); return o; } }; const s = heads(c); if (s.list.length) c.seat = s; else c.body = null; });
}
const NOBODY = { x: 0.5, top: 0.2, chin: 0.42 }, people = () => $('behind').checked && (clips.every(c => c.body) || clips.some(c => c.said)); // a reel from text: big words and animations also go into clips without a person
const windowOf = (c, s) => { const { W, H } = size(), k = Math.max(W / c.w, H / c.h), w = W / (c.w * k), h = H / (c.h * k), put = (v, n) => Math.max(0, Math.min(1 - n, v - n / 2)); return { x: put(s.x, w), y: put(s.y, h), w, h }; }; // the part of the raw picture that is used
const shotAt = t => { const F = Math.max(0, Math.min(plan.total - 1, Math.floor(t * FPS + 1e-6))), i = plan.shots.findIndex(s => F < s.from + s.frames), s = plan.shots[i], f = F - s.from; return { s, i, f, c: clips[s.clip], raw: s.at + s.map[f] * s.span }; };
function seat(t) { // where the head is in the finished frame
  const { W, H } = size(), { s, i, f, c, raw } = shotAt(t), p = c.seat ? c.seat(raw) : NOBODY, k = windowOf(c, s), v = spotOf(moves(Object.assign({}, plan, { joins: [] }), s, i, f), W, H), y = n => 0.5 + v.y + ((n - k.y) / k.h - 0.5) * v.s;
  return { x: 0.5 + v.x + ((p.x - k.x) / k.w - 0.5) * v.s, top: Math.max(0.02, y(p.top)), chin: Math.min(0.8, y(p.chin)), edge: 0.5 + v.y - v.s / 2 }; // edge: the top of the picture
}
function person(g, W, H, t) { // the person as seen in the quick look, in the finished frame
  const { s, i, f, c, raw } = shotAt(t); if (!c.body) return; const m = c.body.cut(Math.min(c.looks - 1, Math.round(raw * LOOKS_PER_SECOND))), k = windowOf(c, s), v = spotOf(moves(plan, s, i, f), W, H);
  g.save(); g.translate(W * (0.5 + v.x), H * (0.5 + v.y)); g.rotate(v.r * Math.PI / 180); g.scale(v.s, v.s); g.imageSmoothingQuality = 'high'; g.drawImage(m, k.x * m.width, k.y * m.height, k.w * m.width, k.h * m.height, -W / 2, -H / 2, W, H); g.restore();
}

// ---------- the plan ----------
async function prepare() {
  if (!clips.length) throw new Error('Add your raw video first.');
  if (!clips.some(c => c.said) && $('model').value === 'none' && !Script.spoken($('script').value)) { tab('words'); throw new Error('Paste the transcript first, or set Word timing to one of the Listen choices.'); }
  for (let i = 0; i < clips.length; i++) await study(clips[i], clips.length > 1 ? `Watching clip ${i + 1} of ${clips.length}` : 'Watching your video');
  if (!clips.some(c => c.sound)) throw new Error('This video has no sound, so the transcript cannot be put on it.');
  if ($('behind').checked) { if (clips.some(c => c.said)) await findBodies(); else for (const c of clips) if (!c.looked) await findBody(c); }
  if (clips.some(c => c.said)) { let id = 0; words = clips.flatMap((c, clip) => c.said.map(w => Object.assign({}, w, { clip, id: id++ }))); return; }
  words = (await readWords()).filter(w => w.t.replace(Script.EMOJI, '')).map((w, id) => Object.assign({}, w, { id }));
}
function arrange() { // shots, phrases and graphics for the chosen style
  Feedback.begin();
  const L = look, t = { kind: 'Talking', calm: true, cuts: L.cuts, zoom: L.zoom.map(z => z * 1.008), // a thin black line at the edge of some videos stays outside
    push: L.push, max: L.hold || 3, look: L.grade, strength: L.strength, bright: L.bright }, b = brand();
  plan = Auto.talk(t, clips, Director.phrases(words, L), { fps: FPS, length: 36000, keep: $('pauses').value === 'keep' }); if (!plan.shots.length) throw new Error('No words were found in this video.');
  end = undefined;
  if ($('ending').checked && (b.name || b.logo || b.lines.some(Boolean))) { const last = plan.shots[plan.shots.length - 1], frames = Math.round(4.2 * FPS); end = plan.total / FPS; plan.shots.push(Object.assign({}, last, { from: plan.total, frames, at: Math.max(0, last.at + last.span - 0.12), span: 1 / FPS, map: new Array(frames).fill(0), push: 0, words: [], hold: true })); plan.total += frames; }
  rows = Director.plan(plan.shots.flatMap(s => s.words), L, { media, fps: FPS, motion: $('motion').value }); const wish = r => wishes.get(r.words[0].id) || {};
  rows.forEach((r, i) => { const w = wish(r); if (w.graphic) Director.give(rows, i, w.graphic, media); if (w.style) r.style = w.style; if (w.motion !== undefined) r.motion = w.motion; }); if (!people()) Director.plain(rows, L);
  made = { plan }; remake();
  if (people()) { rows.forEach((r, i) => { if (!wish(r).style && (r.style === 'behind' || r.style === 'stage') && covered(i) > 0.5) r.style = r.style === 'stage' ? 'card' : 'chest'; }); remake(); } // too little of the word would look out from behind the head
  at = -1; listRows(); pick(0);
}
function frameShot(s, up = 0) { // which part of the raw picture a shot shows. up: this much more of what is above the head, if the video has it
  const { W, H } = size(), c = clips[s.clip], p = c.seat ? c.seat(s.at + s.span / 2) : NOBODY, tall = Math.min(1, H / (c.h * Math.max(W / c.w, H / c.h))); s.x = p.x; s.y = p.top + 0.3 * tall;
  let k = windowOf(c, s); if (up) { s.y = k.y + k.h / 2 - Math.min(k.y, up * k.h); k = windowOf(c, s); } s.face = { x: (p.x - k.x) / k.w, top: (p.top - k.y) / k.h }; s.low = up && s.face.top;
}
const flow = v => v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);
function remake() { // after every change: times, room at the top, and where everything goes
  const { W, H } = size(), until = end === undefined ? plan.total / FPS : end, badge = !!look.badge; Director.time(rows, FPS, until, look); plan.lift = null; const list = [];
  const frameAll = up => { plan.shots.forEach((s, i) => frameShot(s, up[i])); const n = plan.shots.length, z = plan.shots[n - 1], p = plan.shots[n - 2]; if (z.hold && p) Object.assign(z, { x: p.x, y: p.y, face: p.face, low: p.low }); }, measure = () => plan.shots.map(s => { const at = [0.05, 0.5, 0.95].map(k => seat((s.from + s.frames * k) / FPS)); return { top: Math.min(...at.map(p => p.top)), most: Math.max(0, Math.min(0.24, ...at.map(p => (p.top - 2 * p.edge) * 0.94))) }; }); // most: any further and the strip above would show the head again
  rows.forEach(r => { const want = Reel.need(look, r, W, H, badge), g = r.graphic && Reel.need(look, { graphic: r.graphic, part: r.part }, W, H, badge) ? r.graphic : r, p = list[list.length - 1]; if (!want) return; if (p && g.from - p.to < 1.2) { p.to = Math.max(p.to, g.to); p.want = Math.max(p.want, want); } else list.push({ from: g.from, to: g.to, want }); });
  frameAll([]); let heads = measure();
  if (list.length) { frameAll(plan.shots.map((s, i) => { const up = Math.max(0, ...list.filter(l => l.from * FPS < s.from + s.frames && l.to * FPS > s.from).map(l => l.want - heads[i].top)); return up > 0.01 ? up / s.zoom : 0; })); heads = measure(); } // real picture first, then the mirrored strip
  if (list.length) plan.lift = t => { const h = heads[shotAt(t).i]; return list.reduce((a, l) => Math.max(a, Math.max(0, Math.min(h.most, l.want - h.top)) * flow((t - l.from + 0.18) / 0.36) * flow((l.to + 0.2 - t) / 0.34)), 0); };
  const env = extra => Object.assign({ seat, media: g => g.media && g.media.pic, brand: brand(), badge, end, total: plan.total / FPS }, extra), p = $('preview');
  show = Reel.make(look, rows, W, H, env({ media: g => g.media && g.media.now, apart: true })); small = Reel.make(look, rows, p.width, p.height, env());
}
function covered(i) { // how much of the big word the person hides, 0 to 1
  const W = 108, { H: h, W: w } = size(), H = Math.round(W * h / w), v = show.at[i], l = v.big && v.big.lines[v.big.lines.length - 1]; if (!l) return 0;
  const c = canvas(W, H), g = c.getContext('2d'), k = W / w; person(g, W, H, rows[i].from + 0.3); const d = g.getImageData(Math.max(0, Math.round(l.x * k)), Math.max(0, Math.round((v.base - v.cap) * k)), Math.max(1, Math.round(l.w * k)), Math.max(1, Math.round(v.cap * k))).data; let sum = 0; for (let n = 3; n < d.length; n += 4) sum += d[n]; return sum / (d.length / 4) / 255;
}
const clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const GRAPHICS = { 'Number or chart': { number: 'Number counting up', 'number:up': 'Line going up', 'number:down': 'Line going down' }, 'Card at the top': { 'top:search': 'Search', 'top:chat': 'Chat', 'top:note': 'Notification', 'top:step': 'Step', 'top:warn': 'Warning' }, 'Call to action': { 'cta:follow': 'Follow', 'cta:subscribe': 'Subscribe', 'cta:comment': 'Comment', 'cta:share': 'Share', 'cta:save': 'Save', 'cta:call': 'Call', 'cta:message': 'Message', 'cta:download': 'Download', 'cta:link': 'Link', 'cta:visit': 'Visit' } };
function listRows() {
  const box = $('list'); box.textContent = '';
  if (!rows.length) { box.append(el('p', { className: 'empty', textContent: 'Add your raw video and its transcript, then press Plan the edit. You can change every phrase here before the edit is made. Make and place on timeline does it all in one go.' })); return; }
  rows.forEach((r, i) => {
    const text = el('input', { type: 'text', value: r.words.map((w, k) => k === r.key ? `*${w.t}*` : w.t).join(' '), ariaLabel: `Words at ${clock(r.from)}` }), style = el('select', { ariaLabel: 'Words shown as' }), graphic = el('select', { ariaLabel: 'Graphic' }), motion = el('select', { ariaLabel: 'Animation', disabled: !people() }), line = el('div', { className: 'plan' }, el('button', { textContent: clock(r.from), onclick: () => pick(i) }), text, style, graphic, motion);
    motion.add(new Option('No animation', '')); Object.entries(Motion.KINDS).forEach(([v, k]) => motion.add(new Option(k.name, v))); motion.value = r.motion || '';
    Object.entries(Director.STYLE).forEach(([v, n]) => style.add(new Option(n, v))); style.value = r.style; graphic.add(new Option('No graphic', 'none')); graphic.add(new Option('Icon', 'icons')); graphic.add(new Option('List', 'list'));
    const groups = Object.assign({}, GRAPHICS, media.length && { 'Your picture, full screen': 'roll', 'Your picture behind the person': 'swap', 'Your picture in a frame': 'window' });
    Object.entries(groups).forEach(([name, list]) => { const o = el('optgroup', { label: name }); Object.entries(typeof list === 'string' ? Object.fromEntries(media.map(m => [`${list}:${m.path}`, m.name])) : list).forEach(([v, n]) => o.append(new Option(n, v))); graphic.append(o); });
    const what = Director.what(r); graphic.value = r.graphic && r.graphic.kind === 'icons' ? 'icons' : what;
    const change = (work, wish) => () => { work(); if (wish) wishes.set(r.words[0].id, Object.assign({}, wishes.get(r.words[0].id), wish())); if (!people()) Director.plain(rows, look); stillPicture(); remake(); if (r.style !== style.value || rows.some(x => x.graphic && x.graphic.kind === 'list')) listRows(); pick(i); };
    motion.onchange = change(() => { r.motion = motion.value || null; }, () => ({ motion: motion.value || null }));
    text.onchange = change(() => rewrite(r, text.value)); style.onchange = change(() => { r.style = style.value; }, () => ({ style: style.value })); graphic.onchange = () => { change(() => Director.give(rows, i, graphic.value, media), () => ({ graphic: Director.what(r) }))(); listRows(); pick(i); };
    if (r.graphic && r.graphic.kind === 'icons') { const n = el('input', { className: 'icon', type: 'text', value: r.graphic.icon.replace('brand:', ''), ariaLabel: 'Icon' }); n.setAttribute('list', 'icons'); n.onchange = change(() => { const b = Icons.logo(n.value), k = Icons.find(n.value); if (b) r.graphic.icon = 'brand:' + b.toLowerCase(); else if (k) r.graphic.icon = k; n.value = r.graphic.icon.replace('brand:', ''); }, () => ({ graphic: Director.what(r) })); line.append(n); }
    line.onfocusin = () => { if (at !== i) pick(i); }; box.append(line);
  });
  if (!$('icons')) document.body.append(el('datalist', { id: 'icons' }, ...Icons.logos().concat(Icons.names()).map(n => new Option(n, n))));
}
let ids = 1e6;
function rewrite(r, text) { // the user's own wording for one phrase; it keeps its place in time
  const list = text.split(/\s+/).filter(Boolean), old = r.words.map(w => w.id); if (!list.length) { r.style = 'none'; return; }
  const swap = ws => { const same = list.length === ws.length, a = ws[0].s, z = ws[ws.length - 1].e, all = list.reduce((n, x) => n + x.length + 1, 0); let t = a; return list.map((x, i) => { const long = (z - a) * (x.length + 1) / all, o = Object.assign({}, ws[Math.min(i, ws.length - 1)], { t: x.replace(/\*/g, ''), k: /\*/.test(x) }, same ? {} : { s: t, e: t + long, id: ids + i, first: !i && ws[0].first }); t += long; return o; }); };
  const i = words.findIndex(w => w.id === old[0]); if (i >= 0) words.splice(i, old.length, ...swap(words.slice(i, i + old.length))); r.words = swap(r.words); ids += list.length;
  const star = r.words.findIndex(w => w.k); r.key = star >= 0 ? star : Director.key(r.words).at; r.about = Director.about(r.words); if (r.graphic) r.graphic.at = Math.min(r.graphic.at || 0, r.words.length - 1);
}

// ---------- the preview ----------
const stills = new Map();
async function still(s, i, raw) { // one graded picture of the raw video, at the size of the preview
  const { width: W, height: H } = $('preview'), id = [clips[s.clip].file, raw.toFixed(1), look.grade, look.strength, look.bright, W, H, s.x.toFixed(3), s.y.toFixed(3)].join('|'); if (stills.has(id)) return stills.get(id);
  const c = canvas(W, H); for await (const b of pictures(shotSource(s, i, W, H, true, Math.max(0, Math.min(clips[s.clip].len - 0.15, raw))).args, W * H * 4)) c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(b), W, H), 0, 0);
  if (stills.size > 40) stills.delete(stills.keys().next().value); stills.set(id, c); return c;
}
let seen = null, asked = 0;
async function pick(i) { // show one phrase on the user's own picture, again and again
  at = i; [...$('list').children].forEach((e, k) => e.classList.toggle('on', k === i)); const r = rows[i], me = ++asked; if (!r) { seen = null; return; }
  const a = r.from, z = Math.max(r.to, r.graphic ? r.graphic.to : 0), pics = new Map();
  try { for (const [n, s] of plan.shots.entries()) { const lo = Math.max(a, s.from / FPS), hi = Math.min(z, (s.from + s.frames) / FPS); if (hi - lo > 0.05) pics.set(n, await still(s, n, shotAt((lo + hi) / 2).raw)); } } catch (e) { if (me === asked) say('The preview could not be drawn: ' + e.message, undefined, true); return; }
  if (me === asked) { seen = { a, z: z + 0.25, pics }; from = performance.now(); }
}
const stillOnly = matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame(ms) {
  const cv = $('preview');
  if (!cv.hidden && !working) {
    const g = cv.getContext('2d'), sec = (ms - from) / 1000;
    if (seen && small && rows[at]) {
      const t = stillOnly ? (seen.a + seen.z) / 2 : seen.a + sec % (seen.z - seen.a), q = Math.min(t, plan.total / FPS - 0.01), { s, i, f } = shotAt(q), pic = seen.pics.get(i);
      if (pic) compose(g, cv.width, cv.height, look, small, t, x => place(x, cv.width, cv.height, pic, moves(plan, s, i, f)), x => people() && person(x, cv.width, cv.height, q));
    } else if (look) drawDemo(look, g, cv.width, cv.height, stillOnly ? null : sec);
  }
  if (!working) animateHover(ms);
  requestAnimationFrame(frame);
}

// ---------- the edit ----------
// Animations, graphics, words and the brand, each on a layer of its own, with one clip for every phrase
async function moments(info, dir, shots) {
  const { W, H } = info, lanes = Object.entries({ moves: 'Animations', graphics: 'Graphics', words: 'Words', ending: 'Logo' }).map(([kind, name]) => ({ kind, name, clips: [], list: [] })), back = [];
  show.spans().concat(end === undefined ? [] : [{ kind: 'ending', name: 'Last card', from: end, to: plan.total / FPS, back: false }]).map(s => Object.assign(s, { a: Math.max(0, Math.floor(s.from * FPS + 1e-6)), z: Math.min(plan.total, Math.ceil(s.to * FPS - 1e-6)) })).sort((p, q) => p.a - q.a).forEach(s => {
    const { list } = lanes.find(l => l.kind === s.kind), m = list[list.length - 1]; if (m) s.a = Math.max(s.a, m.z); if (s.z <= s.a) return; list.push(s); if (s.back) back.push([s.a, s.z]);
  });
  const need = []; back.sort((p, q) => p[0] - q[0]).forEach(([a, z]) => { const b = need[need.length - 1]; if (b && a <= b.z) b.z = Math.max(b.z, z); else need.push({ a, z }); });
  let base = 0; need.forEach(b => { b.base = base; base += b.z - b.a; }); const row = F => { const b = need.find(x => F >= x.a && F < x.z); return b ? b.base + F - b.a : -1; };
  const all = joinList(shots), who = people() && need.length ? await findPerson(need.map(b => ({ n: b.z - b.a, args: (w, h) => ['-f', 'concat', '-safe', '0', '-ss', String(Math.max(0, (b.a - 0.25) / FPS)), '-i', all, '-filter_complex', `[0:v]scale=${w}:${h},setsar=1,tpad=stop_mode=clone:stop=-1[p]`] })), W, H, base) : null;
  const b = canvas(W, H), bg = b.getContext('2d', { willReadFrequently: true }), feeds = new Map(), count = lanes.reduce((n, l) => n + l.list.length, 0); let done = 0;
  try {
    const br = brand(), corner = end === undefined ? plan.total : Math.round(end * FPS); // the logo and the topic stay in the corners
    if (look.badge && (br.name || br.logo || br.topic)) await clipOf(info, dir, lanes[3], 'Logo and topic', 0, corner, (g, F) => { if (F > 24) return false; g.clearRect(0, 0, W, H); show.badge(g, F / FPS); }, 'Adding your logo');
    for (const lane of lanes) for (const m of lane.list) {
      done++; await clipOf(info, dir, lane, m.name, m.a, m.z, async (g, F) => {
        const t = F / FPS + 1e-6, r = m.back ? row(F) : -1; g.clearRect(0, 0, W, H);
        if (lane.kind === 'graphics') for (const { graphic: k } of rows) if (k && k.media && t >= k.from && t < k.to) { if (!feeds.has(k)) feeds.set(k, await mediaFrames(k.media.path, FPS, 1.1 * Math.max(W, H))); k.media.now = await feeds.get(k).at(Math.round((t - k.from) * FPS)); }
        if (r >= 0) { bg.clearRect(0, 0, W, H); show.paint('back', bg, t, lane.kind); if (who) { bg.save(); bg.globalCompositeOperation = 'destination-out'; bg.imageSmoothingQuality = 'high'; bg.drawImage(who.cut(r), 0, 0, W, H); bg.restore(); } g.drawImage(b, 0, 0); }
        show.paint('front', g, t, lane.kind); if (F % 6 === 0) say(`Adding ${lane.name.toLowerCase()}, clip ${done} of ${count}`, done / count);
      }); if (lane.kind === 'words') lane.clips[lane.clips.length - 1].text = show.live(m.row);
    }
  } finally { if (who) who.close(); feeds.forEach(f => f.close()); media.forEach(m => { delete m.now; }); }
  return lanes.map(({ name, clips }) => ({ name, clips }));
}
// Voice, music and sounds, each on its own track. The music steps back while someone talks, stops for a moment before a big word, and comes up on the last card.
async function score(dir) {
  const total = plan.total / FPS, raw = [path.join(TMP, 'reel-voice.wav')], names = ['Voice.wav'], pickd = $('music').value, bed = look.bed === null ? null : pickd === 'own' ? own : pickd ? path.join(HERE, 'music', pickd === 'look' ? look.music + '.ogg' : pickd) : null;
  say('Mixing the sound', null); await voiceTrack(plan, raw[0]);
  if (bed) {
    const long = Math.max(8, (await sound(bed))), n = Math.min(40, Math.ceil((total + 2) / (long - 1.5))), dips = rows.filter((r, i) => i && (r.style === 'stage' || r.style === 'card') && !r.under).map(r => r.words[r.key].s).filter(t => t > 2);
    const loop = Array.from({ length: n - 1 }, (_, i) => `[${i ? 'x' + i : 'm0'}][m${i + 1}]acrossfade=d=1.5[x${i + 1}]`), gate = dips.length ? `volume='1-0.92*min(1,${dips.map(t => `max(0,min(1,(t-${(t - 0.42).toFixed(2)})/0.12))*lt(t,${(t - 0.02).toFixed(2)})`).join('+')})':eval=frame,` : '', file = path.join(TMP, 'reel-music.wav');
    await run(tools.ffmpeg, ['-v', 'error', '-y', ...Array.from({ length: n }, () => ['-i', bed]).flat(), '-i', raw[0], '-filter_complex', [...Array.from({ length: n }, (_, i) => `[${i}:a:0]aresample=48000,aformat=channel_layouts=stereo[m${i}]`), ...loop, `[${n > 1 ? 'x' + (n - 1) : 'm0'}]${pickd === 'own' ? 'loudnorm=I=-16:TP=-1.5,aresample=48000,' : ''}volume=${-5 + (look.bed || 0)}dB,${gate}aformat=sample_fmts=fltp:channel_layouts=stereo[l]`, `[${n}:a]aformat=sample_fmts=fltp:channel_layouts=stereo[v]`, `[l][v]sidechaincompress=threshold=0.015:ratio=2.3:attack=25:release=450,afade=d=0.15,afade=t=out:st=${Math.max(0, total - 1.4)}:d=1.4,apad[o]`].join(';'), '-map', '[o]', ...endAt(plan), file]); raw.push(file); names.push('Music.wav');
  }
  const hits = $('effects').checked && !look.silent ? Director.sounds(rows, look, { joins: plan.joins.map(j => j.cut / FPS), cuts: plan.shots.slice(1).filter(s => !s.hold).map(s => s.from / FPS), end }) : [], [heard] = await hitTrack(plan, hits, path.join(TMP, 'reel-sounds.wav')); if (heard) { raw.push(heard); names.push('Sounds.wav'); }
  let loud = -16; await run(tools.ffmpeg, ['-v', 'error', ...raw.flatMap(f => ['-i', f]), '-filter_complex', `${raw.map((_, i) => `[${i}:a]`).join('')}amix=inputs=${raw.length}:normalize=0,ebur128=metadata=1,ametadata=print:key=lavfi.r128.I:file=-`, '-f', 'null', os.devNull], l => { const m = /r128\.I=(-?[\d.]+)/.exec(l); if (m) loud = +m[1]; });
  const gain = Math.max(-8, Math.min(8, -14 - loud)), out = []; // about as loud as the apps play videos, with the same balance on the timeline
  for (const [i, f] of raw.entries()) { const o = path.join(f === heard ? TMP : dir, names[i]); await run(tools.ffmpeg, ['-v', 'error', '-y', '-i', f, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:level=disabled`, '-ar', '48000', o]); out.push(o); }
  return { files: out, layers: single(out.filter((_, i) => raw[i] !== heard), total).concat(await hitLayers(plan, hits, dir, gain)) };
}
async function sound(file) { let n = 0; await run(tools.ffmpeg.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], l => { n = parseFloat(l) || n; }); if (!n) throw new Error('This song could not be read: ' + path.basename(file)); return n; }

async function make() {
  await ready(); if (!words) { await prepare(); arrange(); }
  const [app, project] = (await host('cpHome()')).split('\t').map(decodeURIComponent), { W, H } = size(), info = { W, H, rate: '30/1', fps: FPS, project, app }, name = stampName(look.name), dir = path.join(outFolder(info, 'Reel Editor'), name); fs.mkdirSync(dir); const owed = Clips.credits(dir);
  made = { plan, info, name, dir }; $('result').hidden = true; $('preview').hidden = false; plan.after = g => Reel.shade(g, W, H, look);
  const shots = await draw(info, plan, dir), layers = (await overlays(info, plan, dir)).concat(await moments(info, dir, shots)).filter(l => l.clips.length), sounds = await score(dir), done = await finish(info, plan, dir, shots, layers.map(l => l.clips), sounds.files, 'limit=0.84:level=disabled');
  Object.assign(made, { shots, layers, sounds: sounds.layers, video: done.out }); $('result').src = 'file:///' + done.small.replace(/\\/g, '/'); $('result').hidden = false; $('preview').hidden = true; $('add').hidden = false;
  const unused = media.filter(m => !rows.some(r => r.graphic && r.graphic.media === m)).length, note = clips.map(c => c.note).find(Boolean);
  const where = await placed(wherever() === 'here');
  say(`Done: ${(plan.total / FPS).toFixed(1)} seconds, ${shots.length} shots. ${where}${owed}${told()}${scriptNote}${Feedback.note()}${$('behind').checked && note ? ' No person was found, so all words are in front.' : ''}${unused ? ` ${unused} of your pictures did not fit.` : ''}`);
  $('result').play().catch(() => {}); Feedback.shown();
}
const told = () => whole(words, end === undefined ? plan.total / FPS : end);
const press = work => busy(async () => { working = true; try { await work(); } finally { working = false; } });
$('plan').onclick = () => press(async () => { stillPicture(); words = null; await prepare(); arrange(); tab('list'); say(`${rows.length} phrases planned, ${(plan.total / FPS).toFixed(1)} seconds.${told()}${scriptNote}${Feedback.note()} Click a time to see it on your video, change what you like, then press Make and place on timeline.`); });
$('make').onclick = () => press(make);
$('add').onclick = () => busy(async () => say(await placed(wherever() === 'here')));

$('for-live').hidden = JSON.parse(window.__adobe_cep__.getHostEnvironment()).appName !== 'AEFT';

// ---------- tabs ----------
const TABS = ['words', 'styles', 'reference', 'extras', 'clips-tab', 'list', 'feedback'];
function tab(name, focus) { TABS.forEach(n => { const on = n === name, b = $('tab-' + n); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $(n).hidden = !on; if (on && focus) b.focus(); }); }
TABS.forEach((n, i) => { $('tab-' + n).onclick = () => tab(n); $('tab-' + n).onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) tab(TABS[(i + (d < 0 ? TABS.length - 1 : d)) % TABS.length], true); }; });

let tiles = [];
Render.loadFonts().then(() => { References.load(); tiles = wall(LOOKS.map(l => l.name), (i, g, W, H, sec) => drawDemo(coloured(LOOKS[i]), g, W, H, sec), choose, [180, 320]); References.ready(); choose(Math.max(0, LOOKS.findIndex(l => l.name === kept.look))); requestAnimationFrame(frame); });
$('tint').checked = kept.tint !== false; if (kept.brand.logo) loadLogo(kept.brand.logo).catch(() => loadLogo('')).then(() => { if (tiles.length) recolour(); else dye = inked(); }); // the file may have been moved
listClips(); listRows();
Feedback.shown();
