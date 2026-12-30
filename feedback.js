// The Feedback tab of the Reel Editor: reads what the user wants changed, makes the reel again, and remembers it for the next one. The networks are in taste.js.
const Feedback = (() => {
  const T = Taste, store = Object.assign({ use: true, examples: [], words: [] }, (() => { try { return JSON.parse(localStorage.getItem('taste')) || {}; } catch (e) { return {}; } })()), save = () => localStorage.setItem('taste', JSON.stringify(store));
  let tune = null, from = 0, id = 0, net = null, guess, wishes_ = [], past = [], timer = 0; // tune: the settings of this reel, or null before there is one. from: how many reels it was started from
  const names = () => LOOKS.map(l => l.name), mind = () => guess === undefined ? guess = T.taste(store.examples) : guess, ready = () => net || (net = T.reader(store.words));
  const facts = () => { const { W, H } = size(); return T.facts({ words, seconds: clips.reduce((n, c) => n + (c.len || 0), 0), W, H, people: people(), look: LOOKS[now].mix || !LOOKS[now].parts ? LOOKS[now] : coloured(LOOKS[now]) }); };

  // ---------- one reel ----------
  function fresh() { tune = null; from = 0; id = 0; past = []; $('undo').hidden = true; show(); } // another video
  function begin() { // the words of a new video are known
    if (tune) return; id = Date.now(); const m = store.use && mind(); tune = m ? m(facts()) : T.zero(); from = m && T.list(tune).length ? store.examples.length : 0; look = worn(now); show();
  }
  const note = () => from && !past.length ? ` Started from what it learned from ${from} ${from > 1 ? 'reels' : 'reel'}: ${T.list(tune).join(', ').toLowerCase()}.` : '';
  function remember(liked) { // one example for every reel, the last one
    const e = { id, facts: facts(), tune: Object.assign({}, tune), liked }, i = store.examples.findIndex(x => x.id === id); if (i >= 0) store.examples[i] = e; else store.examples.push(e); store.examples = store.examples.slice(-80); guess = undefined; save(); show();
  }

  // ---------- the note ----------
  const MEAN = () => Object.entries(T.KNOBS).flatMap(([k, [name, up, down]]) => [[`${k} more`, `${name}: ${up}`], [`${k} less`, `${name}: ${down}`]].concat(T.OFF.includes(k) ? [[`${k} off`, `${name}: none`]] : [])).concat([['pauses more', 'Pauses: keep them'], ['pauses less', 'Pauses: cut them out'], ['ending more', 'Last card: show it'], ['ending off', 'Last card: leave it out'], ['none keep', 'Nothing, leave it']]);
  const LOCAL = { graphics: 1, animations: 1, big: 1 }, spot = t => rows.findIndex((r, i) => t < (rows[i + 1] ? rows[i + 1].from : Infinity)); // what can be changed for one moment
  function why(o) { // what is said about a wish that cannot be done as written, or ''
    if (o.topic === 'length') return o.way === 'less' ? 'The reel is as long as what you say. Take sentences out on the timeline, or let it cut the pauses.' : 'The reel is as long as what you say. Set Pauses to Keep the whole video for the most.';
    if (o.way === 'off' && !T.OFF.includes(o.topic) && o.topic in T.KNOBS) return 'This cannot be left out, only changed.';
    if (o.at !== undefined && o.at !== null && !LOCAL[o.topic]) return `This is set for the whole reel, not for ${clock(o.at)} alone.`; return '';
  }
  function meaning(o) {
    if (o.was) return `Write "${o.now}" where it says "${o.was}"`; if (o.style) return `Style: ${o.style}`; if (o.ink) return `Key words in ${o.name}`; if (o.like) return 'You like it'; if (o.unknown) return ''; if (o.way === 'keep') return 'Stays as it is';
    if (o.topic in T.OTHER) return `${T.OTHER[o.topic][0]}: ${T.OTHER[o.topic][o.way === 'more' ? 1 : 2]}`; const [name, up, down] = T.KNOBS[o.topic]; return `${name}: ${o.way === 'off' ? 'none' : (o.by < 0.8 ? 'a little ' : o.by > 1.3 ? 'much ' : '') + (o.way === 'more' ? up : down)}${o.at !== undefined && LOCAL[o.topic] ? ` at ${clock(o.at)}` : ''}`;
  }
  const useful = o => !o.unknown && !o.like && o.way !== 'keep' && o.topic !== 'length' && !(o.way === 'off' && o.topic in T.KNOBS && !T.OFF.includes(o.topic));
  function understand() {
    const text = $('note').value; wishes_ = text.trim() ? T.read(text, ready(), names()) : []; list();
  }
  function list() {
    const box = $('wishes'); box.textContent = '';
    wishes_.forEach(o => {
      const pick = el('select', { ariaLabel: `Meaning of: ${o.text}` }), own = meaning(o); if (own) pick.add(new Option(own, '')); else pick.add(new Option('Choose what this means', '')); MEAN().filter(m => m[1] !== own).forEach(([v, n]) => pick.add(new Option(n, v)));
      pick.onchange = () => { if (!pick.value) return; const [topic, way] = pick.value.split(' '); ['was', 'now', 'style', 'ink', 'like', 'unknown'].forEach(k => delete o[k]); Object.assign(o, { topic, way, by: o.by || 1, taught: true }); list(); }; // it is learned when the note is used
      const li = el('li', { className: o.unknown ? 'ask' : '' }, el('span', { textContent: o.text }), pick), bad = !o.unknown && why(o); if (bad) li.append(el('small', { textContent: bad })); box.append(li);
    });
    const some = wishes_.some(useful); $('redo').disabled = $('try').disabled = !some;
  }
  $('note').oninput = () => { clearTimeout(timer); timer = setTimeout(understand, net ? 180 : 500); };

  // ---------- making the change ----------
  const paint = c => { const own = LOOKS[now].turn === 'mood' ? { a: c } : { a: c, b: c }; kept.colours[LOOKS[now].name] = Object.assign({}, kept.colours[LOOKS[now].name], own); keep(); };
  function use() { // every wish of the note, on the plan. Returns what was done
    const done = [], missed = []; past.push({ tune: Object.assign({}, tune), now, colours: JSON.stringify(kept.colours), wishes: new Map(wishes), words: words.map(w => Object.assign({}, w)), pauses: $('pauses').value, ending: $('ending').checked }); past = past.slice(-10);
    const moments = [];
    wishes_.forEach(o => {
      if (o.taught) { const same = store.words.findIndex(w => w.text === o.text); if (same >= 0) store.words.splice(same, 1); store.words.push({ text: o.text, topic: o.topic, way: o.way }); store.words = store.words.slice(-60); net = null; }
      if (!useful(o)) return;
      if (o.was) { const n = swap(o.was, o.now); (n ? done : missed).push(n ? meaning(o) : `"${o.was}" is not in the captions`); return; }
      if (o.style) { now = names().indexOf(o.style); } else if (o.ink) paint(o.ink);
      else if (o.topic === 'pauses') { $('pauses').value = o.way === 'more' ? 'keep' : 'cut'; kept.pauses = $('pauses').value; keep(); }
      else if (o.topic === 'ending') { $('ending').checked = o.way === 'more'; const b = brand(); if (o.way === 'more' && !(b.name || b.logo || b.lines.some(Boolean))) { missed.push('the last card needs your name or contact lines, in Pictures and brand'); return; } }
      else if (o.at !== undefined && LOCAL[o.topic]) { moments.push(o); return; } else tune = T.turn(tune, o.topic, o.way, o.by);
      done.push(meaning(o));
    });
    moments.forEach(o => { // times are those of the reel as it was seen
      const r = rows[spot(o.at)]; if (!r || o.at > plan.total / FPS) { missed.push(`the reel has no ${clock(o.at)}`); return; } const less = o.way !== 'more'; if (less && !(o.topic === 'graphics' ? r.graphic : o.topic === 'animations' ? r.motion : /behind|stage|card/.test(r.style))) { missed.push(`there is nothing like that at ${clock(o.at)}`); return; } const w = o.topic === 'graphics' ? { graphic: less ? 'none' : r.about.value ? 'number' : 'icons' } : o.topic === 'animations' ? { motion: less ? null : Motion.CALM[0] } : { style: less ? 'chest' : 'behind' };
      wishes.set(r.words[0].id, Object.assign({}, wishes.get(r.words[0].id), w)); done.push(meaning(o));
    });
    if (!done.length) { past.pop(); return { done, missed }; }
    choose(now); remember(false); $('undo').hidden = false; $('note').value = ''; wishes_ = []; list(); return { done, missed };
  }
  function swap(was, now) { // corrects a word, or a few, everywhere in the captions; the timing stays
    const bare = t => t.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}%]+$/gu, ''), a = was.split(/\s+/).map(bare), b = now.split(/\s+/); let n = 0;
    for (let i = 0; i + a.length <= words.length; i++) { if (!a.every((x, k) => bare(words[i + k].t) === x)) continue; const old = words.slice(i, i + a.length), end = /[,.?!।]+$/.exec(old[old.length - 1].t); words.splice(i, a.length, ...b.map((t, k) => { const p = old[Math.min(k, old.length - 1)], share = b.length > old.length, s = old[0].s, z = old[old.length - 1].e; return Object.assign({}, p, { t: k === b.length - 1 && end && !/[,.?!।]$/.test(t) ? t + end[0] : t }, k ? { id: k < old.length ? p.id : ids++ } : {}, share ? { s: s + (z - s) * k / b.length, e: s + (z - s) * (k + 1) / b.length } : k === b.length - 1 ? { e: z } : {}); })); i += b.length - 1; n++; }
    return n;
  }
  function tell(text) { // instructions that came with the text of a reel
    if (!text.trim()) return ''; wishes_ = T.read(text, ready(), names()); const lost = wishes_.filter(o => o.unknown).map(o => `"${o.text}"`), r = use(); wishes_ = []; list(); return `${said(r)}${lost.length ? ` Not understood: ${lost.join(', ')}.` : ''}`;
  }
  const need = async () => { if (!words) { await prepare(); arrange(); } if (timer) { clearTimeout(timer); if ($('note').value.trim() && !wishes_.length) understand(); } };
  const said = ({ done, missed }) => `${done.length ? `Changed: ${done.join('; ')}.` : 'Nothing was changed.'}${missed.length ? ` Not done: ${missed.join('; ')}.` : ''}`;
  $('try').onclick = () => press(async () => { await need(); say(`${said(use())} Press Make and place on timeline when it looks right.`); });
  $('redo').onclick = () => press(async () => { await need(); const r = use(); if (!r.done.length) { say(said(r)); return; } await make(); say(`${said(r)} ${document.querySelector('#status span').textContent} Your earlier version is still there, so you can compare them.`); }).then(list); // busy() puts the buttons back as they were
  $('undo').onclick = () => busy(async () => {
    const p = past.pop(); if (!p) return; tune = p.tune; kept.colours = JSON.parse(p.colours); wishes.clear(); p.wishes.forEach((v, k) => wishes.set(k, v)); words = p.words; $('pauses').value = kept.pauses = p.pauses; $('ending').checked = p.ending; keep(); choose(p.now);
    if (past.length || from) remember(false); else { store.examples = store.examples.filter(e => e.id !== id); guess = undefined; save(); } $('undo').hidden = !past.length; show(); say('The last feedback was undone in the plan. Press Make and place on timeline to make the reel this way.');
  });
  $('like').onclick = () => busy(async () => { if (!words) throw new Error('Plan or make a reel first, so there is something to like.'); remember(true); say('Learned. Your next reels start from the way this one is made.'); });

  // ---------- what was learned ----------
  function show() {
    const l = tune ? T.list(tune) : [], n = store.examples.length, sum = n ? T.list(Object.fromEntries(T.NAMES.map(k => [k, store.examples.reduce((a, e) => a + (e.tune[k] || 0), 0) / n]))) : [];
    $('tuned').textContent = tune ? l.length ? l.join('. ') + '.' : 'Nothing yet. It is made exactly like the style.' : 'Plan or make a reel first, then tell it what to change.';
    $('learned').textContent = n ? `From ${n} ${n > 1 ? 'reels' : 'reel'}: ${sum.length ? 'you usually want ' + sum.map(s => s[0].toLowerCase() + s.slice(1)).join(', ') : 'you mostly like the styles as they are'}.${store.words.length ? ` It also learned ${store.words.length} of your own ${store.words.length > 1 ? 'phrases' : 'phrase'}.` : ''} It looks at the language, speed and length of each video too, so different videos can start differently.` : 'Nothing yet. It learns from every feedback you use and every reel you like. This stays on your PC.';
    $('unlearn').disabled = !n && !store.words.length;
  }
  $('learn').checked = store.use; $('learn').onchange = () => { store.use = $('learn').checked; save(); };
  let asked = 0; $('unlearn').onclick = () => { const b = $('unlearn'); if (Date.now() - asked > 5000) { asked = Date.now(); b.textContent = 'Press again to forget everything'; setTimeout(() => { b.textContent = 'Forget what it learned'; }, 5000); return; } store.examples = []; store.words = []; guess = undefined; net = null; asked = 0; save(); b.textContent = 'Forget what it learned'; show(); say('Forgotten. New reels start from the style as it is.'); };
  return { tune: () => tune, fresh, begin, note, shown: show, show, understand, tell, store };
})();
