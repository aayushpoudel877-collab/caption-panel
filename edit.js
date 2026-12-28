// Shared by Auto Edit and the Reel Editor: reading the clips, drawing the shots, mixing the sound, putting it all together.
const FPS = 30, PHOTO = /\.(png|jpe?g|webp|bmp|tiff?|heic)$/i;
let clips = [], song = null, made = null;
const clamp01 = v => Math.max(0, Math.min(1, v)), clamp255 = v => Math.max(0, Math.min(255, v));

// ---------- reading the clips ----------
const SMALL = [64, 36], SCAN = 10;
async function study(c, label) { // look through a clip once; kept until it is removed
  if (c.scan) return;
  const f = await facts(c.file), photo = PHOTO.test(c.file), size = SMALL[0] * SMALL[1] * 3, scan = Auto.Scan(...SMALL, SCAN), meter = Grade.Meter(SCAN);
  let rest = Buffer.alloc(0);
  await pipe(['-i', c.file, '-an', '-vf', `${f.hdr}fps=${photo ? 25 : SCAN},scale=${SMALL.join(':')}:flags=area:in_color_matrix=${f.matrix}`, ...(photo ? ['-frames:v', '1'] : []), '-pix_fmt', 'rgb24'], d => {
    rest = rest.length ? Buffer.concat([rest, d]) : d; let at = 0;
    for (; at + size <= rest.length; at += size) { const px = rest.subarray(at, at + size); scan.add(px); meter.add(px); }
    rest = rest.subarray(at); if (!photo) say(label, clamp01(scan.len / f.len));
  });
  if (!scan.len) throw new Error('No picture could be read from ' + path.basename(c.file));
  Object.assign(c, f, { len: photo ? Infinity : scan.len, photo, fixes: meter.shots.map(s => ({ to: s.to / SCAN, fix: Grade.correction(s) })), scan });
}
async function readWords(place = async wav => withScript(Captions.tidy((await hear(wav)).words), wav)) {
  const talkers = clips.filter(c => c.sound && !c.photo); if (!talkers.length) throw new Error('Talking templates need a clip with a voice. Pick a montage template for clips without sound.');
  const wav = path.join(TMP, 'auto-voice.wav'), id = clips.map(c => c.file).join('|') + $('language').value + $('model').value + $('script').value;
  const give = () => { talkers.forEach((c, i) => { c.voice = readWords.voice[i]; }); return readWords.words; };
  if (readWords.id === id) return give();
  say('Taking out the voice', null);
  await run(tools.ffmpeg, ['-v', 'error', '-y', ...talkers.flatMap(c => ['-i', c.file]), '-filter_complex', talkers.map((c, i) => `[${i}:a:0]aresample=16000,aformat=channel_layouts=mono,apad,atrim=0:${c.len}[a${i}]`).join(';') + ';' + talkers.map((c, i) => `[a${i}]`).join('') + `concat=n=${talkers.length}:v=0:a=1[o]`, '-map', '[o]', wav]);
  const words = await place(wav), { parts } = voiceIn(wav), out = [], voice = []; let base = 0;
  if (!words.length) throw new Error('No words were understood. Paste what is said in the script box, or pick the language yourself.');
  talkers.forEach(c => { words.filter(w => w.s >= base && w.s < base + c.len).forEach(w => out.push(Object.assign({}, w, { s: w.s - base, e: Math.min(w.e - base, c.len), clip: clips.indexOf(c) }))); voice.push(parts.map(([a, b]) => [Math.max(0, a - base), Math.min(c.len, b - base)]).filter(([a, b]) => b - a > 0.04)); base += c.len; });
  Object.assign(readWords, { id, words: out, voice }); return give();
}
// What became of the whole recording. seconds: how long the edit is without its last card
function whole(words, seconds) {
  const all = clips.filter(c => c.voice), long = all.reduce((n, c) => n + c.len, 0), off = clips.filter(c => !c.voice), name = c => all.length > 1 ? path.basename(c.file) : '';
  return (long - seconds > 0.5 ? ` Your video is ${long.toFixed(1)} seconds: ${(long - seconds).toFixed(1)} seconds without a voice were cut. To keep them, set Pauses to "Keep the whole video".` : '') + (off.length ? ` ${off.map(c => path.basename(c.file)).join(', ')} has no sound, so it was left out.` : '')
    + noWords(all.flatMap(c => Script.missing(words.filter(w => w.clip === clips.indexOf(c)), c.voice).map(p => [...p, name(c)])));
}

