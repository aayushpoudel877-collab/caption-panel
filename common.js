// Shared by all panels: talking to the app, running tools, writing see-through clips.
// In the one window (panel.html) every tool is a frame. Adobe gives its bridge, and in some versions Node, only to the window around them.
const framed = window.parent !== window; let away = false;
if (framed) {
  if (!window.__adobe_cep__) window.__adobe_cep__ = parent.__adobe_cep__;
  ['require', 'process', 'Buffer'].forEach(k => { if (!window[k]) window[k] = parent[k]; });
  const next = window.requestAnimationFrame.bind(window), waiting = []; // previews rest while another tab is open
  window.requestAnimationFrame = f => away ? waiting.push(f) : next(f);
  addEventListener('away', () => { away = true; document.querySelectorAll('video, audio').forEach(v => v.pause()); if (typeof player !== 'undefined' && player) player.pause(); });
  addEventListener('back', () => { away = false; waiting.splice(0).forEach(next); dispatchEvent(new Event('resize')); });
}
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const $ = id => document.getElementById(id);
const HERE = path.dirname(decodeURIComponent(location.pathname).replace(/^\/([A-Za-z]:)/, '$1'));
const TMP = path.join(os.tmpdir(), 'caption-panel', JSON.parse(window.__adobe_cep__.getHostEnvironment()).appName + ' ' + path.basename(location.pathname, '.html')); // two panels can work at the same time
fs.mkdirSync(TMP, { recursive: true });

// install.ps1 writes where it found the tools, because the Adobe apps may not see a new PATH yet
let tools = { ffmpeg: 'ffmpeg', uv: 'uv' };
try { tools = Object.assign(tools, JSON.parse(fs.readFileSync(path.join(HERE, 'config.json'), 'utf8').replace(/^\uFEFF/, ''))); } catch (e) { /* not installed by the installer: use PATH */ }

