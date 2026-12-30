# Caption Panel for Premiere Pro and After Effects

One panel with thirteen tabs, for both apps on Windows:

- **Reel Editor** turns a raw talking video and its transcript into a finished reel, in 26 styles and 9 mixes, all in the colours of your logo if you add one: big words and moving 3D animations behind you that follow what you say, cards, counters, icons, your pictures, zooms, music, sound effects and a last card with your contact details. One button makes it and places it on your timeline, in separate layers. It can also study a finished video you like and edit yours in that style.
- **Auto Edit** turns your clips or photos into a finished reel from 30 templates: it finds the best moments, cuts them to your song, and adds transitions, speed ramps, grade, sounds and captions.
- **Captions** listens to your timeline and makes animated captions, word by word, in 44 styles. It understands Nepali, Hindi, English and about 95 other languages. You can paste your own script, change every colour or take the colours from your logo, add emoji, and put the words behind the person.
- **Transitions** adds 156 transitions, each with a matching sound: camera moves, light, liquid, paper, 3D, wipes and blends.
- **Effects** adds 136 effects: hyperlapse, speed ramps, grids, flashes, shakes, light leaks, VHS, snow and frames, plus 21 movements that slide, pop, spin or float a single clip or logo. In After Effects it also has 22 animations that move your text letter by letter.
- **Animated Graphics** adds 287 graphics you type your own words and numbers into: graphs that rise, fall or move up and down, counters, titles, paper cut letters, a highlighted page, maps, flags, posts, chats, arrows and pop-ups.
- **Sounds and Photos** has 266 sounds, finds free sounds and photos online, makes a sound from your description, and places sounds on your edit by itself.
- **3D Carousel** turns your photos and videos into moving 3D cards, in 53 layouts.
- **Picture graphics** follows the moving parts of a short graphic you like and puts your own pictures and words in their place, as layers you can edit.
- **Auto Cutout** cuts out a person, pet or product in one click and has 97 looks: new backgrounds, outlines, clones, words behind the person, contrast motion, crowd reveal, holograms and burns.
- **Glass and Shapes** puts one of 56 looks on a shape you draw: liquid glass, frosted glass, neon borders, gold, magnifiers, blurs and picture frames.
- **Colour Grade** checks every frame of a clip, corrects each shot, and adds one of 14 looks.
- **Toolbox** has the small jobs of editing as buttons: position and anchor, speed, freeze frame, J and L cuts, nesting, quick effects, a check for mistakes, and copies in other shapes.

The tabs at the top switch between them inside the same window. Your work in a tab stays as it was, and a blue dot shows a tab that is still working.

Everything runs on your computer. There is no account, no limit and no AI assistant: rules in the code choose the cuts, words, graphics and sounds. Four jobs use a small model on your PC. One reads your text aloud when you make a reel from text only. One reads your notes in the **Feedback** tab and learns what you like, and you can switch the learning off. One finds the person in a picture, and you can switch **Behind the person** off. The other listens to speech, and you can use **Fit my script to the voice, no AI** instead. The internet is only needed for the install, for a speech model you did not download then, for the first use of the pet and product finder (44 MB), and when you press a search button in **Sounds and Photos**, and for finding clips and for the first use of a voice (63 MB) in the **Clips** tab of the Reel Editor. A search sends only the search words, to Openverse, Wikimedia Commons and Dareful, and to Pexels and Pixabay if you added a key. Wikimedia also gets the address of this repository, because it asks programs for a contact. Your videos, sounds and transcripts stay on your PC.

![Reel Editor](docs/reel.png)
![The Caption Panel](docs/captions.png)
![Transitions](docs/transitions.png)
![Auto Edit](docs/auto-edit.png)
![Effects](docs/effects.png)
![Text animations in After Effects](docs/text.png)
![Animated Graphics](docs/graphics.png)
![Sounds and Photos](docs/library.png)
![3D Carousel](docs/carousel.png)
![Picture graphics](docs/remake.png)
![Auto Cutout](docs/cutout.png)
![Glass and Shapes](docs/shapes.png)
![Colour Grade](docs/grade.png)
![Toolbox](docs/tools.png)

> **Status:** every tab was tested against stand-ins for both apps. Most of what the panel does in After Effects was also repeated in the real After Effects 2025, by script, with version 1.2.0. Tested only on the stand-ins: the single window with tabs, placing an edit in separate layers, the logo colours in the Reel Editor and the mixes (1.3.0), and the reference styles, words as text layers and Picture graphics (1.4.0), the Feedback tab (1.5.0), and the Clips tab (1.6.0). The Pexels and Pixabay searches were checked only against the example answers in their documentation, because they need your own key. In the real Premiere Pro, only the Reel Editor of version 1.1.0 has been used so far. Try it on a copy of a project first, and use Undo if something looks wrong.

## Install

You need Windows 10 or 11, and Premiere Pro or After Effects 2022 or newer.

1. On this page press **Code**, then **Download ZIP**.
2. Right-click the ZIP and choose **Extract All**. Don't run the installer from inside the ZIP.
3. Close Premiere Pro and After Effects.
4. Open the extracted folder and double-click **Install.bat**. If Windows shows a blue warning, press **More info**, then **Run anyway**.
5. Wait a few minutes. The first install downloads two free tools, the person finder, the script fitter and the sound maker.
6. At the end it asks if you want a speech model now. Type `1` for Nepali, or press **Enter** to skip it. If you skip it, the panel downloads one the first time you make captions without a script.
7. When you see the green "Done" line, press any key to close the window.

The installer:

