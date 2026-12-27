// The Reference tab of the Reel Editor: studies a finished video and adds a style made from it. The measuring is in reference-core.js.
const References = (() => {
  const R = Reference, LONGEST = 90, FONT = Styles.FONTS, LATIN = Object.keys(FONT).filter(k => !/Nepali/.test(FONT[k].name)), at = () => LOOKS.findIndex(l => l.name === open); let open = '', file = '', len = 0, thumbs = [];
  let list = []; try { list = JSON.parse(localStorage.getItem('references')) || []; } catch (e) {} const save = () => localStorage.setItem('references', JSON.stringify(list));

  // ---------- making a style ----------
  const BASES = LOOKS.slice(), basic = n => BASES.find(l => l.name === n) || BASES[0];
  function nearest(r) { // the panel style whose cards and icons suit it best
    if (r.key === 'follow') return 'Orange tech'; const h = c => R.hsv(...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))), a = h(r.main);
    return BASES.filter(l => !l.mix).map(l => { const b = h(l.a), d = Math.abs(a[0] - b[0]); return [l.name, (a[1] < 0.2) !== (b[1] < 0.2) ? 2 : a[1] < 0.2 ? 0 : Math.min(d, 360 - d) / 60]; }).sort((x, y) => x[1] - y[1])[0][0];
  }
  function build(k) {
    const grade = 'Reference ' + k.name, old = Grade.LOOKS.find(l => l.name === grade), fn = R.gradeOf(k.mood); if (old) old.fn = fn; else Grade.LOOKS.push({ name: grade, fn });
    const base = basic(k.set.base); return R.look(k.set, Object.assign({}, base, Logo.wear(base, { main: k.set.main, second: k.set.second, colours: [k.set.main, k.set.second] }), { card: base.card }), grade);
  }
  function load() { list.forEach(k => LOOKS.push(build(k))); }
  function tile(k) { const own = () => LOOKS.findIndex(l => l.name === k.name), [b] = wall([k.name], (_, g, W, H, sec) => { const l = LOOKS[own()]; if (l) drawDemo(coloured(l), g, W, H, sec); }, () => choose(own()), [180, 320]); b.style.order = -1; return b; }
  function ready() { list.forEach(k => tiles.push(tile(k))); shelf(); }
  function change(k) { const i = LOOKS.findIndex(l => l.name === k.name); LOOKS[i] = build(k); delete kept.colours[k.name]; stills.clear(); save(); choose(i); redraw(); }
  function remove(k) { const i = LOOKS.findIndex(l => l.name === k.name), b = tiles[i]; LOOKS.splice(i, 1); tiles.splice(i, 1); wallTiles.splice(wallTiles.findIndex(t => t.b === b), 1); b.remove(); list = list.filter(x => x !== k); save(); if (open === k.name) { open = ''; $('ref-found').hidden = true; } choose(now === i ? 0 : now > i ? now - 1 : now); shelf(); }

  // ---------- what was found, and the corrections ----------
  const pick = (names, extra) => Object.assign({}, extra, Object.fromEntries(names.map(n => [n, n])));
  const FIELDS = () => ({
    hold: ['Longest shot, seconds', 0.8, 12, 0.1], zoom: ['Closer in some shots, %', 0, 45], push: ['Slow move in', 0, 70], join: ['Effect on cuts', pick(['Zoom in', 'Zoom out', 'Whip left', 'Whip right', 'Beat punch', 'Shake', 'Blur through', 'White flash', 'Camera flash', 'Dip to black', 'Warm light leak', 'Pink light leak', 'Blue light leak', 'Glitch', 'Film burn', 'Torn paper'], { '': 'None' })], often: ['On how many cuts, %', 0, 100],
    main: ['Key word colour'], second: ['Second key colour'], ink: ['Other words'], key: ['Words shown as', { big: 'One big word, the rest small', same: 'All the same size', follow: 'A strip that lights the spoken word' }], box: ['Behind the key word', { none: 'Nothing', label: 'A coloured label', pill: 'A dark strip' }], light: ['Letters have', { shadow: 'A shadow', glow: 'A glow', outline: 'A white edge' }],
    font: ['Key font', Object.fromEntries(Object.entries(FONT).map(([v, f]) => [v, f.name]))], side: ['Other font', Object.fromEntries(Object.entries(FONT).map(([v, f]) => [v, f.name]))], caps: ['All capitals'], size: ['Key size', 3, 30], small: ['Other size', 3, 20], place: ['Height of the words, % from the top', 12, 90], words: ['Words at a time', 1, 8],
    base: ['Cards and icons like', pick(BASES.filter(l => !l.mix).map(l => l.name))], cards: ['Full-screen card every, seconds (0: never)', 0, 30], behind: ['Big word behind you every, seconds (0: never)', 0, 30], top: ['Card above you every, seconds (0: never)', 0, 30], grade: ['Its colour look, %', 0, 100], cut: ['Sound on cuts', { '': 'Choose for me', boom: 'Low hit', whoosh: 'Whoosh', swipe: 'Swipe', click: 'Click', camera: 'Camera', glitch: 'Glitch' }], loud: ['Sound effects louder or softer', -8, 6],
  });
  function showFound(k) {
    open = k.name; $('ref-found').hidden = false; $('ref-told').textContent = ''; k.told.forEach(t => $('ref-told').append(el('li', { textContent: t }))); const box = $('ref-knobs'); box.textContent = '';
    Object.entries(FIELDS()).forEach(([id, [name, a, b, step]]) => {
      const v = k.set[id], range = typeof a === 'number', head = el('span', { textContent: name }); let n;
      if (range) n = el('input', { type: 'range', min: a, max: b, step: step || 1, value: v }); else if (a) { n = el('select', {}); Object.entries(a).forEach(([value, text]) => n.add(new Option(text, value))); n.value = v; } else n = el('input', typeof v === 'boolean' ? { type: 'checkbox', checked: v } : { type: 'color', value: v });
      const o = el('output', { textContent: range ? v : '' }); if (range) { head.append(' ', o); n.oninput = () => { o.textContent = n.value; }; }
      n.onchange = () => { k.set[id] = range ? +n.value : n.type === 'checkbox' ? n.checked : n.value; if (id === 'key') k.set.box = n.value === 'follow' ? 'pill' : k.set.box === 'pill' ? 'none' : k.set.box; if (id === 'box') k.set.key = n.value === 'pill' ? 'follow' : k.set.key === 'follow' ? 'big' : k.set.key; change(k); if (id === 'key' || id === 'box') showFound(k); }; box.append(el('label', {}, head, n));
    });
  }
  function shelf() {
    const box = $('ref-kept'); box.textContent = ''; if (!list.length) return; box.append(el('h2', { textContent: 'Your references' }));
    const ul = el('ul', { className: 'refs' }); list.forEach(k => ul.append(el('li', {}, el('span', { textContent: `${k.name} (${k.file})` }), el('button', { textContent: 'Use and correct', onclick: () => { choose(LOOKS.findIndex(l => l.name === k.name)); showFound(k); shelf(); } }), el('button', { textContent: 'Remove', ariaLabel: 'Remove ' + k.name, onclick: () => remove(k) })))); box.append(ul);
  }

  function add(k) { list.push(k); save(); LOOKS.push(build(k)); tiles.push(tile(k)); choose(LOOKS.length - 1); showFound(k); shelf(); }

  // ---------- the study ----------
  const SIDES = { '': [0, 0, 1, 1], left: [0, 0, 0.5, 1], right: [0.5, 0, 0.5, 1], top: [0, 0, 1, 0.5], bottom: [0, 0.5, 1, 0.5] };
  function strip() { const [x, y, w, h] = SIDES[$('ref-side').value], a = +$('ref-from').value, z = +$('ref-to').value; $('ref-strip').textContent = ''; thumbs.forEach(({ t, c }) => { const n = canvas(c.width, c.height), g = n.getContext('2d'); g.globalAlpha = 0.22; g.drawImage(c, 0, 0); if (t >= a - 0.01 && t <= z + 0.01) { g.globalAlpha = 1; const r = [x * c.width, y * c.height, w * c.width, h * c.height]; g.drawImage(c, ...r, ...r); } $('ref-strip').append(n); }); }
  ['ref-side', 'ref-from', 'ref-to'].forEach(id => { $(id).onchange = strip; });
  $('ref-pick').onclick = () => busy(async () => {
    const [f] = await ask('Choose a finished video whose editing you like', VIDEOS, false); if (!f) return; const v = await facts(f); file = f; len = v.len; thumbs = [];
    const h = 120, w = Math.max(2, Math.round(h * v.w / v.h / 2) * 2); let i = 0; for await (const b of pictures(['-i', f, '-an', '-vf', `${v.hdr}fps=${10 / v.len},scale=${w}:${h}:in_color_matrix=${v.matrix}`, '-pix_fmt', 'rgba'], w * h * 4)) { if (i > 11) break; const c = canvas(w, h); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(b), w, h), 0, 0); thumbs.push({ t: (i++ + 0.5) * v.len / 10, c }); }
    $('ref-have').textContent = path.basename(f); $('ref-from').value = 0; $('ref-to').value = Math.min(len, LONGEST).toFixed(1); $('ref-side').value = ''; $('ref-setup').hidden = false; $('ref-found').hidden = true; strip(); if (len > LONGEST) say(`This video is long, so the first ${LONGEST} seconds are chosen. Change From and to if another part shows the style better.`);
  });
  async function frames(c, w, rate, label) { // the whole video as small pictures
    const h = Math.round(w * c.h / c.w / 2) * 2, z = w * h * 3, all = []; for await (const b of pictures(['-i', c.file, '-an', '-vf', `fps=${rate},scale=${w}:${h}:flags=area:in_color_matrix=${c.matrix}`, '-pix_fmt', 'rgb24'], z)) { all.push(Buffer.from(b)); if (all.length % 60 === 0) say(label, all.length / (c.len * rate)); }
    if (!all.length) throw new Error('No picture could be read from this video.'); return { w, h, n: all.length, at: i => all[i] };
  }
  const level = async (c, filter) => { const out = []; for await (const b of pictures(['-i', c.file, '-vn', '-ac', '1', '-af', filter, '-ar', '32000'], 640 * 4, 'f32le')) { let s = 0; for (let i = 0; i < 640; i++) s += b.readFloatLE(i * 4) ** 2; out.push(10 * Math.log10(s / 640 + 1e-9)); } return out; };
  const SAMPLE = {}; // what every font measures like
  function sample(id, up) { const key = id + up; if (SAMPLE[key]) return SAMPLE[key]; const c = canvas(900, 130), g = c.getContext('2d', { willReadFrequently: true }), text = up ? 'THE FASTER YOU MAKE' : 'the faster you make', k = 900 * 0.94 / Render.measure(text, id, 60).w; g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; Render.measure(text, id, 60); g.font = `${Math.min(80, 60 * k)}px "CP-${id}"`; g.fillText(text, 20, 95); const d = g.getImageData(0, 0, 900, 130).data, m = new Uint8Array(900 * 130); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 128 ? 1 : 0; return SAMPLE[key] = R.shapes(m, 900, 130); }
  const PLAIN = ['poppins', 'semibold', 'slant', 'archivo', 'anton', 'sprint', 'baloo', 'league', 'bebas']; // most captions use one of these, so a special font has to fit clearly better
  function fontOf(list, up) { // the font whose letters are most like these
    if (!list.length) return null; const all = LATIN.map(id => { const s = sample(id, up); return { id, d: s ? R.mean(list.map(f => Math.min(1.5, R.unlike(f, s)))) * (PLAIN.includes(id) ? 1 : 1.35) : 99 }; }).sort((a, b) => a.d - b.d); return all[0];
  }
  async function letters(c, s) { // a close look at a few captions
    const W = 720, H = Math.round(W * c.h / c.w / 2) * 2, picks = [], inks = s.colours.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))); for (const l of s.words.looks) { if (picks.length > 11) break; if (!picks.some(p => Math.abs(p.i - l.i) < 3)) picks.push(l); }
    const got = { key: [], side: [] }, counts = []; for (const l of picks) for await (const b of pictures(['-ss', (l.i / 6).toFixed(2), '-i', c.file, '-an', '-frames:v', '1', '-vf', `scale=${W}:${H}:in_color_matrix=${c.matrix}`, '-pix_fmt', 'rgb24'], W * H * 3)) { const k = inks.map(q => R.closeUp(b, W, H, q, l)).filter(Boolean), f = R.closeUp(b, W, H, null, l); got.key.push(...k); if (f) got.side.push(f); counts.push([...k, f].reduce((n, q) => n + (q && !q.label ? q.n : 0), 0)); }
    const lit = got.key.length > 2 && got.key.filter(f => f.label).length > got.key.length * 0.5 && got.side.length >= got.key.length * 0.6; if (lit) got.key = []; // white words with a coloured label that jumps from word to word
    const key = got.key.length ? got.key : got.side, open = got.key.filter(f => !f.label), up = R.mid(open.concat(got.side).map(f => f.even)) > 0.62, a = fontOf(open.length ? open : got.side, up), b = got.key.length ? fontOf(got.side, up) : null, most = (l, f) => l.filter(f).length > l.length * 0.5; if (!a) return null;
    return { lit, main: a.id, side: b ? b.id : a.id, caps: up, tall: R.mid(key.map(f => f.tall)), small: b ? R.mid(got.side.map(f => f.tall)) : 0, glow: most(key, f => f.glow > 0.3), edge: most(key, f => f.white > 0.35), label: got.key.length > 1 && most(got.key, f => f.label), box: most(key.concat(got.side), f => f.box > 0.55), letters: R.part(counts, 0.7), even: !got.key.length && R.part(key.map(f => f.tall), 0.8) < 1.35 * R.part(key.map(f => f.tall), 0.2) };
  }
  async function study(name) {
    const v = await facts(file), a = Math.max(0, +$('ref-from').value || 0), z = Math.min(v.len, +$('ref-to').value || v.len), [x, y, w, h] = SIDES[$('ref-side').value], small = path.join(TMP, `reference-${Date.now()}.mp4`); if (z - a < 1.5) throw new Error('Choose at least 2 seconds of the reference.'); if (z - a > LONGEST + 0.1) throw new Error(`Choose at most ${LONGEST} seconds of the reference.`);
    say('Reading the reference', null); await run(tools.ffmpeg, ['-v', 'error', '-y', '-ss', String(a), '-t', String(z - a), '-i', file, '-vf', `${v.hdr}crop=trunc(iw*${w}/2)*2:trunc(ih*${h}/2)*2:trunc(iw*${x}/2)*2:trunc(ih*${y}/2)*2,scale=720:-2,fps=30,setsar=1`, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '14', '-pix_fmt', 'yuv420p', '-c:a', 'pcm_s16le', '-f', 'mov', small]);
    const c = Object.assign({ file: small }, await facts(small)); c.len = Math.max(0.5, c.len); const all = await frames(c, 72, 30, 'Watching every frame'), fine = await frames(c, 216, 6, 'Looking at the words'); await findBody(c); // the person tells us which shots are talking and where the face is
    const seen = c.seat && c.seat.list, seat = seen && seen.length ? t => { const s = seen.reduce((p, q) => Math.abs(q.t - t) < Math.abs(p.t - t) ? q : p); return Math.abs(s.t - t) < 0.45 && s.chin - s.top > 0.05 ? s : null; } : null; if (c.body) c.body.close();
    say('Measuring the style', null); await new Promise(r => setTimeout(r, 60)); const s = R.study({ small: all, fine, fps: 30, rate: 6, seat }); s.heard = null; if (c.sound) { const times = s.shots.slice(1).map(q => q.from); s.heard = R.heard(await level(c, 'lowpass=f=75:p=2,lowpass=f=75:p=2'), await level(c, 'highpass=f=8500:p=2,highpass=f=8500:p=2'), times); }
    const fonts = s.words.share > 0.12 ? await letters(c, s) : null, set = R.settings(s, name, fonts); set.base = nearest(set); fs.unlink(small, () => {}); const told = R.told(s); if (fonts) told.splice(4, 0, `Closest fonts here: ${FONT[set.font].name}${set.side !== set.font ? ` with ${FONT[set.side].name}` : ''}${set.caps ? ', in capitals' : ''}.`);
    return { name, file: path.basename(file), told, set, mood: s.mood };
  }
  $('ref-study').onclick = () => busy(async () => {
    await Render.loadFonts(); const own = path.basename(file).replace(/\.[^.]+$/, '').replace(/ - edited side only/, ''), nice = /\S{19}/.test(own) || own.length > 24 ? 'reference' : own; let name = 'Like ' + nice, n = 2; while (LOOKS.some(l => l.name === name)) name = `Like ${nice} ${n++}`;
    const k = await study(name); add(k); say(`The style "${name}" is ready and chosen. Read what was found, correct anything that is wrong, then make your edit.`);
  });
  return { load, ready, add, list: () => list };
})();
