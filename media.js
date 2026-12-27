// Shared by the panels that read footage.
// ---------- reading footage ----------
function pipe(args, onData, format = 'rawvideo') {
  return new Promise((ok, no) => {
    const p = job = spawn(tools.ffmpeg, ['-v', 'error', ...args, '-f', format, '-'], { windowsHide: true });
    let err = '';
    p.stdout.on('data', onData);
    p.stderr.on('data', d => { err = (err + d).slice(-2000); });
    p.on('error', e => no(new Error(e.code === 'ENOENT' ? 'ffmpeg was not found. Run Install.bat again.' : e.message)));
    p.on('close', code => { job = null; stopped ? no(new Error('Cancelled.')) : code ? no(new Error(blame(err) || 'ffmpeg stopped')) : ok(); });
  });
}
async function* pictures(args, size, kind = 'rawvideo') { // raw frames from ffmpeg, one at a time; it waits for us
  const p = spawn(tools.ffmpeg, ['-v', 'error', ...args, '-f', kind, '-'], { windowsHide: true, cwd: TMP }); let err = '', at = 0; const buf = Buffer.alloc(size);
  p.stderr.on('data', d => { err = (err + d).slice(-1000); }); p.on('error', e => { err = e.message; });
  try { for await (const d of p.stdout) for (let k = 0; k < d.length;) { const n = Math.min(size - at, d.length - k); d.copy(buf, at, k, k + n); at += n; k += n; if (at === size) { at = 0; yield buf; } } if (err) throw new Error(blame(err)); } finally { p.kill(); }
}
// What a file is: size as shown, length, sound, and the filter that brings its colours to normal video colours.
async function facts(file) {
  const lines = []; let raw = '';
  await run(tools.ffmpeg.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1'), ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,pix_fmt,color_space,color_transfer,avg_frame_rate:stream_side_data=rotation:format=duration', '-of', 'compact=p=0', file], l => { raw += l + '\n'; lines.push(Object.fromEntries(l.split('|').map(x => x.split('=')))); });
  const v = lines.find(l => l.codec_type === 'video');
  if (!v) throw new Error('There is no picture in ' + path.basename(file));
  const hdr = /arib-std-b67|smpte2084/.test(v.color_transfer) ? 'zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv422p10le,' : '';
  const matrix = hdr || !v.color_space || v.color_space === 'unknown' ? (hdr || v.height >= 720 ? 'bt709' : 'bt601') : 'auto';
  const turned = /[:|]?rotation=-?(90|270)\b/.test(raw), w = +v.width, h = +v.height;
  const [n, d] = String(v.avg_frame_rate).split('/');
  return { hdr, matrix, fps: n / d || 30, w: turned ? h : w, h: turned ? w : h, clear: /^(yuva|rgba|argb|bgra|abgr|gbrap|ya\d|pal8)/.test(v.pix_fmt), sound: lines.some(l => l.codec_type === 'audio'), len: +(lines.find(l => l.duration) || {}).duration || 0 };
}
// Everything before the grade. The check and the final clip share it, so frame numbers and colours agree.
async function source(c, info) {
  const { hdr, matrix } = await facts(c.file), n = Math.max(1, Math.round((c.end - c.start) * info.fps));
  return {
    n, input: ['-ss', Math.max(0, c.from - 0.25 / info.fps).toFixed(4), '-i', c.file],
    // the last frame is repeated if the file ends a moment early, so no ungraded frame shows at the end
    filter: `${hdr}fps=${info.rate}:start_time=0,tpad=stop_mode=clone:stop_duration=1,`, matrix,
  };
}