// ---------- drawing ----------
const move = name => Transitions.TRANSITIONS.find(t => t.name === name) || Effects.EFFECTS.find(e => e.name === name && e.cover);
const effect = name => Effects.EFFECTS.find(e => e.name === name);
let layer = null, dye = null; // dye: a logo's colours for the flashes and light leaks
function cover(g, W, H, t, extra) { // on its own canvas, because some covers cut holes in themselves
  layer = layer || document.createElement('canvas'); layer.width = W; layer.height = H;
  t.cover(Object.assign({ g: layer.getContext('2d'), W, H, s: 1, k: 1, a: t.a, b: t.b, dir: t.dir }, dye && Logo.dye(t, dye), extra)); g.drawImage(layer, 0, 0);
}
function over(g, W, H, name, s, t, len) { const e = effect(name); cover(g, W, H, e, Object.assign({ s }, Effects.at(t, len))); }
const add = (a, b) => ({ s: a.s * (b.s || 1), x: a.x + (b.x || 0), y: a.y + (b.y || 0), r: a.r + (b.r || 0), b: a.b + (b.b || 0) });
const spotOf = (m, W, H) => { const v = Transitions.moveAt({ move: () => m }, 0, W, H); v.y += m.lift || 0; return v; };
const flipped = (g, W, H, img, edge) => { g.translate(0, -H * (1 - 2 * edge)); g.scale(1, -1); g.drawImage(img, 0, 0, img.width, img.height * 0.4, -W / 2, -H / 2, W, H * 0.4); };
function place(g, W, H, img, m) {
  const v = spotOf(m, W, H);
  g.save(); if (v.b * W > 0.5) g.filter = `blur(${v.b * W}px)`;
  g.translate(W * (0.5 + v.x), H * (0.5 + v.y)); g.rotate(v.r * Math.PI / 180); g.scale(v.s, v.s);
  const edge = 0.005; // some videos have a thin black line at the edge
  if (0.5 + v.y - v.s / 2 > 0.0005) { // slid down: the strip above is the picture's own top, mirrored, and out of focus so that no letters stand on their heads
    g.save(); g.beginPath(); g.rect(-W, -H * 2, W * 2, H * (1.5 + edge) + 1); g.clip(); flipped(g, W, H, img, edge); g.restore(); // a pixel more, so that no dark line shows between the two
    layer = layer || document.createElement('canvas'); layer.width = W; layer.height = H; const l = layer.getContext('2d'), seam = H * (0.5 + v.y - v.s * (0.5 - edge)), fade = l.createLinearGradient(0, seam, 0, seam - W * 0.09);
    l.translate(W * (0.5 + v.x), H * (0.5 + v.y)); l.scale(v.s, v.s); l.filter = `blur(${W * 0.022}px)`; flipped(l, W, H, img, edge); l.filter = 'none'; l.setTransform(1, 0, 0, 1, 0, 0);
    fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, '#000'); l.globalCompositeOperation = 'destination-in'; l.fillStyle = fade; l.fillRect(0, 0, W, H);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(layer, 0, 0); g.restore(); g.beginPath(); g.rect(-W, H * (edge - 0.5), W * 2, H * 2); g.clip();
  }
  g.drawImage(img, -W / 2, -H / 2, W, H); g.restore();
}
function print(g, W, H, img, turn, k) { // a white-edged print; k 0 to 1 is how far it has landed
  const s = 0.74 * (1 + (1 - k) * 0.5), e = W * 0.028; g.save(); g.globalAlpha = clamp01(k * 2); g.translate(W * (0.5 + turn * 0.35), H * (0.49 - turn * 0.2)); g.rotate(turn); g.scale(s, s);
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = W * 0.06; g.shadowOffsetY = W * 0.02; g.fillStyle = '#fbfaf6'; g.fillRect(-W / 2 - e, -H / 2 - e, W + e * 2, H + e * 4.5); g.shadowColor = 'transparent'; g.drawImage(img, -W / 2, -H / 2, W, H); g.restore();
}
// Camera movement of one shot at frame f: framing, slow push, effects, and its half of the transitions
function moves(plan, s, i, f) {
  const t = plan.template, len = s.frames / plan.fps, sec = f / plan.fps, z = s.zoom * (1 + (s.push || 0) * 0.3 * f / s.frames); const room = Math.max(0, (z - 1) / 2 - 0.0035 * z), mid = (v, to) => Math.max(-room, Math.min(room, to - 0.5 - (v - 0.5) * z)); // as close to the wish as the picture allows
  let m = s.face ? { s: z, x: mid(s.face.x, 0.5), y: mid(s.face.top, s.low || Math.max(0.2, Math.min(0.3, s.face.top))), r: 0, b: 0 } : { s: z, x: (0.5 - s.x) * (z - 1), y: (0.45 - s.y) * (z - 1), r: 0, b: 0 };
  if (clips[s.clip].photo && !t.layout) m = add(m, { s: i % 2 ? 1.18 - 0.14 * f / s.frames : 1.04 + 0.14 * f / s.frames });
  (t.fx || []).forEach(([name, on, k]) => { const e = effect(name), l = Math.min(e.dur, len); if (e.move && (on === 'all' || on === 'late' && s.late || on === 'drop' && s.drop) && sec < (/Slow|Handheld/.test(name) ? len : l)) m = add(m, e.move(sec, /Slow|Handheld/.test(name) ? len : l, k)); });
  plan.joins.forEach(j => { const tr = move(j.name); if (!tr.move) return; const n = Math.min(tr.dur * plan.fps, j.room), p = (s.from + f + 0.5 - j.cut) / n + 0.5; if (p > 0 && p < 1) m = add(m, tr.move(p)); });
  if (plan.lift) m.lift = plan.lift((s.from + f) / plan.fps);
  return m;
}
function shotSource(s, n, W, H, still, from = s.at) {
  const c = clips[s.clip], fix = (c.fixes.find(x => s.at + s.span / 2 < x.to) || c.fixes[c.fixes.length - 1]).fix, look = Grade.LOOKS.find(l => l.name === s.look), cube = `auto-${n}${still ? 's' : ''}.cube`;
  fs.writeFileSync(path.join(TMP, cube), Grade.cube(Grade.grader(plan.template.bright ? Object.assign({}, fix, { gamma: fix.gamma * 0.86 ** plan.template.bright }) : fix, look, plan.template.strength)));
  const smooth = c.photo || still || s.span >= s.frames / FPS * 0.95 ? 1 : 2; // slow motion: blend in-between frames
  const at = (v, size, out) => `min(max(${v.toFixed(4)}*${size}-${out}/2\\,0)\\,${size}-${out})`; // keep the subject inside the new shape
  const vf = `${c.hdr}scale=${W}:${H}:force_original_aspect_ratio=increase:in_color_matrix=${c.matrix},format=gbrp,crop=${W}:${H}:${at(s.x, 'iw', 'ow')}:${at(s.y, 'ih', 'oh')},${c.photo ? '' : smooth > 1 ? `framerate=fps=${FPS * 2}:interp_start=0:interp_end=255:scene=100,` : `fps=${FPS},`}format=gbrp16le,lut3d=${cube}`;
  return { rate: FPS * smooth, args: [...(c.photo ? [] : ['-ss', from.toFixed(4)]), '-i', c.file, '-an', '-vf', vf, ...(c.photo || still ? ['-frames:v', '1'] : ['-t', (s.span + 0.2).toFixed(4)]), '-pix_fmt', 'rgba'] };
}