// ---------- talking to the app ----------
let lastCall = '', fault = null; // for "Copy details"
// Premiere Pro and After Effects 2022 to 2024 show panels in an older browser that cannot draw rounded rectangles
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r = 0) { r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
function host(call) {
  lastCall = call.slice(0, 300);
  return new Promise((ok, no) => window.__adobe_cep__.evalScript(call, r => {
    r = String(r);
    if (r.startsWith('OK\n')) ok(r.slice(3));
    else if (r.startsWith('ERR\n')) no(new Error(decodeURIComponent(r.slice(4))));
    else no(new Error('The app did not answer. Close any open dialog in it, then reopen this panel.'));
  }));
}
// Data too long or too odd for a call goes through a file. Returns its name, ready to stand in the call.
function sendJson(name, data) {
  const file = path.join(TMP, name + '.json');
  fs.writeFileSync(file, JSON.stringify(data));
  return JSON.stringify(file);
}
async function readTimeline() {
  const [h, ...clips] = (await host('cpInfo()')).split('\n').map(l => l.split('\t').map(decodeURIComponent));
  return {
    app: h[0], W: +h[1], H: +h[2], rate: h[3] + '/' + h[4], fps: h[3] / h[4], length: +h[5], project: h[6], name: h[7], skipped: +h[8],
    clips: clips.map(c => ({ file: c[0], start: +c[1], end: +c[2], from: +c[3], speed: +c[4] })).filter(c => path.dirname(c.file) !== path.join(HERE, 'sounds') && path.basename(path.dirname(c.file)) !== 'Sounds and photos'), // not our own effects
  };
}

// ---------- running tools ----------
let job = null, stopped = false;
// What ffmpeg says, in plain words when a file is the reason
function blame(err) {
  if (/\b429\b/.test(err)) return 'The site gets too many requests right now. Wait some minutes.';
  const m = /Error opening input file (.+)\.\s*$/m.exec(err) || /^(.+): (?:No such file or directory|Invalid data found when processing input)\s*$/m.exec(err);
  return m ? `"${path.basename(m[1])}" ${/No such file/.test(err) ? 'was not found. It may have been moved, renamed or deleted.' : 'cannot be read. It may be damaged.'}` : err.trim().split('\n').slice(-3).join(' ');
}
function run(cmd, args, onLine, cwd) {
  return new Promise((ok, no) => {
    const p = job = spawn(cmd, args, { windowsHide: true, cwd });
    let err = '', buf = '';
    p.stdout.on('data', d => { buf += d; const l = buf.split(/\r?\n/); buf = l.pop(); if (onLine) l.forEach(onLine); });
    p.stderr.on('data', d => { err = (err + d).slice(-4000); });
    p.on('error', e => no(new Error(e.code === 'ENOENT' ? `${cmd} was not found. Run Install.bat again.` : e.message)));
    p.on('close', code => { job = null; code === 0 ? ok() : no(new Error(stopped ? 'Cancelled.' : blame(err) || `${cmd} stopped with code ${code}`)); });
  });
}
function stop() {
  stopped = true;
  if (job) spawn('taskkill', ['/pid', job.pid, '/T', '/F'], { windowsHide: true }); // uv starts Python as a child; stop both
}
let saying = '', since = 0;
function say(text, part, bad) {
  if (text !== saying) { saying = text; since = Date.now(); }
  const left = part > 0.02 ? (Date.now() - since) / 1000 / part * (1 - part) : 0;
  $('status').hidden = !text;
  $('status').className = bad ? 'bad' : '';
  $('status').firstElementChild.textContent = (text || '') + (left > 15 ? `, about ${left < 95 ? Math.ceil(left / 10) * 10 + ' seconds' : Math.round(left / 60) + ' minutes'} left` : '');
  const bar = $('status').querySelector('progress');
  bar.hidden = part === undefined;
  if (part === null) bar.removeAttribute('value'); else if (part !== undefined) bar.value = part;
  $('cancel').textContent = part === undefined ? 'Close' : 'Cancel';
  details.hidden = !bad; details.textContent = 'Copy details'; if (bad && (!fault || fault.message !== text)) fault = new Error(text);
}
// What went wrong, to paste where you ask for help. It is only copied, never sent, and your user folder is written as ~.
const details = document.createElement('button'); details.hidden = true; $('cancel').before(details);
details.onclick = () => {
  const a = JSON.parse(window.__adobe_cep__.getHostEnvironment()), version = /ExtensionBundleVersion="([^"]+)/.exec(fs.readFileSync(path.join(HERE, 'CSXS', 'manifest.xml'), 'utf8'))[1], t = document.createElement('textarea'), home = os.homedir();
  t.value = [`Caption Panel ${version}, ${TOOLS[TOOL]}`, `${a.appName} ${a.appVersion || ''}, Windows ${os.release()}`, fault.message, `Last call: ${lastCall}`, fault.stack].join('\n').replace(/file:\/\/\/|%20/g, m => m === '%20' ? ' ' : '');
  [home, home.replace(/\\/g, '/'), home.replace(/\\/g, '\\\\')].forEach(h => { t.value = t.value.split(h).join('~'); });
  document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); details.textContent = 'Copied'; details.focus();
};
// When the graphics program is restarted, everything drawn so far is lost and later frames come out empty, without an error. card says when that happens.
const card = framed && parent.card || document.createElement('canvas').getContext('webgl'); let resets = 0;
if (card) { card.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); resets++; }); }
const cardGone = () => { if (!card) return false; const px = new Uint8Array([9, 9, 9, 9]); card.readPixels(0, 0, 1, 1, card.RGBA, card.UNSIGNED_BYTE, px); return px[0] === 9; }; // no answer leaves the nines
let locked = false;
async function busy(work) {
  if (locked) return; // one job at a time
  snapped = snapshot && JSON.parse(JSON.stringify(snapshot())); // the settings may be changed while the clip is drawn
  locked = true; stopped = false; if (framed) parent.working(TOOL, true);
  const buttons = [...document.querySelectorAll('.main, header button, footer button')], was = buttons.map(b => b.disabled);
  buttons.forEach(b => { b.disabled = true; });
  for (let again = 2; again--;) {
    try { await work(); break; } catch (e) {
      if (!e.reset || !again || stopped) { fault = e; say(e.message, undefined, e.message !== 'Cancelled.'); break; }
      say('The graphics card was reset. Starting again', null); for (let i = 0; i < 100 && !stopped && (i < 20 || card.isContextLost()); i++) await new Promise(ok => setTimeout(ok, 200));
      await new Promise(ok => setTimeout(ok, 500));
    }
  }
  buttons.forEach((b, i) => { b.disabled = was[i]; }); locked = false; if (framed) parent.working(TOOL, false);
}
addEventListener('beforeunload', stop); // closing the panel must not leave Whisper running
$('cancel').onclick = () => $('cancel').textContent === 'Close' ? say('') : stop();

