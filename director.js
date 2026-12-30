// Decides what to put on screen from the words alone, the way an editor would. No AI: word lists, numbers, punctuation and pauses.
// Two lanes: every phrase has a word style, and some phrases also bring a graphic.
(function (root) {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), DEV = /[\u0900-\u097F]/;
  const bare = t => t.toLowerCase().normalize('NFC').replace(/’/g, "'").replace(/^[^\p{L}\p{N}$₹रु%]+|[^\p{L}\p{M}\p{N}%]+$/gu, '');
  const set = s => new Set(s.split(/\s+/)), has = (list, w) => list.has(w);

  const STOP = set(`a an the and or but if so of to in on at for from with by is are was were be been am i you he she it we they me my your our their his her its this that these those there here do does did have has had will would can could should just very really also as than then what when where who how why which up out about into over some any each every one get got go going like let let's i'm you're it's that's we're they're isn't aren't only even because while until such own too now more most much many here's there's what's how's who's it'll you'll we'll i'll i've you've we've they've don't see know need want say said says make makes made take takes give gives put use uses used thing things way lot kind actually basically literally able lets
    र छ हो को का की मा ले लाई बाट पनि त नै यो त्यो यी ती म तपाईं तपाई तपाइँ हामी उनी उहाँ हुन्छ छन् थियो भने अनि तर वा कि के गर्न गर्ने गरेर गर्नु भयो भएको हुने जुन यस त्यस अब सबै हुनु छैन गर्नुहोस् हुनुहुन्छ आफ्नो देखि सम्म गरे भन्दा लागि हुन हुनेछ हुनुपर्छ हुँदैन हुँदा हुँदै छु छौ छौं थिए थिइन् सक्छ सक्छन् सक्नुहुन्छ सक्नुहुनेछ सकिन्छ सक्ने सक्नु चाहनुहुन्छ चाहन्छ चाहने भनेर भनेको भन्ने भन्नु भन्नुहुन्छ भन्छन् मध्ये मध्येको त्यसैले किनभने यदि जब तब अझै साथै बारे यहाँ त्यहाँ कुरा गरी गरेको गर्नुहुन्छ गर्छ गर्छन् गर्दै गर्दा गरिन्छ भए भएर भएमा रहेको रहेका पर्छ पर्ने पर्दैन लाग्छ लाग्ने लाग्न दिन्छ दिने दिनुहोस् लिने लिन चाहिँ अरू अरु केही कुनै एउटा अर्को उस उन हाम्रो मेरो सोच्नुहुन्छ सोच्दै अनुसार जस्तै जस्तो त्यस्तो यस्तो कस्तो कुन कहाँ कसरी किन कति कहिले मात्र मात्रै हरू हरु हरूमा हरूको हरूले हरूलाई हरुको हरुमा
    ra cha chha chan ko ka ki ma le lai bata pani ta nai yo tyo tapai tapaiko hami hunchha hunxa xa ho thiyo bhane ani tara garna garne garera bhayo aafno tapaile tapailai tapaisanga garnuhos garnus garnuhunchha garnuhuncha sakincha sakinchha sakchha sakcha saknuhunchha saknuhuncha bhanera bhaneko hunuhunchha hunuhuncha lagi haru mero timro hamro hunechha hunecha chahanuhunchha chahanuhuncha yesko tesko kina kasari kun matra`);
  // Nepali endings come off before a word is looked up: तपाईंको, तपाईंहरूलाई
  const stem = w => w.replace(/(हरू|हरु)?(को|का|की|मा|ले|लाई|बाट|सँग|संग|हरू|हरु)$/, '') || w, dull = w => has(STOP, w) || DEV.test(w) && has(STOP, stem(w));
  const TAIL = set('को का की मा ले लाई बाट सँग संग पनि त नै छ छन् छैन हो भने लागि देखि सम्म मध्ये मध्येको मात्र गर्नुहोस् गर्नुस् हरू हरु हरूमा हरूको हरूले हरूलाई हरुको हरुमा ko ka ki ma le lai bata sanga pani cha chha xa ho bhane lagi garnuhos garnus'); // never the first word of a phrase
  const LEAD = set('र वा कि अनि तर यो त्यो यस त्यस यदि मेरो हाम्रो तपाईंको एउटा कुन सबै धेरै राम्रो नयाँ अब ra wa yo tyo mero hamro tapaiko euta kun ramro dherai naya'); // never the last
  const STRONG = set(`free never stop new best secret worst biggest only always nobody everyone must huge easy fast truth mistake wrong win lose money zero first last today why no not
    फ्री राम्रो नयाँ कहिल्यै सजिलो गल्ती सबैभन्दा आज अहिले एकदम धेरै ठूलो निःशुल्क`);
  const BAD = /^(never|stop|don't|dont|scams?|wrong|mistakes?|risk(s|y)?|problems?|banned|ban|fail(ed|s|ure)?|los(e|es|ing|t)|loss|worst|danger(ous)?|fake|fraud|warning|avoid|refus(e|ed|al)|reject(ed|ion)?|cancel(led)?|shadowban|gone|dead|hate|difficult|hard|गल्ती|समस्या|जोखिम|खतरा|नक्कली|ठगी|नगर्नुहोस्|नगर्नु|रोक|गाह्रो|रिजेक्ट|असफल)/;
  const UP = /^((faster|better|bigger|grow(s|ing|th|n)?|increas(e|es|ed|ing)|more|double[ds]?|triple[ds]?|rise|rising|gain(s|ed)?|higher|boost(s|ed)?|profit(s|able)?|viral|earn(s|ed|ing)?)$|बढ्|बढे|बढाउ|कमाइ|नाफा)/, DOWN = /^((drop(s|ped|ping)?|down|fall(s|ing)?|fell|decreas(e|es|ed|ing)|loss|los(e|ing|t)|crash(ed|es)?|less|lower)$|घट्|घटे|घाटा)/;
  const CTA = { follow: /^(follow|फलो|follo)/, comment: /^(comment|कमेन्ट|कमेन्त)/, subscribe: /^(subscribe|सब्सक्राइब)/, share: /^(share|शेयर|सेयर)/, call: /^(call|phone|contact|सम्पर्क|फोन|कल)/, message: /^(dm|message|inbox|इनबक्स|म्यासेज|मेसेज)/, download: /^(download|डाउनलोड)/, save: /^(save)$/, link: /^(link|लिङ्क|लिंक|website|वेबसाइट)/, visit: /^(visit|join|apply|enrol|enroll|register|book|भर्ना|आवेदन|आउनुहोस्)/ };
  const SEARCH = /^(search(ed|ing)?|google[d]?|type[ds]?|typing|prompts?|खोज|सर्च)/, CHAT = /^(chat|messages?|texted|reply|replied|dm|inbox)$/, NOTE = /^(notifications?|orders?|sales?|sold|payment)$/;
  const UNIT = { time: /^(hours?|hrs?|h|minutes?|mins?|seconds?|secs?|days?|weeks?|months?|years?|yrs?|घण्टा|मिनेट|सेकेन्ड|दिन|हप्ता|महिना|वर्ष|बर्ष|साल)/, pct: /^(percent|per cent|%|प्रतिशत|पर्सेन्ट)/, money: /^(dollars?|rupees?|bucks|usd|npr|rs|रुपैयाँ|रुपिया|डलर|लाख|करोड|lakhs?|crores?|million|billion|thousand|हजार)/, count: /^(views?|followers?|likes?|gpa|marks?|bands?|points?|students?|people|clients?|users?|customers?|subscribers?|जना|विद्यार्थी|भ्युज|फलोअर)/ };
  const ORDER = [/^(first(ly)?|पहिलो|पहिला)$/, /^(second(ly)?|दोस्रो)$/, /^(third(ly)?|तेस्रो)$/, /^(fourth(ly)?|चौथो)$/, /^(fifth(ly)?|पाँचौं)$/], THEN = /^(then|next|finally|lastly|अनि|त्यसपछि|अन्तिममा)$/;
  const TOLD = /(नुहोस्|नुहोला|नुस्|गरौं)$|^(garnuhos|garnus|garnuhola|garum)$/, LEADIN = /^(please|and|just|then|now|so|also|or|a|the|to|me|us|our)$/; // what makes 'follow' a request
  const COUNT = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, 'एक': 1, 'दुई': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'छ': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दश': 10, 'बीस': 20, 'पचास': 50, 'सय': 100 };
  const PLACE = set(`australia korea japan canada america usa uk england malta dubai india nepal kathmandu pokhara germany france italy finland denmark portugal poland singapore malaysia qatar china thailand london sydney melbourne seoul tokyo toronto paris europe zealand spain ireland sweden norway netherlands switzerland cyprus croatia romania hungary
    अस्ट्रेलिया कोरिया जापान क्यानडा अमेरिका बेलायत माल्टा दुबई भारत नेपाल काठमाडौं पोखरा जर्मनी फ्रान्स इटाली फिनल्याण्ड पोर्चुगल पोल्याण्ड सिंगापुर मलेसिया कतार चीन थाइल्याण्ड युरोप`);
  // icon: the words that bring it. A word matches when it starts with one of these (four letters or more), so plurals and Nepali endings work.
  const ICON = Object.entries({
    'graduation-cap': 'graduat degree bachelor master diploma student scholarship डिग्री ब्याचलर मास्टर विद्यार्थी छात्रवृत्ति', 'book-open': 'padhai padhna padhne kitab book books study studies learn course lesson subject syllabus पढाइ पढ्न पढ्ने किताब कोर्स अध्ययन विषय', school: 'bidyalaya vidyalaya school university college campus class classes teacher स्कूल विद्यालय विश्वविद्यालय कलेज क्याम्पस कक्षा शिक्षक', 'notebook-pen': 'notes writing essay homework नोट', pencil: 'exam test quiz pencil परीक्षा जाँच', languages: 'language ielts english translat toefl भाषा अंग्रेजी', award: 'certificate award certified प्रमाणपत्र', trophy: 'jitna saphal safal winner winning champion success trophy victory जित सफल सफलता', 'badge-check': 'verified approved accepted guarantee genuine स्वीकृत', 'clipboard-check': 'requirement checklist eligib criteria योग्यता मापदण्ड', 'file-text': 'document paper papers application form resume file कागजात फारम आवेदन', 'id-card': 'visa passport license identity भिसा पासपोर्ट राहदानी',
    plane: 'bidesh videsh yatra abroad flight travel trip plane immigration migrate fly विदेश यात्रा उडान', globe: 'desh sansar world global international country countries website internet संसार विश्व देश अन्तर्राष्ट्रिय', 'map-pin': 'location address office near place ठेगाना कार्यालय अफिस', luggage: 'luggage baggage packing', 'building-2': 'company business office city agency firm कम्पनी व्यवसाय सहर शहर', landmark: 'bank government embassy history बैंक सरकार दूतावास', flag: 'lakshya goal milestone achieve लक्ष्य', mountain: 'mountain everest himal हिमाल पहाड', 
    banknote: 'paisa talab kharcha money cash salary income fee fees cost price pay paid पैसा तलब आम्दानी शुल्क खर्च', wallet: 'wallet budget savings', 'credit-card': 'payment card subscription भुक्तानी', 'piggy-bank': 'saving savings invest investment लगानी बचत', 'shopping-cart': 'shop shopping store buy purchase किन्न पसल', gift: 'upahar gift bonus surprise offer discount उपहार अफर छुट', tag: 'price sale deal मूल्य', 'trending-up': 'growth growing increase trend trending viral वृद्धि', 'chart-column-increasing': 'data statistics results analytics report stats नतिजा तथ्याङ्क',
    clock: 'samaya chhito time hour hours minute late early quick quickly समय घण्टा चाँडो ढिलो', calendar: 'date month week schedule deadline intake calendar sunday monday friday saturday february मिति महिना हप्ता आइतबार सोमबार शुक्रबार', hourglass: 'wait waiting patience gap पर्ख प्रतीक्षा', user: 'person someone myself yourself client मान्छे व्यक्ति', users: 'manche manchhe saathi sathi pariwar people team audience friends everyone community family followers group मान्छेहरू साथी परिवार टोली समूह', briefcase: 'kaam jagir rojgar job jobs work career profession employ काम जागिर रोजगार पेशा', handshake: 'sahayog biswas partner partnership deal agreement trust together help support सम्झौता सहयोग विश्वास मद्दत', megaphone: 'marketing announce advertis promote brand branding ads विज्ञापन प्रचार',
    'message-circle': 'message chat comment conversation reply सन्देश कुरा', phone: 'samparka phone call calling contact number फोन सम्पर्क', mail: 'email mail newsletter इमेल', bell: 'notification reminder alert', mic: 'podcast voice speak speaking microphone interview आवाज बोल्न', video: 'video videos footage filming भिडियो', camera: 'camera photo photos photography picture shoot क्यामेरा फोटो', image: 'image images thumbnail', music: 'music song songs audio sound सङ्गीत गीत', 'thumbs-up': 'like likes great good recommend राम्रो', heart: 'maya love heart care loved माया मन', star: 'star review rating favourite favorite quality premium best उत्कृष्ट', eye: 'herna hernus view views watch watching attention see look हेर्न हेर्नुहोस्', search: 'search find research google खोज्न खोजी', link: 'link links bio', download: 'download template free',
    laptop: 'laptop computer online software कम्प्युटर अनलाइन', smartphone: 'mobile app apps screen मोबाइल', code: 'code coding programming developer', bot: 'robot automation chatbot chatgpt claude artificial', brain: 'brain mind think thinking mindset idea ideas smart दिमाग सोच', lightbulb: 'upaya idea tips trick solution solve creative hack उपाय समाधान सुझाव', settings: 'setting settings process system algorithm tool tools प्रक्रिया', 'shield-check': 'safe security secure protect insurance trusted सुरक्षा सुरक्षित', lock: 'privacy private locked password secret गोप्य', key: 'unlock access चाबी', scissors: 'editing edit editor cutting', clapperboard: 'movie cinema film content reel reels', palette: 'design designer color colour colors', sparkles: 'magic beautiful amazing incredible', layers: 'layer layers level levels stack',
    'triangle-alert': 'galti samasya khatara warning danger risk scam problem mistake wrong careful गल्ती समस्या खतरा जोखिम', 'circle-question-mark': 'prashna question questions confused doubt प्रश्न सोध्न', zap: 'energy power fast speed instantly छिटो', flame: 'fire burn', rocket: 'launch start startup boost सुरु', target: 'target focus focused strategy ध्यान', crown: 'king queen leader number-one', stethoscope: 'doctor nurse nursing medical health hospital clinic treatment डाक्टर स्वास्थ्य अस्पताल नर्स', dumbbell: 'gym fitness workout exercise व्यायाम', utensils: 'khana food eating restaurant lunch dinner cooking खाना', coffee: 'chiya coffee morning breakfast कफी चिया', house: 'ghar home house rent property घर', bed: 'sleep hostel accommodation tired सुत्न होस्टेल', sun: 'summer sunny घाम', leaf: 'nature natural green organic कृषि', scale: 'legal court rights justice कानुन', store: 'shopkeeper market बजार', hospital: 'surgery patient बिरामी', car: 'gaadi driving vehicle गाडी', hotel: 'hotel होटल', calculator: 'maths math calculate गणित हिसाब', atom: 'science physics chemistry विज्ञान', percent: 'percent percentage प्रतिशत',
  }).flatMap(([icon, words]) => words.split(' ').map(w => [w, icon]));
  // The emoji of each icon, then words that bring an emoji only
  const EMOJI = Object.fromEntries(`graduation-cap 🎓 book-open 📖 school 🏫 notebook-pen 📝 pencil ✏️ languages 🗣️ award 🏅 trophy 🏆 badge-check ✅ clipboard-check 📋 file-text 📄 id-card 🛂 plane ✈️ globe 🌍 map-pin 📍 luggage 🧳 building-2 🏢 landmark 🏛️ flag 🏁 mountain 🏔️ banknote 💰 wallet 👛 credit-card 💳 piggy-bank 🐷 shopping-cart 🛒 gift 🎁 tag 🏷️ trending-up 📈 chart-column-increasing 📊
    clock ⏰ calendar 📅 hourglass ⏳ user 🙋 users 👥 briefcase 💼 handshake 🤝 megaphone 📣 message-circle 💬 phone 📞 mail 📧 bell 🔔 mic 🎙️ video 🎥 camera 📷 image 🖼️ music 🎵 thumbs-up 👍 heart ❤️ star ⭐ eye 👀 search 🔍 link 🔗 download 📥 laptop 💻 smartphone 📱 code ⌨️ bot 🤖 brain 🧠 lightbulb 💡 settings ⚙️ shield-check 🛡️ lock 🔒 key 🔑 scissors ✂️ clapperboard 🎬 palette 🎨 sparkles ✨ layers 📚
    triangle-alert ⚠️ circle-question-mark ❓ zap ⚡ flame 🔥 rocket 🚀 target 🎯 crown 👑 stethoscope 🩺 dumbbell 🏋️ utensils 🍽️ coffee ☕ house 🏠 bed 🛏️ sun ☀️ leaf 🌿 scale ⚖️ store 🏪 hospital 🏥 car 🚗 hotel 🏨 calculator 🧮 atom 🔬 percent 💯`.trim().split(/\s+/).reduce((o, x, i, l) => { if (i % 2) o.push([l[i - 1], x]); return o; }, []));
  const FEEL = Object.entries({ '😂': 'laugh laughing funny hilarious haha joke हाँसो हाँस्न hasna', '😍': 'gorgeous stunning adore', '😱': 'shock shocked shocking scary unbelievable अचम्म achamma', '🤯': 'crazy insane mindblowing पागल', '😡': 'angry anger hate furious रिस risaune', '😢': 'crying tears heartbroken दुःखी दुखी रुन dukhi', '😊': 'happy smile smiling खुसी khusi', '😴': 'boring bored sleepy lazy अल्छी alchi',
    '😟': 'worry worried stress stressed tension anxious anxiety चिन्ता टेन्सन chinta', '😎': 'cool stylish', '🙏': 'thank thanks please namaste धन्यवाद नमस्ते कृपया dhanyabad dhanyabaad', '🎉': 'congratulations congrats celebrate celebration party birthday बधाई जन्मदिन badhai', '💪': 'strong strength powerful muscle बलियो baliyo', '❌': 'never avoid reject rejected refused banned गलत असफल', '✅': 'correct done complete completed ready सही पक्का sahi pakka', '👇': 'below', '👆': 'click swipe',
    '👶': 'baby babies kids children बच्चा bachcha', '🐶': 'dog dogs puppy कुकुर kukur', '🐱': 'cat cats kitten बिरालो biralo', '🐐': 'goat goats बाख्रा bakhra', '❄️': 'cold snow winter freezing चिसो chiso', '💀': 'dead death dying killed', '💍': 'wedding marry marriage married विवाह बिहे bihe', '⚽': 'football soccer फुटबल', '🏏': 'cricket क्रिकेट', '🎮': 'game games gaming gamer', '🏃': 'running runner', '👗': 'dress fashion clothes outfit लुगा luga', '💄': 'makeup lipstick', '🍕': 'pizza', '🍔': 'burger', '🥟': 'momo मम' }).flatMap(([e, words]) => words.split(' ').map(w => [w, e]));
  const BRANDS = 'instagram youtube tiktok facebook whatsapp messenger google telegram viber spotify netflix apple android github paypal zoom discord snapchat pinterest threads gmail notion figma wordpress shopify duolingo claude'.split(' ');
  const BRAND_WORDS = { insta: 'instagram', 'इन्स्टाग्राम': 'instagram', 'युट्युब': 'youtube', 'टिकटक': 'tiktok', 'फेसबुक': 'facebook', 'गुगल': 'google', 'भाइबर': 'viber', 'ह्वाट्सएप': 'whatsapp' };

  const nearest = (list, w) => { let best = null; list.forEach(([k, name]) => { if ((w === k || k.length >= 4 && w.startsWith(k) && w.length <= k.length + (DEV.test(w) ? 5 : 4)) && (!best || k.length > best[0].length)) best = [k, name]; }); return best && best[1]; };
  const emoji = w => nearest(FEEL, w) || EMOJI[icon(w)] || null;
  // Captions with their emoji: one typed as a word of its own, or with auto the strongest word that has one, never the same twice running. heard(w) gives the word as it was before Roman letters
  const TYPED = /^\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]*$/u;
  function dress(caps, auto, heard = w => w.t) {
    let last = ''; const typed = caps.map(c => c.words.length > 1 ? c.words.find(w => TYPED.test(w.t)) : null);
    typed.forEach((w, i) => { // one that slipped into the next caption goes back to the word it was typed after
      const before = i && caps[i - 1].words, end = before && before[before.length - 1]; if (!w || w !== caps[i].words[0] || !end || w.s - end.e > 0.3) return;
      if (!typed[i - 1]) typed[i - 1] = { t: w.t, s: end.s }; typed[i] = null;
    });
    return caps.map((c, i) => {
      const words = c.words.filter(w => !TYPED.test(w.t)); let e = null;
      if (words.length && words.length < c.words.length) { const k = words.indexOf(c.words[c.key]); c = Object.assign({}, c, { words, key: k < 0 ? root.Captions.keyIndex(words) : k }); }
      if (typed[i]) e = { t: typed[i].t, s: typed[i].s };
      else if (auto) for (const w of [c.words[c.key], ...c.words]) { const t = emoji(bare(heard(w))); if (t && t !== last) { e = { t, s: w.s }; break; } }
      if (!e) return c; last = e.t; return Object.assign({}, c, { emoji: e });
    });
  }
  function icon(w) { // 'brand:instagram', 'clock' or null
    if (w.length < 3 || dull(w)) return null;
    const b = BRANDS.find(x => w === x || w === x + "'s") || Object.entries(BRAND_WORDS).filter(([k]) => w.startsWith(k)).map(e => e[1])[0]; if (b) return 'brand:' + b;
    return nearest(ICON, w);
  }
  const digits = s => s.replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d));
  const number = t => { const m = /-?\d[\d,]*(\.\d+)?/.exec(digits(t)); return m ? parseFloat(m[0].replace(/,/g, '')) : null; };

  // ---------- phrases ----------
  const FILL = /^(um+|uh+|erm+|hmm+|aa+|अँ+|उम्+)[,.…]*$/i, ENDS = /[.?!।…]["”']?$/u, PAUSE = /[,;:—–-]["”']?$/u;
  // A star before a word makes it the key word: "this is *free*"
  function mark(words) { return words.filter(w => !FILL.test(w.t.trim())).map(w => /^\*|\*[.,!?।]*$/.test(w.t) && w.t.length > 1 ? Object.assign({}, w, { t: w.t.replace(/\*/g, ''), k: true }) : w); }
  function groups(words, max = 4, wide = 20) {
    if (words.some(w => w.first !== undefined)) return words.reduce((o, w) => { if (w.first || !o.length) o.push([w]); else o[o.length - 1].push(w); return o; }, []);
    const out = []; let part = [];
    const flush = () => { // the cheapest way to split one sentence into short phrases
      const n = part.length; if (!n) return; const cost = [0], from = [0];
      for (let i = 1; i <= n; i++) { cost[i] = Infinity;
        for (let j = Math.max(0, i - max - 2); j < i; j++) {
          const g = part.slice(j, i), last = bare(g[g.length - 1].t), next = part[i], chars = g.reduce((a, w) => a + w.t.replace(/\p{M}/gu, '').length + 1, -1), gap = next ? next.s - g[g.length - 1].e : 1, stay = g[g.length - 1].e - g[0].s + clamp(gap, 0, 0.2); if (g.length > max && (stay > 1.1 || g.length > max + 1) && (chars > wide * 0.85 || g.length > max + 1) && !(g.length === max + 2 && stay < 1)) continue; // one more when they are short, one or two more when they are said fast
          let c = 1 + 0.35 * Math.max(0, 2 - g.length) + Math.max(0, g.length - max) * 0.5 + (g.length === 1 && n > 1 && dull(last) ? 1.5 : 0) + (chars > wide ? (chars - wide) * 0.5 : 0) + Math.max(0, g[g.length - 1].e - g[0].s - 2.2) * 2 + Math.max(0, 0.6 - stay) * 5; // long enough to read
          if (next) { const stop = PAUSE.test(g[g.length - 1].t); if (has(TAIL, bare(next.t))) c += 2.5; if (!stop && (has(LEAD, last) || dull(last) && !DEV.test(last) && !has(TAIL, last))) c += 0.9; if ((number(last) !== null || COUNT[last]) && Object.values(UNIT).some(u => u.test(bare(next.t)))) c += 5; c -= Math.min(1.4, Math.max(0, gap) * 3) + (PAUSE.test(g[g.length - 1].t) ? 1.2 : 0); }
          for (let k = j + 1; k < i; k++) c += Math.max(0, part[k].s - part[k - 1].e - 0.12) * 4 + (PAUSE.test(part[k - 1].t) ? 1.2 : 0); // no long pause inside a phrase
          if (cost[j] + c < cost[i]) { cost[i] = cost[j] + c; from[i] = j; }
        } }
      const cut = []; for (let i = n; i; i = from[i]) cut.unshift(part.slice(from[i], i)); out.push(...cut); part = [];
    };
    words.forEach((w, i) => { if (i && w.s - words[i - 1].e > 0.55) flush(); part.push(w); if (ENDS.test(w.t)) flush(); });
    flush(); return out;
  }
  // The phrases are settled on the raw video, where the pauses still are, so that no cut lands inside one
  function phrases(words, look) {
    const list = mark(words), out = [];
    new Set(list.map(w => w.clip)).forEach(c => groups(list.filter(w => w.clip === c), look.max, look.wide).forEach(g => g.forEach((w, i) => out.push(Object.assign({}, w, { first: !i })))));
    return out;
  }
  function key(words) {
    const mixed = words.some(w => DEV.test(w.t)) && words.some(w => !DEV.test(w.t)), shout = words.every(w => w.t === w.t.toUpperCase()); let best = 0, top = -99;
    words.forEach((w, i) => {
      const b = bare(w.t); let s = Math.min(b.length, 10) * 0.3 + (i === words.length - 1 ? 0.6 : 0);
      if (w.k) s += 100; if (number(w.t) !== null) s += 7; if (!shout && w.t.length > 1 && /^[A-Z0-9&-]{2,}[^a-z]*$/.test(w.t)) s += 5; if (has(STRONG, b)) s += 3.5; if (BAD.test(b)) s += 2.5; if (icon(b)) s += 1; if (has(PLACE, b)) s += 4;
      s += dull(b) ? -5 : 2.5; if (mixed && !DEV.test(w.t)) s += 2; if (i && /^[A-Z][a-z]/.test(w.t)) s += 1.5; if (s > top) { top = s; best = i; }
    });
    return { at: best, weight: top };
  }

  // ---------- what the words are about ----------
  function about(ws) {
    const b = ws.map(w => bare(w.t)), told = b.some(x => TOLD.test(x)), a = { up: b.some((x, i) => UP.test(x) || x === 'up' && /^(go|goes|going|went|shoot|shot)$/.test(b[i - 1])), down: b.some(x => DOWN.test(x)), bad: b.some(x => BAD.test(x)), ask: /\?["”']?$/.test(ws[ws.length - 1].t) || /^(how|why|what|which|कसरी|किन|के|कुन|कति)$/.test(b[0]) };
    b.forEach((x, i) => {
      const v = number(ws[i].t), said = v === null ? COUNT[x] : v, next = b[i + 1] || '', raw = digits(ws[i].t);
      if (said !== undefined && said !== null && !a.value) {
        const kind = /%/.test(raw) || UNIT.pct.test(next) ? 'pct' : /[$₹€£]|^rs\.?|^रु/i.test(raw) || /^(rs|रु|npr|\$)\.?$/.test(b[i - 1] || '') || UNIT.money.test(next) ? 'money' : UNIT.time.test(next) || /^\d+(h|hrs?|min|s|x)$/i.test(raw) ? (/x$/i.test(raw) ? 'count' : 'time') : UNIT.count.test(next) || v !== null && v >= 500 && !(v > 1950 && v < 2100) ? 'count' : v !== null ? 'plain' : null;
        if (kind) a.value = { kind, v: said, text: v === null ? String(said) : ws[i].t.replace(/[^\p{L}\p{M}\p{N}%$₹€£.,+-]/gu, '').replace(/[.,]$/, ''), unit: kind === 'pct' ? '%' : (kind === 'plain' ? '' : UNIT.money.test(next) || UNIT.time.test(next) || UNIT.count.test(next) ? ws[i + 1].t.replace(/[^\p{L}\p{M}]/gu, '') : ''), at: i };
      }
      if (!a.icon) { const k = icon(x); if (k) { a.icon = k; a.iconAt = i; } }
      if (!a.place && [...PLACE].some(p => x === p || DEV.test(p) && x.startsWith(p))) { a.place = ws[i].t.replace(/[^\p{L}\p{M}]/gu, ''); a.placeAt = i; }
      if (!a.cta) for (const [k, r] of Object.entries(CTA)) if (r.test(x) && (told || !DEV.test(x + (b[i + 1] || '')) && (!i || LEADIN.test(b[i - 1])))) { a.cta = k; a.ctaAt = i; break; }
      if (!a.act) { if (SEARCH.test(x)) a.act = 'search'; else if (CHAT.test(x)) a.act = 'chat'; else if (NOTE.test(x)) a.act = 'note'; if (a.act) a.actAt = i; }
      if (!a.order) { const k = ORDER.findIndex(r => r.test(x)), alone = PAUSE.test(ws[i].t) || b.includes('step') || /^(step|number)$/.test(b[i - 1]) || b.length === 1; if (alone && i < 2) a.order = k >= 0 ? k + 1 : (COUNT[x] || v) <= 5 && !a.value && /^(step|number)$/.test(b[i - 1] || (/:$/.test(ws[i].t) ? 'step' : '')) ? COUNT[x] || v : undefined; }
    });
    return a;
  }
  // Pictures the user added show when their name is said: "malta.jpg", "visa card 2.mp4"
  function picture(ws, media) {
    const b = ws.map(w => root.Captions.roman(bare(w.t)).toLowerCase());
    for (const m of media) { if (m.word !== undefined) { const i = ws.findIndex(w => w.id === m.word); if (i >= 0) return { m, at: i }; continue; } const names = m.name.toLowerCase().replace(/\.[^.]+$/, '').split(/[^\p{L}\p{M}\p{N}]+/u).filter(x => x.length > 2 && !/^\d+$/.test(x)).map(x => root.Captions.roman(x)); const i = b.findIndex(x => x.length > 2 && names.some(n => x === n || n.length > 3 && x.startsWith(n) || x.length > 3 && n.startsWith(x))); if (i >= 0) return { m, at: i }; }
    return null;
  }

  // ---------- the plan ----------
  // Words styles: chest, behind, small, card (fills the screen), none. Graphics: see SHOW.
  const SHOW = { none: 'No graphic', icons: 'Icon', number: 'Number or chart', list: 'List that builds up', top: 'Card at the top', roll: 'Picture, full screen', swap: 'Picture behind the person', window: 'Picture in a frame', cta: 'Call to action' };
  const STYLE = { chest: 'On the chest', behind: 'Big, behind the head', stage: 'Big, on a plain background', card: 'Full-screen card', small: 'Small caption', none: 'No words' };
  const LEAST = { icons: 1.1, number: 1.5, list: 1.6, top: 1.7, roll: 1.1, swap: 1.4, window: 1.5, cta: 1.8 };
  const fills = (g, look) => g.kind === 'roll' || g.kind === 'number' && !!(look.number && look.number.full) || g.kind === 'list' && look.list === 'hub'; // covers the whole picture

  // A list: three or more short things in a row, such as "captions, transitions and sound effects"
  const JOIN = /^(र|वा|अनि|and|or)$/i, CLAUSE = /^(i|you|he|she|it|we|they|if|when|because|but|so|which|then|that|this|there|म|तपाईं|तपाई|हामी|यदि|भने|तर|कि)$/i;
  function things(rows, i) {
    const items = []; let c = [], sure = null, maybe = null; if (!rows[i].words.some(w => /,["”']?$/.test(w.t))) return null;
    for (let j = i; j < rows.length && j < i + 10 && items.length < 6; j++) {
      if (j > i && (rows[j].start - rows[j - 1].end > 0.9 || ENDS.test(rows[j - 1].words[rows[j - 1].words.length - 1].t))) break;
      for (const w of rows[j].words) { if (c.length && items.length > 1 && JOIN.test(w.t)) { items.push(c); c = []; } c.push(w); if (/,["”']?$/.test(w.t) || ENDS.test(w.t)) { items.push(c); c = []; } }
      const all = c.length ? items.concat([c.slice()]) : items.slice(), long = x => x.filter(w => !JOIN.test(w.t)); if (all.some((x, n) => n && (long(x).length > 3 || x.some(w => CLAUSE.test(bare(w.t)))) || !n && x.length > 6)) break;
      if (all.length > 2) { if (!c.length || JOIN.test(c[0].t) && c.length < 4) sure = { last: j, items: all }; else maybe = maybe || { last: j, items: all }; }
    }
    return sure || maybe;
  }
  // The title of a step: its strongest word that is not a number. In a Nepali sentence two English words side by side belong together: "mock test"
  function title(ws) {
    const named = ws.filter(w => number(w.t) === null), l = named.length ? named : ws, i = key(l).at, eng = (a, b) => l[a] && l[b] && !DEV.test(l[a].t + l[b].t) && !PAUSE.test(l[a].t);
    return (!l.some(w => DEV.test(w.t)) ? [l[i]] : eng(i, i + 1) ? [l[i], l[i + 1]] : eng(i - 1, i) ? [l[i - 1], l[i]] : [l[i]]).map(w => w.t).join(' ');
  }
  // The words of a step: up to the end of its sentence, seven at most
  function rest(rows, i) {
    const r = rows[i], words = r.words.filter(w => !ORDER.some(o => o.test(bare(w.t))) && !THEN.test(bare(w.t)) && !/^step$|^\d$/.test(bare(w.t))), more = []; let last = r;
    for (const o of rows.slice(i + 1, i + 5)) { if (ENDS.test(last.words[last.words.length - 1].t) && words.length > 1 || o.start - last.end > 0.8 || words.length > 1 && words.length + o.words.length > 7) break; words.push(...o.words); more.push(o); last = o; }
    return { rows: more, words, end: more.length ? last.end : 0 };
  }

  // A mix wears another style in each part of the reel. A part ends with a sentence, after five seconds or more.
  const worn = (look, r) => look.mix ? look.mix[(r.part || 0) % look.mix.length] : look;
  function split(rows) {
    let part = 0, from = rows[0].start;
    rows.forEach((r, i) => { const p = rows[i - 1], long = r.start - from; if (p && (long > 5 && ENDS.test(p.words[p.words.length - 1].t) || long > 8 && r.start - p.end > 0.25 || long > 11)) { part++; from = r.start; } r.part = part; });
  }

  function plan(words, look, { media = [], fps = 30, ending = 0, motion = 'full' } = {}) {
    words = mark(words); const rows = groups(words, look.max || 4, look.wide || 20).map(ws => ({ words: ws, start: ws[0].s, end: ws[ws.length - 1].e }));
    if (!rows.length) return []; if (look.mix) split(rows); const mix = look, total = rows[rows.length - 1].end, menuOf = look => Object.assign({ behind: 8, stage: 16, card: 14, icons: 3, number: 5, list: 1, top: 7, roll: 0, swap: 0, window: 0, cta: 0 }, look.menu); let menu = menuOf(look); // seconds to wait before the same thing again; false: this look never does it
    let until = -9; const last = {}, listed = t => menu.list !== false && t - busy > 0.9 && t - (last.list === undefined ? -9 : last.list) > 4, due = (k, t, less = 0) => menu[k] !== false && t >= until && t - (last[k] === undefined ? -99 : last[k]) >= menu[k] - less; let busy = -9, prev = '', step = 0; const shown = new Set(); // words that were already big
    const used = new Set(), worth = r => { const v = r && about(r.words).value; return v ? { pct: 3, money: 3, count: 2, time: 1 }[v.kind] || 0 : 0; }; // a number is worth more than the phrase before it
    const item = ws => { ws = ws.slice(); while (ws.length > 1 && dull(bare(ws[0].t))) ws.shift(); while (ws.length > 1 && /^(र|वा|अनि|and|or|पनि|त|नै)$/.test(bare(ws[ws.length - 1].t))) ws.pop(); return { t: ws.map(w => w.t.replace(/[,.]$/, '')).join(' '), s: ws[0].s, icon: ws.map(w => icon(bare(w.t))).find(Boolean) || null }; }
    rows.forEach((r, i) => {
      if (r.taken) return; // part of a list or a step card
      if (mix.mix) { look = worn(mix, r); menu = menuOf(look); }
      const k = key(r.words), a = about(r.words), t = r.start, next = rows[i + 1], one = r.words.length <= 2 || r.words[k.at].t.length <= 9, stay = (next ? next.start : r.end + 0.4) - t; Object.assign(r, { key: k.at, weight: k.weight, about: a, style: look.words || 'chest', graphic: null });
      const word = stem(bare(r.words[k.at].t)), fresh = !shown.has(word); if (!a.order && step && THEN.test(bare(r.words[0].t))) a.order = step + 1;
      const show = (kind, more = {}, at = 0) => { r.graphic = Object.assign({ kind, at }, more); last[kind] = t; if (kind !== 'icons') { busy = t; until = t + LEAST[kind] + 0.1; } prev = kind; };
      let more; const pic = (t >= until - 0.4 || media.some(m => m.word !== undefined && r.words.some(w => w.id === m.word))) && picture(r.words, media.filter(m => !used.has(m.path) || media.length < 4)), room = t - busy;
      const run = listed(t) && things(rows, i), take = o => { o.taken = true; Object.assign(o, { key: key(o.words).at, about: about(o.words), weight: 0, style: 'none', graphic: null }); };
      const mine = icon(bare(r.words[k.at].t)); if (mine) { a.icon = mine; a.iconAt = k.at; }
      if (pic) { used.add(pic.m.path); show(a.place && menu.swap !== false ? 'swap' : menu.window !== false && (menu.roll === false || prev === 'roll') ? 'window' : 'roll', { media: pic.m }, pic.at); }
      else if (run) { show('list', { items: run.items.map(item) }); rows.slice(i + 1, run.last + 1).forEach(take); r.style = 'none'; }
      else if (a.cta && (t > total * 0.6 || a.cta === 'follow' || a.cta === 'comment' || a.cta === 'subscribe') && t >= until - 0.7 && last.cta === undefined) show('cta', { act: a.cta }, a.ctaAt);
      else if (a.value && a.value.kind !== 'plain' && i && room > 1.9 && due('number', t, 3.2) && worth(next) <= worth(r)) show('number', { value: a.value, trend: a.down || a.bad ? 'down' : a.up ? 'up' : '' }, a.value.at);
      else if (a.act && !(a.up || a.down) && room > 2 && due('top', t)) show('top', { act: a.act }, a.actAt);
      else if (a.order && room > 1.2 && due('top', t + 0.4, 5.9) && !(more = rest(rows, i)).rows.some(o => picture(o.words, media))) { step = a.order; more.rows.forEach(take); const ws = more.words.length ? more.words : r.words; show('top', { act: 'step', step, text: ws.map(w => w.t).join(' '), word: title(ws), until: more.end }); r.style = 'none'; }
      else if (a.bad && i && room > 2.5 && due('top', t) && k.weight > 5) show('top', { act: 'warn' }, k.at);
      else if ((a.up || a.down) && i && room > 2 && due('number', t, last.trend === (a.down ? 'up' : 'down') ? 4 : 0)) { last.trend = a.down ? 'down' : 'up'; show('number', { trend: last.trend }); }
      else if (a.icon && due('icons', t) && room > 0.8 && stay > 0.6) show('icons', { icon: a.icon }, a.iconAt);
      else if (a.ask && room > 2 && due('icons', t) && stay > 0.6) show('icons', { icon: 'circle-question-mark' }, k.at);
      // How the words themselves are shown
      if (r.style === 'none') return; const g = r.graphic && r.graphic.kind, plain = !g || g === 'icons';
      if (plain && one && stay > 0.55 && !(g === 'icons' && look.icon && /head|card/.test(look.icon.where)) && due('behind', t) && fresh && (i === 0 || k.weight > 5.2 || k.weight > 3.4 && ENDS.test(r.words[r.words.length - 1].t))) { shown.add(word); r.style = i && stay > 0.75 && (a.bad || k.weight > 8) && due('stage', t) ? 'stage' : 'behind'; last.behind = t; if (r.style === 'stage') last.stage = t; r.graphic = null; }
      else if (plain && fresh && stay > 0.75 && next && worth(next) < 2 && t > 4 && r.words.length < 4 && due('card', t) && t - busy > 2 && t - (last.behind === undefined ? -9 : last.behind) > 2.4 && (k.weight > 6 || r.words.some(w => has(STRONG, bare(w.t))))) { r.style = 'card'; r.graphic = null; last.card = busy = t; shown.add(word); }
      else if (i && !g && k.weight < 1) r.style = look.clean && rows[i - 1].style !== 'none' ? 'none' : 'small'; // small words alone are not worth showing big, but two phrases in a row without words feel empty
    });
    // Pictures whose names are never said are spread over the phrases that have nothing else
    const left = media.filter(m => m.word === undefined && !rows.some(r => r.graphic && r.graphic.media === m)), big = () => rows.filter(r => r.graphic && r.graphic.kind !== 'icons' || r.style === 'card' || r.style === 'stage' || r.style === 'behind');
    left.forEach((m, n) => {
      const want = total * (n + 0.8) / (left.length + 0.4), free = rows.filter((r, i) => i && (r.style === 'chest' || r.style === 'small') && (!r.graphic || r.graphic.kind === 'icons') && !big().some(o => o !== r && Math.abs(o.start - r.start) < 1.7));
      const r = free.sort((a, b) => Math.abs(a.start - want) - Math.abs(b.start - want))[0]; if (r) r.graphic = { kind: n % 2 && menu.window !== false || menu.roll === false ? 'window' : 'roll', at: 0, media: m };
    });
    return time(cast(rows, mix, motion), fps, total + ending, mix);
  }
  // Which phrases bring an animation, and which one: what the words are about first, a quiet one that goes with anything when nothing has moved for a while. how: 'full', 'few' or 'none'
  const SOFT = ['beams', 'dust', 'wave', 'rays'], crowded = g => !!g && g.kind !== 'icons', near = (rows, r) => rows.some(o => crowded(o.graphic) && o.start < r.start + 1.5 && r.start < o.start + LEAST[o.graphic.kind] + 0.2);
  function cast(rows, look, how) {
    const { TOPIC, CALM } = root.Motion, gone = [], rare = 0.62 ** (look.alive || 0); let last = -99, turn = 0; if (how === 'none' || look.alive <= -1.9) return rows; // alive: more or fewer, from the user's feedback
    const quiet = list => { for (let k = 0; k < list.length; k++) { const m = list[turn++ % list.length]; if (!gone.slice(-2).includes(m)) return m; } return list[0]; };
    rows.forEach((r, i) => {
      const calm = worn(look, r).calm || CALM, a = r.about, big = r.style === 'behind' || r.style === 'stage', since = r.start - last, few = how === 'few'; if (near(rows, r)) return;
      let kind = a.up ? 'grow' : a.down ? 'fall' : a.bad && !a.icon ? 'alarm' : TOPIC[a.icon]; if (gone.slice(-2).includes(kind)) kind = null; if (!kind && !i) kind = quiet(calm);
      if (kind ? i && since < (few ? 10 : 4.4) * rare : few || since < 7.5 * rare) return; if (!kind) kind = quiet(calm);
      if (big && !SOFT.includes(kind)) kind = quiet(SOFT); // a big word needs the room behind the person
      if (r.graphic && !SOFT.includes(kind)) { if (/^brand:/.test(r.graphic.icon)) kind = quiet(SOFT); else r.graphic = null; } // the animation says it better than the small icon
      r.motion = kind; gone.push(kind); last = r.start;
    });
    return rows;
  }
  // The user's choice for phrase i: 'none', 'icons:clock', 'number', 'number:up', 'list', 'top:search', 'roll:<file>', 'cta:follow'
  function give(rows, i, value, media = []) {
    const r = rows[i], [kind, ...more] = value.split(':'), x = more.join(':'), a = r.about, was = r.graphic, split = r.words.some(w => /,$/.test(w.t));
    if (was && was.kind === 'list') { for (let j = i + 1; j < rows.length && rows[j].taken; j++) Object.assign(rows[j], { taken: false, style: 'chest' }); if (r.style === 'none') r.style = 'chest'; }
    const g = r.graphic = kind === 'none' ? null : { kind, at: r.key }; if (!g) return r;
    if (kind === 'icons') Object.assign(g, { icon: x || a.icon || 'sparkles', at: a.iconAt || 0 });
    else if (kind === 'number') Object.assign(g, x || !a.value ? { value: null, trend: x || 'up' } : { value: a.value, at: a.value.at, trend: a.down || a.bad ? 'down' : a.up ? 'up' : '' });
    else if (kind === 'list') { g.items = r.words.reduce((o, w) => { const l = o[o.length - 1]; if (!split || !l || l.end) o.push({ w: [w], s: w.s, end: !split || /,$/.test(w.t) }); else { l.w.push(w); l.end = /,$/.test(w.t); } return o; }, []).map(l => ({ t: l.w.map(w => w.t.replace(/,$/, '')).join(' '), s: l.s, icon: l.w.map(w => icon(bare(w.t))).find(Boolean) || null })); r.style = 'none'; }
    else if (kind === 'top') Object.assign(g, { act: x, step: a.order || 1 });
    else if (kind === 'cta') g.act = x;
    else if (!(g.media = media.find(m => m.path === x) || media[0])) r.graphic = null;
    if (kind !== 'list' && r.style === 'none') r.style = 'chest';
    return r;
  }
  const what = r => { const g = r.graphic; return !g ? 'none' : g.kind === 'icons' ? 'icons:' + g.icon : g.kind === 'number' && !g.value ? 'number:' + g.trend : g.act ? `${g.kind}:${g.act}` : g.media ? `${g.kind}:${g.media.path}` : g.kind; };
  // Without the person cut out, nothing can go behind them
  function plain(rows, mix) {
    rows.forEach(r => {
      const look = worn(mix, r);
      r.motion = null; if (r.style === 'behind') r.style = 'chest'; else if (r.style === 'stage') r.style = 'card'; const g = r.graphic; if (!g) return;
      if (g.kind === 'swap' || g.kind === 'window' && look.window !== 'retro') g.kind = 'roll'; else if (g.kind === 'number' && !look.number.full && (!g.value || look.number.kind === 'behind')) r.graphic = null;
    });
    return rows;
  }
  // When each thing comes and goes. Run again after the user changes the plan.
  function time(rows, fps, total, look = {}) {
    const f = 1 / fps;
    rows.forEach((r, i) => {
      const next = rows[i + 1]; r.from = Math.max(0, r.start - 0.04); r.to = Math.min(r.end + 0.4, next ? next.start - 0.04 - 2 * f : total); if (r.to < r.from + 0.2) r.to = Math.min(r.from + 0.2, next ? next.start - f : total);
      r.words.forEach(w => { w.on = Math.min(w.s, Math.max(r.from, r.to - 0.42)); }); // the last word of a fast phrase comes a little early, so there is time to read it
      if (r.graphic) { const g = r.graphic, w = r.words[Math.min(g.at || 0, r.words.length - 1)]; g.from = Math.max(0, (g.kind === 'swap' || g.kind === 'list' || g.kind === 'roll' ? r.start : w.s) - 0.08); g.to = Math.max(g.from + LEAST[g.kind], r.end + 0.15); if (g.until) g.to = Math.max(g.to, g.until + 0.2); if (g.items) g.to = Math.max(g.to, g.items[g.items.length - 1].s + 1.1); if (g.kind === 'roll' || g.kind === 'window') g.to = Math.min(g.to, g.from + 2.2); }
    });
    // A graphic that fills the screen makes room for the next big word
    rows.forEach((r, i) => { const g = r.graphic; if (!g || !(fills(g, worn(look, r)) || g.kind === 'list' || g.kind === 'cta')) return; const big = rows.slice(i + 1).find(o => (o.style === 'behind' || o.style === 'stage' || o.style === 'card') && o.from > g.from + 0.9); if (big) g.to = Math.min(g.to, big.from - 2 * f); });
    // An icon goes when the next words need its place
    rows.forEach((r, i) => { const g = r.graphic, { icon } = worn(look, r); if (!g || g.kind !== 'icons' || !icon) return; const next = rows.slice(i + 1).find(o => /head|card/.test(icon.where) ? /behind|stage|card/.test(o.style) : o.style !== 'none'); if (next && next.from < g.to) { g.to = Math.max(r.from + 0.2, next.from - f); g.from = Math.max(r.from, Math.min(g.from, g.to - 0.9)); } });
    let later = null; for (let i = rows.length - 1; i >= 0; i--) { const g = rows[i].graphic; if (!g) continue; g.to = Math.min(g.to, total, later ? later.from - 2 * f : total); later = g; }
    // A graphic that hides the words, or gives them another look, ends between two phrases
    rows.forEach((r, i) => {
      const g = r.graphic; if (!g || !(fills(g, worn(look, r)) || g.kind === 'list' || g.kind === 'swap' || g.kind === 'top' && worn(look, r).cards === 'chest')) return;
      const o = rows.find(o => o.style !== 'none' && o.from < g.to - 0.02 && o.to > g.to + 0.02), next = rows.slice(i + 1).find(x => x.graphic); if (!o) return;
      if (o !== r && o.from - g.from > 0.8 && g.to - o.from < (o.to - o.from) * 0.55) g.to = o.from - f; else g.to = Math.min(o.to, next ? next.graphic.from - 2 * f : total);
    });
    rows.forEach((r, i) => { // animations end before a graphic that needs the room, and before the next one
      r.move = null; if (!r.motion) return; const from = Math.max(0, r.start - 0.12), stop = Math.min(total, ...rows.filter(o => o !== r && crowded(o.graphic) && o.graphic.to > from + 0.04).map(o => o.graphic.from - 2 * f), ...rows.slice(i + 1).filter(o => o.motion).map(o => o.start - 0.12 - 2 * f)), to = Math.min(Math.max(from + 2.6, Math.min(r.end + 0.5, from + 3.8)), stop);
      if (to - from >= 0.9) r.move = { kind: r.motion, from, to, word: r.words.map(w => w.t).join(' ').replace(/[.,!?।]+$/, '') };
    });
    rows.forEach(r => { // words step aside while a graphic with its own words fills the screen
      r.under = null; r.above = false; rows.forEach(o => { const g = o.graphic; if (g && g.from < r.to - 0.05 && g.to > r.from + 0.05) { if (g.kind === 'cta') r.above = true; if (fills(g, worn(look, o)) || g.kind === 'swap' || g.kind === 'top' && worn(look, o).cards === 'chest') r.under = g.kind; if (g.kind === 'list' && o !== r) r.under = r.under || 'list'; } });
    });
    return rows;
  }

  // ---------- sounds ----------
  // One sound per event, quiet for small things and louder for big ones, never the same one twice running.
  const KIT = {
    pop: ['pop-06', 'pop-10', 'pop-15', 'pop-08', 'pop-16'], tick: ['click-03', 'tick-03', 'click-04', 'tick-02'], click: ['click-01', 'click-07', 'click-08'], whoosh: ['whoosh-05', 'whoosh-01', 'whoosh-08', 'whoosh-02', 'whoosh-06'], swipe: ['transition-03', 'transition-08', 'transition-04', 'transition-02'],
    boom: ['impact-10', 'impact-08', 'impact-02', 'impact-09'], hit: ['impact-07', 'impact-06', 'impact-12'], riser: ['riser-01', 'riser-06'], ding: ['ding-05', 'ding-07', 'ding-06'], type: ['typing-02'], glitch: ['riser-08', 'riser-09', 'riser-10'], camera: ['click-02', 'click-09'], end: ['ding-02'],
  };
  const LOUD = { pop: -13, tick: -17, click: -14, whoosh: -15, swipe: -13, boom: -9, hit: -11, riser: -17, ding: -15, type: -18, glitch: -14, camera: -13, end: -13 };
  function sounds(rows, look, { joins = [], cuts = [], end = 0, has: peak = () => 0 } = {}) {
    const turn = {}, out = [], kit = Object.assign({}, KIT, look.kit);
    const hit = (kind, at, db = 0) => { const list = kit[kind]; if (!list || at < 0) return; if (out.some(o => Math.abs(o.at - at) < 0.09 && LOUD[o.kind] >= LOUD[kind])) return; const n = turn[kind] = (turn[kind] === undefined ? -1 : turn[kind]) + 1; out.push({ id: list[n % list.length], kind, at, db: LOUD[kind] + db + (look.busy || 0) }); };
    rows.forEach((r, i) => {
      const key = r.words[r.key], at = key.on;
      if (!r.under && (r.style === 'behind' || r.style === 'stage')) { hit('boom', at, i ? 0 : 1); hit('whoosh', r.from - 0.05, -2); if (i && r.start - rows[i - 1].end > 0.12 && at > 2.2) hit('riser', at - 0.02, 0); }
      else if (!r.under && r.style === 'card') { hit('hit', at); hit('swipe', r.from); }
      else if (!r.under && r.style === 'chest' && r.weight > 4 && i % 2 === 0) hit(worn(look, r).word || 'tick', at, -2);
      if (r.move) hit(r.move.kind === 'alarm' ? 'hit' : 'whoosh', r.move.from, -5);
      const g = r.graphic; if (!g) return;
      if (g.kind === 'icons') hit('pop', g.from + 0.05); else if (g.kind === 'roll') { hit('swipe', g.from); if (g.to < r.to + 3) hit('whoosh', g.to, -4); } else if (g.kind === 'window') { hit('click', g.from); hit('swipe', g.from + 0.05, -4); } else if (g.kind === 'swap') { hit('swipe', g.from, 1); hit('boom', g.from + 0.12, -4); }
      else if (g.kind === 'number') { hit('swipe', g.from); hit('type', g.from + 0.35, -3); hit(g.trend === 'down' ? 'hit' : 'ding', g.from + Math.min(1, (g.to - g.from) * 0.6)); }
      else if (g.kind === 'list') g.items.forEach((x, n) => { hit(n % 2 ? 'click' : 'pop', x.s, -1); });
      else if (g.kind === 'top') { hit('whoosh', g.from); if (g.act === 'search') hit('type', g.from + 0.5); else if (g.act === 'warn') hit('hit', g.from + 0.14); else if (g.act === 'note' || g.act === 'chat') hit('ding', g.from + 0.16); else hit('click', g.from + 0.3); }
      else if (g.kind === 'cta') { hit('pop', g.from); hit('click', g.from + 0.75); }
    });
    joins.forEach(j => hit(look.cutHit || 'whoosh', j, -1)); if (look.cutHit) cuts.forEach(c => hit(look.cutHit, c, -4)); // a reference with a sound on its cuts
    if (end) { hit('swipe', end); hit('end', end + 0.5); }
    return out.sort((a, b) => a.at - b.at);
  }

  root.Director = { SOFT, plan, time, phrases, give, what, plain, groups, key, title, about, icon, emoji, dress, ICON, EMOJI, picture, sounds, SHOW, STYLE, LOUD, bare, dull, number };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Director;
})(typeof window === 'undefined' ? { Captions: require('./captions.js'), Motion: require('./motion.js') } : window);