async function draw(info, plan, dir) {
  const { W, H } = info, t = plan.template, pic = document.createElement('canvas'), hold = document.createElement('canvas'), next = document.createElement('canvas'), files = [];
  [pic, hold, next].forEach(c => { c.width = W; c.height = H; }); const size = W * H * 4;
  const put = (cv, b) => cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(b.buffer, b.byteOffset, size), W, H), 0, 0);
  for (let i = 0; i < plan.shots.length; i++) {
    const s = plan.shots[i], src = shotSource(s, i, W, H), feed = pictures(src.args, size), file = path.join(dir, `Shot ${String(i + 1).padStart(2, '0')}.mov`); let have = -1, done = false, keep = null;
    if (t.layout === 'nest') { const n = plan.shots[(i + 1) % plan.shots.length]; for await (const b of pictures(shotSource(n, i, W, H, true).args, size)) put(next, b); }
    say(`Editing shot ${i + 1} of ${plan.shots.length}`, s.from / plan.total);
    try {
      await writeClip(info, file, 0, s.frames, async (g, f) => {
        const want = Math.round(s.map[f] * s.span * src.rate);
        while (have < want && !done) { const r = await feed.next(); if (r.done) { done = true; if (keep) put(pic, keep); } else { keep = r.value; have++; if (have === want) put(pic, r.value); } }
        if (have < 0) throw new Error('No picture could be read from ' + path.basename(clips[s.clip].file));
        const F = s.from + f, m = moves(plan, s, i, f), p = f / s.frames; g.save(); g.clearRect(0, 0, W, H);
        if (t.layout === 'print') { if (i) g.drawImage(hold, 0, 0); else { g.filter = `blur(${W * 0.04}px) brightness(0.55)`; g.drawImage(pic, -W * 0.1, -H * 0.1, W * 1.2, H * 1.2); g.filter = 'none'; } const k = clamp01(f / 5); print(g, W, H, pic, (i % 2 ? 1 : -1) * (0.035 + (i * 7 % 5) * 0.014), 1 - (1 - k) ** 2); }
        else if (t.layout === 'nest') { // the next picture waits in a frame below the face, and we fly into it
          const q = 0.24, cy = 0.76, hub = (cy / q - 0.5) / (1 / q - 1), top = H * (cy - 0.5), k = p < 0.35 ? 0 : (p - 0.35) / 0.65, z = Math.pow(1 / q, k * k * (3 - 2 * k)), e = W * 0.02; g.translate(W / 2, H * hub); g.scale(z, z); g.translate(0, H * (0.5 - hub)); g.drawImage(pic, -W / 2, -H / 2, W, H); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = W * 0.03; g.fillStyle = '#fff'; g.fillRect(-W * q / 2 - e, top - H * q / 2 - e, W * q + e * 2, H * q + e * 2); g.shadowColor = 'transparent'; g.drawImage(next, -W * q / 2, top - H * q / 2, W * q, H * q); }
        else place(g, W, H, pic, m);
        g.restore();
        if (t.layout === 'print' && f === s.frames - 1) hold.getContext('2d').drawImage(g.canvas, 0, 0);
        if (f % 6 === 0) { say(`Editing shot ${i + 1} of ${plan.shots.length}`, F / plan.total); $('preview').getContext('2d').drawImage(g.canvas, 0, 0, $('preview').width, $('preview').height); }
      }, '', true);
    } finally { feed.return(); }
    files.push(file);
  }
  return files;
}

