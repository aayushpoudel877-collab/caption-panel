// The Feedback tab's two networks: notes they have never seen, and what is learned from a few reels
const assert = require('assert'), T = require('../taste.js'); let t0 = Date.now(); const net = T.reader(), took = Date.now() - t0;
const NOTES = `Captions are too small for my phone > size more
the subtitles need to be bigger > size more
make text a lot smaller > size less
captoins bigger plz > size more
caption alik thulo banaidinu na > size more
क्याप्सन अलि ठूलो बनाउनुहोस् > size more
अक्षर धेरै ठूला भए > size less
font is huge > size less
put the captions lower > place less
caption lai mathi sarnu > place more
the words are too low on the screen > place more
show less words together > words less
too many words on the screen at once > words less
the cuts should be quicker > pace more
the video feels too slow > pace more
edit is too fast for me > pace less
video ali chito banau > pace more
भिडियो धेरै ढिलो छ > pace more
fewer zooms please > zoom less
stop zooming so much > zoom less
zoom dherai bhayo > zoom less
I don't want any zoom > zoom off
more transitions between the shots > transitions more
transition haru ghataunu > transitions less
the flashes are too much > transitions less
get rid of the transitions > transitions off
use fewer big words behind me > big less
i want more words behind me > big more
too many icons > graphics less
remove these icons > graphics off
add more icons and charts > graphics more
icon haru hataunu > graphics off
animations are too many > animations less
more animation behind me > animations more
no animation > animations off
एनिमेसन हटाउनुस् > animations off
animation thapnu > animations more
the background music is way too loud > music less
turn the music down > music less
turn up the music > music more
music sano gara > music less
music ko awaz ghatau > music less
गीत बन्द गर > music off
संगीत चर्को भयो > music less
I can hardly hear the music > music more
mute the music > music off
sound effects are too loud > effects less
sfx should be softer > effects less
sfx hatau > effects off
louder sound effects > effects more
the colors are too strong > colour less
colours look washed out > colour more
color grading more cinematic > colour more
my face is too dark > bright more
picture is a bit dim > bright more
video ujyalo banau > bright more
too bright > bright less
भिडियो अँध्यारो छ > bright more
don't remove my pauses > pauses more
cut out the silent parts > pauses less
no outro > ending off
remove the last card > ending off
make the reel shorter > length less
reel lai chhoto banau > length less
I like the captions > size keep
music is perfect > music keep
animations haru ramro cha > animations keep
the font looks tiny on mobile > size more
subtitle ko size badhau > size more
captions are enormous, shrink them > size less
could you raise the captions a bit > place more
text tala lagnu > place less
only two words at a time > words less
it drags, speed it up > pace more
edit bistarai gara > pace less
there are way too many zooms > zoom less
add some zoom > zoom more
no transitions please > transitions off
stop putting giant words behind my head > big off
hide the icons > graphics off
more pop ups > graphics more
less animation > animations less
gana ali bistarai rakha > music less
music chahiyena > music off
please lower the music > music less
make the whoosh sounds quieter > effects less
i cant hear the sound effects > effects more
saturation is too much > colour less
रङ अलि गाढा बनाउ > colour more
make my face brighter > bright more
video looks gloomy and dark > bright more
leave the pauses in > pauses more
end card hatau > ending off
sabda haru dherai sano cha > size more
animation ajhai thapa > animations more
i want the letters larger > size more
captions haru ali sana banau > size less
can the subtitles sit a little higher > place more
subtitles down a bit > place less
three words together is too much, show fewer words > words less
speed up the edit > pace more
slow the cuts down > pace less
the camera keeps zooming, less of that zoom > zoom less
transition thapidinu > transitions more
light leaks hatau > transitions off
no full screen cards > big off
big words behind me are great > big keep
i dont need icons > graphics off
charts and counters are too many > graphics less
could we have more animations > animations more
animation nachahine > animations off
music alik thulo gara > music more
song is overpowering, reduce it > music less
background music hatai deu > music off
sfx is way too loud > effects less
remove every sound effect > effects off
colours are dull > colour more
too much colour grading > colour less
the footage is too bright > bright less
my picture is darker than before > bright more
too many silent gaps > pauses less
show the last card > ending more
reel is too long > length less
संगीत अलि सानो गर > music less
आइकन धेरै भयो > graphics less`.split('\n').map(l => l.split(' > '));
const wrong = [], unsure = []; NOTES.forEach(([text, want]) => { const r = net(text), got = r.topic + ' ' + r.way; if (r.sure < 0.6 || r.topic === 'none') unsure.push(`${text} (${got} ${r.sure.toFixed(2)}, not ${want})`); else if (got !== want && !(/keep/.test(want) && r.way === 'keep')) wrong.push(`${text}: ${got} ${r.sure.toFixed(2)}, not ${want}`); });
const right = NOTES.length - wrong.length - unsure.length; if (process.env.SHOW) console.log(took + ' ms', right, 'of', NOTES.length, '\nWRONG\n' + wrong.join('\n'), '\nUNSURE\n' + unsure.join('\n'));
const off = ['banana', 'my cousin lives in Pokhara', 'call the plumber tomorrow', 'hello there', 'xyz qwe'].filter(s => { const r = net(s); return r.topic !== 'none' && r.sure >= 0.6; }); if (process.env.SHOW) console.log('chatter taken for a wish:', off);
assert(right / NOTES.length >= 0.85 && wrong.length <= NOTES.length * 0.08, `only ${right} of ${NOTES.length} notes were understood, ${wrong.length} wrongly`); assert(off.length < 2, off.join());