// Everything that can be heard on the timeline, in one file
function mixArgs(info, wav) {
  const args = ['-v', 'error', '-y'], chain = [];
  info.clips.forEach((c, i) => {
    args.push('-ss', String(Math.max(c.from, 0)), '-t', String((c.end - c.start) * c.speed), '-i', c.file);
    const tempo = [];
    let s = c.speed;
    while (s < 0.5) { tempo.push('atempo=0.5'); s /= 0.5; }
    if (Math.abs(s - 1) > 0.001) tempo.push('atempo=' + s);
    chain.push(`[${i}:a:0]` + ['aresample=16000', 'aformat=channel_layouts=mono', ...tempo, `adelay=${Math.round(c.start * 1000)}`].join(',') + `[a${i}]`);
  });
  const all = info.clips.map((c, i) => `[a${i}]`).join('');
  return [...args, '-filter_complex', `${chain.join(';')};${all}amix=inputs=${info.clips.length}:normalize=0[out]`, '-map', '[out]', '-ac', '1', '-ar', '16000', wav];
}

// Speech to words, on this PC. Uses the panel's #language and #model menus.
async function hear(wav) {
  const json = path.join(TMP, 'words.json');
  if ($('model').value === 'none') { // no speech AI: a plain synthesiser reads the script, and the two recordings are lined up by their sound
    const list = Script.split(Script.spoken($('script').value)).map(w => w.replace(Script.EMOJI, '')), said = path.join(TMP, 'script.json'); if (!list.length) return { words: [] };
    say('Putting your script on the voice', null); fs.writeFileSync(said, JSON.stringify(list));
    try { await run(tools.uv, ['run', '-q', '--no-project', '--python', '3.11', '--with', 'espeakng-loader==0.2.4', '--with', 'numpy', 'python', path.join(HERE, 'align.py'), wav, said, json]); } catch (e) { if (stopped) throw e; return { words: [] }; } // the pauses are still there to go by
    return JSON.parse(fs.readFileSync(json, 'utf8'));
  }
  let label = 'Listening';
  say('Starting', null);
  await run(tools.uv, ['run', '--no-project', '--python', '3.11', '--with', 'faster-whisper==1.2.1', 'python', path.join(HERE, 'transcribe.py'), wav, json, $('language').value, $('model').value], l => {
    if (l.startsWith('STATUS ')) say(label = l.slice(7), null);
    if (l.startsWith('PROGRESS ')) say(label, +l.slice(9));
  });
  return JSON.parse(fs.readFileSync(json, 'utf8'));
}

// The parts of a 16 kHz recording with a voice, and its length in seconds
function voiceIn(wav) { const b = fs.readFileSync(wav), at = b.indexOf('data') + 8, s = new Float32Array((b.length - at) >> 1); for (let i = 0; i < s.length; i++) s[i] = b.readInt16LE(at + i * 2) / 32768; return { parts: Script.voiced(s, 16000), length: s.length / 16000 }; }
const minute = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
// Says where someone talks but no words were found. list: [[start, end, clip name or nothing], ...]
const noWords = list => list.length ? ` No words were understood ${list.slice(0, 3).map(([a, b, n]) => `from ${minute(a)} to ${minute(b)}${n ? ' in ' + n : ''}`).join(', ')}${list.length > 3 ? ' and in more places' : ''}, so there are no captions there. ${$('script').value.trim() ? 'Check that your transcript has all that is said.' : 'Paste the transcript to fill that in.'}` : '';

// The editor's own script, put on the voice. Without a script the heard words are used as they are.
let scriptNote = '';
function withScript(heard, wav) {
  const text = Script.spoken($('script').value); scriptNote = '';
  if (!text) { if ($('model').value === 'none') throw new Error('Paste your script first, or pick another accuracy.'); if (heard.some(w => /[\u0900-\u097F]/.test(w.t))) scriptNote = ' Nepali and Hindi words are often heard wrong, so read them first. With your transcript pasted in, the words are exact.'; return heard; }
  const { parts, length } = voiceIn(wav), r = Script.fit(text, heard, parts, length), talks = parts.reduce((n, p) => n + p[1] - p[0], 0);
  if (!parts.length) throw new Error('No voice found to put the script on.');
  scriptNote = ` Your script has ${r.total} words: ${r.matched} were matched to the voice` + (r.matched < r.total ? ', the rest were placed by its pauses.' : '.') + (r.total < talks * 0.9 ? ` That is few words for ${Math.round(talks)} seconds of talking, so check that it has all that is said.` : r.matched < r.total / 2 ? ' Few words were matched, so check that the script follows what is said, in the same order.' : '');
  return r.words.map(w => w.t.length > 1 && /^\*|\*[.,!?।]*$/.test(w.t) ? Object.assign({}, w, { t: w.t.replace(/\*/g, ''), k: true }) : w); // *this* is a key word
}