// ---------- the layers over the shots ----------
// A layer is { name, clips: [[file, start, seconds, name]] }. Clips of one layer never overlap, so each layer fits on one track.
async function clipOf(info, dir, lane, name, a, z, paint, label) { const file = path.join(dir, `${lane.name} ${String(lane.clips.length + 1).padStart(2, '0')}.mov`); await writeClip(info, file, a, z, paint, label); lane.clips.push([file, a / FPS, (z - a) / FPS, name]); }
async function overlays(info, plan, dir) {
  const { W, H } = info, t = plan.template, look = { name: 'Look', clips: [] }, joins = { name: 'Transitions', clips: [] }, all = t.over || [], names = all.map(o => o[0]).join(', ') || 'Shade', list = [];
  if (all.length || plan.after) {
    const long = all.length && plan.total > 20 * FPS && !/Camcorder/.test(names) ? 6 * FPS : plan.total; // grain and dust come round again in a long edit; the camcorder has a clock
    const paint = (g, F) => { if (!all.length && F) return false; g.clearRect(0, 0, W, H); all.forEach(([name, k]) => over(g, W, H, name, k, long < plan.total ? 1 + F / FPS : F / FPS, long < plan.total ? 1e4 : plan.total / FPS)); if (plan.after) plan.after(g, F); };
    await clipOf(info, dir, look, names, 0, long, paint, 'Adding the look'); let at = long; for (; at + long <= plan.total; at += long) look.clips.push([look.clips[0][0], at / FPS, long / FPS, names]);
    if (at < plan.total) { await clipOf(info, dir, look, names, 0, plan.total - at, paint, 'Adding the look'); look.clips[look.clips.length - 1][1] = at / FPS; }
  }
  plan.shots.forEach(s => (t.fx || []).forEach(([name, on, k]) => { const e = effect(name); if (e.cover && (on === 'all' || s.drop && on === 'drop')) list.push({ name, a: s.from, z: s.from + Math.min(s.frames, Math.ceil(e.dur * FPS)), draw: (g, F) => over(g, W, H, name, k, (F - s.from) / FPS, e.dur) }); }));
  plan.joins.forEach(j => { const e = move(j.name); if (!e.cover) return; const n = Math.min(e.dur * FPS, j.room), a = Math.max(0, Math.floor(j.cut - n / 2 - 0.5) + 1), z = Math.min(plan.total, Math.ceil(j.cut + n / 2 - 0.5)); if (z > a) list.push({ name: j.name, a, z, draw: (g, F) => { const q = (F + 0.5 - j.cut) / n + 0.5; cover(g, W, H, e, Object.assign({}, Effects.at(q * e.dur, e.dur), { p: q })); } }); });
  const parts = []; list.map((x, i) => Object.assign(x, { i })).sort((p, q) => p.a - q.a).forEach(x => { const l = parts[parts.length - 1]; if (l && x.a < l.z) { l.z = Math.max(l.z, x.z); l.all.push(x); } else parts.push({ a: x.a, z: x.z, all: [x] }); });
  for (const [i, p] of parts.entries()) { p.all.sort((x, y) => x.i - y.i); say('Adding the transitions', i / parts.length); await clipOf(info, dir, joins, [...new Set(p.all.map(x => x.name))].join(' + '), p.a, p.z, (g, F) => { g.clearRect(0, 0, W, H); p.all.forEach(x => { if (F >= x.a && F < x.z) x.draw(g, F); }); }); }
  return [look, joins];
}

