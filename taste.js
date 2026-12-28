// What the user wants changed, and what they usually want. Two small neural networks that are trained here, on this PC:
// the reader turns a note into a setting and a direction, the taste turns facts about a video into the settings this user ends up with.
(function (root) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), DEV = /[\u0900-\u097f]/;

  // ---------- one network, used twice ----------
  // One hidden layer. samples: { x: [[input, value]], y: [outputs], w: weight }. groups: sizes of the choices (softmax), or none for plain numbers.
  function train(samples, { inputs, hidden, outputs, groups, epochs, rate, decay = 0, drop = 0, seed = 7 }) {
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, A = Float32Array.from({ length: inputs * hidden }, () => (rnd() - 0.5) * (groups ? 0.2 : 0.6)), a0 = new Float32Array(hidden), B = Float32Array.from({ length: hidden * outputs }, () => (rnd() - 0.5) * (groups ? 0.2 : 0.02)), b0 = new Float32Array(outputs);
    const h = new Float32Array(hidden), o = new Float32Array(outputs), back = new Float32Array(hidden);
    const run = x => {
      h.set(a0); for (const [i, v] of x) for (let k = 0, p = i * hidden; k < hidden; k++) h[k] += A[p + k] * v; for (let k = 0; k < hidden; k++) h[k] = Math.tanh(h[k]);
      o.set(b0); for (let k = 0; k < hidden; k++) for (let j = 0, p = k * outputs; j < outputs; j++) o[j] += B[p + j] * h[k];
      let at = 0; for (const n of groups || []) { let top = -1e9, sum = 0; for (let j = at; j < at + n; j++) top = Math.max(top, o[j]); for (let j = at; j < at + n; j++) sum += o[j] = Math.exp(o[j] - top); for (let j = at; j < at + n; j++) o[j] /= sum; at += n; }
      return o;
    };
    const order = samples.map((_, i) => i);
    for (let e = 0; e < epochs; e++) {
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const r = rate * (1 - e / epochs * 0.9);
      for (const i of order) {
        const { y, w = 1 } = samples[i], all = samples[i].x, x = drop ? all.filter(() => rnd() > drop) : all; run(x); back.fill(0);
        for (let j = 0; j < outputs; j++) { const d = (o[j] - y[j]) * w * r; for (let k = 0; k < hidden; k++) { const p = k * outputs + j; back[k] += d * B[p]; B[p] -= d * h[k] + r * decay * B[p]; } b0[j] -= d; }
        for (let k = 0; k < hidden; k++) { const d = back[k] * (1 - h[k] * h[k]); a0[k] -= d; for (const [i2, v] of x) A[i2 * hidden + k] -= d * v; }
      }
    }
    return x => Array.from(run(x));
  }

  // ---------- what can be changed ----------
  // Every setting is a number from -2 to 2, relative to the style: 0 is the style as it is. [name, more, less]
  const KNOBS = { size: ['Size of the words', 'bigger', 'smaller'], place: ['Height of the words', 'higher', 'lower'], words: ['Words at a time', 'more', 'fewer'], pace: ['Cuts', 'faster', 'slower'], zoom: ['Zooms', 'more', 'fewer'], transitions: ['Effects on cuts', 'more', 'fewer'], big: ['Big words and full-screen cards', 'more', 'fewer'], graphics: ['Icons, counters and cards', 'more', 'fewer'], animations: ['Animations', 'more', 'fewer'], music: ['Music', 'louder', 'softer'], effects: ['Sound effects', 'louder', 'softer'], colour: ['Colour look', 'stronger', 'weaker'], bright: ['Picture', 'brighter', 'darker'] };
  const OTHER = { pauses: ['Pauses', 'keep them', 'cut them out'], ending: ['Last card', 'show it', 'leave it out'], length: ['Length of the reel', 'longer', 'shorter'] };
  const NAMES = Object.keys(KNOBS), TOPICS = NAMES.concat(Object.keys(OTHER), 'none'), WAYS = ['more', 'less', 'off', 'keep'], OFF = ['zoom', 'transitions', 'big', 'graphics', 'animations', 'music', 'effects', 'colour', 'ending', 'pauses'];

  // ---------- the reader ----------
  // What each thing is called, and its words for more and for less. The network sees these in many sentences, and letter groups let it read other spellings.
  const say = s => s.split('|');
  const TALK = {
    size: [say('captions|caption|words|text|subtitles|letters|font|font size|caption size|akshar|sabda|क्याप्सन|अक्षर|शब्द'), say('big|bigger|large|larger|huge|thulo|thula|ठूलो|ठूला'), say('small|smaller|tiny|little|sano|sana|सानो|साना'), 1],
    place: [say('captions|caption|words|text|subtitles|caption position|क्याप्सन|शब्द'), say('high|higher|up|above|raised|mathi|माथि'), say('low|lower|down|below|tala|तल'), 1],
    words: [say('words at a time|words per line|words together|words at once|words on screen|text on screen|text at once|words in one line|ek choti ma sabda|एकैचोटि शब्द'), [], []],
    pace: [say('cuts|cutting|editing|edit|pace|video|reel|speed|rhythm|कट|भिडियो|रिल'), say('fast|faster|quick|quicker|snappy|energetic|chito|छिटो'), say('slow|slower|calm|calmer|boring|bistarai|dhilo|ढिलो|बिस्तारै'), 1],
    zoom: [say('zoom|zooms|zoom in|zooming|zoom effect|camera zoom|camera movement|जुम'), say('strong|stronger|close|closer'), say('weak|weaker|subtle')],
    transitions: [say('transitions|transition|flashes|flash|light leaks|effects between shots|effects on the cuts|transition effects|ट्रान्जिसन'), [], []],
    big: [say('big words|big text behind me|words behind me|text behind the person|full screen cards|giant words|big titles|words behind my head|pachadi ko text|पछाडिको शब्द'), [], []],
    graphics: [say('graphics|icons|icon|counters|pop ups|popups|stickers|emojis|charts|numbers and charts|logos|ग्राफिक्स|आइकन'), [], []],
    animations: [say('animations|animation|motion graphics|moving things behind me|background animation|3d animation|coins and globes|lines moving around me|एनिमेसन'), [], []],
    music: [say('music|song|background music|bgm|music volume|beat|gana|git|संगीत|गाना|गीत|म्युजिक'), say('loud|louder|high|thulo|charko|ठूलो|चर्को'), say('quiet|quieter|soft|softer|low|lower|sano|bistarai|सानो|बिस्तारै')],
    effects: [say('sound effects|sound effect|sfx|sounds|whoosh|whooshes|clicks|hits and pops|effect sound|साउन्ड इफेक्ट|इफेक्टको आवाज'), say('loud|louder|thulo|charko|ठूलो|चर्को'), say('quiet|quieter|soft|softer|low|lower|sano|सानो|बिस्तारै')],
    colour: [say('colour grade|color grade|grading|color grading|colours|colors|saturation|colour look|filter|rang|रङ|कलर'), say('strong|stronger|vivid|saturated|rich|cinematic|gadha|गाढा'), say('weak|weaker|natural|pale|faded|dull|washed out|phikka|फिक्का')],
    bright: [say('picture|image|video|footage|brightness|my face|face|the shot|exposure|anuhar|अनुहार|भिडियो'), say('bright|brighter|light|lighter|ujyalo|उज्यालो'), say('dark|darker|dim|adhyaro|andhyaro|अँध्यारो'), 1],
    pauses: [say('pauses|pause|silence|gaps|silent parts|breaths|breathing room|चुप लागेको भाग'), [], []],
    ending: [say('last card|end card|ending card|outro|contact card|end screen|final card|ending|अन्तिम कार्ड'), [], []],
    length: [say('reel|video|length|duration|total time|भिडियो|रिल'), say('long|longer|lamo|लामो'), say('short|shorter|chhoto|choto|छोटो'), 1],
  };
  // N: the thing, U: a word for more of it, D: a word for less
  const FORMS = {
    more: say('N U|make the N U|make N more U|U N|N too D|the N is too D|the N are too D|N is very D|N are not U enough|not U enough N|i want U N|can you make the N U|N should be U|please N U|N U gara|N U banau|N U garnu|N dherai D bhayo|N dherai D cha|N ali U gara|N U बनाउ|N U गर|N U गर्नुहोस्|N धेरै D भयो|N धेरै D छ|N अलि U|N is not U|N looks D|N a little U|N a bit U|N much U|N way too D|cant hear the N|~more N|~add more N|~add N|~use more N|~increase the N|~not enough N|~there is no N|~i want more N|~need more N|~N thapa|~N badhau|~aru N rakha|~N थप|~N बढाउ|~N राख|~give me N|N is D|N are D|the N is D|the N is D for me|N is a bit D|N looks a bit D|N D bhayo|N D cha|N D छ|N D भयो|N need to be U|N haru U banau|~use more N|~turn up the N|~N haru thapnu|~N haru badhau|~bring back the N|~put in more N|~raise the N|~boost the N|~can hardly hear the N|~i can barely hear the N|~N sunidaina|~N ajhai badhau|~N ko size badhau|~N ajhai thapa|~make the N stand out'),
    less: say('N D|make the N D|make N more D|D N|N too U|the N is too U|the N are too U|N is very U|N are not D enough|i want D N|can you make the N D|N should be D|please N D|N D gara|N D banau|N D garnu|N dherai U bhayo|N dherai U cha|N ali D gara|N D बनाउ|N D गर|N D गर्नुहोस्|N धेरै U भयो|N धेरै U छ|N अलि D|not so U N|N looks too U|N a little D|N a bit D|N much D|N way too U|~less N|~fewer N|~too much N|~too many N|~way too many N|~reduce the N|~reduce N|~so many N|~N ghatau|~N kam gara|~dherai N bhayo|~N dherai bhayo|~N घटाउ|~N कम गर|~धेरै N भयो|~N धेरै भयो|~cut down on N|~N haru ali kam|N is U|N are U|the N is U|the N is U for me|N is a bit U|N looks a bit U|N U bhayo|N U cha|N U छ|N U भयो|N need to be D|N haru D banau|~use fewer N|~use less N|~turn down the N|~turn the N down|~N haru ghatau|~N haru ghataunu|~N haru dherai bhayo|~not so many N|~N haru kam gara|~lower the N|~shrink the N|~bring down the N|~N ali kam gara|~N ko awaz ghatau|~stop so much N|~please less N|~tone down the N'),
    off: say('no N|remove the N|remove all N|remove N|turn off the N|turn off N|delete the N|without N|i dont want N|dont use N|dont add N|stop the N|take out the N|get rid of the N|N hatau|N hataidinu|N chahidaina|N narakha|N हटाउ|N हटाउनुहोस्|N चाहिँदैन|N नराख|mute the N|mute N|switch off the N|N banda gara|N haru hatau|N haru hataunu|N बन्द गर|N बन्द गर्नुहोस्|N हरु हटाउ|kill the N|cut out the N|hide the N|hide N|please no N|no more N|drop the N|stop putting N|stop adding N|N chahiyena|N chaiyena|N chaidaina|N nahalnu|never use N'),
    keep: say('N is good|N are good|i like the N|the N are perfect|the N is perfect|keep the N|love the N|great N|dont change the N|N is nice|N looks great|nice N|N ramro cha|N thik cha|N man paryo|N राम्रो छ|N ठीक छ|N मन पर्यो|dont remove the N|dont remove my N|dont touch the N|N haru ramro cha|N nahatau|N नहटाउ|leave the N'),
  };
  const WHOLE = [ // sentences that say it without naming it
    ['size', 'more', 'cant read the captions|hard to read|i cant see the words|text is not readable|padhna sakdina|captions are not visible|पढ्न सकिएन'], ['pace', 'more', 'it is boring|too boring|more energy|make it more exciting|people will scroll away|feels slow|pattyar lagyo|पट्यार लाग्यो'], ['pace', 'less', 'too many cuts|less cuts|fewer cuts|too jumpy|cuts are too quick|feels rushed|calm it down'], ['pace', 'more', 'more cuts|add more cuts|cut more often|shorter shots'],
    ['words', 'less', 'too much text|too many words|one word at a time|fewer words|less text|less words|show fewer words|dherai text bhayo|धेरै शब्द भयो'], ['words', 'more', 'show the whole sentence|full sentences|longer captions|more words|show more words together'], ['music', 'less', 'cant hear my voice|voice is not clear because of the music|music covers my voice|my voice is too low|mero awaz sunidaina|मेरो आवाज सुनिँदैन'], ['effects', 'less', 'whoosh is annoying|too noisy|sounds are annoying'],
    ['place', 'less', 'captions cover my face|text is on my face|captions are on my mouth|move the captions away from my face|captions are too high on the screen|the text sits too high|anuhar ma caption aayo'], ['place', 'more', 'captions are hidden by the instagram buttons|text is too close to the bottom|move captions up|move the text up|raise the captions|raise the text a bit|lift the words|captions are too low on the screen|the text sits too low|words are low on the screen|caption mathi sara'], ['place', 'less', 'move captions down|move the text down|lower the captions|drop the text down|text tala rakha|caption tala sara'],
    ['pauses', 'more', 'dont remove my pauses|dont remove the pauses|dont cut out the silence|you cut too much|my voice is cut off|words are cut off|keep the pauses|dont cut the pauses|leave the silence|let it breathe'], ['pauses', 'less', 'too much silence|too many pauses|remove the pauses|remove the silence|cut the silence|cut the pauses|no pauses|cut out the pauses|take out the silence|remove silent parts|chup lageko hatau'], ['graphics', 'less', 'too crowded|too busy|too much going on|keep it clean|make it simple|make it minimal|cleaner'], ['bright', 'more', 'cant see my face|i look dark'], ['colour', 'less', 'skin looks orange|make it natural|colours look fake'], ['zoom', 'less', 'camera moves too much|it makes me dizzy|zoom out|too close to my face'],
    ['none', 'keep', 'hello|thanks|thank you|ok|okay|yes|no|please|do something|fix it|i dont know|make it better|change it|good job|nice reel|i like it|love it|perfect|ramro cha|राम्रो छ|dami|it is good|make it viral|like a pro|premium|not good|bad|naramro|re edit|again|try again|what is this|subscribe|follow me|my friend said this|tomorrow|client wants it|send it to me|the weather is nice|who are you|my brother is in kathmandu|please call me later|i will post it today|where is the file|how do i save|this is for a client|the shop opens at ten|she went home|what time is it|open the door|we eat rice|my phone number is new|can you help|see you soon|check your email|he lives in london|buy milk|happy new year|kasto cha|k cha khabar|bholi aaunu|ghar janchu|ke garne|मलाई थाहा छैन|भोलि आउनु|नमस्ते|घर जान्छु'],
  ];
  const SLOTS = 4096, HIDDEN = 28, plain = s => s.toLowerCase().normalize('NFC').replace(/['’`]/g, '').replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim();
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) % SLOTS; };
  function signs(text) { // words, pairs of words and letter groups; long notes do not shout louder
    const w = plain(text).split(' ').filter(Boolean), m = new Map(), put = (k, v) => { const i = hash(k); m.set(i, (m.get(i) || 0) + v); }; w.forEach((x, i) => { put('w' + x, 1); if (i) put('p' + w[i - 1] + ' ' + x, 0.7); const s = `<${x}>`; for (let k = 0; k + 3 <= s.length; k++) put('l' + s.slice(k, k + 3), 0.4); }); const n = Math.sqrt([...m.values()].reduce((a, v) => a + v * v, 0)) || 1; return [...m].map(([i, v]) => [i, v / n * 2.2]);
  }
  const EXTRA = say('please *|* please|* in this reel|* here|can you *|could you *|i think *|* plz|hey *|* thanks|* na|* hai|* hola|* on my phone|* for me|* now|just *|ok *|maybe *|* everywhere|* overall|कृपया *|* है|* न'); // what people say around a wish
  const want = (topic, way) => { const y = new Array(TOPICS.length + WAYS.length).fill(0); y[TOPICS.indexOf(topic)] = 1; y[TOPICS.length + WAYS.indexOf(way)] = 1; return y; };
  function lessons(own = []) { // sentences to learn from, always the same ones
    let seed = 11; const rnd = n => { seed = (seed * 16807) % 2147483647; return seed % n; }, out = [], add = (text, topic, way, w = 1) => { const y = want(topic, way); out.push({ x: signs(text), y, w }); if (rnd(3) === 0) out.push({ x: signs(EXTRA[rnd(EXTRA.length)].replace('*', text)), y, w }); };
    Object.entries(TALK).forEach(([topic, [names, up, down, bare]]) => {
      Object.entries(FORMS).forEach(([way, forms]) => forms.forEach(f => { const loose = f[0] === '~', needs = /\b[UD]\b/.test(f); if (needs && !up.length || loose && !(topic === 'size' && /size|increase|shrink|reduce the/.test(f)) && (topic === 'size' || topic === 'place' || topic === 'bright' || topic === 'length' || topic === 'pace') || /hear|awaz|sunidaina/.test(f) && !/music|effects/.test(topic)) return; for (let k = 0; k < (needs ? 5 : 3); k++) add(f.replace('~', '').replace(/\bN\b/, names[(k * 5 + rnd(names.length)) % names.length]).replace(/\bU\b/, () => up[rnd(up.length)]).replace(/\bD\b/, () => down[rnd(down.length)]), topic, way); }));
      if (bare) [[up, 'more', 'less'], [down, 'less', 'more']].forEach(([list, way, other]) => list.forEach(a => { [a, 'make it ' + a, `make it ${a} please`, a + ' gara', `ali ${a}`, 'a bit ' + a].forEach(t => add(t, topic, way)); ['too ' + a, 'it is too ' + a, `dherai ${a} bhayo`, `धेरै ${a} भयो`].forEach(t => add(t, topic, other)); }));
      names.forEach(n => ['more', 'less', 'off', 'keep'].forEach(way => way === 'off' && add('remove ' + n, topic, way)));
    });
    WHOLE.forEach(([topic, way, list]) => say(list).forEach(t => [t, 'please ' + t, t + ' in this reel'].forEach(s => add(s, topic, way, 1.5))));
    own.forEach(o => { for (let k = 0; k < 6; k++) add(o.text, o.topic, o.way, 2); }); // what the user corrected counts more
    return out;
  }
  // A note about something the panel has never heard of is not guessed at: some word in it has to look like one it knows
  const EMPTY = new Set('the|and|for|are|not|that|this|with|from|have|has|its|per|one|all|dont|cant|you|your|my|me|too|much|many|more|less|please|make|keep|look|looks|like|i|in|on|at|of|to|a|is|it|out|up|down|get|let|will|away|person|people|time|total|lines|parts|part|line|head|full|give|ma|ko'.split('|'));
  const known = own => new Set(Object.values(TALK).flatMap(([n, u, d]) => n.concat(u, d)).concat(WHOLE.filter(w => w[0] !== 'none').flatMap(w => say(w[2])), (own || []).map(o => o.text)).flatMap(t => plain(t).split(' ')).filter(w => w.length > 1 && !EMPTY.has(w)));
  const grams = w => { const s = `<${w}>`, o = []; for (let k = 0; k + 2 <= s.length; k++) o.push(s.slice(k, k + 2)); return o; }, alike = (a, b) => { if (a === b) return 1; if (a.length < 3 || b.length < 3) return 0; const x = [...new Set(grams(a))], y = [...new Set(grams(b))]; return 2 * x.filter(g => y.includes(g)).length / (x.length + y.length); };
  function reader(own) {
    const vocabulary = [...known(own)], heard = text => plain(text).split(' ').some(w => !EMPTY.has(w) && vocabulary.some(v => alike(w, v) >= 0.66)) || WHOLE.some(l => l[0] !== 'none' && say(l[2]).includes(plain(text)));
    const net = train(lessons(own), { inputs: SLOTS, hidden: HIDDEN, outputs: TOPICS.length + WAYS.length, groups: [TOPICS.length, WAYS.length], epochs: 14, rate: 0.12, drop: 0.2 });
    return text => { const o = net(signs(text)), best = (a, n) => { let k = a; for (let i = a; i < a + n; i++) if (o[i] > o[k]) k = i; return [k - a, o[k]]; }, [t, p] = best(0, TOPICS.length), [w, q] = best(TOPICS.length, WAYS.length); if (!heard(text)) return { topic: 'none', way: WAYS[w], sure: 0 }; const topic = TOPICS[t], way = WAYS[w]; return { topic, way: topic === 'pauses' && way === 'off' ? 'less' : topic === 'pauses' && way === 'keep' ? 'more' : way, sure: Math.min(p, q) }; };
  }

  // ---------- a whole note ----------
  const SURE = 0.6; // below this the user is asked
  const INKS = [['#ffd21f', 'yellow|pahelo|paheli|पहेँलो|पहेंलो'], ['#ff2b2b', 'red|rato|रातो'], ['#2f7bff', 'blue|nilo|निलो|नीलो'], ['#25c94b', 'green|hariyo|हरियो'], ['#ff8a1f', 'orange|suntala|सुन्तला'], ['#ff5fa8', 'pink|gulabi|गुलाबी'], ['#9a4dff', 'purple|violet|baijani|बैजनी'], ['#ffffff', 'white|seto|सेतो'], ['#e8bd35', 'gold|golden|sunaulo|सुनौलो'], ['#27c7d9', 'cyan|teal|turquoise']].map(([c, w]) => [c, new RegExp(`(^|\\s)(${w})(\\s|$)`), w.split('|')[0]]);
  const TIME = /(?:\b(?:at|on|around|from)\s+)?(?:(\d{1,2}):(\d{2}(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?|सेकेन्ड)(?![a-z]))(?:\s*(?:ma|mark|मा))?/i;
  // Every part of a note as { text, ... }: a setting (topic, way, by), a colour (ink), a style (style), a word to correct (was, now), praise (like), or nothing (unknown)
  function read(note, net, styles = []) {
    const out = []; let rest = ' ' + note.replace(/\r/g, '') + ' ';
    const Q = `["“”']([^"“”']+)["“”']`, W = `(?:${Q}|(\\S+))`;
    [new RegExp(`(?:change|replace|correct|fix)\\s+(?:the\\s+)?(?:word\\s+)?${W}\\s+(?:to|with|into|by)\\s+${W}`, 'gi'), new RegExp(`${W}\\s+(?:should be|lai|लाई)\\s+${W}(?=\\s+(?:banau|gara|बनाउ|गर))`, 'gi'), new RegExp(`${Q}()\\s+should be\\s+${Q}()`, 'gi')].forEach(re => { rest = rest.replace(re, (all, a, b, c, d) => { const was = (a || b || '').trim(), now = (c || d || '').replace(/[.,;:!?।]+$/, '').trim(); if (!was || !now || !a && !c && (/^(it|this|that|captions?|text|words?|music|the|style|colou?rs?)$/i.test(was) || INKS.some(i => i[1].test(plain(now))) || /^(bigger|smaller|a|the|another|different)$/i.test(now))) return all; out.push({ text: all.trim(), was, now }); return ' . '; }); });
    rest.split(/[,;\n।]|[.!?](?=\s|$)|\s(?:and|but|also|then|ani|tara|plus)\s|\s(?:र|तर|अनि)\s/i).map(s => s.trim()).filter(s => plain(s)).forEach(text => {
      const m = TIME.exec(text), about = m ? text.replace(m[0], ' ') : text, p = plain(about), o = { text }, last = out[out.length - 1];
      if (m && !p) { if (last && last.topic) last.at = null; }
      const style = styles.filter(n => ` ${p} `.includes(` ${plain(n)} `)).sort((a, b) => b.length - a.length)[0], ink = INKS.find(i => i[1].test(p));
      if (style && (/\b(style|use|like|switch|change|try|stail)\b|स्टाइल/.test(p) || p === plain(style))) { out.push(Object.assign(o, { style })); return; }
      if (ink && !/flash|background|leak|skin|face|filter|grade/.test(p) && (p.split(' ').length < 3 || /caption|word|text|letter|colou?r|highlight|rang|make|शब्द|क्याप्सन|रङ|अक्षर/.test(p))) { out.push(Object.assign(o, { ink: ink[0], name: ink[2] })); return; }
      const r = p ? net(p) : { topic: 'none', sure: 0 };
      if (/^(i )?(really )?(like|love) (it|this|this reel|the reel|this one)$|^(it is |its |this is )?(perfect|great|very good|good|nice|awesome|dami|ramro|ramro cha|dami cha|राम्रो छ|दामी)( reel)?$|^nice reel$|^good job$/.test(p)) { out.push(Object.assign(o, { like: true })); return; }
      if (r.topic === 'none' || r.sure < SURE) { out.push(Object.assign(o, { unknown: true })); return; }
      const by = /\b(little|slightly|bit|ali|ali kati|thorai)\b|अलि|थोरै/.test(p) ? 0.5 : /\b(much|way|far|lot|double|really|extremely|ekdam)\b|एकदम/.test(p) && !/\b(too|so|very) (much|many)\b/.test(p) ? 1.6 : 1;
      out.push(Object.assign(o, { topic: r.topic, way: r.way, by, sure: r.sure }, m ? { at: m[1] !== undefined ? +m[1] * 60 + +m[2] : +m[3] } : {}));
    });
    return out;
  }

  // ---------- the settings ----------
  const zero = () => Object.fromEntries(NAMES.map(n => [n, 0]));
  function turn(tune, topic, way, by = 1) { // one wish on top of the settings so far
    const v = tune[topic] || 0, gone = OFF.includes(topic) && v <= -1.9, o = Object.assign({}, tune); if (way === 'keep' || !(topic in KNOBS)) return o;
    o[topic] = way === 'off' ? -2 : way === 'more' ? gone ? 0 : clamp(v + by, -2, 2) : clamp(v - by, OFF.includes(topic) ? -1.7 : -2, 2); if (way === 'less' && gone) o[topic] = -2; return o; // 'less' never switches a thing off
  }
  const told = (topic, v) => { const [name, up, down] = KNOBS[topic], a = Math.abs(v); return `${name}: ${OFF.includes(topic) && v <= -1.9 ? 'none' : `${a < 0.75 ? 'a little ' : a > 1.4 ? 'much ' : ''}${v > 0 ? up : down}`}`; };
  const list = tune => NAMES.filter(n => Math.abs(tune[n] || 0) >= 0.2).map(n => told(n, tune[n]));
  const MENU = { behind: 8, stage: 16, card: 14, icons: 3, number: 5, top: 7 };
  function apply(look, tune) { // the style with these settings
    if (!tune || NAMES.every(n => !tune[n])) return look;
    const t = Object.assign(zero(), tune), o = Object.assign({}, look), gone = n => t[n] <= -1.9, amount = n => gone(n) ? 0 : t[n] < 0 ? 1 + t[n] / 2 : 1 + t[n] / 2; if (look.mix) o.mix = look.mix.map(l => apply(l, tune));
    if (t.size) { const k = 1.2 ** t.size, big = l => Object.assign({}, l, { size: [].concat(l.size).map(s => Math.min(0.62, s * k)) }); if (o.chest) o.chest = o.chest.map(c => c.map(big)); if (o.small) o.small = o.small.map(big); if (o.roll) o.roll = Object.assign({}, o.roll, { lines: o.roll.lines.map(big) }); }
    if (t.size || t.words) { o.wide = Math.round(clamp((look.wide || 20) * 1.25 ** t.words / (t.size > 0 ? 1.12 ** t.size : 1), 6, 40)); o.max = clamp((look.max || 4) + Math.round(t.words * 1.2), 1, 8); }
    if (t.place) o.lift = t.place * 0.06;
    if (t.pace) o.hold = clamp((look.hold || 3) * 0.72 ** t.pace, 0.9, 9);
    if (t.zoom) { const flat = Math.max(...look.zoom) < 1.02, k = amount('zoom'); o.zoom = flat && t.zoom > 0 ? [1, 1 + 0.07 * t.zoom, 1 + 0.03 * t.zoom] : look.zoom.map(z => 1 + (z - 1) * k); o.push = Math.min(0.8, (look.push || 0) * k); }
    if (t.transitions) { const names = (look.cuts || []).filter(Boolean), have = names.length ? names : ['Zoom in'], blank = names.length ? (look.cuts.length - names.length) / names.length : 4, n = Math.round((blank + (t.transitions < 0 ? 1 : 0)) * 2 ** -t.transitions); o.cuts = gone('transitions') || !names.length && t.transitions < 0 ? [''] : have.flatMap(c => new Array(n).fill('').concat(c)); }
    const menu = Object.assign({}, look.menu), often = (names, n) => { if (t[n]) names.forEach(k => { const v = menu[k] === undefined ? MENU[k] : menu[k]; menu[k] = gone(n) || v === false && t[n] < 0.9 ? false : (v || MENU[k]) * 0.6 ** t[n]; }); }; often(['behind', 'stage', 'card'], 'big'); often(['icons', 'number', 'top'], 'graphics'); if (gone('graphics')) menu.list = false; o.menu = menu;
    if (t.animations) o.alive = t.animations; if (t.music) o.bed = gone('music') ? null : t.music * 4;
    if (t.effects) { o.busy = (look.busy || 0) + t.effects * 3; if (t.effects <= -1) o.kit = Object.assign({}, look.kit, { tick: null, click: null }); if (gone('effects')) o.silent = true; }
    if (t.colour) o.strength = clamp((look.strength === undefined ? 0.7 : look.strength) * amount('colour') + (t.colour > 0 ? 0.08 * t.colour : 0), 0, 1); if (t.bright) o.bright = t.bright; return o;
  }

  // ---------- the taste ----------
  const FACTS = 11;
  function facts({ words = [], seconds = 1, W = 9, H = 16, people = true, look }) { // what a video and its style are like, as numbers near -1 to 1
    const n = Math.max(1, words.length), c = /^#/.test(look.a || '') ? [1, 3, 5].map(i => parseInt(look.a.slice(i, i + 2), 16) / 255) : [1, 1, 1], hi = Math.max(...c), lo = Math.min(...c);
    return [clamp((n / Math.max(1, seconds) - 2.4) / 1.5, -1, 1), clamp((seconds - 40) / 40, -1, 1), words.filter(w => DEV.test(w.t)).length / n * 2 - 1, clamp(words.filter(w => /\d|[०-९]/.test(w.t)).length / n * 8, 0, 1), clamp(Math.log2(W / H), -1, 1), people ? 1 : -1, hi, hi ? (hi - lo) / hi : 0, look.mix ? 1 : 0, clamp(((look.max || 4) - 4) / 3, -1, 1), clamp((Math.max(...(look.zoom || [1])) - 1.15) * 5, -1, 1)];
  }
  // examples: { facts, tune, liked }. The style as it is pulls back a little, so that one reel nudges and several decide.
  function taste(examples) {
    const list = examples.slice(-80).filter(e => e.facts.length === FACTS); if (!list.length) return null; const x = f => f.map((v, i) => [i, v]), all = list.reduce((n, e) => n + (e.liked ? 1 : 0.7), 0), calm = 0.7 / list.length;
    const net = train(list.flatMap(e => [{ x: x(e.facts), y: NAMES.map(n => (e.tune[n] || 0) / 2), w: e.liked ? 1 : 0.7 }, { x: x(e.facts), y: NAMES.map(() => 0), w: calm }]), { inputs: FACTS, hidden: 10, outputs: NAMES.length, epochs: Math.round(clamp(9000 / list.length, 160, 1500)), rate: 0.09, decay: 0.0006 });
    return f => { const o = net(x(f)); return Object.fromEntries(NAMES.map((n, i) => { const seen = list.map(e => e.tune[n] || 0).concat(0), v = clamp(o[i] * 2, Math.min(...seen), Math.max(...seen)); return [n, OFF.includes(n) && v < -1.6 && Math.min(...seen) <= -1.9 ? -2 : Math.abs(v) < 0.15 ? 0 : +v.toFixed(2)]; })); };
  }

  root.Taste = { KNOBS, OTHER, NAMES, TOPICS, WAYS, OFF, train, reader, read, turn, told, list, apply, facts, taste, zero };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Taste;
})(typeof window === 'undefined' ? globalThis : window);
