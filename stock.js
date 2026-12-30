// The Clips tab of the Reel Editor: finds videos on the internet for what is said, and makes a whole reel from text alone. What to look for is decided in stock-core.js, the sites are in online.js.
const Clips = (() => {
  const C = Stock, KEYS = { pexels: 'https://www.pexels.com/api/', pixabay: 'https://pixabay.com/api/docs/' }, store = Object.assign({ pexels: '', pixabay: '', photos: true, voice: 'auto', slow: '1', every: '7', orders: '' }, (() => { try { return JSON.parse(localStorage.getItem('clips')) || {}; } catch (e) { return {}; } })()), save = () => localStorage.setItem('clips', JSON.stringify(store));
  let list_ = [], used = new Set(), voiceFile = null, recording = ''; // list_: { words, from, to, need, cue, find, found, n, item, file, media, clip }
  const form = () => { const { W, H } = size(); return W / H > 1.2 ? 'wide' : W / H < 0.85 ? 'tall' : 'square'; }, keys = () => ({ pexels: store.pexels.trim(), pixabay: store.pixabay.trim() });
  const halt = () => { if (stopped) throw new Error('Cancelled.'); }, open = url => { if (window.cep && window.cep.util) window.cep.util.openURLInDefaultBrowser(url); else window.open(url); };
  const text = () => $('script').value, said = x => x.words.map(w => w.t.replace(/\*/g, '')).join(' ');

  // ---------- finding ----------
  async function look(x, queries) { // fills x.found with clips, best first
    const { W, H } = size(); x.found = []; x.n = -1; let bad = null;
    for (const q of queries.slice(0, 5)) {
      halt(); if (x.found.length >= 4) break;
      try { x.found.push(...C.rank(await Online.videos(q, form(), keys()), { need: x.need, W, H, q, used: new Set([...used, ...x.found.map(f => f.link)]) }).filter(awake).slice(0, 8)); if (x.found.length && !x.query) x.query = q; } catch (e) { if (e.key) throw e; bad = bad || e; }
    }
    x.asked = queries; x.pictures = false; if (x.found.length < 2) await pictures(x).catch(e => { bad = bad || e; });
    if (!x.query) x.query = queries[0]; if (!x.found.length && bad) x.bad = bad;
  }
  // Photos, when no video fits or none of them could be fetched
  async function pictures(x) {
    if (!store.photos || x.pictures) return; x.pictures = true; let n = 0;
    for (const q of x.asked.slice(0, 3)) { halt(); const got = (await Online.search('photos', q, true, '')).filter(p => !used.has(p.link) && C.fine(p.name) && C.near(p.name, q) > 0).sort((a, b) => C.near(b.name, q) - C.near(a.name, q)).slice(0, 4).map(p => Object.assign({}, p, { photo: true, site: /wikimedia/.test(p.link) ? 'Wikimedia Commons' : 'Openverse', files: [{ url: p.url, w: p.w, h: p.h }] })); x.found.push(...got); n += got.length; if (n && !x.query) x.query = q; if (n > 2) break; }
  }
  const rest = {}, awake = item => !(rest[item.site] > Date.now()); // a site that says it gets too many requests is left alone for ten minutes
  // Only the seconds that are needed are read from the site. In a reel from text each clip carries its own part of the voice
  async function bring(item, x, file) {
    const { W, H } = size(), voice = x.media ? [] : ['-ss', x.from.toFixed(4), '-t', x.need.toFixed(4), '-i', voiceFile], sound = x.media ? ['-an'] : ['-map', '1:a:0', '-af', 'aresample=48000,apad', '-c:a', 'pcm_s16le'], N = Math.round(x.need * FPS), end = ['-map', '0:v:0', ...sound, '-frames:v', String(N), '-t', x.need.toFixed(4), '-r', String(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', file];
    let input, vf;
    if (item.own ? !item.still : !item.photo) {
      if (!item.own) await Online.film(item); const src = item.own || C.file(item.files, W, H).url; if (!item.own && !/^https:\/\//.test(src)) throw new Error('This clip has no safe address.');
      const long = item.length || (item.own ? (await facts(item.own)).len : 0), skip = item.own || !long ? 0 : Math.max(0, Math.min(3, (long - x.need) / 3));
      input = [...(item.own ? [] : ['-user_agent', Online.agent(src), '-rw_timeout', '25000000']), '-ss', skip.toFixed(2), '-t', (x.need + 0.5).toFixed(2), '-i', src]; const f = item.own ? await facts(item.own) : null, big = Math.max(W, H);
      vf = `${f ? f.hdr : ''}scale='min(iw,${big * 2})':-2,scale=w='if(gt(a,${W / H}),-2,${W})':h='if(gt(a,${W / H}),${H},-2)':flags=lanczos,setsar=1,fps=${FPS},tpad=stop_mode=clone:stop_duration=${x.need.toFixed(2)}`;
    } else { // a photo: a slow move over it
      const from = item.own || path.join(TMP, 'stock-photo-' + Date.now() + (/\.(jpe?g|png|webp)$/i.exec(new URL(item.files[0].url).pathname) || ['.jpg'])[0]); if (!item.own) fs.writeFileSync(from, await Online.get(item.files[0].url, 6e7)); input = ['-loop', '1', '-framerate', String(FPS), '-t', (x.need + 0.5).toFixed(2), '-i', from];
      const turn = (x.no || 0) % 2 ? `(1-n/${N})` : `n/${N}`; vf = `scale=${Math.round(W * 1.15)}:${Math.round(H * 1.15)}:force_original_aspect_ratio=increase:flags=lanczos,setsar=1,crop=${W}:${H}:x='(iw-ow)*(0.5+0.5*(${turn}-0.5))':y='(ih-oh)*${turn}'`;
    }
    const part = file.replace(/(\.\w+)$/, '-part$1'); end[end.length - 1] = part; const go = () => run(tools.ffmpeg, ['-v', 'error', '-y', ...input, ...voice, '-vf', vf, ...end]);
    try { await go(); const at = input.indexOf('-ss'); if (fs.statSync(part).size < 4000 && at >= 0) { input[at + 1] = '0'; await go(); } if (fs.statSync(part).size < 4000) throw new Error('This clip arrived empty.'); } catch (e) { fs.rmSync(part, { force: true }); throw e; } // some files cannot be read from the middle
    fs.renameSync(part, file); // a file on the timeline is never half finished
  }
  // While one clip is being fetched, the search for the next one already runs
  async function gather(all, take) {
    let ahead = look(all[0], all[0].find.list).catch(e => e);
    for (const [i, x] of all.entries()) { say(`Finding clip ${i + 1} of ${all.length}: ${x.find.list[0]}`, i / all.length); const bad = await ahead; if (bad) throw bad; const n = all[i + 1]; ahead = n ? look(n, n.find.list).catch(e => e) : null; try { await take(x); } catch (e) { await ahead; throw e; } }
  }
  let folder = ''; async function place_() { const project = decodeURIComponent((await host('cpHome()')).split('\t')[1] || ''); return folder = outFolder({ project }, 'Stock clips'); }
  async function next(x) { // the next clip that can be had
    let bad = x.bad; for (;;) {
      if (++x.n >= x.found.length) { const n = x.found.length; try { await pictures(x); } catch (e) { bad = bad || e; } if (x.found.length === n) break; }
      const item = x.found[x.n]; if (used.has(item.link) || !awake(item)) continue; halt();
      const file = path.join(folder, `${stampName(x.query.replace(/[^\p{L}\p{M}\p{N} ]/gu, '').slice(0, 40) || 'clip')} ${x.no + 1}.${x.media ? 'mp4' : 'mov'}`); try { await bring(item, x, file); used.add(item.link); x.item = item; x.file = file; return true; } catch (e) { if (stopped) throw e; bad = e; if (e.status === 429 || /too many requests/.test(e.message)) rest[item.site] = Date.now() + 6e5; }
    }
    x.bad = bad; return false;
  }

  // ---------- a reel from text ----------
  async function speak(sentences) {
    const all = sentences.map(s => s.text.replace(/\*/g, '').replace(new RegExp(Script.EMOJI.source, 'gu'), ' ')), file = path.join(TMP, `stock-voice-${Date.now()}.wav`);
    if (store.voice === 'own') { if (!recording) throw new Error('Choose your recording first, or pick another voice.'); await run(tools.ffmpeg, ['-v', 'error', '-y', '-i', recording, '-vn', '-ac', '1', '-ar', '48000', file]); return file; }
    const nepali = /[\u0900-\u097f]/.test(all.join('')), voice = store.voice === 'auto' ? nepali ? 'ne' : 'woman' : store.voice; if (nepali && voice !== 'ne') throw new Error('The English voices cannot read Nepali letters. Set Voice to Nepali or Automatic.');
    const job = path.join(TMP, 'stock-voice.json'); fs.writeFileSync(job, JSON.stringify({ voice, slow: +store.slow, lines: all })); let label = 'Reading your text aloud'; say(label, null);
    await run(tools.uv, ['run', '-q', '--no-project', '--python', '3.11', '--with', 'piper-tts==1.9.3', 'python', path.join(HERE, 'speak.py'), job, file], l => { if (l.startsWith('STATUS ')) say(l.slice(7), null); if (l.startsWith('PROGRESS ')) say(label, +l.slice(9)); }); return file;
  }
  async function build() {
    const sentences = C.script(text()); if (!sentences.length) { tab('words'); throw new Error('Write the text of your reel in Transcript first.'); }
    if (store.voice !== 'own' && C.romanised(text())) throw new Error('This looks like Nepali in English letters, which the voices read wrongly. Write it in Nepali letters, or use your own recording.');
    await place_(); voiceFile = await speak(sentences); const wav = path.join(TMP, 'stock-16k.wav'); await run(tools.ffmpeg, ['-v', 'error', '-y', '-i', voiceFile, '-ac', '1', '-ar', '16000', wav]);
    const was = $('model').value; let words_; try { $('model').value = 'none'; words_ = withScript(Captions.tidy((await hear(wav)).words), wav); } finally { $('model').value = was; }
    const parts = C.scenes(words_, sentences, 3.4, await sound(voiceFile)), th = C.theme(parts.map(s => s.words)), turn = {}; used = new Set(); list_ = [];
    await gather(parts.map((s, no) => Object.assign(s, { no, need: s.to - s.from, find: C.searches(s.words, s.cue, th, turn) })), async x => { await next(x); list_.push(x); });
    const good = list_.filter(x => x.file); if (!good.length) throw new Error(`No clips could be found. ${(list_.find(x => x.bad) || { bad: { message: 'Try other words, or put what to show in square brackets, like [city at night].' } }).bad.message}`);
    for (const x of list_.filter(y => !y.file)) { const o = good.slice().sort((a, b) => Math.abs(a.no - x.no) - Math.abs(b.no - x.no))[0]; say('Filling a gap', null); const file = path.join(folder, `${stampName('again')} ${x.no + 1}.mov`); await bring({ own: o.file }, x, file); Object.assign(x, { file, item: o.item, again: true }); }
    use(list_.map(x => x.file)); list_.forEach((x, i) => { x.clip = clips[i]; tie(x); }); show();
  }
  const tie = x => Object.assign(x.clip, { said: x.words.map(w => Object.assign({}, w, { s: Math.max(0, w.s - x.from), e: Math.min(x.need, w.e - x.from) })), voice: [[Math.max(0, x.words[0].s - x.from), Math.min(x.need, x.words[x.words.length - 1].e - x.from)]] }); // the words are known, nobody has to listen
  async function reel() { await build(); await prepare(); arrange(); const told = Feedback.tell($('orders').value); return `${list_.length} ${list_.length > 1 ? 'clips' : 'clip'} found for your text.${missing()}${told ? ' ' + told : ''}`; }
  const missing = () => { const n = list_.filter(x => x.again).length, g = list_.filter(x => !x.find.sure && !x.cue).length; return `${n ? ` ${n} ${n > 1 ? 'parts use' : 'part uses'} a clip twice, because nothing else was found.` : ''}${g ? ` ${g} ${g > 1 ? 'were' : 'was'} a guess, so look at the list in Clips.` : ''}`; };

  // ---------- clips over a talking video ----------
  async function over() {
    await ready(); if (clips.some(c => c.said)) throw new Error('This reel is made from text and has clips everywhere already. Add your raw video first.'); if (!words) { await prepare(); arrange(); } await place_(); drop();
    const spots = C.spots(words, +store.every); if (!spots.length) throw new Error('Nothing in this transcript can be shown as a clip. Put a star before a word you want to see, like *airport.');
    used = new Set(); list_ = []; await gather(spots.map((s, no) => Object.assign({}, s, { no, need: 4, media: {}, query: '' })), async x => { if (await next(x)) { await hang(x); list_.push(x); } else if (x.bad) list_.bad = x.bad; });
    if (!list_.length) throw new Error('No clips could be found. ' + (list_.bad ? list_.bad.message : 'Try again later, or add a free key.')); listMedia(); arrange(); show();
    return `${list_.length} ${list_.length > 1 ? 'clips were' : 'clip was'} found and put where the words are said. Check them here, then press Make and place on timeline.`;
  }
  async function hang(x) { const m = await mediaFrames(x.file, FPS, 720); try { const o = { path: x.file, name: path.basename(x.file), pic: toCanvas(await m.at(0)), word: x.word }, i = media.indexOf(x.media); if (i >= 0) media[i] = o; else media.push(o); x.media = o; } finally { m.close(); } }
  function drop() { for (let i = media.length; i--;) if (media[i].word !== undefined) media.splice(i, 1); listMedia(); } // clips that belong to words of another video
  function forgotten() { if (media.some(m => m.word !== undefined) || list_.some(x => x.clip && !clips.includes(x.clip))) { drop(); list_ = []; show(); } } // the transcript or the video changed

  // ---------- the list ----------
  async function swap(x, work) { const file = x.file, item = x.item; if (!await work()) { x.file = file; x.item = item; throw new Error('No other clip was found. Try other words.'); } x.again = false; if (x.clip) { const c = { file: x.file }; clips[clips.indexOf(x.clip)] = c; if (x.clip.body) x.clip.body.close(); x.clip = c; tie(x); listClips(); await prepare(); } else await hang(x); arrange(); show(); const i = rows.findIndex(r => r.words.some(w => w.id === (x.word !== undefined ? x.word : words.find(v => v.clip === clips.indexOf(x.clip)).id))); if (i >= 0) pick(i); }
  function show() {
    const box = $('found'); box.textContent = ''; $('found-title').hidden = !list_.length;
    list_.forEach(x => {
      const it = x.item || {}, q = el('input', { type: 'text', value: x.query || '', ariaLabel: `Search words for: ${said(x)}`, maxLength: 80 }), find = () => busy(async () => { const old = x.query, list = x.found, n = x.n; x.query = ''; x.bad = null; say('Searching', null); try { await swap(x, async () => { await look(x, [q.value.trim() || old]); return next(x); }); } catch (e) { Object.assign(x, { query: old, found: list, n }); throw e; } say(`Now showing "${x.query}".`); });
      q.onkeydown = e => { if (e.key === 'Enter') find(); };
      const by = it.own ? el('small', { textContent: 'Your own file' }) : el('small', {}, `${it.photo ? 'Photo' : 'Video'} by ${it.by} on `, el('button', { className: 'link', textContent: it.site, title: it.link, onclick: () => open(it.link) }), `, ${it.licence}`);
      box.append(el('li', {}, it.thumb ? el('img', { src: it.thumb, alt: it.name || '' }) : el('span', { className: 'blank' }), el('div', {}, el('b', { textContent: said(x) }), by, el('div', { className: 'row' }, q, el('button', { textContent: 'Search', onclick: find }), el('button', { textContent: 'Another clip', onclick: () => busy(async () => { say('Getting another clip', null); await swap(x, () => next(x)); say('Changed.'); }) }), el('button', { textContent: 'Use my file', onclick: () => busy(async () => { const [f] = await ask('Choose a video or picture', 'Pictures and videos:*.png;*.jpg;*.jpeg;*.webp;*.mp4;*.mov;*.m4v;*.mkv;*.webm,All files:*.*', false); if (!f) return; await swap(x, async () => { const pic = PHOTO.test(f), item = pic ? { own: f, still: true } : { own: f }, file = path.join(folder, `${stampName('own')} ${x.no + 1}.${x.media ? 'mp4' : 'mov'}`); await bring(item, x, file); x.item = item; x.file = file; return true; }); say('Changed.'); }) })))));
    });
  }
  // Who made the clips, for the description of the post. Clips that need a credit come first
  function credits(dir) {
    const all = [...new Map(list_.filter(x => x.item && x.item.link && (x.clip ? clips.includes(x.clip) : media.includes(x.media))).map(x => [x.item.link, x.item])).values()]; if (!all.length) return ''; const must = all.filter(i => i.credit);
    fs.writeFileSync(path.join(dir, 'Clip credits.txt'), '\ufeff' + [...(must.length ? ['These clips need a credit where you post the reel:', '', ...must.map(i => i.credit), ''] : []), ...(all.length > must.length ? ['No credit is needed for these:', '', ...all.filter(i => !i.credit).map(i => `"${i.name}" by ${i.by}, ${i.site}, ${i.licence}, ${i.link}`), ''] : [])].join('\r\n')); return must.length ? ` ${must.length} ${must.length > 1 ? 'clips need' : 'clip needs'} a credit in your post: copy it from "Clip credits.txt" next to the reel.` : '';
  }

  // ---------- the controls ----------
  [['stock-voice', 'voice'], ['stock-slow', 'slow'], ['stock-every', 'every']].forEach(([id, k]) => { $(id).value = store[k]; $(id).onchange = () => { store[k] = $(id).value; save(); if (k === 'voice') $('stock-own').hidden = store.voice !== 'own'; }; }); $('stock-own').hidden = store.voice !== 'own';
  $('orders').value = store.orders; $('orders').oninput = () => { store.orders = $('orders').value; save(); }; $('stock-photos').checked = store.photos; $('stock-photos').onchange = () => { store.photos = $('stock-photos').checked; save(); };
  Object.keys(KEYS).forEach(k => { $('key-' + k).value = store[k]; $('key-' + k).oninput = () => { store[k] = $('key-' + k).value; save(); }; $('get-' + k).onclick = () => open(KEYS[k]); });
  $('stock-own').onclick = () => busy(async () => { const [f] = await ask('Choose your recording', 'Sound and video:*.mp3;*.wav;*.m4a;*.aac;*.flac;*.ogg;*.mp4;*.mov,All files:*.*', false); if (f) { recording = f; $('stock-own').textContent = path.basename(f); } });
  $('text-make').onclick = () => press(async () => { const a = await reel(); await make(); say(`${a} ${document.querySelector('#status span').textContent}`); });
  $('text-show').onclick = () => press(async () => { const a = await reel(); await pick(0); say(`${a} Check the clips here, then press Make and place on timeline.`); });
  $('stock-over').onclick = () => press(async () => say(await over()));
  return { credits, forgotten, list: () => list_ };
})();