// ---------- sound ----------
const endAt = plan => ['-t', String(plan.total / FPS), '-ar', '48000', '-ac', '2'];
async function voiceTrack(plan, file) { // short fades hide the joins
  const list = plan.shots.filter(s => !s.hold), ids = [...new Set(list.map(s => s.clip))];
  await run(tools.ffmpeg, ['-v', 'error', '-y', ...ids.flatMap(c => ['-i', clips[c].file]), '-filter_complex', list.map((s, i) => `[${ids.indexOf(s.clip)}:a:0]atrim=${s.at}:${s.at + s.span},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:${s.span},afade=d=0.008,afade=t=out:st=${s.span - 0.008}:d=0.008[a${i}]`).join(';') + ';' + list.map((s, i) => `[a${i}]`).join('') + `concat=n=${list.length}:v=0:a=1,highpass=f=70,loudnorm=I=-16:TP=-2,apad[o]`, '-map', '[o]', ...endAt(plan), file]);
}
// hits: [{ id, at, db }]. at is when the loudest moment of the sound should be heard. Gives the file, or nothing when no sound fits
const fitting = hits => hits.map(h => Object.assign({ s: soundOf(h.id) }, h)).filter(h => h.s && h.s.peak <= Math.max(h.at, 0.4) && h.s.peak < 2.1);
async function hitTrack(plan, hits, file) {
  hits = fitting(hits); if (!hits.length) return [];
  const used = [...new Set(hits.map(h => h.s))], n = used.map(s => hits.filter(h => h.s === s).length), chain = used.map((s, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,asplit=${n[i]}${Array.from({ length: n[i] }, (_, k) => `[s${i}_${k}]`).join('')}`), ends = [], seen = {};
  hits.forEach((h, i) => { const u = used.indexOf(h.s), k = seen[u] = (seen[u] || 0) + 1; chain.push(`[s${u}_${k - 1}]volume=${h.db}dB,adelay=${Math.max(0, Math.round((h.at - h.s.peak) * 1000))}:all=1[h${i}]`); ends.push(`[h${i}]`); });
  await run(tools.ffmpeg, ['-v', 'error', '-y', ...used.flatMap(s => ['-i', path.join(HERE, 'sounds', s.file)]), '-filter_complex', `${chain.join(';')};${ends.join('')}amix=inputs=${hits.length}:normalize=0,alimiter=limit=0.8:level=disabled,apad[o]`, '-map', '[o]', ...endAt(plan), file]); return [file];
}
// The same sounds, each as a clip of its own, on as few layers as possible. gain: dB for all of them
async function hitLayers(plan, hits, dir, gain = 0) {
  const total = plan.total / FPS, files = {}, lanes = []; hits = fitting(hits); if (!hits.length) return [];
  hits.forEach(h => { h.key = `${path.basename(h.s.file, path.extname(h.s.file))} ${(h.db + gain).toFixed(1)}`; files[h.key] = files[h.key] || { s: h.s, db: h.db + gain, file: path.join(dir, `Sound ${h.key.replace(/[-.]/g, '_')}.wav`) }; });
  const all = Object.values(files); say('Adding the sounds', null); await run(tools.ffmpeg, ['-v', 'error', '-y', ...all.flatMap(f => ['-i', path.join(HERE, 'sounds', f.s.file)]), ...all.flatMap((f, i) => ['-map', `${i}:a:0`, '-af', `volume=${f.db.toFixed(2)}dB`, '-ar', '48000', '-ac', '2', f.file])]);
  hits.map(h => ({ h, a: Math.max(0, h.at - h.s.peak) })).sort((p, q) => p.a - q.a).forEach(({ h, a }) => { const f = files[h.key]; if (a >= total) return; let l = lanes.find(x => x.end <= a); if (!l) lanes.push(l = { name: lanes.length ? `Sounds ${lanes.length + 1}` : 'Sounds', clips: [] }); l.clips.push([f.file, a, f.s.length, h.s.name]); l.end = a + f.s.length + 0.05; });
  return lanes.map(({ name, clips }) => ({ name, clips }));
}
const single = (files, total) => files.map(f => ({ name: path.basename(f, '.wav'), clips: [[f, 0, total, path.basename(f, '.wav')]] }));
async function mix(plan, dir, start) {
  const len = plan.total / FPS, out = [], talk = plan.template.kind === 'Talking', wav = n => path.join(dir, n);
  if (talk) { await voiceTrack(plan, wav('Voice.wav')); out.push(wav('Voice.wav')); }
  if (song) { await run(tools.ffmpeg, ['-v', 'error', '-y', '-ss', String(Math.max(0, start)), '-i', song, '-vn', '-af', `loudnorm=I=${talk ? -32 : -15}:TP=-2,afade=t=out:st=${Math.max(0, len - 1)}:d=1,apad`, ...endAt(plan), wav('Music.wav')]); out.push(wav('Music.wav')); }
  const hits = plan.sounds.concat(plan.joins.map(j => ({ id: move(j.name).sound, at: j.cut / FPS }))).map(h => Object.assign({ db: talk ? -13 : -8 }, h));
  return { files: out.concat(await hitTrack(plan, hits, path.join(TMP, 'auto-sounds.wav'))), layers: single(out, len).concat(await hitLayers(plan, hits, dir)) };
}
function joinList(shots) { const list = path.join(TMP, 'auto-list.txt'); fs.writeFileSync(list, shots.map(f => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n')); return list; }
// tracks: lists of see-through clips [file, start, seconds]. Clips on one track follow each other
fs.readdirSync(TMP).filter(f => /^auto-\d+\.webm$/.test(f)).forEach(f => fs.unlink(path.join(TMP, f), () => {})); // previews of earlier edits
async function finish(info, plan, dir, shots, tracks, audio, limit = 'limit=0.89') {
  const list = joinList(shots), out = path.join(dir, 'Finished video.mp4'), n = tracks.length + 1, inputs = [], shift = [];
  for (const t of tracks) {
    if (t.length === 1) { inputs.push('-i', t[0][0]); shift.push(t[0][1]); continue; }
    const gaps = []; let at = 0; t.forEach(([, from, len]) => { gaps.push(Math.round((from - at) * FPS)); at = from + len; }); // the gaps are filled with an empty clip, so many clips are read as one
    const empty = path.join(TMP, 'empty.mov'), txt = path.join(TMP, `track-${inputs.length}.txt`), name = f => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`, long = Math.max(...gaps) + 1; let first = true;
    await writeClip(info, empty, 0, long, () => first ? void (first = false) : false);
    fs.writeFileSync(txt, t.map(([f, , len], i) => (gaps[i] > 0 ? `${name(empty)}\nduration ${gaps[i] / FPS}\noutpoint ${(gaps[i] - 0.5) / FPS}\n` : '') + `${name(f)}\nduration ${len}`).join('\n'));
    inputs.push('-f', 'concat', '-safe', '0', '-i', txt); shift.push(0);
  }
  const v = tracks.map((t, i) => `[${i + 1}:v]setpts=PTS+${shift[i]}/TB[t${i}];[v${i}][t${i}]overlay=eof_action=pass:format=yuv422p10[v${i + 1}]`), a = audio.map((_, i) => `[${n + i}:a]`).join('');
  await run(tools.ffmpeg, ['-v', 'error', '-y', '-progress', '-', '-f', 'concat', '-safe', '0', '-i', list, ...inputs, ...audio.flatMap(f => ['-i', f]),
    '-filter_complex', ['[0:v]null[v0]', ...v, `[v${tracks.length}]format=yuv420p[v]`, ...(a ? [`${a}amix=inputs=${audio.length}:normalize=0,alimiter=${limit}[a]`] : [])].join(';'), '-map', '[v]', ...(a ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '256k'] : []),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', '-t', String(plan.total / FPS), out], l => { if (l.startsWith('frame=')) say('Finishing the video', l.slice(6) / plan.total); });
  const small = path.join(TMP, `auto-${Date.now()}.webm`); // Adobe's panels cannot always play MP4
  await run(tools.ffmpeg, ['-v', 'error', '-y', '-i', out, '-vf', 'scale=-2:640', '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-b:v', '2M', '-c:a', 'libopus', small]);
  return { out, small };
}
// ---------- on the timeline ----------
// Every layer gets a track in Premiere Pro, or a composition of its own in After Effects
async function placed(here) {
  say('Putting it on the timeline', null); const { plan, info } = made, video = [{ name: 'Shots', clips: made.shots.map((f, i) => [f, plan.shots[i].from / FPS, plan.shots[i].frames / FPS, `Shot ${i + 1}`]) }].concat(made.layers.filter(l => l.clips.length).map(l => { if (info.app !== 'AEFT' || !$('live') || !$('live').checked) return l; const text = l.clips.flatMap(c => c.text || []), clips = l.clips.filter(c => !c.text); return text.length ? { name: l.name, clips, text } : l; })), audio = made.sounds;
  await host(`cpBuild(${sendJson('edit', { name: made.name, W: info.W, H: info.H, fps: FPS, length: plan.total / FPS, here: here ? 1 : 0, video, audio })})`);
  const AE = info.app === 'AEFT'; return `It is on ${here ? 'your open timeline, from the playhead' : `a new ${AE ? 'composition' : 'sequence'}, "${made.name}"`}, in ${video.length + audio.length} layers: ${video.concat(audio).map(l => l.name.toLowerCase()).join(', ')}.${here ? ' Mute your old voice track if you hear it twice.' : ''}`;
}
const wherever = () => $('where').value; $('where').value = localStorage.getItem('where ' + TOOL) || 'new'; $('where').onchange = () => localStorage.setItem('where ' + TOOL, wherever());
const ready = async () => { if (wherever() === 'here') await host('cpAt()'); }; // says so before the long work when no timeline is open
