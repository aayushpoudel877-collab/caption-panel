// Picture graphics: the movement of a reference graphic with your own pictures and words, as separate layers with keyframes. The measuring is in parts-core.js.
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const canvas = (W, H) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W)); c.height = Math.max(1, Math.round(H)); return c; };
const VIDEOS = 'Videos:*.mp4;*.mov;*.mkv;*.webm;*.avi;*.m4v;*.gif', PHOTOS = 'Pictures:*.png;*.jpg;*.jpeg;*.webp;*.bmp', LONGEST = 15, FONT = Styles.FONTS;
const SIDES = { '': [0, 0, 1, 1], left: [0, 0, 0.5, 1], right: [0.5, 0, 0.5, 1], top: [0, 0, 1, 0.5], bottom: [0, 0.5, 1, 0.5] };
let file = '', thumbs = [], made = null, photos = [], from = performance.now(); // photos: [{ file, img, clear, cut }]
Object.entries(FONT).forEach(([v, f]) => $('font').add(new Option(f.name, v))); $('font').value = 'poppins' in FONT ? 'poppins' : $('font').value;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

// ---------- the reference ----------
function strip() { const [x, y, w, h] = SIDES[$('side').value], a = +$('from').value, z = +$('to').value; $('strip').textContent = ''; thumbs.forEach(({ t, c }) => { const n = canvas(c.width, c.height), g = n.getContext('2d'); g.globalAlpha = 0.22; g.drawImage(c, 0, 0); if (t >= a - 0.01 && t <= z + 0.01) { g.globalAlpha = 1; const r = [x * c.width, y * c.height, w * c.width, h * c.height]; g.drawImage(c, ...r, ...r); } $('strip').append(n); }); }
['side', 'from', 'to'].forEach(id => { $(id).onchange = strip; });
$('ref').onclick = () => busy(async () => {
  const [f] = await ask('Choose a video of a graphic you like', VIDEOS, false); if (!f) return; const v = await facts(f); if (!v.len) throw new Error('This file does not say how long it is. Save it as an MP4 first.'); file = f; thumbs = [];
  const h = 120, w = Math.max(2, Math.round(h * v.w / v.h / 2) * 2); let i = 0; for await (const b of pictures(['-i', f, '-an', '-vf', `${v.hdr}fps=${10 / v.len},scale=${w}:${h}:in_color_matrix=${v.matrix}`, '-pix_fmt', 'rgba'], w * h * 4)) { if (i > 11) break; const c = canvas(w, h); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(b), w, h), 0, 0); thumbs.push({ t: (i++ + 0.5) * v.len / 10, c }); }
  $('from').value = 0; $('to').value = Math.min(v.len, LONGEST).toFixed(1); $('side').value = ''; $('setup').hidden = false; $('start').hidden = true; have(); strip();
  say(v.len > 6 ? 'Set From and to so that only one graphic is inside, then press Study this part.' : '');
});
async function read() {
  const v = await facts(file), a = Math.max(0, +$('from').value || 0), z = Math.min(v.len, +$('to').value || v.len), [x, y, w, h] = SIDES[$('side').value], n = z - a; if (n < 0.5) throw new Error('Choose at least half a second.'); if (n > LONGEST + 0.1) throw new Error(`Choose at most ${LONGEST} seconds, with one graphic in it.`);
  const wide = v.w * w, high = v.h * h, W = Math.round(Math.sqrt(180 * 320 * wide / high) / 2) * 2, H = Math.round(W * high / wide / 2) * 2, all = [];
  for await (const b of pictures(['-ss', String(a), '-t', String(n), '-i', file, '-an', '-vf', `${v.hdr}crop=trunc(iw*${w}/2)*2:trunc(ih*${h}/2)*2:trunc(iw*${x}/2)*2:trunc(ih*${y}/2)*2,fps=30,scale=${W}:${H}:flags=area:in_color_matrix=${v.matrix}`, '-pix_fmt', 'rgb24'], W * H * 3)) { all.push(Buffer.from(b)); if (all.length % 15 === 0) say('Following every part', all.length / (n * 30)); }
  if (all.length < 8) throw new Error('No picture could be read from this part of the video.'); say('Following every part', null); await new Promise(r => setTimeout(r, 40)); const f = { w: W, h: H, n: all.length, at: i => all[i] }, s = Parts.read(f, 30);
  s.parts.forEach(p => { const b = p.best, d = all[b.i], c = canvas(W, H), g = c.getContext('2d'), px = g.createImageData(W, H); for (let i = 0; i < W * H; i++) { for (let k = 0; k < 3; k++) px.data[i * 4 + k] = d[i * 3 + k]; px.data[i * 4 + 3] = 255; } g.putImageData(px, 0, 0); g.strokeStyle = '#ffd21e'; g.lineWidth = 3; g.strokeRect(b.x - b.w / 2 - 2, b.y - b.h / 2 - 2, b.w + 4, b.h + 4); p.still = c; delete p.best; });
  return s;
}
$('study').onclick = () => busy(async () => {
  const s = await read(); if (!s.parts.length) throw new Error('No moving part was found here. Choose another part of the video, or one with a plainer background.');
  let k = 0; s.parts.forEach(p => { p.use = p.kind === 'picture' ? 'p' + k++ : p.kind; p.words = ''; p.label = ''; }); made = s; show(); from = performance.now();
  say(s.back.plain < 0.8 ? 'The background of this reference moves, so parts of it may be listed as if they belong to the graphic. Set those to Leave out.' : 'Check each part: choose your picture, type your words, or leave it out.');
});