// ---------- the person in the picture ----------
// parts: [{ args, n }], one after another: args(w, h) are ffmpeg arguments that end in a filter graph with the output [p], n is how many frames to take.
// place(f): which of those frames lie in frame f, bottom first, as { at, m }, where m puts a 1 by 1 square into the W by H frame. Without it, frame f is the whole picture.
// who: 'person', or 'subject' for pets and products. grid: longest side of the cutout; a larger one has finer hair and takes longer.
async function findPerson(parts, W, H, frames, place = f => [{ at: f, m: [W, 0, 0, H, 0, 0] }], { who = 'person', grid = 768 } = {}) {
  const k = Math.min(1.2, grid / Math.max(W, H)), w = Math.round(W * k / 2) * 2, h = Math.round(H * k / 2) * 2, size = w * h, total = parts.reduce((a, p) => a + p.n, 0), looking = 'Finding the ' + who;
  for (const f of fs.readdirSync(TMP)) if (/^person-.*\.gray$/.test(f)) try { const old = path.join(TMP, f); if (Date.now() - fs.statSync(old).mtimeMs > 864e5) fs.unlinkSync(old); } catch (e) { /* in use */ } // large files left by a crash
  const file = path.join(TMP, `person-${process.pid}-${Date.now()}.gray`); // a new name each time, so two panels can work at once
  say(looking, null);
  let bad = '', seen = 0;
  await new Promise((ok, no) => {
    const p = job = spawn(tools.uv, ['run', '--no-project', '--python', '3.11', '--with', 'onnxruntime-directml==1.24.4', '--with', 'numpy', 'python', path.join(HERE, 'person.py'), w, h, who], { windowsHide: true });
    const out = fs.createWriteStream(file); let err = '', got = 0, v = null, over = false;
    p.on('error', e => { over = true; no(new Error(e.code === 'ENOENT' ? 'uv was not found. Run Install.bat again.' : e.message)); });
    p.stdin.on('error', () => {}); out.on('error', e => { over = true; p.kill(); no(new Error(e.code === 'ENOSPC' ? 'the disk is full' : e.message)); });
    p.stdout.on('data', d => { got += d.length; say(looking, got / (size * total)); }); p.stdout.pipe(out);
    p.stderr.on('data', d => { const m = /STATUS (.*)/.exec(d); if (m) say(m[1], null); else err = (err + d).slice(-1000); });
    out.on('close', () => { over = true; if (v) v.kill(); job = null; stopped ? no(new Error('Cancelled.')) : got >= size * total ? ok() : no(new Error(err.trim().split('\n').pop() || 'the person finder stopped')); });
    (async () => {
      for (const part of parts) {
        let left = part.n * size * 3;
        await new Promise(next => {
          v = spawn(tools.ffmpeg, ['-v', 'error', ...part.args(w, h), '-map', '[p]', '-frames:v', part.n, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { windowsHide: true });
          v.stdout.on('data', d => { left -= d.length; seen += d.length; }); v.stdout.pipe(p.stdin, { end: false });
          v.stderr.on('data', d => { bad = (bad + d).slice(-1000); }); v.on('error', next); v.on('close', next);
        });
        for (; left > 0 && !over; ) { const b = Buffer.alloc(Math.min(left, size * 3)); left -= b.length; if (!p.stdin.write(b)) await new Promise(ok => { p.stdin.once('drain', ok); p.once('close', ok); }); } // a file that ends early or is damaged: nobody there, and the rest stays in step
        if (over) return;
      }
      p.stdin.end();
    })();
  });
  if (!seen) throw new Error(bad.trim().split('\n').pop() || 'there is no picture to look at');
  // One frame at a time from the disk, because minutes of video would not fit in memory
  const one = document.createElement('canvas'), all = document.createElement('canvas'), og = (one.width = w, one.height = h, one.getContext('2d')), ag = (all.width = w, all.height = h, all.getContext('2d', { willReadFrequently: true })), px = og.createImageData(w, h), grey = Buffer.alloc(size), fd = fs.openSync(file, 'r');
  // A see-through picture of frame f that is solid only where the person is
  function cut(f) {
    ag.setTransform(1, 0, 0, 1, 0, 0); ag.clearRect(0, 0, w, h);
    for (const { at, m } of place(Math.min(f, frames - 1))) {
      fs.readSync(fd, grey, 0, size, at * size); for (let i = 0; i < size; i++) px.data[i * 4 + 3] = grey[i]; og.putImageData(px, 0, 0);
      ag.setTransform(m[0] * w / W, m[1] * h / H, m[2] * w / W, m[3] * h / H, m[4] * w / W, m[5] * h / H);
      ag.globalCompositeOperation = 'destination-out'; ag.fillRect(0, 0, 1, 1); ag.globalCompositeOperation = 'source-over'; ag.drawImage(one, 0, 0, 1, 1); // this clip hides the ones below it
    }
    return all;
  }
  // Where the top of the person usually is, 0 to 1, so words can sit just behind the head
  const tops = [];
  for (let f = 0; f < frames; f += Math.max(5, Math.floor(frames / 200))) { cut(f); const d = ag.getImageData(0, 0, w, h).data; for (let y = 0; y < h; y++) { let sum = 0; for (let x = 0; x < w; x += 2) sum += d[(y * w + x) * 4 + 3]; if (sum / 255 > w * 0.05) { tops.push(y / h); break; } } }
  tops.sort((a, b) => a - b);
  return { cut, close: () => { fs.closeSync(fd); fs.unlink(file, () => {}); }, top: tops.length ? tops[Math.floor(tops.length / 2)] : null };
}
// The clips under frames f0 to f1 of the timeline, wherever they move, zoom or turn. colours: take the panel's graded copies too
// spare: [a, b]: the clips at f0, but their pictures from a to b frames after it, which a cut may have left out. Nothing when a file does not reach that far
async function clipsUnder(info, f0, f1, colours, spare) {
  const n = spare ? spare[1] - spare[0] : Math.round(f1 - f0), clips = [], pace = info.mix ? `fps=${info.fps * info.mix}:start_time=0,tmix=frames=${info.mix},fps=${info.rate}:start_time=0` : `fps=${info.rate}:start_time=0`; // mix: every picture is that many moments in one
  for (const r of (await host(`cpUnder(${f0 / info.fps}, ${Math.round(f1 - f0)}, ${1 / info.fps}, ${colours ? 1 : 0})`)).split('\n').filter(Boolean).map(l => l.split('\t'))) {
    const c = { file: decodeURIComponent(r[0]), first: +r[1], from: +r[2], speed: +r[3], still: r[4] === '1', n: +r[5], v: r[6].split(' ').map(Number), start: +r[7], end: +r[8] };
    try { Object.assign(c, await facts(c.file)); } catch (e) { continue; } // a title or something else ffmpeg cannot open
    if (spare) { c.first = 0; c.n = n; if (!c.still) { c.from += spare[0] / info.fps * c.speed; if (c.from < 0 || c.from + n / info.fps * c.speed > c.len) return null; } }
    if (!c.clear) clips.push(c); // logos and other see-through files cover nobody
  }
  const spot = (c, f) => { const i = c.v.length > 8 ? (f - c.first) * 8 : 0, [a, b, d, e, X, Y, ax, ay] = c.v.slice(i, i + 8), m = [a * c.w, b * c.w, d * c.h, e * c.h]; return [...m, X - ax * m[0] - ay * m[2], Y - ax * m[1] - ay * m[3]]; };
  const has = (c, f) => f >= c.first && f < c.first + c.n;
  const fills = m => { const q = m[0] * m[3] - m[1] * m[2]; return q && [[0, 0], [info.W, 0], [0, info.H], [info.W, info.H]].every(([x, y]) => { const dx = x - m[4], dy = y - m[5], u = (m[3] * dx - m[2] * dy) / q, v = (m[0] * dy - m[1] * dx) / q; return u > -0.004 && u < 1.004 && v > -0.004 && v < 1.004; }); };
  let base = 0; const parts = [], seen = [], hidden = new Uint8Array(n);
  for (const c of clips.slice().reverse()) { // from the top: what a full picture covers is not looked at
    let lo = -1, hi = -1; for (let f = c.first; f < c.first + c.n; f++) if (!hidden[f]) { if (lo < 0) lo = f; hi = f; }
    if (lo < 0) continue;
    for (let f = lo; f <= hi; f++) if (fills(spot(c, f))) hidden[f] = 1;
    const len = hi - lo + 1, take = c.still ? Math.min(len, 6) : len, start = c.from + (lo - c.first) / info.fps * c.speed; base += take; // a photo is the same in every frame
    const part = { c, lo, hi, base: base - take, n: take, args: (w, h) => [...(c.still ? ['-loop', '1', '-framerate', info.rate] : ['-ss', Math.max(0, start - 0.25 / info.fps).toFixed(4), '-t', (len / info.fps * c.speed + 1).toFixed(3)]), '-i', c.file, '-filter_complex', `[0:v:0]${c.hdr}setpts=PTS/${c.speed},${pace},scale=${w}:${h}:in_color_matrix=${c.matrix},setsar=1,tpad=stop_mode=clone:stop=-1[p]`] };
    parts.push(part); seen.unshift(part);
  }
  if (!parts.length) throw new Error('there is no video under it that can be read');
  return { n, parts, spot, at: f => seen.filter(s => f >= s.lo && f <= s.hi), row: (s, f) => s.base + (s.c.still ? s.n - 1 : f - s.lo) }; // at(f): bottom first
}
// The person in those frames
async function personUnder(info, f0, f1, how) {
  const u = await clipsUnder(info, f0, f1);
  return findPerson(u.parts, info.W, info.H, u.n, f => u.at(f).map(s => ({ at: u.row(s, f), m: u.spot(s.c, f) })), how);
}
// The picture in those frames, read forward only. at(f) gives a canvas, or the bytes as { data, W, H } when one clip fills the frame.
async function pictureUnder(info, f0, f1, spare) {
  const { W, H } = info, u = await clipsUnder(info, f0, f1, true, spare); if (!u) return null; const cv = document.createElement('canvas'), g = (cv.width = W, cv.height = H, cv.getContext('2d'));
  for (const s of u.parts) { // no larger than it is shown
    let k = 0; for (let f = s.lo; f <= s.hi; f++) { const m = u.spot(s.c, f); k = Math.max(k, Math.hypot(m[0], m[1]) / s.c.w, Math.hypot(m[2], m[3]) / s.c.h); }
    k = Math.min(1, k); s.w = Math.max(2, Math.round(s.c.w * k / 2) * 2); s.h = Math.max(2, Math.round(s.c.h * k / 2) * 2); s.have = s.lo - 1;
    s.feed = pictures([...s.args(s.w, s.h), '-map', '[p]', '-frames:v', s.n, '-pix_fmt', 'rgba'], s.w * s.h * 4); s.tile = document.createElement('canvas'); s.tile.width = s.w; s.tile.height = s.h;
  }
  return {
    clips: u.parts.map(s => s.c), close: () => u.parts.forEach(s => s.feed.return()),
    async at(f) {
      const on = u.at(f); for (const s of on) while (s.have < f) { const r = await s.feed.next(); s.have++; if (!r.done) s.raw = r.value; else if (!s.raw) throw new Error('No picture could be read from ' + path.basename(s.c.file)); }
      const m = on.length === 1 && u.spot(on[0].c, f); if (m && [W, 0, 0, H, 0, 0].every((x, i) => Math.abs(m[i] - x) < 0.6)) return { data: new Uint8Array(on[0].raw.buffer, on[0].raw.byteOffset, on[0].raw.length), W: on[0].w, H: on[0].h };
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high';
      for (const s of on) { s.tile.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(s.raw.buffer, s.raw.byteOffset, s.raw.length), s.w, s.h), 0, 0); g.setTransform(...u.spot(s.c, f)); g.drawImage(s.tile, 0, 0, 1, 1); }
      return cv;
    },
  };
}
// The picture now, a moment ago and at the start. go(f) moves on to frame f
async function film(info, f0, n, e = {}, spare) {
  const { W, H, fps } = info, slow = Math.round((e.ago || 0) * fps / 30), back = Math.min(f0, slow), below = await pictureUnder(info, f0 - back, f0 + n, spare), ring = [], sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); };
  if (!below) return null; const now = sheet(W, H), raw = sheet(1, 1), first = sheet(W, H), k = e.part || 1; let have = -1;
  return {
    async go(f) {
      while (have < f + back) {
        const p = await below.at(++have); if (p.data) { if (raw.canvas.width !== p.W || raw.canvas.height !== p.H) { raw.canvas.width = p.W; raw.canvas.height = p.H; } raw.putImageData(new ImageData(new Uint8ClampedArray(p.data.buffer, p.data.byteOffset, p.data.length), p.W, p.H), 0, 0); } now.drawImage(p.data ? raw.canvas : p, 0, 0, W, H);
        if (slow) { const c = ring.length > slow ? ring.shift() : sheet(Math.round(W * k), Math.round(H * k)); c.drawImage(now.canvas, 0, 0, c.canvas.width, c.canvas.height); ring.push(c); }
        if (have === back) first.drawImage(now.canvas, 0, 0);
      }
    },
    pic: ago => { const i = Math.min(ring.length - 1, Math.round(ago * fps / 30)); return i > 0 ? ring[ring.length - 1 - i].canvas : now.canvas; }, first: () => first.canvas, close: below.close,
  };
}
// Never stops the work: when nobody can be found, personNote says why and the caller draws in front
let personNote = '';
async function tryPerson(find) {
  personNote = '';
  try { const p = await find(); if (p.top !== null) return p; p.close(); personNote = ' No person was found there, so it is in front.'; }
  catch (e) { if (stopped) throw e; personNote = ` It is in front, because the person could not be found: ${e.message}`; }
  return null;
}
// paint for writeClip that keeps the person in front of what draw(g, f) shows. lift: move it up until it looks out from behind the head
async function tuck(info, f0, n, draw, lift) {
  const { W, H } = info, person = await tryPerson(() => personUnder(info, f0, f0 + n)); if (!person) return draw;
  const back = document.createElement('canvas'); back.width = W; back.height = H; const bg = back.getContext('2d', { willReadFrequently: true }); let dy = 0;
  if (lift) {
    await draw(bg, Math.floor(n * 0.6)); const d = bg.getImageData(0, 0, W, H).data, row = y => { for (let x = 0; x < W; x += 4) if (d[(y * W + x) * 4 + 3] > 100) return true; return false; };
    let a = 0, b = H - 1; while (a < H && !row(a)) a++; while (b > a && !row(b)) b--;
    if (a < H) dy = Math.round(Math.min(0, Math.max(H * 0.04 - a, person.top * H + (b - a) * 0.25 - b)));
  }
  return async (g, f) => {
    await draw(bg, f); g.clearRect(0, 0, W, H); g.drawImage(back, 0, dy);
    g.save(); g.globalCompositeOperation = 'destination-out'; g.imageSmoothingQuality = 'high'; g.drawImage(person.cut(f), 0, 0, W, H); g.restore();
  };
}
// The person as a black and white clip, to cut other layers with
async function personMatte(info, file, n, person) {
  const c = document.createElement('canvas'), k = (c.width = info.W, c.height = info.H, c.getContext('2d'));
  await writeClip(info, file, 0, n, (g, f) => {
    k.globalCompositeOperation = 'copy'; k.fillStyle = '#fff'; k.fillRect(0, 0, info.W, info.H); k.globalCompositeOperation = 'destination-in'; k.imageSmoothingQuality = 'high'; k.drawImage(person.cut(f), 0, 0, info.W, info.H);
    g.fillStyle = '#000'; g.fillRect(0, 0, info.W, info.H); g.drawImage(c, 0, 0);
  }, 'Cutting out the person', true);
}
// The frame under the playhead
const playhead = async info => Math.min(Math.floor(+(await host('cpAt()')).split('\t')[0] * info.fps + 0.01), Math.ceil(info.length * info.fps) - 1);
// What pictureUnder gives, on a canvas no larger than side
function toCanvas(p, side = 1e9) {
  let from = p; if (p.data) { from = document.createElement('canvas'); from.width = p.W; from.height = p.H; from.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.data), p.W, p.H), 0, 0); }
  const k = Math.min(1, side / Math.max(from.width, from.height)), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.round(from.width * k); c.height = Math.round(from.height * k); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, c.width, c.height); return c;
}
// A photo or video chosen by the user, one frame at a time. Short videos start again. side: longest side needed
async function mediaFrames(file, rate, side) {
  const v = await facts(file), photo = /\.(png|jpe?g|webp|bmp|tiff?)$/i.test(file), k = Math.min(1, side / Math.max(v.w, v.h)), w = Math.max(2, Math.round(v.w * k / 2) * 2), h = Math.max(2, Math.round(v.h * k / 2) * 2), c = document.createElement('canvas'), g = (c.width = w, c.height = h, c.getContext('2d'));
  const feed = pictures([...(photo ? [] : ['-stream_loop', '-1']), '-i', file, '-an', '-vf', `${v.hdr}${photo ? '' : `fps=${rate},`}scale=${w}:${h}:in_color_matrix=${v.matrix}`, ...(photo ? ['-frames:v', '1'] : []), '-pix_fmt', 'rgba'], w * h * 4); let have = -1;
  return { close: () => feed.return(), async at(f) { while (have < (photo ? 0 : f)) { const r = await feed.next(); have++; if (r.done) break; g.putImageData(new ImageData(new Uint8ClampedArray(r.value.buffer, r.value.byteOffset, r.value.length), w, h), 0, 0); } return c; } };
}
// Lets the user choose a photo or video. Gives { path, pic } with its first frame, or nothing
async function openMedia(file) {
  const m = await mediaFrames(file, 30, 640); try { return { path: file, pic: toCanvas(await m.at(0)) }; } finally { m.close(); }
}
async function pickMedia() {
  const [file] = await ask('Choose a picture or video', 'Pictures and videos:*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.mp4;*.mov;*.m4v;*.mkv;*.webm,All files:*.*', false); return file ? openMedia(file) : null;
}
// The picture a saved look was made with. gone: its name, when it is no longer there
async function mediaAgain(file) { try { return file ? await openMedia(file) : { path: '', pic: null }; } catch (e) { return { path: '', pic: null, gone: path.basename(file) }; } }
const goneNote = m => m.gone ? ` "${m.gone}" is no longer on this computer, so choose the picture again.` : '';
// Where the person stands, as { x, chin, half width } in parts of the frame, smoothed over about a second so a ring around them glides
function seats(person, frames, fps) {
  const step = Math.max(5, Math.floor(frames / 200)), list = [], mid = a => a.slice().sort((p, q) => p - q)[a.length >> 1];
  for (let f = 0; f < frames; f += step) {
    const c = person.cut(f), w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, rows = []; let mass = 0, sum = 0;
    for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 128) { n++; sum += x; } mass += n; rows.push(n / w); }
    if (mass < w * h * 0.01) continue;
    const most = rows.slice().sort((a, b) => a - b)[Math.floor(h * 0.95)]; list.push({ f, cut: rows[h - 2] > most * 0.6, x: sum / mass / w, chin: Math.min(0.8, rows.findIndex(v => v >= most * 0.72) / h), half: most / 2 }); // the shoulders start where the body gets wide
  }
  if (!list.length) return () => ({ x: 0.5, chin: 0.6, half: 0.3, cut: true });
  const half = mid(list.map(s => s.half)), cut = list.filter(s => s.cut).length > list.length / 2; // cut: the body goes on below the frame
  return f => { let k = 0, x = 0, chin = 0; for (const s of list) { const g = Math.exp(-(((s.f - f) / fps) ** 2) * 2) + 1e-9; k += g; x += s.x * g; chin += s.chin * g; } return { x: x / k, chin: chin / k, half, cut }; };
}
const behindHeight = p => p.top === null ? 0.4 : Math.max(0.14, Math.min(0.6, p.top + 0.035));
// Draws captions with the person in front. mode: 'all' words behind, or only the 'key' word.
function drawBehind(r, mode, person, W, H) {
  const back = document.createElement('canvas'), bg = (back.width = W, back.height = H, back.getContext('2d'));
  let empty = false;
  return (g, t, f) => {
    const ops = r.ops(t);
    if (!ops.length) { if (empty) return false; empty = true; g.clearRect(0, 0, W, H); return true; }
    empty = false;
    // Only the key word: the lines under it go behind as well, or they would cover the face. Styles that follow the voice have no fixed key word, so all of it does.
    const key = ops[0].L.units.find(u => u.role === 'key'), hidden = o => mode === 'all' || r.moving || !key || o.key || (o.n || o).y > key.y + 1;
    r.draw(bg, ops.filter(hidden)); bg.save(); bg.globalCompositeOperation = 'destination-out'; bg.imageSmoothingQuality = 'high'; bg.drawImage(person.cut(f), 0, 0, W, H); bg.restore();
    r.draw(g, ops.filter(o => !hidden(o))); g.save(); g.globalCompositeOperation = 'destination-over'; g.drawImage(back, 0, 0); g.restore();
    return true;
  };
}