- copies the panels to `%APPDATA%\Adobe\CEP\extensions\com.captionpanel`
- installs the 26 caption fonts for your Windows user
- installs [ffmpeg](https://ffmpeg.org) and [uv](https://docs.astral.sh/uv/) if you don't have them
- downloads the person finder, the script fitter and the sound maker (about 300 MB together), so that they work without internet
- downloads a speech model if you ask for one (0.5 to 1.6 GB), so that captions work without internet too
- turns on Adobe's `PlayerDebugMode` setting. Adobe apps normally load only panels signed for their store, and this setting allows others too. It applies to every panel, so only install panels you trust.

### Open it in Premiere Pro

1. Start Premiere Pro and open a project.
2. Choose **Window > Extensions > Caption Panel**. Newer versions may call the menu **Extensions (Legacy)**.
3. Drag the panel's tab next to your other panels to dock it.

### Open it in After Effects

1. Start After Effects and open a project.
2. For Nepali or Hindi text, choose **Edit > Preferences > Type**, set the text engine to **South Asian and Middle Eastern**, and restart. Without this the letters come out broken.
3. Choose **Window > Extensions > Caption Panel**.

## Find a look quickly

Point at a look and press the **+** in its corner. It goes on your timeline in one click, with the settings below it.

Most tabs have a row of buttons above their looks. The Reel Editor, Colour Grade and Toolbox don't need one.

- Press the star next to a look's name to keep it in **Favourites**.
- **Recent** has the last 12 looks you used. It appears after the first one.
- **Play all** plays every preview at once.
- **Search** finds a look by its name.

## Make a finished reel from a raw video and its transcript

This is the **Reel Editor**. It is made for one person talking to the camera.

1. Save your project first, so the panel knows where to keep its files.
2. Press **Add raw video**, or **Use my timeline**. Several files are joined in the order you choose them.
3. In **Transcript**, paste what is said, in the same order, or open a .txt, .srt or .vtt file. Put stars around a word to make it the big one: `this is *free*`.
4. In **Style**, pick a style or a mix. Press **Add your logo** under the preview to give all of them your logo's colours. You can also change each colour yourself.
5. In **Pictures and brand**, add pictures and videos to show, and your contact details. You can leave all of this empty.
6. Choose where it goes under **Put it on**: a new timeline, or your open timeline from the playhead on.
7. Press **Make and place on timeline**. The panel makes the reel and puts it on the timeline by itself. **Put it on again** adds it once more.

Every part is on its own layer, so you can move, hide or delete one without touching the others:

| Layer | What is on it |
|---|---|
| Shots | Your video, cut, graded and zoomed, one clip for each shot |
| Look | The soft shade of the style |
| Transitions | Flashes, light leaks and other covers between shots |
| Animations | The see-through animations, one clip for each |
| Graphics | Icons, counters, lists, cards, pictures and buttons |
| Words | One clip for each phrase, named after its words. In After Effects most of them are real text layers |
| Logo | The corner logo and the last card |
| Voice, Music, Sounds | Each on its own audio layer, with one clip for every sound effect |

A layer that has nothing on it is left out. In Premiere Pro each layer is a track. In After Effects each one is a layer or a composition of its own; double-click it to see its clips. On an open timeline the reel goes above everything that is there, and nothing of yours is changed.

The finished video is also saved as an MP4, in the `Reel Editor` folder next to your project.

To check the edit before it is made, press **Plan the edit**. Every phrase is a row in **Plan**, where you can change its words, how they are shown, its graphic and its animation. Click a time to see that phrase on your own video. Your choices stay when you pick another style.

This is what the panel does by itself:

- It cuts silence and fillers such as "um", zooms in on some cuts, and keeps the face in place.
- It adds an animation where your words call for one: coins for money, bars that climb or fall for growth and loss, a globe for travel, a clock for time, pages for study, and 22 more. They are see-through and move behind you or around you, never over your face. When you name nothing to show, a quiet one such as silk ribbons or golden dust fits any words.
- It puts words on the chest, a big word behind the head, or a card over the full screen.
- It counts numbers up, and draws a line when something rises or falls.
- It builds a list when you name three or more things, and step cards for "first", "second" and "then".
- It shows an icon or app logo for words it knows, in Nepali and English.
- It shows your picture when its file name is said, so call it `malta.jpg` or `visa.png`. The others are spread over the video.
- It adds a button when you ask people to follow, comment, call or save.
- It grades the colours, adds music that gets quieter under the voice, and gives cuts, big words and cards their own sound.
- It ends with your name, contact lines and button, if you filled them in.

### Make a reel from text only

You need no video for this. A voice reads your text, and every part of it gets a clip from the internet.

1. Save your project, then write your text in **Transcript**. Use Nepali letters for Nepali: the voices read Nepali in English letters wrongly, so the panel stops and tells you.
2. To choose what is shown, put it in square brackets before the sentence, in English: `[airport at night] Your journey starts here.` Without it, the panel picks the search words from the sentence.
3. In **Clips**, choose a **Voice**: Nepali, an English woman or man, or your own recording of the text. Your own voice sounds the most natural.
4. Under **How should it be edited?** write what you want, like in the Feedback tab: `use the Neon cyber style, captions bigger, cuts faster, no animation`.
5. Press **Make it and place on timeline**. Press **Show it in the preview first** if you want to check the clips before that.

The rest is the same as with a raw video: captions, music, sounds, animations, layers and feedback.

### Add clips from the internet to your raw video

Add your raw video and transcript, then press **Find clips for my video** in **Clips**. The panel picks the sentences that name something to show and puts a clip over them while you talk. **How many** sets how often.

### Check and change the clips

![Clips](docs/clips.png)

Every clip is in the list under **The clips**, with the words it belongs to, who made it and its licence. Press **Another clip** for the next one that was found, type other words and press **Search**, or press **Use my file**.

The panel chooses by words. It cannot see whether a clip fits, so look through the list before you post.

### Get better clips with a free key

Wikimedia Commons and Dareful work without an account, but they have few clips of everyday life. Where they have none, the panel uses a photo that moves slowly. Pexels and Pixabay have far more:

1. Press **Get a free Pexels key** or **Get a free Pixabay key** at the bottom of **Clips**, and sign up on their page.
2. Copy the key they show you and paste it in the field next to the button.

The key stays on your PC and goes only to its own site. Never share it.

- Videezy does not allow programs to download its clips, and Videvo has closed. You can still download from Videezy yourself and press **Use my file**.
- The panel leaves out news, politics, violence and television on the open sites as well as it can, by their titles.
- `Clip credits.txt` in the reel's folder lists every clip. Dareful and some Wikimedia clips need a credit where you post, and the file has the line to copy. Read the site's licence before you use a clip in an advertisement, above all when it shows a person or a brand.

### Use the colours of your logo

Press **Add your logo** under the preview and choose a picture of it (PNG, JPG, WebP or SVG). The panel finds its main colours and uses them in the captions, big words, cards, icons, animations, flashes and light leaks of every style. The logo is also shown in the corner of some styles and on the last card.

- Letters stay easy to read: a dark logo colour is made lighter where it is written over the video, and a bright one darker where white words sit on it.
- Red still means a warning, white flashes stay white, and coins stay gold.
- Switch off **Use its colours** to go back to the style's own colours and keep the logo.
- A new logo replaces colours you picked by hand. After that you can change them again.

### Copy the style of a video you like

1. Open the **Reference** tab of the Reel Editor and press **Add a reference video**.
2. If it is a before and after video, choose the side with the finished edit under **Copy**, or set the seconds it runs from and to. Only the first 90 seconds you choose are studied.
3. Press **Study it**. The panel measures every frame: cuts, zooms, flashes, colours, where the words are and how big, and how often something else fills the screen. This took about half a minute for a 12-second video here, and longer for longer ones.
4. Read **What it found** and correct anything that is wrong. A new style called "Like ..." is now chosen, and it stays in your list of styles.
5. Add your own video and transcript, then press **Make and place on timeline** as usual.

It copies the way a video is edited, never its pictures, words or sound. It picks the closest font and effects the panel has, so a special effect becomes a similar one. Cards and icons come from the panel's nearest style. If a hit or whoosh is heard on the cuts, similar sounds are added from the panel's library. If the sounds can't be told apart from the voice and music, the panel chooses the usual ones.

### Give feedback and let it learn

1. Plan or make a reel, then open the **Feedback** tab.
2. Write what should be different, in English, Neplish or Nepali. Put each wish on its own line or after a comma: `captions bigger, music sano gara, cuts faster, at 0:12 no icon, change Vsa to Visa`.
3. Read the list under it. It shows what each wish was understood as. If one is wrong, or says **What does this mean?**, choose the right meaning. The panel remembers that phrase.
4. Press **Re-edit and place on timeline**, or **Show it in the preview first**. The new version is placed next to the earlier one, so you can compare them and delete the one you don't want. **Undo last feedback** goes back a step.
5. Press **I like this reel** when it is right.

You can change the size, height and number of words, the speed of the cuts, zooms, effects on cuts, big words, icons, animations, music, sound effects, the colour look, brightness, pauses, the last card, the colour of the key words and the style. Icons, animations and big words can also be changed at one moment.

Two small neural networks do the work, and both run and learn on your PC. One reads your notes. The other learns which settings you end up with, and looks at the language, speech speed, length, shape and style of the video. Your next reel then starts from what it learned, and the panel says so. One reel moves it part of the way, and a few similar reels move it most of the way.

- It learns from your feedback, not from watching the video. It can't tell by itself whether a reel is good.
- It can't make a reel a set number of seconds long. The length follows what you say.
- Switch off **Start new reels from what it learned** to begin from the plain style. **Forget what it learned** deletes everything.
- If you use **My open timeline**, delete or mute the earlier version, or you will hear the voice twice.

### Change the words in After Effects

With **Words as text layers** on, the captions arrive as text layers with keyframes. Open the reel's composition, then the Words composition, and double-click a layer to change its words, font or colour. Big words behind you and full-screen cards stay clips, because they are drawn together with the picture. Switch the box off if you want every caption to look exactly like the preview. In Premiere Pro the captions are always clips: change the words in **Plan** and make the reel again.

### Mix several styles in one reel

A mix changes the style from part to part, with other caption looks, cards, big words and animations. A part lasts five seconds or more and ends with a sentence, so a short video may show only two or three of the styles. The colours, the grade and the music stay the same, so it still looks like one video.

| Mix | Styles in it |
|---|---|
| Creator mix | Orange tech, Founder gold, Viral white |
| Luxury mix | Luxury serif, Magazine, Royal violet |
| Tech mix | Neon cyber, Minimal glass, Purple glow |
| Study mix | Study board, Navy and sky, Newsroom |
| Hype mix | Red punch, Street poster, Viral white |
| Story mix | Gold story, Podcast night, Mono cinema |
| Fresh mix | Fresh green, Ocean calm, Navy and sky |
| Travel mix | Crimson travel, Sunset fade, Orange and sky glow |
| Best of all mix | Teal and gold, Street poster, Magazine, Neon cyber, Study board |

| Style | What it looks like |
|---|---|
| Teal and gold | Soft grey words with one big italic word, dials and charts |
| Orange tech | Capitals in a dark pill with the spoken word in orange, glass cards |
| Yellow retro | Thick yellow capitals, brush script and old computer windows |
| Clean white | Tiny captions and one tall white word |
| Neon alert | Glowing green words, red when something is wrong |
| Gold story | White serif words, app tiles and gold cards |
| Purple glow | One or two round words with a purple glow, counters and diagrams |
| Navy and sky | Navy and sky words with a white edge, made for education and office videos |
| Orange and sky glow | Two colours with a glow, small app tiles, logo and topic always on screen |
| Crimson travel | Tall crimson capitals, with pictures of the places you name behind the person |
| Founder gold | Heavy capitals with a gold key word and light rays, for business and money |
| Magazine | A thin serif word as large as the picture, small spaced capitals |
| Neon cyber | Cyan and pink light, digital rings and code, for tech and gaming |
| Minimal glass | Sentences in a frosted pill, lit word by word |
| Red punch | Slanted capitals in white and red, for sport and hard truths |
| Podcast night | Plain bold captions with a sound ring behind the head |
| Study board | Clean labels with pages, icons and light bulbs, for lessons and exams |
| Luxury serif | Champagne italic words with silk and gold dust |
| Street poster | Condensed capitals on yellow tape, torn paper cuts |
| Ocean calm | Rounded words with a blue key word, waves of light |
| Newsroom | Red and white labels, a globe and alerts |
| Sunset fade | Round words that fade from pink to orange |
| Mono cinema | Black and white, small typed words and one tall title |
| Fresh green | Lime and forest green labels, for saving, farming and health |
| Viral white | The big outlined caption, one lit word at a time |
| Royal violet | Serif titles with a violet shine and a ring of words round you |

The finished video should be about as long as yours. Only silence and fillers are cut, and the message at the end says how many seconds that was. To cut nothing, set **Pauses** to **Keep the whole video**.

Good to know:

- Paste the transcript whenever you can. Without it the panel listens, and Nepali is often heard wrong. If the message says no words were understood from one time to another, that part stays in the video, but it has no captions until you paste the transcript.
- The transcript has to match what is said, in the same order. If the message says few words were matched, check that first.
- **Animations** in the bottom row sets how many you get: **Often**, **A few** or **None**. They need **Behind the person** to be on, because they go behind you.
- If one word comes a little early or late, move its clip on the timeline.
- On an open timeline you hear your old voice track too if it lies under the reel. Mute it.
- The movement and colour are part of each shot, so to change them, make the edit again.
- On a laptop with built-in graphics, a 22-second reel with all its layers took about 4 and a half minutes, while a second reel was being made. Longer videos take longer. Without a transcript, listening to a 47-second video took another 3 to 4 minutes.

## Make a reel with Auto Edit

1. Save your project first, so the panel knows where to keep its files.
2. Press **Add clips** and choose your videos and photos, or press **Use my timeline**.
3. Press **Add song** and choose a song you are allowed to use. Cuts land on its beat, and its biggest lift lands on the big moment of the template. Without a song the panel cuts to a steady beat and adds only sound effects.
4. Pick a template, and type a title if you want one.
5. Choose a new timeline or your open one under **Put it on**, then press **Make and place on timeline**. The shots, look, transitions, text, music, sounds and voice are separate layers.
6. Watch the result in the panel. **Try another cut** picks different moments and places the new edit too.

The finished video is also saved as an MP4, in the `Auto-edit` folder next to your project.

| Type | Templates |
|---|---|
| Montage | Velocity, Smooth slow-mo, Beat sync, Attitude, Glow up, Soft cinematic, Mini vlog, Travel, Glitch hype, Memory rewind, Wedding film, Gym power, Luxury reveal, Product drop, Food close-up, Night drive, Party lights |
| Photos (3 or more) | Photo dump, Photo in a photo, Year recap, Paper collage, Love story |
| Talking | Bold business, High energy, Clean talk, Documentary talk, Interview, Coach, Tech review, Story time |

Talking templates cut silence and fillers such as "um", zoom in on some cuts, and add captions. Set the language first, and check the captions before you post. To correct a word, delete the Captions clip and make new ones with the Caption Panel.

Slow motion looks best with footage filmed at 60 frames a second or more. The movement and colour are part of each shot, so to change them, make the edit again.

To use your own words, open **Use my own script** and paste it before you press **Make and place on timeline**. The captions then use your exact spelling, and the pauses are still cut. Choose **Whole talk** under Length to use all of the talk, and set **Pauses** to **Keep the whole video** to cut nothing. **Captions** can go behind the person here too.

## Make captions

1. Open your sequence or composition. Mute the music track, so that only the voice is heard.
2. Pick the language. For Nepali and Hindi keep the accuracy on **Best**. **Fast** is for English only.
3. Press **Listen to timeline**. The first time, it downloads the speech model you picked.
4. In **Words**, click a word to correct it. **Make key word** chooses the big word of a caption. **Roman letters** writes "yo" for "यो".
5. In **Styles**, pick a look. The colours are under the preview: a new colour keeps the glow, shine or 3D depth of the style, and the effect has a colour of its own. In **Adjust**, change the size, height, fonts, movement and layout.
6. Press **Add captions**.

| App | Add as | What you get |
|---|---|---|
| Premiere Pro | Styled clip | A see-through video on a track above your footage. It looks the same as the preview. **Change clip** opens it again. |
| Premiere Pro | Plain caption track | Premiere Pro's own captions, which you can edit but which have no style. |
| After Effects | Editable text layers | A composition with one text layer per word. They are simpler than the preview: letters move as whole words, metal colours have two shades, and there are no echo lines and no emoji. |
| After Effects | Finished clip | The same see-through video as in Premiere Pro. |

Styled clips are saved in a `Captions` folder next to your project. Keep that folder with the project. A minute of vertical video takes roughly 400 MB.

### Take the colours from your logo

1. Press **Colours from my logo** under the preview, and choose a png, jpg, webp or svg file.
2. **Best for each word** gives the main words a gradient, numbers and names a plain colour, and short words a stroke. Words over a bright or busy picture get a stroke too, so that they can be read. You can also choose **Gradient on all**, **Plain on all** or **Stroke on all**.
3. To change one word, click it in **Words** and pick a **Logo colour**.

The glow, shine and depth of the style stay. A black, white or grey logo gives white, silver and black. **Stop using my logo** brings the old colours back.

### Use your own script

1. In **Words**, open **Use my own script** and paste what is said, in the same order.
2. Press **Put my script on the voice**. The panel listens, matches your words to the ones it hears, and places the rest using the pauses.

Your spelling is kept, in Nepali letters or Roman ones. To skip the speech model, set the accuracy to **Fit my script to the voice, no AI**. A plain computer voice reads your script, and the panel lines the two recordings up by their sound. In a test with seven English videos, 95 of 100 words landed within 0.3 seconds of where a speech model heard them. Nepali could not be measured, so check those captions. If the message says few words were matched, check that the script follows what is really said.

**Open .srt** brings in a subtitle file you already have, and **Save .srt** writes one.

### Add emoji

In **Adjust**, set **Emoji** to **Above the words** or **Under the words**. The panel then picks an emoji for the words it knows, in English and Nepali, and never the same one twice in a row.

To choose one yourself, type it after a word, in **Words** or in your script: `save money 💰`. Emoji in your script also work in **Auto Edit**. The Reel Editor leaves them out, because it has its own icons.

In After Effects, emoji are only in the finished clip. The editable text layers don't have them.

### Put captions behind the person

In **Adjust**, set **Depth** to **Key word behind the person** or **All words behind the person**, and add the captions as a finished clip. The words move up to head height, unless you set a height yourself.

- **Key word** keeps the words above it in front of the person. Lines under it go behind too, so they never cover the face. Styles in **Follow** always go behind completely.
- It is the slowest part. On a laptop with built-in graphics, expect several times the length of the captions.
- Clips that move, zoom, turn or play faster are followed. In After Effects, 3D layers are read as flat, and layers with time remapping are skipped.
- People inside nested sequences or pre-compositions are not found. Add the captions inside the nested one.
- If you move, scale or cut the footage afterwards, open the captions with **Change clip** and press **Update clip**, because the cut-out follows the old position.
- If nobody is found, the captions are added in front and the panel tells you why.
- It works best with one clear person. Fine hair and fast hands can show a rough edge.

## Add transitions

1. Put the playhead near a cut. In Premiere Pro the two clips must touch on the same track. In After Effects one layer must end where the next one starts.
2. Hover over a transition to see it move. Click it to see it large and hear its sound.
3. Set the length, direction, colours and sound.
4. Choose **Cut nearest the playhead** or **Every cut**, then press **Add transition**.

**Camera** transitions move the footage. In Premiere Pro they add Motion keyframes to the two clips, and they skip clips that already have keyframes at the cut. In After Effects they add an adjustment layer. All the others put a short clip over the cut.

| Group | Examples |
|---|---|
| Camera, Light, Digital | Whips, zooms, spins, light leaks, film burns, glitches |
| Liquid | Cartoon, neon, glossy and seamless liquid that flows, drips, splashes or swirls |
| Seamless | Push, film roll, zoom through, spin through, pixel stretch |
| 3D and paper | Cube, flip card, doors, page turn, folding paper, torn in half |
| Slides, Shapes, Wipes, Colour bands | Bars, circles, stripes and clean wipes |
| Blends, Texture | Paint strokes, ink, smoke, burn through |

**Seamless**, **3D and paper**, **Wipes** and **Blends** show both of your clips, so they are drawn from your footage and take a little longer. If you change the footage at the cut afterwards, open the transition with **Change clip** and press **Update clip**.

Clips shorter than the transition are skipped, and the panel tells you how many.

## Add sounds and photos

Open **Sounds and Photos**. Everything it adds goes on a free track, so your own tracks are not touched.

**Sounds**

1. Press **Play** to listen, and **Add** to put a sound at the playhead. Set **At the playhead** to **Its loudest moment** when a hit has to land exactly there.
2. **Add your sound folder** and **Add sound files** show your own sounds in the same list.
3. **Search online** looks for free sounds.
4. **Make this sound** makes a new one from a few English words, such as `heavy metal door slam`. It runs on your PC.

**Auto sounds**

1. Choose the **Feel** and **How many**, and press **Find the moments**. The panel looks at the cuts, graphics and movement on your timeline.
2. Listen, change or untick what you don't want, then press **Add the sounds**.

**Photos** finds free pictures and puts one at the playhead. Search in English, because it finds the most.

- Files are saved in a `Sounds and photos` folder next to your project. When a licence asks for a credit, the line to paste in your description is in `Credits.txt` in that folder.
- Openverse allows about ten searches a day without an account. After that the panel searches Wikimedia Commons only.
- Check the licence page of a file before you use it in paid work.

## Add effects

1. Put the playhead where the effect should start.
2. Pick an effect, and set its length, strength, colours and sound.
3. Press **Add at playhead**.

**Movement** effects add Motion keyframes in Premiere Pro, and an adjustment layer in After Effects. **App effects** use the app's own effect. In Premiere Pro they go on the whole clip.

**Clip in**, **Clip out** and **Clip moving** move one clip over the others, such as a logo or a photo. In After Effects they move the selected layer. In Premiere Pro they move the top clip at the playhead. For an exit, put the playhead where it should start leaving. One clip can have both an entrance and an exit.

**Speed** effects are Hyperlapse, Time-lapse, Light trails, four speed ramps, Slow motion, Fast forward, Rewind and Boomerang. They make a new clip above yours, and yours stays as it is. They need enough footage after the playhead, and the sound under them does not change speed. Hyperlapse looks best on a shot where the camera moves forward.

**Grid** has grids, walls of screens, puzzles and mirrors. **Picture** changes the whole picture: glass shatter, page peel, fluted glass, fisheye, LED wall and more. **Echo and delay** leaves trails behind movement.

Strobe, police light and lightning effects flash quickly. Warn viewers, because flashing can trigger seizures in people with photosensitive epilepsy.

### Animate text letter by letter (After Effects)

1. Select one or more text layers. If nothing is selected, the panel takes the top text layer at the playhead.
2. Put the playhead where the text should start moving.
3. Open **Effects**, press **Text**, and pick one of the 22 animations, such as **Typewriter**, **Words rise**, **Blur to sharp** or **Wave**.
4. Choose **Comes in** or **Goes out**, and whether it moves by **Letters**, **Words** or **Lines**. Then press **Add at playhead**.

One text can have an animation that comes in, one that goes out and one that repeats. A new one of the same kind takes the place of the old one. They are normal After Effects text animators, so you can change their settings on the layer. **Take text animation off** removes the ones from this panel and leaves your own.

Nepali and Hindi text moves word by word, because the joined letters would come apart. Premiere Pro does not let panels animate the letters of its titles, so use the titles in **Animated Graphics** there.

## Add animated graphics

1. Put the playhead where the graphic should start.
2. Pick one, then type your own text and numbers under the preview. Graphs and lists take one item per line, such as `Jan 20`.
3. Set the length, size, place, colours and font, then press **Add at playhead**.

Numbers are written the way you type them: `Rs. 1,25,000` counts up with the same commas, and Nepali digits stay Nepali. The clips are saved in a `Graphics` folder next to your project.

- **Paper** has Paper cut letters, Torn paper strips, Paper highlight, Newspaper headline, Word match cut and more. They work with any text, in English or Nepali. For **Paper highlight**, type the text, then the words to mark.
- **Maps** has a zoom to a place, a travel route, a spinning globe, countries that light up and the 77 districts of Nepal. Type place names in English or Nepali.
- **Icons**: type a word such as `rocket`, a company name such as `Instagram`, or an emoji. In lists, write `icon name: your words` on each line.
- **Posts and stories**, **Screens** and **Titles** have some graphics that hold your own photo or video.
- Put stars around a word to make it stand out, where the graphic says so: `study in *Malta*`.

Nepal is drawn with its official map of 2020. Other borders follow who controls the land today, and some countries draw them differently. Check the map before you post a video about a border. See [data/CREDITS.md](data/CREDITS.md).

### Use templates you already have

Above the graphics, press **Choose a .mogrt file** in Premiere Pro or **Choose an .aep file** in After Effects. The template goes on the timeline at the playhead, on a free track above your footage.

- In Premiere Pro, select it and change its words and colours in **Properties**, or in **Essential Graphics > Edit** in older versions.
- In After Effects, the panel adds the main composition of the project. Double-click its layer to open it.

### Put it behind the person

Tick **Behind the person** before you press **Add at playhead**. It is in **Animated Graphics**, **Effects** and **Glass and Shapes**. In **3D Carousel** set **Person** to **Cards stay behind them**. The person is cut out for you, the background stays see-through, and nothing has to be masked by hand.

Graphs, titles and carousels move up by themselves, so that they look out from behind the head. If you set **Down** yourself, your height is kept. The notes under "Put captions behind the person" apply here too. In **Effects** the tick box is hidden for effects that change the clip itself.

A carousel with **Background** set to a colour replaces the room behind the person.

## Make a 3D carousel

1. Press **Choose photos and videos** and pick up to 50. Until then the panel shows coloured cards.
2. Pick a layout. Set the speed, camera and card shape. **Cards** can be the photo only, or have a frame in your colour, glass, gold or silver.
3. Under the preview, set the corners, curve, thickness, shine, side light and focus blur of the cards.
4. Leave the background see-through to put it over footage, or choose a colour.
5. Press **Add at playhead**.

Videos play inside their cards without sound, and start again if they are shorter than the carousel. In the list of your files, **Starts at** sets the second a video starts from.

### Put a person in the middle of the ring

1. Put the playhead over a clip with one person in it.
2. Pick one of these: Classic ring, Tight ring, Wide orbit, Tilted orbit, Saturn, Wavy ring, Turning cube, Close orbit, Crown, Two rings, Spiral stairs, Tall spiral or Wide spiral.
3. Set **Person** to **Cards go around them**. The preview shows a grey figure where the person will be.
4. Press **Add at playhead**.

The far cards pass behind the person and the near cards pass in front. The ring is made as wide as the person, sits under the chin so that the face stays clear, and follows the person if they move. **Zoom** makes the ring wider, and **Tilt** shows it more from above. Spirals pass in front of the face at times. **Two rings** needs a person you can see down to the knees, because its lower ring is around the legs. With the other layouts, the cards can only stay behind the person.

## Make a graphic like one you saw, with your own picture

This is the **Picture graphics** tab.

1. Press **Choose reference graphic** and pick a short video of it, 1 to 15 seconds long. Set **From** and **to** if you only want a part.
2. Press **Study this part**. The panel follows every part that moves and lists them.
3. Press **Choose my pictures**.
4. For each part choose one of your pictures, **Words**, **A plain shape** or **Leave out**. A shape can carry words too.
5. Set the fit, font, speed and background at the bottom. **Cut out the person or product** removes the background of your picture.
6. Press **Add at playhead**.

In After Effects you get one composition with real text, shape and picture layers. Each has keyframes for position, size, turn and opacity. In Premiere Pro every part is its own clip above your video with keyframes in **Effect Controls**, and words are pictures: to change them, change them in the panel and add the graphic again. Every sound is a clip of its own. The sounds are picked from the panel's library to fit each movement; none are taken from the reference.

It works best on a plain background with parts that don't overlap. A moving background, parts that melt into each other, hand-drawn animation and complex 3D can't be followed well. The panel warns you when the background moves. Set wrong parts to **Leave out**.

## Cut out a person, pet or product

1. Put the playhead on the clip, and press **My frame** to see your own picture in the preview and in every look.
2. Pick a look. Its settings and colours are under the preview.
3. Choose **Person** or **Pet or product**, and which part to do: this clip, from the playhead, or the whole video.
4. Press **Cut out**.

| Group | What it does |
|---|---|
| Background | Removes the background, blurs it, takes out its colour, or puts a colour, your own picture or a moving pattern there |
| Outline | A sticker edge, neon, fire, torn paper, scribbles or a shadow around the body |
| Person | Echo trail, clones, freeze frame, hologram, gold, comic, burn in and burn away |
| Words | Your words around the person, behind the head, on the wall, along the outline, or fixed to them |
| Time | Contrast motion (the person moves at normal speed while the world races), slow or frozen person, frozen world |
| Crowd | Crowd reveal, a crowd of copies behind the person, or one clear person in a blurred crowd |
| Next clip | The person from the next clip slides, pops, zooms or swings in just before the cut |

You get a see-through clip above your own. Keep your clip where it is, unless the look is **Remove background**: that one switches your clip off, so that you can put any background below.

- Things the person holds or sits on, such as a chair, can be cut out with them.
- **Pet or product** works best with one clear subject. If several animals move around, it can miss some of them.
- **Freeze frame** stops the picture and lets the sound go on.
- **Blur the person** and **Pixelate the person** can miss a frame. If you use them to hide someone, look at every frame before you post.

## Put glass and other looks on your shapes

In After Effects:

1. Draw a rectangle, a circle or any other shape, or type a text, and leave that layer selected.
2. Open **Glass and Shapes** and pick a look.
3. Press **Put on my shape**.

The look is built from After Effects' own effects, on layers you can edit. Move, resize or animate your shape and the look follows. You can select several shapes at once. **Remove look** gives you your plain shape back. If nothing is selected, the panel adds a shape for you.

In Premiere Pro, panels cannot read a shape you drew there. Draw it in the panel instead: drag in the preview to place it, and drag its edge to resize it. **Add at playhead** makes a see-through clip from the picture under it. If you change that picture, open the clip with **Change clip** and press **Update clip**.

| Group | Looks |
|---|---|
| Glass | Liquid, clear, frosted, dark, coloured, gradient, rainbow edge, ribbed, water, ice, pixel, bubble |
| Border | Neon, running light, draw on, rainbow line, dashes, electric, hand drawn, corner marks and more |
| Card | Moving gradient, glow, soft 3D, clay, gold, silver, hologram, sticker, paper, highlighter and more |
| Lens | Magnifier, blur, pixels, black bar, spotlight, X-ray, night vision, old film, glitch, pencil sketch and more |
| Picture | Your picture or video inside the shape, with or without a frame |

- For the smoothest glass in After Effects, set the project to 16 bits per channel in **File > Project Settings > Color**.
- If you hide a face or a number plate with **Blur area**, **Pixel area** or **Black bar**, look at every frame before you post.

## Change a clip later

Clips from Captions, Transitions, Effects, Animated Graphics, 3D Carousel and Auto Cutout can be opened again, with all their words, colours and settings. In Premiere Pro this also works for Glass and Shapes. In After Effects those looks stay on your shape and are changed there.

1. Put the playhead on the clip, or select it.
2. Open the panel that made it and press **Change clip**.
3. Change what you like, then press **Update clip**. The new clip takes the place of the old one, so your cuts, position and keyframes stay.
4. Press **Stop changing** when you are done. The panel goes back to what you had open before.

- A transition that is on every cut changes on every cut. If you copied a clip on the timeline, the copies change too. To change only one, add it as a new clip.
- The sound that came with the clip stays as it is.
- The settings are in a small `.json` file beside each clip, with the same name. Keep the two together. Clips made before this version do not have one.
- The old video files stay in the folder. Delete them when the project is finished, if you need the space.

## Grade colours

1. Put the playhead on a clip, or choose **Every clip**.
2. Press **Check only** to see your own footage in every look. Drag the slider under the preview to compare before and after.
3. Pick a look and its strength, then press **Grade**.

The panel corrects white balance, brightness, contrast and colour strength for each shot, and watches faces while it does. It uses one correction per shot, because a new one for every frame would flicker.

The graded clip goes directly above the original and follows its position, size and rotation. Delete it to go back. Effects, masks and opacity on the original are not copied. Grade before you add transitions and effects, so that they apply to the graded picture. Photos and clips with changed speed are skipped.

## Use the Toolbox

Select one or more clips, or put the playhead on one. Then press a button.

| Part | What it does |
|---|---|
| Position and size | Types exact numbers, or sets keyframes with the diamond buttons |
| Anchor and place | Moves the anchor point, lines up, fits, fills and flips |
| Time | Staggers clips, changes speed, plays backwards, freezes a frame, cuts at scene changes, lines up two recordings by their sound |
| Sound across a cut | J cuts and L cuts |
| Nests | Nests clips together or one by one, opens a nest again, makes a true copy |
| New layer | Text, adjustment layer, colour, or a picture from the clipboard |
| Quick effects | 20 effects from the app, one press each |
| Your effects | Keeps the effects of one clip, to put them on others |
| Check the edit | Marks black gaps, single flash frames, missing files, and sound that stops too early or late |
| Another shape | Makes a copy in 9:16, 4:5, 1:1 or 16:9 |
| Project | Puts unused files in a folder. Nothing is deleted. |

- J cuts and L cuts are only in Premiere Pro. Using an .ffx preset file and freeing memory are only in After Effects.
- Premiere Pro does not let panels make its own text layers, so **Text** opens **Animated Graphics** there.

## If something goes wrong

When a message is red, press **Copy details** beside it and paste the text where you ask for help. It has the version, the app, the message and the place in the code. It is only copied, never sent, and your Windows user name is left out.

| Problem | Try this |
|---|---|
| The panel is not in the menu | Restart the app. Then run Install.bat again. If it is still missing, copy the folder `%APPDATA%\Adobe\CEP\extensions\com.captionpanel` into `C:\Program Files (x86)\Common Files\Adobe\CEP\extensions`. |
| "ffmpeg was not found" or "uv was not found" | Run Install.bat again. |
| "It is in front, because the person could not be found" | The message ends with the reason. Put the playhead over a clip with a person in it. If the person finder is missing, run Install.bat again with internet. |
| The reel is much shorter than the video | Read the message under the preview: it says how much was cut. Set **Pauses** to **Keep the whole video**, or paste the transcript. |
| "No words were understood from ..." | Paste the transcript. The video is complete, only the captions of that part are missing. |
| A file "was not found" | It was moved, renamed or deleted. Put it back, or relink it in the app. |
| "Few words were matched" | Check that the script follows what is really said, in the same order, and that no music is louder than the voice. |
| "No sound found" | Unmute the voice track. |
| "The sound is inside nested or offline clips" | Open the nested sequence and make the captions there, or relink the missing files. |
| Nepali words are wrong | Use **Best**, set the language to Nepali, and correct the rest in **Words**. |
| Nepali letters look broken in After Effects | See step 2 under "Open it in After Effects". |
| After Effects uses the wrong font | Restart After Effects after installing. |
| The captions have dark or white edges in Premiere Pro | Right-click the clip in the Project panel, choose **Modify > Interpret Footage**, and set the alpha to straight. |

To update, download the ZIP again, close both apps and run Install.bat. If you had the old separate panels docked, close them and open **Caption Panel** once. To remove the panels, delete the folder `%APPDATA%\Adobe\CEP\extensions\com.captionpanel`.

## Good to know

- Adobe plans to turn off this type of panel by default in December 2028. Before then it will need a rewrite as a UXP plugin.
- Speed ramps are made as new clips, because Premiere Pro does not let panels change time remapping on your own clips.
- The Reel Editor comes with ten free music tracks. For other songs, use ones you have a licence for, or add a trending sound in the app when you post.
- The colour grade is automatic. It is a good start, but a difficult scene can still need your own corrections.

## Licences

The fonts are open source (SIL OFL or Apache 2.0), with each licence in `fonts/`. The sounds and the music are CC0, which means free for any use. Their sources are in [sounds/CREDITS.md](sounds/CREDITS.md) and [music/CREDITS.md](music/CREDITS.md). The icons are from [Lucide](https://lucide.dev) (ISC, see `LICENSE-lucide.txt`) and [Simple Icons](https://simpleicons.org) (CC0). App logos belong to their owners. The maps, flags and places are listed in [data/CREDITS.md](data/CREDITS.md). The emoji come from the emoji font in Windows.

The installer downloads these, and they are not part of this repository: [Robust Video Matting](https://github.com/PeterL1n/RobustVideoMatting) (GPL-3.0) and [U-2-Net](https://github.com/xuebinqin/U-2-Net) (Apache 2.0, from the [rembg](https://github.com/danielgatis/rembg) project) find the person, and [eSpeak NG](https://github.com/espeak-ng/espeak-ng) (GPL-3.0) reads the script, and [Earshot](https://github.com/Leonxlnx/earshot) (MIT) makes sounds.

The voices are read by [Piper](https://github.com/OHF-Voice/piper1-gpl) (GPL-3.0), downloaded the first time you use one. The [voices](https://huggingface.co/rhasspy/piper-voices) are Kristin and John (public domain) and the Nepali Chitwan voice (CC0). Clips from the internet keep the licence of their own site.

## For developers

```
node test/check.js                                    # logic, data and host scripts
node test/shapes-check.js                             # every shape look and cutout, built in a stand-in for After Effects
node test/reference-check.js                          # reference styles and Picture graphics, on drawn videos and both stand-ins
node test/tools-check.js                              # the Toolbox, in stand-ins for both apps
node test/stock-check.js                              # the Clips tab: search words, scenes and the answers of each site
node test/taste-check.js                              # the Feedback tab: notes it has never seen, and what it learns from a few reels
npx electron test/transitions-check.js                # every transition, drawn
npx electron test/reel-check.js                       # every kind of moment and animation in all Reel Editor styles and mixes; PART=0/3, 1/3 and 2/3 share it out
npx electron test/shell.js PPRO video.mp4 out         # the Captions tab outside Adobe (or AEFT)
npx electron test/shell.js PPRO video.mp4 out fx.html # or another page: panel (all tabs), reel, auto, effects, graphics, carousel, remake, cutout, shapes, grade, library, tools
```

For several clips, write them as `"a.mp4|b.mp4"`. Set `CALLS=folder` to record what a panel asks the app to do.

Open `test/gallery.html`, `test/transitions.html`, `test/effects.html` and `test/graphics.html` (`?g`, `?c` or `?s`) in a browser to see everything at once. They need a local web server, for example `npx serve`.