// ---------- the parts, and what goes in them ----------
const have = () => { $('have').textContent = [file && path.basename(file), photos.length && `${photos.length} picture${photos.length > 1 ? 's' : ''}`].filter(Boolean).join(', '); };
const NAME = { p: 'picture', text: 'words', shape: 'shape' };
function show() {
  if (!made) return; const L = made.parts, on = L.filter(p => p.use !== 'out').length; $('found').hidden = false; $('add').disabled = false; $('parts').textContent = '';
  $('told').textContent = `${made.seconds.toFixed(1)} seconds, ${L.length} moving part${L.length > 1 ? 's' : ''}${on < L.length ? `, ${on} used` : ''}.${made.missed ? ` ${made.missed} smaller ones were left out.` : ''}`;
  L.forEach((p, i) => {
    const s = el('select', { ariaLabel: `Part ${i + 1} is` }); for (let k = 0; k < Math.max(photos.length, 1, L.filter(q => q.use[0] === 'p').length); k++) s.add(new Option(`My picture ${k + 1}${photos[k] ? ': ' + path.basename(photos[k].file) : ''}`, 'p' + k)); s.add(new Option('Words', 'text')); s.add(new Option('A plain shape', 'shape')); s.add(new Option('Leave out', 'out')); s.value = p.use; s.onchange = () => { p.use = s.value; show(); };
    const row = el('div', {}, el('b', { textContent: `Part ${i + 1}` }), ` ${p.from.toFixed(1)} to ${p.to.toFixed(1)} s`, s);
    if (p.use === 'text') row.append(el('input', { type: 'text', value: p.words, placeholder: 'Type your words', ariaLabel: `Words of part ${i + 1}`, oninput: e => { p.words = e.target.value; } }));
    if (p.use === 'text' || p.use === 'shape') row.append(el('input', { type: 'color', value: p.colour, ariaLabel: `Colour of part ${i + 1}`, oninput: e => { p.colour = e.target.value; } }));
    if (p.use === 'shape') row.append(el('input', { type: 'text', value: p.label, placeholder: 'Words on it, if any', ariaLabel: `Words on part ${i + 1}`, oninput: e => { p.label = e.target.value; } }));
    if (p.use !== 'text' && p.use !== 'out') row.append(el('label', {}, 'Round corners ', el('input', { type: 'range', min: 0, max: 100, value: p.round, oninput: e => { p.round = +e.target.value; } })));
    $('parts').append(el('li', {}, p.still, row));
  });
}
const picture = f => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Could not open ' + path.basename(f))); i.src = 'file:///' + encodeURI(f.replace(/\\/g, '/')).replace(/#/g, '%23').replace(/\?/g, '%3F'); });
$('pics').onclick = () => busy(async () => {
  const list = await ask('Choose your pictures, in order', PHOTOS, true); if (!list.length) return; const next = []; for (const f of list) next.push({ file: f, img: await picture(f), clear: (await facts(f)).clear }); photos = next; if ($('fit').value === 'subject') await cutouts(); have(); show();
  const slots = made ? new Set(made.parts.filter(p => p.use[0] === 'p').map(p => p.use)).size : 0; say(made && photos.length > slots ? `The reference has room for ${slots} of your ${photos.length} pictures. Choose "My picture" on another part to use more.` : '');
});
async function cutouts() { // the picture without its background, cropped to what is left
  for (const p of photos) {
    if (p.cut || p.clear) continue; const k = Math.min(1, 2000 / Math.max(p.img.width, p.img.height)), W = Math.round(p.img.width * k), H = Math.round(p.img.height * k), who = await findPerson([{ n: 1, args: (w, h) => ['-i', p.file, '-filter_complex', `[0:v]scale=${w}:${h},setsar=1[p]`] }], W, H, 1, undefined, { who: 'subject', grid: 1024 });
    try { const c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(p.img, 0, 0, W, H); g.globalCompositeOperation = 'destination-in'; g.drawImage(who.cut(0), 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data; let a = W, b = 0, t = H, z = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 30) { a = Math.min(a, x); b = Math.max(b, x); t = Math.min(t, y); z = Math.max(z, y); } if (b - a < 8 || z - t < 8) throw new Error(`Nothing could be cut out of ${path.basename(p.file)}. Choose "Fill the part" for it.`); const o = canvas(b - a + 1, z - t + 1); o.getContext('2d').drawImage(c, -a, -t); p.cut = o; } finally { who.close(); }
  }
}
$('fit').onchange = () => busy(async () => { if ($('fit').value === 'subject') try { await cutouts(); say(''); } catch (e) { $('fit').value = 'cover'; throw e; } });
$('ground').onchange = () => { $('colour').hidden = $('ground').value !== 'own'; };