// ---------- output files ----------
function outFolder(info, name = 'Captions') {
  const dir = path.join(info.project ? path.dirname(info.project) : path.join(os.homedir(), 'Documents'), name);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
// A new name each time, so nothing lands on top of a file that is on the timeline
const fresh = (dir, name, end) => { const at = path.join(dir, stampName(name)); let n = 1; while (fs.existsSync(at + (n > 1 ? ` ${n}` : '') + end)) n++; return at + (n > 1 ? ` ${n}` : '') + end; };
const stampName = what => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${what.replace(/[\\/:*?"<>|]/g, '')} ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`; };


// Draws frames f0..f1 and writes ProRes 4444, which keeps the see-through background and opens in both apps.
// paint(g, f) draws one frame, or returns false when it looks the same as the last one.
// solid: a normal picture without see-through parts, as ProRes 422.
async function writeClip(info, file, f0, f1, paint, label, solid) {
  const { W, H } = info, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const p = job = spawn(tools.ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', info.rate, '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'prores_ks', ...(solid ? ['-profile:v', '2', '-pix_fmt', 'yuv422p10le'] : ['-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '8']), '-qscale:v', '9', '-vendor', 'apl0',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', file], { windowsHide: true });
  let err = '', dead = null, pixels = null; const calm = resets;
  p.stderr.on('data', d => { err = (err + d).slice(-2000); });
  p.stdin.on('error', () => {}); // the close handler below reports why
  const done = new Promise(ok => { p.on('error', e => { dead = e; ok(); }); p.on('close', code => { dead = dead || (code ? new Error(err.trim() || 'ffmpeg stopped') : null); job = null; ok(); }); });
  for (let f = f0; f < f1 && !dead && !stopped && resets === calm; f++) {
    try { if ((await paint(g, f)) !== false) pixels = Buffer.from(g.getImageData(0, 0, W, H).data.buffer); } catch (e) { p.kill(); await done; fs.unlink(file, () => {}); throw stopped ? new Error('Cancelled.') : e; }
    if (!p.stdin.write(pixels)) await Promise.race([new Promise(ok => p.stdin.once('drain', ok)), done]);
    if (f % 15 === 0) { if (label) say(label, (f - f0) / (f1 - f0)); await new Promise(ok => setTimeout(ok)); }
  }
  if (!stopped) p.stdin.end();
  await done;
  if (!stopped && !dead && (resets !== calm || cardGone())) dead = Object.assign(new Error('The graphics card was reset while the clip was being drawn. Close other programs that use it, open this panel again, then try once more.'), { reset: true });
  if (dead && dead.reset) { fs.unlink(file, () => {}); throw dead; }
  if (stopped || dead) { fs.unlink(file, () => {}); throw stopped ? new Error('Cancelled.') : new Error(dead.code === 'ENOENT' ? 'ffmpeg was not found. Run Install.bat again.' : dead.message); }
  if (snapped) try { fs.writeFileSync(beside(file), JSON.stringify({ tool: TOOL, from: f0 / info.fps, length: (f1 - f0) / info.fps, state: snapped })); } catch (e) { /* the clip is fine without it, it only cannot be opened again */ }
}

// ---------- changing a clip later ----------
// Each clip has the settings it was made from in a file beside it. "Change clip" opens them again, and "Update clip" puts a new clip in the place of the old one.
const TOOLS = { main: 'Captions', reel: 'Reel Editor', auto: 'Auto Edit', fx: 'Transitions', effects: 'Effects', graphics: 'Graphics', library: 'Sounds & photos', carousel: 'Carousel', remake: 'Picture graphics', cutout: 'Cutout', shapes: 'Glass', grade: 'Colour', tools: 'Toolbox' };
const TOOL = path.basename(location.pathname, '.html').replace('index', 'main'), beside = file => file.replace(/\.mov$/i, '.json');
let change = null, snapshot = null, snapped = null; // change: the clip being changed, { file, at, from, length, uses }. Times are seconds; at is where its first frame is now, from where it was when it was made
// get() gives the panel's settings, put(settings) sets the panel to them and may return a note
function changeable(get, put) {
  let before = null; snapshot = get;
  const button = (text, cls, work) => { const b = document.createElement('button'); b.textContent = text; b.className = cls; b.onclick = () => busy(work); return b; };
  const mode = c => { change = c; document.body.classList.toggle('changing', !!c); };
  const open = button('Change clip', 'if-new', async () => {
    let other = ''; say('Opening the clip', null);
    for (const row of (await host('cpHere()')).split('\n').filter(Boolean)) {
      const [file, at] = row.split('\t').map(decodeURIComponent); let s; try { s = JSON.parse(fs.readFileSync(beside(file), 'utf8')); } catch (e) { continue; } // footage, or a clip from before this existed
      if (s.tool !== TOOL) { other = other || s.tool; continue; }
      before = snapped; mode({ file, at: +at, from: s.from, length: s.length, uses: 1 });
      let note; try { note = await put(s.state); } catch (e) { mode(null); throw e; }
      const tile = document.querySelector('#wall [aria-pressed=true]'); if (tile) tile.scrollIntoView({ block: 'nearest' });
      return say('Change what you like, then press Update clip.' + (note || ''));
    }
    if (other && framed) { say(''); const w = await parent.showTool(other); for (let i = 0; i < 40 && !w.document.querySelector('#wall [aria-pressed=true]'); i++) await new Promise(ok => setTimeout(ok, 100)); return void w.openClip(); }
    throw new Error(other ? `This clip was made in ${TOOLS[other]}. Open ${TOOLS[other]}, then press Change clip there.` : 'No clip from this panel here. Put the playhead on one, or select it, then try again. Clips made with an older version of this panel cannot be opened again.');
  });
  window.openClip = () => open.onclick();
  const update = button('Update clip', 'main if-change'); update.onclick = () => $('add').onclick();
  const box = document.createElement('span'), leave = button('Stop changing', 'if-change', async () => { mode(null); await put(before); say(''); }), add = $('add'); // stay together when the bar wraps
  box.className = 'go'; add.classList.add('if-new'); add.replaceWith(box); box.append(open, leave, add, update);
}
const named = (list, name) => { const i = list.findIndex(x => x.name === name); if (i < 0) throw new Error(`"${name}" is not in this version of the panel.`); return i; };
// Every control in the bottom bar, by its id
const controls = () => [...$('options').querySelectorAll('input, select')].filter(e => e.id);
const readControls = () => Object.fromEntries(controls().map(e => [e.id, e.type === 'checkbox' ? e.checked : e.value]));
const setControls = v => controls().filter(e => e.id in v).forEach(e => { if (e.type === 'checkbox') e.checked = v[e.id]; else e.value = v[e.id]; if (e.id !== 'sound') ['input', 'change'].forEach(n => e.dispatchEvent(new Event(n))); }); // a sound would play
// Where the clip starts, in seconds: the playhead, or where the clip being changed is by now
async function startAt() {
  if (!change) return +(await host('cpAt()')).split('\t')[0];
  const row = (await host(`cpHere(${JSON.stringify(change.file)})`)).split('\n')[0]; if (!row) throw new Error('That clip is no longer on this timeline. Press Stop changing, then add it as a new one.');
  return change.at = +row.split('\t')[1];
}
async function swap(file, length, shift = 0) {
  change.uses = +await host(`cpSwap(${JSON.stringify(change.file)}, ${JSON.stringify(file)}, ${change.length}, ${length}, ${shift})`); change.file = file; change.length = length;
}
const added = (what, where = '') => change ? `${what} updated${change.uses > 1 ? ` in all ${change.uses} places it is used` : ''}.` : `${what} added${where}.`;

const ask = async (title, filter, many) => (await host(`cpPick(${JSON.stringify(title)}, ${JSON.stringify(filter)}, ${many})`)).split('\n').filter(Boolean).map(decodeURIComponent);
if ($('language')) { // every language Whisper knows, after the usual four
  const names = new Intl.DisplayNames(['en'], { type: 'language' }), have = [...$('language').options].map(o => o.value);
  'af am ar as az ba be bg bn bo br bs ca cs cy da de el es et eu fa fi fo fr gl gu ha haw he hr ht hu hy id is it ja jw ka kk km kn ko la lb ln lo lt lv mg mi mk ml mn mr ms mt my nl nn no oc pa pl ps pt ro ru sa sd si sk sl sn so sq sr su sv sw ta te tg th tk tl tr tt uk ur uz vi yi yo zh yue'.split(' ')
    .filter(c => !have.includes(c)).map(c => [names.of(c === 'jw' ? 'jv' : c), c]).sort((a, b) => a[0].localeCompare(b[0])).forEach(([n, c]) => $('language').add(new Option(n, c)));
}

// ---------- the other tools ----------
const openTool = id => { if (framed) parent.showTool(id); else if (!locked) location.href = `${id === 'main' ? 'index' : id}.html`; };
if (!framed) { // a page opened by itself, as the tests do
  const nav = document.createElement('nav'); nav.setAttribute('aria-label', 'Tools');
  Object.entries(TOOLS).forEach(([id, name]) => { const b = document.createElement('button'); b.textContent = name; if (id === TOOL) b.setAttribute('aria-current', 'page'); else b.onclick = () => openTool(id); nav.append(b); });
  document.body.prepend(nav);
}
