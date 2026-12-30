// Which clip to look for, from the words alone: a script to sentences, a sentence to search words (English and Nepali), and the best of what a site answers.
(function (root) {
  const D = root.Director, S = root.Script, DEV = /[\u0900-\u097f]/, ENDS = /[.?!।…]["”']?$/u;
  // What a camera would show for each icon of director.js. A * first: a vague idea, used when nothing better is said
  const SHOW = Object.fromEntries(`graduation-cap graduation ceremony students|university graduate
    book-open student studying books|reading book library
    school university campus students|classroom students
    notebook-pen writing in notebook|taking notes
    pencil student writing exam|exam classroom
    languages people talking conversation|language class
    award certificate award|receiving award
    trophy winner celebrating trophy|team celebrating success
    badge-check *handshake agreement|approved stamp
    clipboard-check checklist clipboard|filling form
    file-text signing documents|paperwork desk
    id-card passport|passport stamp
    plane airplane takeoff|plane flying|airplane window
    globe *earth from space|world map
    map-pin city street map|office building entrance
    luggage packing suitcase|suitcase airport
    building-2 modern office building|city skyline
    landmark bank building|government building
    flag mountain summit hiker|runner finish line
    mountain himalaya mountains|mountain landscape
    banknote counting money cash|money cash
    wallet wallet money|budget planning
    credit-card credit card payment|paying by card
    piggy-bank saving money coins|coins jar
    shopping-cart shopping store|online shopping
    gift opening gift box|gift box
    tag price tag shop|store sale
    trending-up *business growth chart|stock market chart
    chart-column-increasing data charts screen|business analytics
    clock clock time lapse|clock ticking
    calendar calendar planning|writing in calendar
    hourglass hourglass sand|people waiting
    user *person walking city|portrait person
    users group of friends|team meeting
    briefcase people working office|job interview
    handshake business handshake|people helping
    megaphone digital marketing|social media marketing
    message-circle texting on phone|people talking
    phone talking on phone|phone call
    mail typing email laptop|email laptop
    bell phone notification|smartphone screen
    mic podcast microphone|person speaking microphone
    video filming video camera|content creator filming
    camera photographer camera|taking photo
    image *photo editing|photographs
    music headphones music|playing guitar
    thumbs-up *thumbs up|happy person
    heart love couple|family hug
    star *night sky stars|happy customer
    eye *close up eye|person watching screen
    search searching laptop|typing keyboard
    link *typing on laptop|website screen
    download *using smartphone|using laptop
    laptop working on laptop|laptop typing
    smartphone using smartphone|scrolling phone
    code programming code screen|developer coding
    bot robot technology|artificial intelligence
    brain thinking person|person thinking window
    lightbulb light bulb idea|creative team ideas
    settings *machine gears|factory machine
    shield-check *security guard|padlock security
    lock padlock security|data security
    key keys door|unlocking door
    scissors video editing computer|cutting scissors
    clapperboard film set|movie camera
    palette graphic designer|painting colors
    sparkles *golden light particles|sunlight nature
    layers *stack of books|abstract layers
    triangle-alert worried person|stressed person
    circle-question-mark confused person|person thinking
    zap *traffic time lapse|lightning storm
    flame fire flames|campfire
    rocket *runner start|rocket launch
    target *archery target|focused person working
    crown chess king|leader team
    stethoscope doctor patient|nurse hospital
    dumbbell gym workout|fitness training
    utensils cooking food|restaurant food
    coffee pouring coffee|morning coffee
    house house home|family home
    bed sleeping bed|bedroom
    sun sunrise|sunny beach
    leaf green nature|farm field
    scale judge court|law books
    store shop market|street market
    hospital hospital corridor|doctor surgery
    car driving car|cars road
    hotel hotel lobby|hotel room
    calculator calculator finance|accounting
    atom science laboratory|scientist microscope
    percent *business chart|calculator finance`.split('\n').map(l => { const m = /^\s*(\S+) (.*)$/.exec(l); return [m[1], { vague: m[2][0] === '*', find: m[2].replace(/^\*/, '').split('|') }]; }));
  const FEEL = { '😂': 'people laughing', '😱': 'shocked person', '🤯': 'surprised person', '😡': 'angry person', '😢': 'sad person', '😊': 'happy people smiling', '😴': 'bored person', '😟': 'stressed person', '🙏': 'namaste greeting', '🎉': 'people celebrating party', '💪': 'strong athlete', '👶': 'baby child', '🐶': 'dog', '🐱': 'cat', '🐐': 'goats', '❄️': 'snow winter', '💍': 'wedding', '⚽': 'football match', '🏏': 'cricket game', '🎮': 'playing video games', '🏃': 'running person', '👗': 'fashion clothes', '💄': 'makeup', '🍕': 'pizza', '🍔': 'burger', '🥟': 'dumplings' };
  const PLACES = Object.entries({ Australia: 'australia sydney melbourne अस्ट्रेलिया', 'South Korea': 'korea seoul कोरिया', Japan: 'japan tokyo जापान', Canada: 'canada toronto क्यानडा', 'New York': 'america usa अमेरिका', London: 'uk england london बेलायत', Malta: 'malta माल्टा', Dubai: 'dubai दुबई', India: 'india भारत', Nepal: 'nepal नेपाल', Kathmandu: 'kathmandu काठमाडौं', Pokhara: 'pokhara पोखरा', Germany: 'germany berlin जर्मनी', Paris: 'france paris फ्रान्स', Italy: 'italy rome इटाली', Finland: 'finland फिनल्याण्ड', Denmark: 'denmark', Portugal: 'portugal पोर्चुगल', Poland: 'poland पोल्याण्ड', Singapore: 'singapore सिंगापुर', Malaysia: 'malaysia मलेसिया', Qatar: 'qatar कतार', China: 'china चीन', Thailand: 'thailand थाइल्याण्ड', Europe: 'europe युरोप', 'New Zealand': 'zealand', Spain: 'spain', Ireland: 'ireland', Sweden: 'sweden', Norway: 'norway', Switzerland: 'switzerland', Cyprus: 'cyprus', Romania: 'romania' }).flatMap(([p, l]) => l.split(' ').map(w => [w, p]));
  // English words that no camera can show
  const DULL = new Set(`one two ten nine eleven twelve twenty thirty forty fifty sixty year years month months week weeks buy able about above across after again against almost along already although always among another around away back became because become before behind being believe below best better between beyond both bring came change choose come comes could deal decide different done down during each early easier easily easy else enough even ever everything exactly explain fact feel feels felt find first follow forget found four free full gets give given gives gone gonna good great half hand happen happens hard having hear hello help helps here high hold honestly hundred imagine important inside instead keep kind knew know known large last late later learn least leave left less level lose lost lots main mark matter maybe mean means method might million mind miss modern moment most move much must name nearly need needs never next nobody none nothing often once open order part past perfect place point possible probably problem quick quite rather reach ready real reason remember result right rule same save second seem seen sent serious seven several shall share short show shows side simple since single small some something sometimes soon start starts step stick still stop such sure tell than thank that thing things think thought three through tips today together told tomorrow tonight took total tried trick true truth turn turns under until used using usually very wait waste wasting watch welcome well went were whole wish with without word words works worse worth wrong yesterday your from scratch faster finish edit everything`.split(/\s+/));
  const place = w => { const p = PLACES.find(([k]) => w === k || k.length > 3 && w.startsWith(k) && w.length <= k.length + (DEV.test(w) ? 4 : 2)); return p && p[1]; };

  // Everything in a phrase that could be shown, best first: { find: [search words], at: word, worth }
  function sights(ws) {
    const out = [];
    ws.forEach((w, at) => {
      const b = D.bare(w.t.replace(/\*/g, '')), more = w.k || /\*/.test(w.t) ? 2 : 0; if (b.length < 3) return;
      const p = place(b); if (p) { out.push({ find: [p + ' city', p], at, worth: 8 + more }); return; }
      if (D.dull(b)) return; const i = D.icon(b), s = i && (/^brand:/.test(i) ? { find: ['social media phone', 'scrolling phone'] } : SHOW[i]);
      if (s) out.push({ find: s.find, at, worth: (s.vague ? 2 : 6) + more }); const f = FEEL[D.emoji(b)]; if (f && !i) out.push({ find: [f], at, worth: 5 + more });
      if (!s && !f && !DEV.test(b) && /^[a-z-]{4,}$/.test(b) && !DULL.has(b) && !/(ly|ing|ed|n't)$/.test(b)) out.push({ find: [b], at, worth: 3 + more });
    });
    return out.sort((a, b) => b.worth - a.worth || a.at - b.at);
  }
  // The searches for a phrase, best first. turn: how many times the same idea came before, so that it looks different each time
  function searches(ws, cue, theme, turn = {}) {
    if (cue) return { list: [cue, cue.split(/\s+/).filter(w => !D.dull(D.bare(w))).slice(0, 2).join(' ') || cue, cue.split(/\s+/).find(w => !D.dull(D.bare(w))) || cue].filter((x, i, a) => a.indexOf(x) === i), at: 0, sure: true };
    const all = sights(ws), top = all[0], list = [], add = s => { const k = s.find[0], n = turn[k] || 0; if (s === top) turn[k] = n + 1; s.find.forEach((_, i) => { const f = s.find[(i + n) % s.find.length]; if (!list.includes(f)) list.push(f); }); };
    all.slice(0, 3).forEach(add); if (theme && (!top || top.worth < 3)) add(theme); if (!list.length) list.push('people walking city', 'city time lapse');
    return { list, at: top ? top.at : 0, sure: !!top && top.worth >= 3 };
  }
  const theme = phrases => { const n = new Map(); phrases.forEach(ws => sights(ws).filter(s => s.worth >= 5).forEach(s => { const o = n.get(s.find[0]) || { s, n: 0 }; o.n += s.worth; n.set(s.find[0], o); })); return [...n.values()].sort((a, b) => b.n - a.n).map(o => o.s)[0] || null; };

  // A script to [{ text, cues }]. [airport at night] is what to show for the sentence after it, or for the last one when nothing follows
  function script(text) {
    const out = []; let cues = [];
    S.spoken(text.replace(/\[(?!\s*\d{1,2}:)([^\]\n]+)\]/g, (m, c) => ` \u0001${c.trim().replace(/\s+/g, '\u0002')}\u0001 `)).split('\n').forEach(line => {
      let now = []; const end = () => { const t = now.join(' '); if (S.split(t).length) { out.push({ text: t, cues }); cues = []; } now = []; };
      line.split(/\s+/).filter(Boolean).forEach(w => { if (w[0] === '\u0001') { if (now.length) end(); const c = w.replace(/\u0001/g, '').replace(/\u0002/g, ' ').replace(/^(show|clip|video|b-?roll|scene)\s*[:=-]\s*/i, ''); if (c) cues.push(c); } else { now.push(w); if (ENDS.test(w)) end(); } }); end();
    });
    if (cues.length && out.length) out[out.length - 1].cues = out[out.length - 1].cues.concat(cues); return out;
  }
  // Words with times to scenes of at most `most` seconds: { words, from, to, cue }. A cut falls between two sentences, or inside a long one where it is best heard
  function scenes(words, sentences, most, length) {
    const out = [], count = sentences.map(x => S.split(x.text.replace(/\*/g, '')).length), all = count.reduce((a, b) => a + b, 0), ends = []; count.reduce((a, n, i) => { ends[i] = Math.round((a + n) * words.length / all); return a + n; }, 0);
    sentences.forEach((x, i) => {
      const ws = words.slice(i ? ends[i - 1] : 0, ends[i]); if (!ws.length) return; const time = ws[ws.length - 1].e - ws[0].s, n = Math.min(ws.length, Math.max(x.cues.length, Math.ceil(time / most - 0.15), 1)), cuts = [0];
      for (let k = 1; k < n; k++) { const want = ws[0].s + time * k / n; let best = -1, cost = 1e9; for (let j = cuts[k - 1] + 1; j <= ws.length - (n - k); j++) { const c = Math.abs(ws[j].s - want) - (/[,;:—–-]$/.test(ws[j - 1].t) ? 0.8 : 0) - Math.min(0.4, ws[j].s - ws[j - 1].e); if (c < cost) { cost = c; best = j; } } cuts.push(best); }
      cuts.forEach((a, k) => out.push({ words: ws.slice(a, cuts[k + 1] === undefined ? ws.length : cuts[k + 1]), cue: x.cues.length ? x.cues[Math.min(x.cues.length - 1, Math.floor(k * x.cues.length / n))] : '' }));
    });
    out.forEach((s, i) => { const next = out[i + 1], end = s.words[s.words.length - 1].e; s.from = i ? out[i - 1].to : 0; s.to = next ? (end + next.words[0].s) / 2 : length; }); return out;
  }
  // The moments of a talking video worth a clip: never at the very start, at least `every` seconds apart
  function spots(words, every) {
    const phrases = []; let p = null; words.forEach(w => { const q = p && p[p.length - 1]; if (!q || ENDS.test(q.t) || w.s - q.e > 0.6 || w.e - p[0].s > 7) phrases.push(p = [w]); else p.push(w); });
    const t = theme(phrases), turn = {}, end = words.length ? words[words.length - 1].e : 0, found = phrases.map(ws => ({ ws, top: sights(ws)[0] })).filter(x => x.top && x.top.worth >= 3 && x.ws[x.top.at].s > 2.2 && x.ws[x.top.at].s < end - 1.5).sort((a, b) => b.top.worth - a.top.worth), out = [];
    found.forEach(x => { const s = x.ws[x.top.at].s; if (out.every(o => Math.abs(o.s - s) >= every)) out.push({ words: x.ws, s, word: x.ws[x.top.at].id }); });
    return out.sort((a, b) => a.s - b.s).map(o => Object.assign(o, { find: searches(o.words, '', t, turn) }));
  }
  // What a site answered, best first: long enough, close to the shape of the reel, sharp, not used before. The site's own order counts most
  // The open sites answer with anything that has one of the words somewhere, so there the title has to name the thing itself, and a plain title beats a long one
  const LOOSE = new Set('people person working travel using happy young beautiful close up view time lapse home modern shop customer day group friends street landscape nature window screen stamp ceremony'.split(' ')), root_ = w => w.replace(/(ies)$/, 'y').replace(/(ing|es|s)$/, '');
  function near(name, q) { const n = name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2).map(root_), all = q.toLowerCase().split(/\s+/), own = all.filter(w => !LOOSE.has(w)), hit = l => l.map(root_).filter(w => w.length > 2 && n.some(x => x === w || w.length > 3 && x.startsWith(w))).length; return !hit(own.length ? own : all) ? 0 : (hit(all) / all.length + hit(all) / Math.max(1, n.length)) / 2; }
  // News, politics, violence and copied television are on the open sites too. They never go into someone's reel by themselves
  const NEWS = /\b(president|minister|senat\w*|congress|parliament|white house|trump|biden|obama|clinton|nixon|bush|putin|modi|election|campaign|protest\w*|riot\w*|police|deput(y|ies)|sheriff|arrest\w*|caught|steal\w*|theft|robbe\w*|suspect|assailant|victim\w*|murder\w*|kill\w*|dead|death|die[sd]?|stab\w*|shoot(s|er|ings?)?|shot dead|gun\w*|weapon\w*|bomb\w*|missile\w*|airstrike\w*|attack\w*|war|army|military|soldier\w*|troops|marines?|navy|air force|air base|terror\w*|crash\w*|accident|disaster|wreck\w*|wildfire|burns?|flight \d+|crisis|intelligence service|execution|funeral|autopsy|surgery|nud[ei]\w*|naked|sex\w*|porn\w*|trailer|episode|season \d+|netflix|hbo|disney|max|bbc|cnn|fox news|tv|movie|film clip|darpa|briefing|ceremony of|speech)\b|\(\d{6,7}\)/i; // (962279): the numbering of military press films
  const fine = name => !NEWS.test(name);
  function rank(list, { need, W, H, used, q = '' }) {
    if (q) list = list.filter(x => !x.open || fine(x.full || x.name) && near(x.name, q) >= 0.45 && !(Math.min(x.w, x.h) < 700));
    const want = W / H, cost = (x, i) => i * (q && x.open ? 0.1 : 0.35) + (q && x.open ? 5 * (1 - near(x.name, q)) : 0) + (x.length && x.length < need ? 4 : 0) + (x.length > 240 ? 2 : 0) + (x.w && x.h ? Math.min(3, Math.abs(Math.log(x.w / x.h / want)) * 1.3) + (Math.min(x.w, x.h) < 700 ? 3 : 0) : 1);
    return list.filter(x => !used.has(x.link)).map((x, i) => [cost(x, i), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  // The smallest of a clip's files that fills the reel without getting very soft (a wide 1080p clip in an upright reel is just enough); when none does, the largest up to 4K
  function file(files, W, H) {
    const fit = f => Math.max(W / f.w, H / f.h), ok = files.filter(f => f.url && f.w && f.h && Math.max(f.w, f.h) <= 4096), good = ok.filter(f => fit(f) <= 1.8).sort((a, b) => a.w * a.h - b.w * b.h); return good[0] || ok.sort((a, b) => b.w * b.h - a.w * a.h)[0] || files.find(f => f.url);
  }
  const romanised = text => { const ws = S.split(text).map(D.bare).filter(w => !DEV.test(w)), NE = /^(cha|chha|chan|xa|xu|chu|chhu|ko|lai|garna|garne|garnu|garnus|garnuhos|hunchha|huncha|hunxa|bhayo|bhane|tapai|tapaiko|tapaile|hamro|timro|mero|kasari|kina|pani|dherai|ramro|paisa|sakincha|sakinchha)$/; return ws.length > 3 && ws.filter(w => NE.test(w)).length / ws.length > 0.15; }; // Nepali in English letters, which no free voice reads well

  const api = { SHOW, sights, searches, theme, script, scenes, spots, near, fine, rank, file, romanised };
  root.Stock = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? { Script: require('./script.js'), Director: require('./director.js') } : window);