// ---------- drawing ----------
const place = (W, H) => { const w = Math.min(W, H / made.ratio), h = w * made.ratio; return { w, h, x: (W - w) / 2, y: (H - h) / 2 }; }; // where the reference lies in a frame of another shape
const ground = () => !$('ground').value ? null : $('ground').value === 'own' ? [$('colour').value, $('colour').value] : [made.back.top, made.back.bottom];
const wordSize = (p, w, h) => { const t = p.words || 'Your words', m = Render.measure(t, $('font').value, 100), k = Math.min(w / m.w, h / (m.asc + m.desc)); return { t, size: 100 * k, w: m.w * k, asc: m.asc * k, desc: m.desc * k }; };
function sprite(p, w, h) { // one part at its largest, as a see-through picture
  if (p.use === 'text') { const s = wordSize(p, w, h), c = canvas(w, h), g = c.getContext('2d'); Render.font(g, $('font').value, s.size, s.t); g.fillStyle = p.colour; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(s.t, (w - s.w) / 2, h / 2 + (s.asc - s.desc) / 2); return c; }
  const r = p.round / 200 * Math.min(w, h), ph = photos[+p.use.slice(1)], src = ph && ($('fit').value === 'subject' && ph.cut || ph.img), whole = ph && (ph.clear || $('fit').value !== 'cover'), k = src ? Math[whole ? 'min' : 'max'](w / src.width, h / src.height) : 1, c = canvas(w, h), g = c.getContext('2d');
  if (p.use[0] === 'p' && src && whole) { g.imageSmoothingQuality = 'high'; g.drawImage(src, (w - src.width * k) / 2, (h - src.height * k) / 2, src.width * k, src.height * k); return c; }
  g.beginPath(); g.roundRect(0, 0, c.width, c.height, r); g.clip(); if (src) { g.imageSmoothingQuality = 'high'; g.drawImage(src, (w - src.width * k) / 2, (h - src.height * k) / 2, src.width * k, src.height * k); } else { g.fillStyle = p.use === 'shape' ? p.colour : '#6b7686'; g.fillRect(0, 0, w, h); if (p.use[0] === 'p') { g.fillStyle = '#fff'; g.font = `600 ${Math.min(w, h) * 0.16}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Picture ' + (+p.use.slice(1) + 1), w / 2, h / 2, w * 0.9); } } return c;
}
// What is drawn, from the back to the front. Words on a shape move with it as a part of their own
const bright = h => { const [r, g, b] = rgb(h); return r * 0.3 + g * 0.59 + b * 0.11 > 150; };
const used = () => made.parts.filter(p => p.use !== 'out').flatMap(p => { if (p.use !== 'shape' || !p.label.trim()) return [p]; const a = p.on = p.on || { on: null }; return [p, Object.assign(a, p, { on: null, use: 'text', words: p.label, colour: bright(p.colour) ? '#111111' : '#ffffff', w: p.w * 0.8, h: p.h * 0.34, keys: p.keys.map(k => [k[0], k[1], k[2], k[3] * 0.8, k[4] * 0.34, k[5], k[6]]) })]; });
const kept = new WeakMap(); // sprites of the preview
function draw(g, W, H, t) {
  const F = place(W, H), b = ground(); if (b) { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, b[0]); q.addColorStop(1, b[1]); g.fillStyle = q; g.fillRect(0, 0, W, H); } else { g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, W, H); }
  used().forEach(p => { const a = Parts.at(p, t); if (!a) return; const w = p.w * F.w, h = p.h * F.h, ph = photos[+p.use.slice(1)], key = [p.use, p.words, p.colour, p.round, $('fit').value, $('font').value, W, H, ph && ph.file, ph && !!ph.cut].join('|'); let s = kept.get(p); if (!s || s.key !== key) kept.set(p, s = { key, c: sprite(p, w, h) }); g.save(); g.globalAlpha = a[5]; g.translate(F.x + a[0] * F.w, F.y + a[1] * F.h); g.rotate(a[4] * Math.PI / 180); g.drawImage(s.c, -a[2] * F.w / 2, -a[3] * F.h / 2, a[2] * F.w, a[3] * F.h); g.restore(); });
}
function frame(now) { requestAnimationFrame(frame); if (!made) return; const c = $('preview'), long = made.seconds / +$('speed').value; draw(c.getContext('2d'), c.width, c.height, (now - from) / 1000 % (long + 0.6) * +$('speed').value); }

// ---------- the timeline ----------
const SOUND = { pop: 'pop', tick: 'tick', click: 'click', whoosh: 'whoosh', swipe: 'transition', hit: 'impact' }, LOUD = { pop: -8, tick: -12, click: -10, whoosh: -10, swipe: -12, hit: -8 };
function soundList(speed) { // a short sound for each arrival and fast move; its loudest moment falls on the move
  const L = made.parts.filter(p => p.use !== 'out'), n = {}; return Parts.hits(L.map(p => Object.assign({}, p, { kind: p.use === 'text' ? 'text' : p.kind })), made.seconds).map(h => { const all = SOUNDS.filter(s => s.cat === SOUND[h.kind] && s.length < 1.6), k = n[h.kind] = (n[h.kind] || 0) + 1, s = all[(k - 1) % Math.min(3, all.length)]; return s && [path.join(HERE, 'sounds', s.file), Math.max(0, h.at / speed - s.peak), s.length, LOUD[h.kind]]; }).filter(Boolean);
}
async function build(W, H, dir, AE) {
  const F = place(W, H), v = +$('speed').value, out = []; let n = 0;
  for (const p of used()) {
    const w = p.w * F.w, h = p.h * F.h, c = sprite(p, w, h), name = `${p.use === 'text' ? p.words : NAME[p.use[0] === 'p' ? 'p' : 'shape']}`.slice(0, 30), T = x => +(x / v).toFixed(4);
    const o = { name: `${name} ${++n}`, kind: AE && p.use === 'text' ? 'text' : AE && p.use === 'shape' ? 'shape' : 'file', from: T(p.from), to: T(p.to), keys: p.keys.map(k => [T(k[0]), F.x + k[1] * F.w, F.y + k[2] * F.h, k[3] / p.w * 100, k[4] / p.h * 100, k[5], k[6] * 100].map(x => +x.toFixed(3))) };
    if (o.kind === 'text') { const s = wordSize(p, w, h), f = $('font').value; o.text = { text: s.t, font: FONT[Render.isDev(s.t) ? FONT[f].dev : f].file, size: +s.size.toFixed(1), track: 0, mid: +((s.asc - s.desc) / 2).toFixed(1), asc: s.asc, desc: s.desc, w: s.w, fill: [p.colour, p.colour], light: 'flat', edge: '', keys: o.keys.map(k => [...k, 0]) }; } else if (o.kind === 'shape') Object.assign(o, { w, h, round: p.round / 200 * Math.min(w, h), colour: p.colour }); else { o.file = path.join(dir, `Part ${n}.png`); fs.writeFileSync(o.file, Buffer.from(c.toDataURL('image/png').split(',')[1], 'base64')); }
    out.push(o);
  }
  if (!out.length) throw new Error('Every part is set to Leave out.'); const b = ground(); let back = null;
  if (b) { back = { top: b[0], bottom: b[1] }; if (!AE) { const c = canvas(W, H), g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, b[0]); q.addColorStop(1, b[1]); g.fillStyle = q; g.fillRect(0, 0, W, H); back.file = path.join(dir, 'Background.png'); fs.writeFileSync(back.file, Buffer.from(c.toDataURL('image/png').split(',')[1], 'base64')); } }
  return { W, H, length: made.seconds / v, back, parts: out, sounds: $('sounds').checked ? soundList(v) : [] };
}
$('add').onclick = () => busy(async () => {
  const L = made.parts, blank = L.findIndex(p => p.use === 'text' && !p.words.trim()), empty = L.findIndex(p => p.use[0] === 'p' && !photos[+p.use.slice(1)]);
  if (blank >= 0) throw new Error(`Type the words of part ${blank + 1}, or set it to Leave out.`); if (empty >= 0) throw new Error(`Choose a picture for part ${empty + 1}, or set it to Leave out.`);
  const info = await readTimeline(), AE = info.app === 'AEFT', at = Math.round(+(await host('cpAt()')).split('\t')[0] * info.fps) / info.fps, dir = path.join(outFolder(info, 'Picture graphics'), stampName('Graphic')); fs.mkdirSync(dir, { recursive: true });
  say('Making the layers', null); const d = await build(info.W, info.H, dir, AE); Object.assign(d, { name: path.basename(dir), at, fps: info.fps });
  await host(`cpRemake(${sendJson('remake', d)})`);
  say(`Your graphic is at the playhead in ${d.parts.length + (d.back ? 1 : 0)} layers${d.sounds.length ? ` with ${d.sounds.length} sound${d.sounds.length > 1 ? 's' : ''}` : ''}. ` + (AE ? 'Double-click its composition to change the words, pictures and keyframes.' : 'Each part is a clip. Its movement is in Effect Controls, under Motion.'));
});
Render.loadFonts().then(() => requestAnimationFrame(frame));