{ // a whole note
  const r = T.read('Captions much bigger and yellow, music too loud. At 0:12 no icons; change Vsa to Visa. use the Magazine style, blorf the wug', net, ['Magazine', 'Neon cyber']), k = r.map(o => o.was ? o.was + '>' + o.now : o.style || o.ink || (o.unknown ? '?' : `${o.topic} ${o.way} ${o.by}${o.at !== undefined ? ' @' + o.at : ''}`));
  assert.deepStrictEqual(k, ['Vsa>Visa', 'size more 1.6', '#ffd21f', 'music less 1', 'graphics off 1 @12', 'Magazine', '?']);
  assert.deepStrictEqual(T.read('I love it!', net).map(o => o.like), [true]); assert.deepStrictEqual(T.read(' , . ', net), []); assert(!T.read('change captions to yellow', net)[0].was);
}
{ // a correction by the user is learned
  assert(!(net('make it more khatra').topic === 'transitions')); const own = T.reader([{ text: 'make it more khatra', topic: 'transitions', way: 'more' }]), r = own('more khatra please'); assert(r.topic === 'transitions' && r.way === 'more' && r.sure > 0.5, JSON.stringify(r)); assert.strictEqual(own('music too loud').topic, 'music');
}
{ // settings: relative, inside their range, and off is off
  let t = T.zero(); for (let i = 0; i < 9; i++) t = T.turn(t, 'music', 'less'); assert.strictEqual(t.music, -1.7); t = T.turn(t, 'music', 'off'); assert.strictEqual(t.music, -2); assert.strictEqual(T.turn(t, 'music', 'more').music, 0); assert.strictEqual(T.turn(t, 'music', 'less').music, -2); assert.deepStrictEqual(T.list(T.turn(T.zero(), 'size', 'more')), ['Size of the words: bigger']);
  const look = { a: '#ff0000', zoom: [1, 1.2], push: 0.3, cuts: ['', '', 'Zoom in', ''], max: 4, wide: 20, strength: 0.7, menu: { card: false }, chest: [[{ of: 'key', size: [0.1, 0.2] }]], small: [{ of: 'all', size: 0.06 }] }, w = (n, v) => T.apply(look, Object.assign(T.zero(), { [n]: v }));
  assert.strictEqual(T.apply(look, T.zero()), look); assert(w('size', 1).chest[0][0].size[1] > 0.23); assert(w('pace', 1).hold < 3 && w('pace', -1).hold > 3); assert.deepStrictEqual(w('zoom', -2).zoom, [1, 1]); assert.deepStrictEqual(w('transitions', -2).cuts, ['']); const share = c => c.filter(Boolean).length / c.length; assert(share(w('transitions', 1).cuts) > 0.25 && share(w('transitions', -1).cuts) < 0.25); assert(w('big', -1).menu.card === false && w('big', 1).menu.card > 0 && w('big', -2).menu.behind === false); assert(w('graphics', 1).menu.icons < 3); assert.strictEqual(w('music', -2).bed, null); assert(w('colour', 2).strength <= 1); assert.strictEqual(look.menu.behind, undefined, 'the style itself is not changed');
  for (const n of T.NAMES) for (const v of [-2, -1, 0.5, 2]) assert(!/NaN|undefined|Infinity/.test(JSON.stringify(w(n, v)))); assert(T.apply({ mix: [look, look], zoom: [1], cuts: [''] }, { size: 1 }).mix[1].chest[0][0].size[1] > 0.23);
}
{ // learning: one reel nudges, three decide, and Nepali and English reels can have different wishes
  const look = { a: '#ffcc00', max: 4, zoom: [1, 1.1] }, video = (ne, i) => T.facts({ words: Array.from({ length: 60 + i * 7 }, (_, k) => ({ t: ne ? 'शब्द' : 'word' })), seconds: 25 + i * 4, look }), wish = Object.assign(T.zero(), { size: 1, music: -1, graphics: -2 });
  assert.strictEqual(T.taste([]), null); const one = T.taste([{ facts: video(false, 0), tune: wish, liked: true }])(video(false, 3)); assert(one.size > 0.3 && one.size < 0.9, 'after one reel ' + one.size);
  const three = T.taste([0, 1, 2].map(i => ({ facts: video(false, i), tune: wish, liked: true })))(video(false, 4)); assert(three.size > 0.7 && three.size <= 1 && three.music < -0.7 && three.graphics === -2 || three.graphics < -1.4, 'after three reels ' + JSON.stringify(three)); assert.strictEqual(three.zoom, 0);
  t0 = Date.now(); const both = T.taste([0, 1, 2, 3, 4, 5].flatMap(i => [{ facts: video(true, i), tune: Object.assign(T.zero(), { size: 1.5 }), liked: true }, { facts: video(false, i), tune: Object.assign(T.zero(), { size: -1 }), liked: true }])), ne = both(video(true, 7)).size, en = both(video(false, 7)).size; assert(ne > 0.8 && en < -0.5, `Nepali ${ne}, English ${en}`); if (process.env.SHOW) console.log('one', one.size, 'three', three.size, 'graphics', three.graphics, 'ne', ne, 'en', en, Date.now() - t0 + ' ms');
}
console.log(`Feedback checks passed: ${right} of ${NOTES.length} unseen notes understood, ${unsure.length} left for the user to say, ${wrong.length} wrong`);
