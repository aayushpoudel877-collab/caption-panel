// Runs inside Premiere Pro and After Effects (ExtendScript, so old JavaScript only).
// Every function returns "OK\n..." or "ERR\n<message>". Text is encoded so no letters get lost on the way.
var CP_AE = typeof CompItem !== 'undefined';

function cpRun(fn) {
    try { return 'OK\n' + fn(); } catch (e) { return 'ERR\n' + encodeURIComponent(e.cp ? e.message : 'The app reported: ' + e.toString() + (e.line ? ' (line ' + e.line + ')' : '')); }
}
function cpFail(msg) { var e = new Error(msg); e.cp = true; throw e; }

function cpComp() {
    var c = app.project && app.project.activeItem;
    if (!(c instanceof CompItem)) cpFail('Open the composition you want to work on, click its timeline, then try again.');
    return c;
}
function cpSeq() {
    var s = app.project && app.project.activeSequence;
    if (!s) cpFail('Open the sequence you want to work on, then try again.');
    return s;
}
function cpReadJson(path) {
    var f = new File(path);
    f.encoding = 'UTF-8';
    if (!f.open('r')) cpFail('Could not read ' + path);
    var s = f.read();
    f.close();
    return eval('(' + s + ')'); // written by this panel a moment ago; After Effects has no JSON.parse
}

// Line 1: app, width, height, fps numerator, fps denominator, length, project file, name, clips skipped
// Then one line per audible clip: file, start, end, source start, speed
function cpInfo() {
    return cpRun(function () {
        var rows = [], skipped = 0, head, i, j;
        if (CP_AE) {
            var c = cpComp();
            head = ['AEFT', c.width, c.height, Math.round(c.frameRate * 1000), 1000, c.duration, app.project.file ? app.project.file.fsName : '', c.name];
            for (i = 1; i <= c.numLayers; i++) {
                var l = c.layer(i);
                if (!l.hasAudio || !l.audioEnabled) continue;
                if (!(l.source instanceof FootageItem) || !l.source.file || l.source.footageMissing || l.stretch <= 0) { skipped++; continue; }
                var from = Math.max(l.inPoint, 0), to = Math.min(l.outPoint, c.duration), speed = 100 / l.stretch;
                if (to > from) rows.push([l.source.file.fsName, from, to, (from - l.startTime) * speed, speed]);
            }
        } else {
            var s = cpSeq();
            head = ['PPRO', s.frameSizeHorizontal, s.frameSizeVertical, 254016000000, s.timebase, Number(s.end) / 254016000000, app.project.path || '', s.name];
            for (i = 0; i < s.audioTracks.numTracks; i++) {
                var t = s.audioTracks[i];
                if (t.isMuted()) continue;
                for (j = 0; j < t.clips.numItems; j++) {
                    var k = t.clips[j], path = '';
                    if (k.disabled) continue;
                    try { path = k.projectItem.getMediaPath(); } catch (e) {}
                    if (!path || !new File(path).exists) { skipped++; continue; }
                    if (k.isSpeedReversed && k.isSpeedReversed()) { skipped++; continue; }
                    rows.push([path, k.start.seconds, k.end.seconds, cpSource(k), cpPace(k)]);
                }
            }
        }
        head.push(skipped);
        var lines = [head].concat(rows);
        for (i = 0; i < lines.length; i++) {
            for (j = 0; j < lines[i].length; j++) lines[i][j] = encodeURIComponent(String(lines[i][j]));
            lines[i] = lines[i].join('\t');
        }
        return lines.join('\n');
    });
}

function cpFindItem(bin, path) {
    for (var i = 0; i < bin.children.numItems; i++) {
        var it = bin.children[i];
        if (it.children && it.children.numItems) { var hit = cpFindItem(it, path); if (hit) return hit; }
        else if (it.getMediaPath && it.getMediaPath().toLowerCase() === path.toLowerCase()) return it;
    }
    return null;
}
function cpImport(path) {
    var had = cpFindItem(app.project.rootItem, path);
    if (had) return had;
    if (!app.project.importFiles([path], true, app.project.rootItem, false)) cpFail('Premiere Pro could not import ' + path);
    var item = cpFindItem(app.project.rootItem, path);
    if (!item) cpFail('The captions were imported but not found in the Project panel. Drag this file to the timeline: ' + path);
    return item;
}

// Premiere Pro gives the in and out points of a sped up clip divided by its speed, but the times of its keyframes in seconds of the source
function cpPace(k) { var v = k.getSpeed ? Number(k.getSpeed()) : 1; return v > 0 ? v : 1; }
function cpSource(k) { return k.inPoint.seconds * cpPace(k); }
// Moves both ends of a clip, and what it shows with them
function cpTrim(k, from, to) {
    var a = k.start.seconds, b = k.end.seconds, x = k.inPoint.seconds, y = k.outPoint.seconds;
    if (from >= b) { k.end = cpTime(to); k.start = cpTime(from); } else { k.start = cpTime(from); k.end = cpTime(to); }
    k.inPoint = cpTime(x + from - a); k.outPoint = cpTime(y + to - b);
}

// Is this track empty between two times?
function cpFree(track, from, to) {
    for (var i = 0; i < track.clips.numItems; i++) {
        var c = track.clips[i];
        if (c.start.seconds < to - 0.001 && c.end.seconds > from + 0.001) return false;
    }
    return true;
}
// Premiere Pro: a track that is free there. "above" also needs every higher track to be free, so the clip shows on top.
// first: look from this track down instead, counted from 0
function cpTrack(s, kind, from, to, above, path, first) { var n = cpTrackNo(s, kind, from, to, above, path, first); return (kind === 'video' ? s.videoTracks : s.audioTracks)[n]; } // looked up after a new one was made
function cpTrackNo(s, kind, from, to, above, path, first) {
    var list = kind === 'video' ? s.videoTracks : s.audioTracks, n = list.numTracks, best = -1, i;
    if (first > 0) for (i = first; i < n; i++) if (cpFree(list[i], from, to) && !(list[i].isLocked && list[i].isLocked())) return i;
    for (i = n - 1; i >= 0 && !(first > 0); i--) {
        if (cpFree(list[i], from, to) && !(list[i].isLocked && list[i].isLocked())) best = i;
        else if (above) break;
        if (!above && best >= 0) break;
    }
    if (above && best === 0) best = n > 1 ? 1 : -1; // leave V1 for footage
    if (best >= 0) return best;
    cpMoreTracks(s, kind, Math.max(1, (first || 0) + 1 - n));
    list = kind === 'video' ? s.videoTracks : s.audioTracks;
    for (i = list.numTracks - 1; i >= Math.max(1, first || 0); i--) if (cpFree(list[i], from, to) && !(list[i].isLocked && list[i].isLocked())) return i;
    cpFail('Add an empty ' + kind + ' track' + (path ? ', then drag this file onto it: ' + path : ' and try again.'));
}
// New tracks at the end. Premiere Pro 2026 takes the position of new sound tracks before their kind, older versions the other way round.
function cpMoreTracks(s, kind, many) {
    var count = function () { return (kind === 'video' ? s.videoTracks : s.audioTracks).numTracks; }, n = count(), late = parseInt(app.version, 10) >= 26, i;
    app.enableQE();
    for (i = 0; i < 2 && count() === n; i++) {
        var q = qe.project.getActiveSequence();
        try { if (kind === 'video') q.addTracks(many, n - i, 0); else if (late === !i) q.addTracks(0, 0, many, n - 1, 1); else q.addTracks(0, 0, many, 1, n); } catch (e) {}
    }
}
function cpTime(seconds) {
    var t = new Time();
    t.seconds = seconds;
    return t;
}
function cpClear(clip) { try { var f = clip.getFootageInterpretation(); f.alphaUsage = 1; clip.setFootageInterpretation(f); } catch (e) {} } // see-through parts as they are in the file
// db: how much louder or softer than the file. A still picture gets its length, and size in percent.
function cpAddFile(path, start, length, kind, db, first, size) {
    path = new File(path).fsName;
    if (CP_AE) {
        var c = cpComp(), i, item = null;
        for (i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i);
            if (it instanceof FootageItem && it.file && it.file.fsName === path) { item = it; break; }
        }
        if (!item) {
            item = app.project.importFile(new ImportOptions(new File(path)));
            if (kind === 'video') item.mainSource.alphaMode = AlphaMode.STRAIGHT;
        }
        var l = c.layers.add(item);
        l.startTime = start;
        if (size) { l.outPoint = start + length; l.property('ADBE Transform Group').property('ADBE Scale').setValue([size, size]); }
        if (db) l.property('ADBE Audio Group').property('ADBE Audio Levels').setValue([db, db]);
        if (kind === 'video') l.moveToBeginning(); else l.moveToEnd();
        return;
    }
    var s = cpSeq(), clip = cpImport(path), track = cpTrack(s, kind, start, start + length, kind === 'video', path, first), j, k;
    if (kind === 'video') cpClear(clip);
    if (size && clip.setOutPoint) { clip.setInPoint(0, 4); clip.setOutPoint(length, 4); } // or it would write over what comes after it
    track.overwriteClip(clip, cpTime(start));
    if (!db && !size) return;
    for (j = track.clips.numItems - 1; j >= 0; j--) if (Math.abs(track.clips[j].start.seconds - start) < 0.05) k = track.clips[j];
    if (!k) return;
    if (size) { cpTrim(k, k.start.seconds, start + length); cpMotion(k).properties[1].setValue(size, true); }
    if (db) k.components[0].properties[1].setValue(Math.min(1, Math.pow(10, (db - 15) / 20)), true); // Volume, Level: 1 stands for +15 dB
}
function cpUndo(name, fn) {
    if (!CP_AE) return fn();
    app.beginUndoGroup(name);
    try { return fn(); } finally { app.endUndoGroup(); }
}

// Put a rendered clip above everything else, at "start" seconds.
function cpPlace(path, start, length) {
    return cpRun(function () { cpUndo('Add captions', function () { cpAddFile(path, start, length, 'video'); }); return ''; });
}

// Plain, editable captions on Premiere Pro's own caption track.
function cpCaptionTrack(path) {
    return cpRun(function () {
        var s = cpSeq(), item = cpImport(new File(path).fsName);
        if (!s.createCaptionTrack) cpFail('This version of Premiere Pro cannot add a caption track. Drag the .srt file from the Project panel to the timeline.');
        s.createCaptionTrack(item, 0);
        return '';
    });
}

function cpRgb(hex) {
    return [parseInt(hex.substr(1, 2), 16) / 255, parseInt(hex.substr(3, 2), 16) / 255, parseInt(hex.substr(5, 2), 16) / 255];
}
function cpShadow(layer, color, opacity, direction, distance, softness) {
    var s = layer.property('ADBE Effect Parade').addProperty('ADBE Drop Shadow');
    s.property(1).setValue(cpRgb(color).concat([1]));
    s.property(2).setValue(opacity * 255);
    s.property(3).setValue(direction);
    s.property(4).setValue(distance);
    s.property(5).setValue(softness);
}
function cpRamp(fx, from, a, to, b) { // points are in comp space on text and shape layers
    var g = fx.addProperty('ADBE Ramp');
    g.property(1).setValue(from); g.property(2).setValue(cpRgb(a).concat([1]));
    g.property(3).setValue(to); g.property(4).setValue(cpRgb(b).concat([1]));
}
function cpText(comp, d) {
    var l = comp.layers.addText(d.text), tr = l.property('ADBE Transform Group'), i, z = d.size;
    var src = l.property('ADBE Text Properties').property('ADBE Text Document'), doc = src.value;
    doc.resetCharStyle();
    doc.font = d.font;
    doc.fontSize = z;
    doc.tracking = d.track;
    doc.applyFill = true;
    doc.fillColor = cpRgb(d.fill[1]);
    doc.applyStroke = d.light === 'outline' || !!d.edge;
    if (doc.applyStroke) { doc.strokeColor = cpRgb(d.edge || d.glow || '#000000'); doc.strokeWidth = z * (d.light === 'outline' ? 0.2 : 0.17); doc.strokeOverFill = false; }
    doc.justification = ParagraphJustification.CENTER_JUSTIFY;
    src.setValue(doc);

    var t = [], pos = [], scale = [], rot = [], op = [], blur = [], blurred = false;
    for (i = 0; i < d.keys.length; i++) {
        var k = d.keys[i];
        t.push(k[0]); pos.push([k[1], k[2]]); scale.push([k[3], k[4]]); rot.push(k[5]); op.push(k[6]); blur.push(k[7]);
        if (k[7] > 0.4) blurred = true;
    }
    tr.property('ADBE Anchor Point').setValue([0, -d.mid]);
    tr.property('ADBE Position').setValuesAtTimes(t, pos);
    tr.property('ADBE Scale').setValuesAtTimes(t, scale);
    tr.property('ADBE Rotate Z').setValuesAtTimes(t, rot);
    tr.property('ADBE Opacity').setValuesAtTimes(t, op);

    var fx = l.property('ADBE Effect Parade'), end = pos[pos.length - 1];
    if (d.fill[0] !== d.fill[1] && !doc.applyStroke) { // a ramp would cover the stroke too
        if (d.across) cpRamp(fx, [end[0] - d.w / 2, end[1]], d.fill[0], [end[0] + d.w / 2, end[1]], d.fill[1]);
        else cpRamp(fx, [end[0], end[1] + d.mid - d.asc], d.fill[0], [end[0], end[1] + d.mid + d.desc * 0.6], d.fill[1]);
    }
    if (d.light === 'glow' || d.light === 'neon') {
        cpShadow(l, d.glow || d.fill[1], 0.9, 180, 0, z * 0.25);
        cpShadow(l, d.glow || d.fill[1], 0.75, 180, 0, z * 0.8);
    } else if (d.light === 'depth') { // each shadow also copies the ones before it, so 1+2+4... builds a solid side
        for (i = 1; i < z * 0.07; i *= 2) cpShadow(l, d.depth, 1, 180, i, 0);
        cpShadow(l, '#000000', 0.5, 180, z * 0.08, z * 0.2);
    } else if (d.light === 'rgb') {
        cpShadow(l, d.glow || '#ff1744', 1, 270, z * 0.04, 0);
        cpShadow(l, '#00e5ff', 1, 90, z * 0.08, 0);
    } else if (d.light !== 'flat') {
        cpShadow(l, d.light === 'shadow' && d.glow ? d.glow : '#000000', 0.65, 180, z * 0.04, z * 0.25);
    }
    if (blurred) fx.addProperty('ADBE Gaussian Blur 2').property(1).setValuesAtTimes(t, blur);
    return l;
}
function cpBox(comp, d) {
    var l = comp.layers.addShape(), z = d.size, w = d.w, h = d.h, y = 0;
    l.name = 'Box';
    var g = l.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group').property('ADBE Vectors Group');
    var line = d.box === 'circle' || d.box === 'frame', shape;
    if (d.box === 'underline') { y = h / 2 + z * 0.12; h = z * 0.055; }
    else { w += z * (d.box === 'glass' ? 0.6 : 0.4); h += z * (d.box === 'glass' ? 0.6 : 0.3); }
    if (d.box === 'circle') {
        shape = g.addProperty('ADBE Vector Shape - Ellipse');
        shape.property('ADBE Vector Ellipse Size').setValue([w * 1.1, h * 1.15]);
    } else {
        shape = g.addProperty('ADBE Vector Shape - Rect');
        shape.property('ADBE Vector Rect Size').setValue([w, h]);
        shape.property('ADBE Vector Rect Position').setValue([0, y]);
        shape.property('ADBE Vector Rect Roundness').setValue(d.box === 'solid' ? z * 0.14 : (d.box === 'glass' ? Math.min(z, h / 2) : 0));
    }
    var paint = g.addProperty(line ? 'ADBE Vector Graphic - Stroke' : 'ADBE Vector Graphic - Fill');
    paint.property(line ? 'ADBE Vector Stroke Color' : 'ADBE Vector Fill Color').setValue(cpRgb(d.color).concat([1]));
    if (line) paint.property('ADBE Vector Stroke Width').setValue(z * 0.04);
    if (d.to) cpRamp(l.property('ADBE Effect Parade'), [d.x - w / 2, d.y], d.color, [d.x + w / 2, d.y], d.to);
    var tr = l.property('ADBE Transform Group');
    tr.property('ADBE Position').setValue([d.x, d.y]);
    tr.property('ADBE Rotate Z').setValue(d.tilt);
    if (d.box === 'glass') { // comes and goes with its words
        var o = tr.property('ADBE Opacity');
        if (d.end - d.start > 0.3) o.setValuesAtTimes([d.start, d.start + 0.1, d.end - 0.12, d.end - 0.001], [0, 55, 55, 0]); else o.setValue(55);
    }
    else tr.property('ADBE Scale').setValuesAtTimes([d.start, Math.min(d.start + 0.2, d.end - 0.001)], [[60, 100], [100, 100]]);
    return l;
}

// After Effects only: a "Captions" comp full of editable text, laid over the current comp.
function cpLayers(jsonPath) {
    return cpRun(function () {
        var c = cpComp(), list = cpReadJson(jsonPath), i;
        app.beginUndoGroup('Add captions');
        try {
            var cap = app.project.items.addComp(c.name + ' captions', c.width, c.height, c.pixelAspect, c.duration, c.frameRate);
            for (i = 0; i < list.length; i++) {
                if (list[i].start >= c.duration) continue;
                var l = list[i].box ? cpBox(cap, list[i]) : cpText(cap, list[i]);
                l.inPoint = list[i].start;
                l.outPoint = Math.min(list[i].end, c.duration);
            }
            c.layers.add(cap).moveToBeginning();
        } finally { app.endUndoGroup(); }
        return '';
    });
}

// ---------- transitions and sounds ----------
// Line 1: playhead. Then one line per cut: time, longest half-length that fits.
function cpCuts() {
    return cpRun(function () {
        var out = [], seen = {}, i, j, head;
        function add(t, room) {
            var id = Math.round(t * 1000);
            if (!seen[id]) { seen[id] = 1; out.push(t + '\t' + room); }
        }
        if (CP_AE) {
            var c = cpComp();
            head = c.time;
            for (i = 1; i <= c.numLayers; i++) {
                var l = c.layer(i);
                if (!l.hasVideo || !l.enabled || l.adjustmentLayer || l.nullLayer || !l.source || !(l.source.file ? !cpOurs(l.source.file.fsName, true) : l.source instanceof CompItem)) continue; // only footage and pre-comps: titles, solids and this plug-in's own layers are not shots
                var from = Math.max(l.inPoint, 0), to = Math.min(l.outPoint, c.duration), room = (to - from) / 2;
                for (j = 0; j < 2; j++) {
                    var t = j ? to : from;
                    if (t > 0.05 && t < c.duration - 0.05) add(t, room);
                }
            }
        } else {
            var s = cpSeq();
            head = s.getPlayerPosition().seconds;
            for (i = 0; i < s.videoTracks.numTracks; i++) {
                var k = s.videoTracks[i].clips;
                for (j = 0; j + 1 < k.numItems; j++) {
                    var a = k[j], b = k[j + 1];
                    if (Math.abs(b.start.seconds - a.end.seconds) < 0.02 && !cpOurs(cpPathOf(a), true) && !cpOurs(cpPathOf(b), true)) add(b.start.seconds, Math.min(a.end.seconds - a.start.seconds, b.end.seconds - b.start.seconds) / 2);
                }
            }
        }
        return [head].concat(out).join('\n');
    });
}

function cpMotion(clip) {
    for (var i = 0; i < clip.components.numItems; i++) if (clip.components[i].matchName === 'AE.ADBE Motion') return clip.components[i];
    return null;
}
// Motion settings in Premiere Pro, in this order: 0 position (0 to 1 of the frame), 1 scale, 4 rotation
// Room for another movement: keyframes already there must all be before it or all after it. keys and edge: as in cpMoveClip
function cpHasRoom(clip, keys, edge) {
    var m = cpMotion(clip), pace = cpPace(clip), from = (edge + keys[0][0]) * pace, to = (edge + keys[keys.length - 1][0]) * pace, which = [0, 1, 4], i, j, before = true, after = true;
    if (!m) return false;
    for (i = 0; i < 3; i++) {
        if (!m.properties[which[i]].isTimeVarying()) continue;
        var k = m.properties[which[i]].getKeys();
        for (j = 0; j < k.length; j++) { if (k[j].seconds > from - 0.001) before = false; if (k[j].seconds < to + 0.001) after = false; }
    }
    return before || after;
}
// Where a setting rests at a time: its value, or what its keyframes give there
function cpRest(prop, seconds) { return prop.isTimeVarying() ? prop.getValueAtTime(cpTime(seconds)) : prop.getValue(); }
function cpKeys(prop, times, values) {
    prop.setTimeVarying(true);
    for (var i = 0; i < times.length; i++) { prop.addKey(times[i]); prop.setValueAtKey(times[i], values[i], i === times.length - 1 ? 1 : 0); }
}
// edge: where the movement hangs, counted as the clip's in and out points are
function cpMoveClip(s, trackIndex, clip, keys, edge) {
    var pace = cpPace(clip), p = cpMotion(clip).properties, pos = cpRest(p[0], edge * pace), scale = cpRest(p[1], edge * pace), rot = cpRest(p[4], edge * pace);
    var t = [], a = [], b = [], c = [], d = [], i, blurred = false;
    for (i = 0; i < keys.length; i++) { // key times count from the start of the source file
        var k = keys[i];
        t.push(cpTime((edge + k[0]) * pace));
        a.push([pos[0] + k[2], pos[1] + k[3]]); b.push(scale * k[1]); c.push(rot + k[4]); d.push(k[5]);
        if (k[5] > 0.5) blurred = true;
    }
    cpKeys(p[0], t, a); cpKeys(p[1], t, b); cpKeys(p[4], t, c);
    if (!blurred) return true;
    try { // blur needs Premiere Pro's unofficial interface; without it the move still works
        app.enableQE();
        var track = qe.project.getActiveSequence().getVideoTrackAt(trackIndex), before = clip.components.numItems;
        for (i = 0; i < track.numItems; i++) {
            var q = track.getItemAt(i);
            if (q && q.type === 'Clip' && Math.abs(q.start.secs - clip.start.seconds) < 0.02) { q.addVideoEffect(qe.project.getVideoEffectByName('Gaussian Blur')); break; }
        }
        if (clip.components.numItems === before) return false;
        var fx = clip.components[clip.components.numItems - 1];
        cpKeys(fx.properties[0], t, d);
        fx.properties[2].setValue(true, 1); // repeat edge pixels
        return true;
    } catch (e) { return false; }
}
// After Effects: an adjustment layer that moves and blurs everything below it.
function cpAdjust(c, name, at, keys) {
    var i, t = [], pos = [], scale = [], rot = [], blur = [];
    for (i = 0; i < keys.length; i++) {
        var k = keys[i];
        t.push(at + k[0]); scale.push(k[1] * 100); rot.push(k[4]); blur.push(k[5]);
        pos.push([c.width * (0.5 + k[2]), c.height * (0.5 + k[3])]);
    }
    var l = c.layers.addSolid([1, 1, 1], name, c.width, c.height, c.pixelAspect, c.duration);
    l.adjustmentLayer = true;
    l.inPoint = Math.max(t[0], 0);
    l.outPoint = Math.min(t[t.length - 1], c.duration);
    // Transform effect: 2 position, 4 scale, 8 rotation, 10 use the comp's shutter, 11 shutter angle
    var fx = l.property('ADBE Effect Parade').addProperty('ADBE Geometry2');
    fx.property(3).setValue(1);
    fx.property(2).setValuesAtTimes(t, pos);
    fx.property(4).setValuesAtTimes(t, scale);
    fx.property(8).setValuesAtTimes(t, rot);
    fx.property(10).setValue(0);
    fx.property(11).setValue(180);
    var g = l.property('ADBE Effect Parade').addProperty('ADBE Gaussian Blur 2');
    g.property(1).setValuesAtTimes(t, blur);
    g.property(3).setValue(1); // repeat edge pixels, so the blur has no dark border
}
// After Effects: moves one layer by tying it to a null object, so the layer keeps its own keyframes.
// The selected layer, or the top one with a picture at the playhead.
function cpLayerMove(c, d) {
    var l = c.selectedLayers.length ? c.selectedLayers[0] : null, i, t = [], pos = [], scale = [], rot = [], blur = [], soft = false;
    for (i = 1; !l && i <= c.numLayers; i++) { var q = c.layer(i); if (q.source && q.hasVideo && q.enabled && !q.nullLayer && !q.adjustmentLayer && q.inPoint <= d.start && q.outPoint > d.start) l = q; }
    if (!l || !l.property('ADBE Transform Group')) cpFail('Select the layer to move, or put the playhead over it.');
    var n = l.parent, at = l.property('ADBE Transform Group').property('ADBE Position');
    if (n && n.name.indexOf('Move ') !== 0) cpFail('"' + l.name + '" is already attached to another layer, so it cannot be moved on its own. Move that layer, or detach this one first.');
    if (l.threeDLayer || at.dimensionsSeparated) cpFail('This works on 2D layers with a joined Position. Turn off the 3D switch or Separate Dimensions on "' + l.name + '" first.');
    if (!n) {
        var home = at.valueAtTime(d.start, false);
        n = c.layers.addNull(c.duration);
        n.name = 'Move ' + l.name;
        n.comment = home[0] + ',' + home[1]; // where it rests, for a second movement on the same layer
        n.property('ADBE Transform Group').property('ADBE Position').setValue([home[0], home[1]]);
        l.parent = n;
    }
    var rest = n.comment.split(','), tr = n.property('ADBE Transform Group');
    for (i = 0; i < d.keys.length; i++) {
        var k = d.keys[i];
        t.push(d.start + k[0]); pos.push([Number(rest[0]) + k[2] * c.width, Number(rest[1]) + k[3] * c.height]); scale.push([k[1] * 100, k[1] * 100]); rot.push(k[4]); blur.push(k[5]);
        if (k[5] > 0.5) soft = true;
    }
    tr.property('ADBE Position').setValuesAtTimes(t, pos);
    tr.property('ADBE Scale').setValuesAtTimes(t, scale);
    tr.property('ADBE Rotate Z').setValuesAtTimes(t, rot);
    if (soft) l.property('ADBE Effect Parade').addProperty('ADBE Gaussian Blur 2').property(1).setValuesAtTimes(t, blur);
}
// data: { cuts: [seconds], a: keys before the cut, b: keys after }. key: [seconds from the cut, scale, x, y, turn, blur]
// Returns: cuts done, cuts skipped, cuts without blur
function cpMove(jsonPath) {
    return cpRun(function () {
        var d = cpReadJson(jsonPath), done = 0, skipped = 0, plain = 0, i, j, n;
        if (CP_AE) {
            var c = cpComp();
            cpUndo('Add transition', function () {
                for (n = 0; n < d.cuts.length; n++) {
                    cpAdjust(c, 'Transition ' + d.name, d.cuts[n], d.a.concat(d.b));
                    done++;
                }
            });
            return [done, 0, 0].join('\t');
        }
        var s = cpSeq();
        for (n = 0; n < d.cuts.length; n++) {
            var hit = false;
            for (i = s.videoTracks.numTracks - 1; i >= 0 && !hit; i--) {
                var v = s.videoTracks[i].clips;
                for (j = 0; j + 1 < v.numItems; j++) {
                    var a = v[j], b = v[j + 1];
                    if (Math.abs(a.end.seconds - d.cuts[n]) > 0.02 || Math.abs(b.start.seconds - d.cuts[n]) > 0.02) continue;
                    hit = true;
                    if (!cpHasRoom(a, d.a, a.outPoint.seconds) || !cpHasRoom(b, d.b, b.inPoint.seconds)) { skipped++; break; } // keep keyframes that are in the way
                    var ok = cpMoveClip(s, i, a, d.a, a.outPoint.seconds);
                    if (!cpMoveClip(s, i, b, d.b, b.inPoint.seconds)) ok = false;
                    if (!ok) plain++;
                    done++;
                    break;
                }
            }
            if (!hit) skipped++;
        }
        return [done, skipped, plain].join('\t');
    });
}
// Covers and sounds: files: [[path, start, length, "video" or "audio"]]
// Rows as cpAddFile takes them
function cpFiles(jsonPath) {
    return cpRun(function () {
        var d = cpReadJson(jsonPath);
        cpUndo('Add to timeline', function () { for (var i = 0; i < d.length; i++) cpAddFile(d[i][0], d[i][1], d[i][2], d[i][3], d[i][4], d[i][5], d[i][6]); });
        return '';
    });
}

// ---------- effects ----------
// ---------- changing a clip later ----------
function cpPathOf(clip) { try { return clip.projectItem.getMediaPath() || ''; } catch (e) { return ''; } }
function cpSame(a, b) { return a.toLowerCase() === b.toLowerCase(); }
// Files at the playhead, selected clips first, then from the top down: path, and the second where the file begins. want: only this file, wherever it is
function cpHere(want) {
    return cpRun(function () {
        var first = [], rest = [], i, j;
        function add(path, start, picked, here) {
            if (!path || (want ? !cpSame(path, want) : !picked && !here)) return;
            ((want ? here : picked) ? first : rest).push(encodeURIComponent(path) + '\t' + start);
        }
        if (CP_AE) {
            var c = cpComp();
            for (i = 1; i <= c.numLayers; i++) {
                var l = c.layer(i);
                if (l.source instanceof FootageItem && l.source.file) add(l.source.file.fsName, l.startTime, l.selected, l.inPoint <= c.time && l.outPoint > c.time);
            }
        } else {
            var s = cpSeq(), t = s.getPlayerPosition().seconds;
            for (i = s.videoTracks.numTracks - 1; i >= 0; i--) for (j = 0; j < s.videoTracks[i].clips.numItems; j++) {
                var k = s.videoTracks[i].clips[j];
                add(cpPathOf(k), k.start.seconds - k.inPoint.seconds, k.isSelected && k.isSelected(), k.start.seconds <= t + 0.001 && k.end.seconds > t + 0.001);
            }
        }
        return first.concat(rest).join('\n');
    });
}
// A new file takes the place of an old one wherever that is used, so cuts, keyframes and effects stay. was and length: seconds, before and after.
// Clips that show all of it get the new length, and start later by shift. Returns in how many places it is used.
function cpSwap(old, path, was, length, shift) {
    return cpRun(function () {
        var file = new File(path), uses = [], i, j, u, gone = 'That clip is no longer in the project. Press Stop changing, then add it as a new one.';
        if (CP_AE) {
            var c = cpComp(), items = [];
            for (i = 1; i <= app.project.numItems; i++) { var it = app.project.item(i); if (it instanceof FootageItem && it.file && cpSame(it.file.fsName, old)) items.push(it); }
            if (!items.length) cpFail(gone);
            for (i = 1; i <= c.numLayers; i++) { var l = c.layer(i); if (l.source instanceof FootageItem && l.source.file && cpSame(l.source.file.fsName, old)) uses.push({ l: l, full: Math.abs(l.outPoint - l.startTime - was) < 0.02 && Math.abs(l.inPoint - l.startTime) < 0.02 }); }
            cpUndo('Update clip', function () {
                for (i = 0; i < items.length; i++) items[i].replace(file);
                for (i = 0; i < uses.length; i++) {
                    u = uses[i]; if (!u.full || (!shift && Math.abs(was - length) < 0.01)) continue;
                    try { u.l.startTime += shift; u.l.outPoint = u.l.startTime + length; } catch (e) {} // a locked layer keeps its length
                }
            });
            return uses.length;
        }
        var s = cpSeq(), item = cpFindItem(app.project.rootItem, old);
        if (!item) cpFail(gone);
        for (i = 0; i < s.videoTracks.numTracks; i++) for (j = 0; j < s.videoTracks[i].clips.numItems; j++) {
            var k = s.videoTracks[i].clips[j];
            if (cpSame(cpPathOf(k), old)) uses.push({ track: i, clip: k, full: Math.abs(k.end.seconds - k.start.seconds - was) < 0.02 });
        }
        item.changeMediaPath(file.fsName, true);
        if (cpSame(item.getMediaPath(), old)) cpFail('Premiere Pro kept the old clip. The new one is saved here: ' + file.fsName);
        item.name = file.fsName.split(/[\\\/]/).pop();
        cpClear(item);
        for (i = 0; i < uses.length; i++) {
            u = uses[i]; if (!u.full || (!shift && Math.abs(was - length) < 0.01)) continue;
            var from = Math.max(0, u.clip.start.seconds + shift), end = from + length;
            if (shift) { // only transitions and looks that end on a cut: put back where they now belong
                u.clip.remove(false, false); // the track has to be asked for again after this
                (cpFree(s.videoTracks[u.track], from, end) ? s.videoTracks[u.track] : cpTrack(s, 'video', from, end, true, file.fsName)).overwriteClip(item, cpTime(from));
                continue;
            }
            var on = s.videoTracks[u.track].clips;
            for (j = 0; j < on.numItems; j++) if (on[j].start.seconds > from + 0.001) end = Math.min(end, on[j].start.seconds); // stops at the next clip
            cpTrim(u.clip, from, end);
        }
        return uses.length;
    });
}
// Switches the footage under a cutout off or on: d has the files, start, end and hide. Returns how many clips go on outside that part and were left alone.
function cpHide(jsonPath) {
    return cpRun(function () {
        var d = cpReadJson(jsonPath), left = 0, i, j;
        function take(path, a, b, set) {
            for (var n = 0; n < d.files.length; n++) if (path && cpSame(path, d.files[n]) && a < d.end - 0.001 && b > d.start + 0.001) { if (a >= d.start - 0.05 && b <= d.end + 0.05) set(); else left++; return; }
        }
        if (CP_AE) cpUndo('Auto cutout', function () {
            var c = cpComp();
            for (i = 1; i <= c.numLayers; i++) (function (l) { if (l.hasVideo && l.source instanceof FootageItem && l.source.file) take(l.source.file.fsName, l.inPoint, l.outPoint, function () { l.enabled = !d.hide; }); })(c.layer(i));
        });
        else {
            var list = cpSeq().videoTracks;
            for (i = 0; i < list.numTracks; i++) for (j = 0; j < list[i].clips.numItems; j++) (function (k) { take(cpPathOf(k), k.start.seconds, k.end.seconds, function () { k.disabled = !!d.hide; }); })(list[i].clips[j]);
        }
        return d.hide ? left : 0;
    });
}

// ---------- the user's own templates ----------
// The composition nothing else in the folder uses. A name such as "Final" or "Render" wins, then the longest.
function cpMainComp(folder) {
    var best = null, most = -1, i, it, n;
    for (i = 1; i <= folder.numItems; i++) {
        it = folder.item(i);
        if (it instanceof FolderItem) it = cpMainComp(it);
        if (!(it instanceof CompItem) || it.usedIn.length) continue;
        n = it.duration + (/final|render|main|output/i.test(it.name) ? 1e6 : 0);
        if (n > most) { best = it; most = n; }
    }
    return best;
}
// Premiere Pro: a .mogrt at the playhead, on a free track. After Effects: an .aep, with its main composition on top. Returns its name.
function cpTemplate(path) {
    return cpRun(function () {
        var file = new File(path), name = file.fsName.split(/[\\\/]/).pop();
        if (CP_AE) {
            var c = cpComp(), how = new ImportOptions(file), comp;
            if (!how.canImportAs(ImportAsType.PROJECT)) cpFail('After Effects cannot open ' + name + ' as a project.');
            cpUndo('Add template', function () {
                how.importAs = ImportAsType.PROJECT;
                comp = cpMainComp(app.project.importFile(how));
                if (!comp) cpFail(name + ' is in the Project panel now, but it has no composition to add.');
                var l = c.layers.add(comp);
                l.startTime = c.time; l.moveToBeginning();
            });
            return encodeURIComponent(comp.name);
        }
        var s = cpSeq(), t = s.getPlayerPosition(), free = function (kind) { return cpTrackNo(s, kind, t.seconds, t.seconds + 10, kind === 'video', file.fsName); }; // its length shows only once it is there, so look for ten free seconds
        if (!s.importMGT(file.fsName, t.ticks, free('video'), free('audio'))) cpFail('Premiere Pro could not add ' + name + '. It may be made for a newer version of Premiere Pro.');
        return encodeURIComponent(name);
    });
}

// Premiere Pro: the footage clip under a time. The panel's own see-through clips are left out.
function cpClipAt(s, t) {
    for (var i = s.videoTracks.numTracks - 1; i >= 0; i--) {
        var k = s.videoTracks[i].clips;
        for (var j = 0; j < k.numItems; j++) {
            if (k[j].start.seconds > t + 0.001 || k[j].end.seconds <= t + 0.001 || !cpMotion(k[j])) continue;
            var path = '';
            try { path = k[j].projectItem.getMediaPath(); } catch (e) {}
            if (!/[\\\/]Captions[\\\/][^\\\/]+\.mov$/.test(path)) return { clip: k[j], track: i };
        }
    }
    cpFail('Put the playhead on a video clip, then try again.');
}
// Playhead, and where the clip under it ends
function cpAt() {
    return cpRun(function () {
        if (CP_AE) { var c = cpComp(); return c.time + '\t' + c.duration; }
        var s = cpSeq(), t = s.getPlayerPosition().seconds;
        var end = 1e9; // a title may stand where there is no clip
        try { end = cpClipAt(s, t).clip.end.seconds; } catch (e) {}
        return t + '\t' + end;
    });
}
function cpGo(t) {
    return cpRun(function () {
        if (CP_AE) cpComp().time = t; else cpSeq().setPlayerPosition(String(Math.round(t * 254016000000)));
        return '';
    });
}
// Everything seen or heard on the timeline, one line each: v or a, track from the bottom, start, end, where in its file it starts, speed, file, name
function cpItems() {
    return cpRun(function () {
        var out = [], i, j, n;
        function row(kind, no, from, to, first, speed, path, name) { out.push([kind, no, from, to, first, speed, encodeURIComponent(path), encodeURIComponent(name)].join('\t')); }
        if (CP_AE) {
            var c = cpComp();
            for (i = c.numLayers; i > 0; i--) {
                var l = c.layer(i), from = Math.max(l.inPoint, 0), to = Math.min(l.outPoint, c.duration), speed = 100 / l.stretch, path = l.source instanceof FootageItem && l.source.file ? l.source.file.fsName : '';
                if (to <= from || l.nullLayer || l.adjustmentLayer) continue;
                if (l.hasVideo && l.enabled) row('v', c.numLayers - i, from, to, (from - l.startTime) * speed, speed, path, l.name);
                if (l.hasAudio && l.audioEnabled) row('a', c.numLayers - i, from, to, (from - l.startTime) * speed, speed, path, l.name);
            }
        } else {
            var s = cpSeq(), kinds = [s.videoTracks, s.audioTracks];
            for (n = 0; n < 2; n++) for (i = 0; i < kinds[n].numTracks; i++) {
                if (kinds[n][i].isMuted && kinds[n][i].isMuted()) continue;
                for (j = 0; j < kinds[n][i].clips.numItems; j++) {
                    var k = kinds[n][i].clips[j];
                    if (!k.disabled) row(n ? 'a' : 'v', i, k.start.seconds, k.end.seconds, cpSource(k), cpPace(k), cpPathOf(k), k.name || '');
                }
            }
        }
        return out.join('\n');
    });
}
// data: { name, start, keys: [[seconds from the start, scale, x, y, turn, blur]] }. Returns 1 if blur was added or not needed.
function cpShift(jsonPath) {
    return cpRun(function () {
        var d = cpReadJson(jsonPath);
        if (CP_AE) { cpUndo('Add effect', function () { if (d.free) cpLayerMove(cpComp(), d); else cpAdjust(cpComp(), 'Effect ' + d.name, d.start, d.keys); }); return 1; }
        var s = cpSeq(), at = cpClipAt(s, d.start);
        var edge = at.clip.inPoint.seconds + d.start - at.clip.start.seconds;
        if (!cpHasRoom(at.clip, d.keys, edge)) cpFail('This clip already has Motion keyframes here, and adding more would undo them. Move the playhead past them, or cut the clip and remove the keyframes on the new part.');
        return cpMoveClip(s, at.track, at.clip, d.keys, edge) ? 1 : 0;
    });
}
// The app's own effect. data: { name, start, length, pr: name in Premiere Pro, ae: match name, set: { ae: {number: value}, pr: {number: value} } }
function cpBuiltIn(jsonPath) {
    return cpRun(function () {
        var d = cpReadJson(jsonPath), k;
        if (CP_AE) {
            var c = cpComp();
            cpUndo('Add effect', function () {
                var l = c.layers.addSolid([1, 1, 1], 'Effect ' + d.name, c.width, c.height, c.pixelAspect, c.duration);
                l.adjustmentLayer = true;
                l.inPoint = d.start;
                l.outPoint = Math.min(d.start + d.length, c.duration);
                var fx = l.property('ADBE Effect Parade').addProperty(d.ae);
                for (k in d.set.ae) fx.property(Number(k)).setValue(d.set.ae[k]);
            });
            return '';
        }
        var s = cpSeq(), at = cpClipAt(s, d.start), before = at.clip.components.numItems, effect = null, i;
        app.enableQE();
        try { effect = qe.project.getVideoEffectByName(d.pr); } catch (e) {}
        var track = qe.project.getActiveSequence().getVideoTrackAt(at.track);
        for (i = 0; effect && i < track.numItems; i++) {
            var q = track.getItemAt(i);
            if (q && q.type === 'Clip' && Math.abs(q.start.secs - at.clip.start.seconds) < 0.02) { q.addVideoEffect(effect); break; }
        }
        if (at.clip.components.numItems === before) cpFail('This version of Premiere Pro did not add "' + d.pr + '". Search for it in the Effects panel and drag it onto the clip.');
        var added = at.clip.components[at.clip.components.numItems - 1];
        for (k in d.set.pr) added.properties[Number(k)].setValue(d.set.pr[k], 1);
        return '';
    });
}

// ---------- text animation (After Effects) ----------
// data: { name, tag, start, by, parts, random, loop, shake }, worked out in text-moves.js. Returns the layers it was put on, and whether it went word by word instead.
function cpLetters(jsonPath) {
    return cpRun(function () {
        var d = cpReadJson(jsonPath), c = cpComp(), list = [], names = [], words = '', i, l;
        for (i = 0; i < c.selectedLayers.length; i++) if (cpIsText(c.selectedLayers[i])) list.push(c.selectedLayers[i]);
        if (!c.selectedLayers.length) for (i = 1; i <= c.numLayers && !list.length; i++) { l = c.layer(i); if (cpIsText(l) && l.enabled && !l.locked && l.inPoint <= d.start && l.outPoint > d.start) list.push(l); }
        if (!list.length) cpFail('Select a text layer first, or put the playhead where one is on screen.');
        cpUndo('Animate text', function () { for (i = 0; i < list.length; i++) { if (cpLetter(list[i], d)) words = '1'; names.push(encodeURIComponent(list[i].name)); } });
        return words + '\t' + names.join('\t');
    });
}
// Each part of the pattern is one animator with its own selector, so all of it can be changed by hand afterwards
function cpLetter(l, d) {
    var T = l.property('ADBE Text Properties'), all = T.property('ADBE Text Animators'), doc = T.property('ADBE Text Document').value, em = doc.fontSize, by = d.by, i, k, v, n;
    var joined = by === 2 && /[\u0900-\u097F]/.test(doc.text); if (joined) by = 3; // joined Nepali letters come apart when each one moves alone
    for (i = all.numProperties; i > 0; i--) { n = all.property(i).name; if (d.parts.length ? n.indexOf('[' + d.tag + '] ') === 0 : /^\[(in|out|moves)\] /.test(n)) all.property(i).remove(); }
    var turns = false;
    for (i = 0; i < d.parts.length; i++) {
        var q = d.parts[i], s = q.set, a = all.addProperty('ADBE Text Animator');
        a.name = '[' + d.tag + '] ' + d.name + (d.parts.length > 1 ? ' ' + (i + 1) : '');
        var to = a.property('ADBE Text Animator Properties'), put = function (name, value) { to.addProperty('ADBE Text ' + name).setValue(value); };
        if (s.o !== undefined) put('Opacity', s.o * 100);
        if (s.x !== undefined || s.y !== undefined) put('Position 3D', [(s.x || 0) * em, (s.y || 0) * em, 0]);
        if (s.sx !== undefined || s.sy !== undefined) { put('Scale 3D', [s.sx === undefined ? 100 : s.sx * 100, s.sy === undefined ? 100 : s.sy * 100, 100]); turns = true; }
        if (s.r !== undefined) { put('Rotation', s.r); turns = true; }
        if (s.skew !== undefined) put('Skew', s.skew);
        if (s.blur !== undefined) put('Blur', [s.blur * em, s.blur * em]);
        if (s.track !== undefined) put('Tracking Amount', s.track);
        if (s.code !== undefined) put('Character Offset', Math.round(s.code));
        if (s.fill !== undefined) put('Fill Color', cpRgb(s.fill).concat(1));
        var g = a.property('ADBE Text Selectors'), kind = d.shake ? 'ADBE Text Wiggly Selector' : 'ADBE Text Selector', r = g.numProperties ? g.property(1) : g.addProperty(kind);
        if (d.shake) { r.property('ADBE Text Range Type2').setValue(by); r.property('ADBE Text Temporal Freq').setValue(6); r.property('ADBE Text Character Correlation').setValue(0); continue; }
        var more = r.property('ADBE Text Range Advanced'), off = r.property('ADBE Text Percent Offset');
        more.property('ADBE Text Range Type2').setValue(by);
        more.property('ADBE Text Range Shape').setValue(q.shape);
        more.property('ADBE Text Levels Max Ease').setValue(q.high);
        more.property('ADBE Text Levels Min Ease').setValue(q.low);
        if (d.random) { more.property('ADBE Text Randomize Order').setValue(1); more.property('ADBE Text Random Seed').setValue(7); } // the same order in every part
        r.property('ADBE Text Percent End').setValue(q.wide * 100);
        off.setValueAtTime(d.start, q.from * 100);
        off.setValueAtTime(d.start + q.end, 100);
        if (d.loop) off.expression = 'loopOut("cycle")';
    }
    if (turns) { // around the middle of each letter, word or line
        var o = T.property('ADBE Text More Options'), align = o.property('ADBE Text Anchor Point Align');
        o.property('ADBE Text Anchor Point Option').setValue(by - 1);
        if (!align.numKeys) align.setValue([0, -50]);
    }
    return joined;
}

// ---------- colour grading ----------
// Line 1: playhead, clips that cannot be graded. Then one line per clip, top one first: id, file, start, end, source start
function cpFootage() {
    return cpRun(function () {
        var rows = [], skipped = 0, head, i, j, lines;
        if (CP_AE) {
            var c = cpComp();
            head = c.time;
            for (i = 1; i <= c.numLayers; i++) {
                var l = c.layer(i);
                if (!l.hasVideo || !l.enabled || !(l.source instanceof FootageItem) || !l.source.file || cpOurs(l.source.file.fsName)) continue;
                if (l.source.footageMissing || l.source.mainSource.isStill || l.stretch !== 100 || l.timeRemapEnabled) { skipped++; continue; }
                var from = Math.max(l.inPoint, 0), to = Math.min(l.outPoint, c.duration);
                if (to > from) rows.push([i, l.source.file.fsName, from, to, from - l.startTime]);
            }
        } else {
            var s = cpSeq();
            head = s.getPlayerPosition().seconds;
            for (i = s.videoTracks.numTracks - 1; i >= 0; i--) {
                for (j = 0; j < s.videoTracks[i].clips.numItems; j++) {
                    var k = s.videoTracks[i].clips[j], path = '';
                    if (k.disabled) continue;
                    try { path = k.projectItem.getMediaPath(); } catch (e) {}
                    if (path && cpOurs(path)) continue;
                    if (!path || /\.(png|jpe?g|psd|tiff?|gif|bmp|ai|svg|webp|heic)$/i.test(path) || (k.getSpeed && k.getSpeed() !== 1) || (k.isSpeedReversed && k.isSpeedReversed())) { skipped++; continue; }
                    rows.push([i, path, k.start.seconds, k.end.seconds, k.inPoint.seconds]);
                }
            }
        }
        lines = [head + '\t' + skipped];
        for (i = 0; i < rows.length; i++) { rows[i][1] = encodeURIComponent(rows[i][1]); lines.push(rows[i].join('\t')); }
        return lines.join('\n');
    });
}
// Clips made by the panels. graded: count the graded copies as footage
function cpOurs(path, graded) { return (graded ? /[\\\/]Captions[\\\/][^\\\/]+\.mov$/ : /[\\\/](Captions|Graded)[\\\/][^\\\/]+\.mov$/).test(path) || /[\\\/](Graphics|Carousels|Cutouts)[\\\/][^\\\/]+ \d{4}-\d\d-\d\d \d\d-\d\d-\d\d\.mov$/.test(path); }

// Every picture under frames 0 to n - 1 after the time from, bottom first, with where it sits in each frame, so a person in it can be followed.
// Rows: path, first frame, seconds into the file, speed, 1 if it is a photo, how many frames, one spot per frame (or one spot if it stands still), where the clip starts and ends
function cpUnder(from, n, step, colours) {
    return cpRun(function () {
        var rows = [], i, j;
        function add(path, start, end, into, speed, spot) {
            if (!path || cpOurs(path, colours) || !(speed > 0)) return;
            var still = /\.(png|jpe?g|bmp|webp|tiff?)$/i.test(path), row = null, spots = [], same = true, f;
            for (f = 0; f < n; f++) {
                var t = from + f * step + step / 100;
                if (t < start || t >= end) continue;
                if (!row) row = [encodeURIComponent(path), f, still ? 0 : into + (t - start) * speed, speed, still ? 1 : 0];
                var s = spot(t), k;
                for (k = 0; k < 8; k++) s[k] = Math.round(s[k] * 100000) / 100000;
                s = s.join(' '); if (spots.length && s !== spots[0]) same = false;
                spots.push(s);
            }
            if (row) rows.push(row.concat([spots.length, same ? spots[0] : spots.join(' '), start, end]).join('\t'));
        }
        if (CP_AE) {
            var c = cpComp();
            for (i = c.numLayers; i >= 1; i--) {
                var l = c.layer(i);
                if (!l.hasVideo || !l.enabled || l.guideLayer || l.adjustmentLayer || !(l.source instanceof FootageItem) || !l.source.file || l.source.footageMissing || l.timeRemapEnabled) continue;
                add(l.source.file.fsName, l.inPoint, l.outPoint, (l.inPoint - l.startTime) * 100 / l.stretch, 100 / l.stretch, cpLayerSpot(l));
            }
        } else {
            var s = cpSeq();
            for (i = 0; i < s.videoTracks.numTracks; i++) {
                if (s.videoTracks[i].isMuted && s.videoTracks[i].isMuted()) continue;
                for (j = 0; j < s.videoTracks[i].clips.numItems; j++) {
                    var k = s.videoTracks[i].clips[j], path = '';
                    if (k.disabled || (k.isSpeedReversed && k.isSpeedReversed())) continue;
                    try { path = k.projectItem.getMediaPath(); } catch (e) {}
                    add(path, k.start.seconds, k.end.seconds, cpSource(k), cpPace(k), cpClipSpot(k, s.frameSizeHorizontal, s.frameSizeVertical));
                }
            }
        }
        return rows.join('\n');
    });
}
// A spot is: how one source pixel to the right moves in the frame (x y), one pixel down (x y), the position in pixels, and the anchor point (0 to 1 of the source)
function cpTurn(sx, sy, degrees) { var r = degrees * Math.PI / 180; return [Math.cos(r) * sx, Math.sin(r) * sx, -Math.sin(r) * sy, Math.cos(r) * sy]; }
function cpClipSpot(clip, W, H) {
    var m = cpMotion(clip), q = m && m.properties, still = null, moves = false, i;
    if (!m) return function () { return [1, 0, 0, 1, W / 2, H / 2, 0.5, 0.5]; };
    for (i = 0; i < 6; i++) if (q[i].isTimeVarying()) moves = true;
    return function (t) {
        if (still && !moves) return still.slice(0);
        var at = (t - clip.start.seconds + clip.inPoint.seconds) * cpPace(clip), down = cpRest(q[1], at) / 100, p = cpRest(q[0], at), a = cpRest(q[5], at);
        return still = cpTurn(cpRest(q[3], at) ? down : cpRest(q[2], at) / 100, down, cpRest(q[4], at)).concat([p[0] * W, p[1] * H, a[0], a[1]]);
    };
}
function cpLayerSpot(layer) { // follows parents too. shortcut: 3D layers are read as flat, add the camera if someone needs it
    function own(l, t) {
        var g = l.property('ADBE Transform Group'), p = g.property('ADBE Position'), s = g.property('ADBE Scale').valueAtTime(t, false);
        p = p.dimensionsSeparated ? [g.property('ADBE Position_0').valueAtTime(t, false), g.property('ADBE Position_1').valueAtTime(t, false)] : p.valueAtTime(t, false);
        return { m: cpTurn(s[0] / 100, s[1] / 100, g.property('ADBE Rotate Z').valueAtTime(t, false)), p: p, a: g.property('ADBE Anchor Point').valueAtTime(t, false) };
    }
    return function (t) {
        var o = own(layer, t), m = o.m, x = o.p[0], y = o.p[1], up = layer.parent;
        while (up) {
            var q = own(up, t), k = q.m, dx = x - q.a[0], dy = y - q.a[1];
            m = [k[0] * m[0] + k[2] * m[1], k[1] * m[0] + k[3] * m[1], k[0] * m[2] + k[2] * m[3], k[1] * m[2] + k[3] * m[3]];
            x = q.p[0] + k[0] * dx + k[2] * dy; y = q.p[1] + k[1] * dx + k[3] * dy; up = up.parent;
        }
        return m.concat([x, y, o.a[0] / layer.source.width, o.a[1] / layer.source.height]);
    };
}

// Give a clip the same Motion settings as another. Key times count from the start of each source file.
function cpCopyMotion(from, to) {
    var a = cpMotion(from), b = cpMotion(to), i, j;
    if (!a || !b) return;
    for (i = 0; i < 6; i++) { // position, scale, scale width, uniform scale, rotation, anchor point
        var p = a.properties[i], q = b.properties[i];
        if (!p.isTimeVarying()) { q.setValue(p.getValue(), 1); continue; }
        var keys = p.getKeys(), t = [], v = [];
        for (j = 0; j < keys.length; j++) { t.push(cpTime((keys[j].seconds / cpPace(from) - from.inPoint.seconds + to.inPoint.seconds) * cpPace(to))); v.push(p.getValueAtKey(keys[j])); }
        cpKeys(q, t, v);
    }
}
// Premiere Pro: track number up, or a new one put in its place when something is there already
function cpNextTrack(s, up, d) {
    var list = s.videoTracks;
    var ready = function () { list = s.videoTracks; return up < list.numTracks && cpFree(list[up], d.start, d.end) && !(list[up].isLocked && list[up].isLocked()); };
    if (!ready()) {
        app.enableQE();
        qe.project.getActiveSequence().addTracks(1, up, 0);
        if (!ready()) qe.project.getActiveSequence().addTracks(1, up - 1, 0); // some versions put it above the track with that number
        if (!ready()) cpFail('Add an empty video track above the clip, then drag this file onto it: ' + d.path);
    }
    return list[up];
}
// Put each graded clip directly above its original, below captions and effects. data: [{ id, path, start, end }]
function cpGraded(jsonPath) {
    return cpRun(function () {
        var d = cpReadJson(jsonPath), i, j;
        if (CP_AE) {
            var c = cpComp(), under = [];
            for (i = 0; i < d.length; i++) under.push(c.layer(d[i].id)); // adding layers changes the numbers, so look them all up first
            cpUndo('Grade colours', function () {
                for (i = 0; i < d.length; i++) {
                    var l = c.layers.add(app.project.importFile(new ImportOptions(new File(d[i].path)))), o = under[i], tr = l.property('ADBE Transform Group');
                    l.moveBefore(o);
                    l.startTime = d[i].start;
                    if (o.threeDLayer) l.threeDLayer = true;
                    l.parent = o; // follows every move of the original
                    tr.property('ADBE Anchor Point').setValue([l.source.width / 2, l.source.height / 2]);
                    tr.property('ADBE Position').setValue([o.source.width / 2, o.source.height / 2]);
                    tr.property('ADBE Scale').setValue([100, 100]);
                    tr.property('ADBE Rotate Z').setValue(0);
                }
            });
            return '';
        }
        var s = cpSeq(), list = s.videoTracks;
        d.sort(function (x, y) { return y.id - x.id || x.start - y.start; }); // highest track first: a new track then never moves one still to do
        for (i = 0; i < d.length; i++) {
            var up = d[i].id + 1, from = null, on = list[d[i].id].clips;
            for (j = 0; j < on.numItems; j++) if (Math.abs(on[j].start.seconds - d[i].start) < 0.002) from = on[j];
            if (!from) cpFail('The timeline changed while the clip was being graded. The graded clip is saved here: ' + d[i].path);
            cpNextTrack(s, up, d[i]).overwriteClip(cpImport(new File(d[i].path).fsName), cpTime(d[i].start));
            on = list[up].clips;
            for (j = 0; j < on.numItems; j++) if (Math.abs(on[j].start.seconds - d[i].start) < 0.002) cpCopyMotion(from, on[j]);
        }
        return '';
    });
}

// ---------- auto cutout ----------
// Puts a see-through clip directly above the footage in its time, so below captions and graphics.
// data: { path, start, end, files: the footage, hide: 1 to switch that footage off }. Returns how many clips could not be hidden because they go on longer.
function cpAbove(jsonPath) {
    return cpRun(function () {
        var d = cpReadJson(jsonPath), all = [], own = [], left = 0, i, j;
        // files: footage. Cutouts put there earlier count for the place, but are never hidden
        function take(path, a, b, what) {
            if (!path || a >= d.end - 0.001 || b <= d.start + 0.001) return;
            var is = /[\\\/]Cutouts[\\\/][^\\\/]+\.mov$/.test(path), k;
            for (k = 0; !is && k < d.files.length; k++) if (path === d.files[k]) { is = true; if (a >= d.start - 0.05 && b <= d.end + 0.05) own.push(what); else left++; }
            if (is) all.push(what);
        }
        if (CP_AE) {
            var c = cpComp();
            for (i = 1; i <= c.numLayers; i++) { var l = c.layer(i); if (l.hasVideo && l.enabled && l.source instanceof FootageItem && l.source.file) take(l.source.file.fsName, l.inPoint, l.outPoint, l); }
            cpUndo('Auto cutout', function () {
                var item = app.project.importFile(new ImportOptions(new File(d.path))), n;
                item.mainSource.alphaMode = AlphaMode.STRAIGHT;
                n = c.layers.add(item); n.startTime = d.start;
                if (all.length) n.moveBefore(all[0]);
                if (d.hide) for (i = 0; i < own.length; i++) own[i].enabled = false;
            });
            return d.hide ? left : 0;
        }
        var s = cpSeq(), list = s.videoTracks, top = -1;
        for (i = 0; i < list.numTracks; i++) for (j = 0; j < list[i].clips.numItems; j++) {
            var k = list[i].clips[j], path = '', n = all.length;
            if (k.disabled) continue;
            try { path = k.projectItem.getMediaPath(); } catch (e) {}
            take(path, k.start.seconds, k.end.seconds, k);
            if (all.length > n) top = i;
        }
        if (top < 0) cpFail('The timeline changed while the cutout was being made. It is saved here: ' + d.path);
        var clip = cpImport(new File(d.path).fsName), up = cpNextTrack(s, top + 1, d);
        cpClear(clip);
        up.overwriteClip(clip, cpTime(d.start));
        if (d.hide) for (i = 0; i < own.length; i++) own[i].disabled = true;
        return d.hide ? left : 0;
    });
}

// ---------- auto-edit ----------
// App name and project file. Works without an open sequence.
function cpHome() {
    return cpRun(function () {
        if (!app.project) cpFail('Open or create a project first.');
        var p = CP_AE ? (app.project.file ? app.project.file.fsName : '') : app.project.path || '';
        return (CP_AE ? 'AEFT' : 'PPRO') + '\t' + encodeURIComponent(p);
    });
}
// The app's own file window. Returns one encoded path per line, or nothing if it was closed.
function cpFolderPick(title) {
    return cpRun(function () { var got = Folder.selectDialog(title); return got ? encodeURIComponent(got.fsName) : ''; });
}
function cpPick(title, filter, many) {
    return cpRun(function () {
        var got = File.openDialog(title, filter, many), out = [], i;
        if (!got) return '';
        if (!many) got = [got];
        for (i = 0; i < got.length; i++) out.push(encodeURIComponent(got[i].fsName));
        return out.join('\n');
    });
}
// A finished edit in layers, as a new sequence or composition, or on the open one from the playhead on. Nothing already on a timeline is touched.
// data: { name, W, H, fps, length, here, video: [{ name, clips: [[path, start, length, name]] }], audio: [the same] }. video[0] are the shots; each later one lies on top
function cpBuild(jsonPath) {
    return cpRun(function () {
        var d = cpReadJson(jsonPath), i, j;
        if (CP_AE) {
            cpUndo('Put the edit on the timeline', function () {
                var folder = app.project.items.addFolder(d.name), main = d.here ? cpComp() : app.project.items.addComp(d.name, d.W, d.H, 1, d.length, d.fps);
                var at = d.here ? main.time : 0, size = d.here ? Math.min(main.width / d.W, main.height / d.H) * 100 : 100, seen = {};
                function here(l) { l.startTime += at; if (Math.abs(size - 100) > 0.1) l.property('ADBE Transform Group').property('ADBE Scale').setValue([size, size]); }
                function lane(t, n, see, flat) { // several clips go into a composition of their own
                    var c = main, k, l;
                    flat = (flat || t.clips.length === 1) && !t.text;
                    if (!flat) { c = app.project.items.addComp(t.name, d.W, d.H, 1, d.length, d.fps); c.parentFolder = folder; }
                    for (k = t.clips.length - 1; k >= 0; k--) {
                        var p = t.clips[k], item = seen[p[0]];
                        if (!item) {
                            item = seen[p[0]] = app.project.importFile(new ImportOptions(new File(p[0])));
                            item.parentFolder = folder; item.name = p[3];
                            if (see) item.mainSource.alphaMode = AlphaMode.STRAIGHT;
                        }
                        l = c.layers.add(item); l.startTime = p[1]; l.name = t.clips.length === 1 ? t.name : p[3]; l.label = n + 1;
                        if (flat) here(l);
                    }
                    if (t.text) for (k = 0; k < t.text.length; k++) { p = t.text[k]; if (p.start >= d.length) continue; l = p.box ? cpBox(c, p) : cpText(c, p); l.inPoint = p.start; l.outPoint = Math.min(p.end, d.length); }
                    if (!flat) { l = main.layers.add(c); l.name = t.name; l.label = n + 1; here(l); }
                }
                if (at + d.length > main.duration) main.duration = at + d.length;
                for (i = d.audio.length - 1; i >= 0; i--) lane(d.audio[i], d.video.length + i, false, false);
                for (i = 0; i < d.video.length; i++) lane(d.video[i], i, i > 0, i === 0 && !d.here); // the shots of a new edit stay in view
                if (!d.here) main.openInViewer();
            });
            return '';
        }
        var old = d.here ? cpSeq() : null, from = old ? old.getPlayerPosition().seconds : 0, bin = app.project.rootItem.createBin(d.name), loaded = {};
        function load(t, n, see) { // each layer has its own bin
            var sub = bin.createBin(t.name), paths = [], out = [], k, it, p;
            for (k = 0; k < t.clips.length; k++) { p = t.clips[k][0] = new File(t.clips[k][0]).fsName; if (!loaded[p]) { loaded[p] = 1; paths.push(p); } }
            if (paths.length && !app.project.importFiles(paths, true, sub, false)) cpFail('Premiere Pro could not import the edit. The finished video is in the folder of the edit.');
            for (k = 0; k < t.clips.length; k++) {
                p = t.clips[k][0];
                if (loaded[p] === 1) {
                    it = cpFindItem(sub, p);
                    if (!it) cpFail('This clip was not imported: ' + p);
                    loaded[p] = it;
                    if (see) cpClear(it);
                    try { it.name = t.clips[k][3]; it.setColorLabel(n % 15); } catch (e) {}
                }
                out.push(loaded[p]);
            }
            return out;
        }
        var video = [], audio = [], s = old, first, sound;
        for (i = 0; i < d.video.length; i++) video.push(load(d.video[i], i, i > 0));
        for (i = 0; i < d.audio.length; i++) audio.push(load(d.audio[i], d.video.length + i, false));
        if (!s) {
            s = app.project.createNewSequenceFromClips(d.name, video[0], bin);
            if (!s) cpFail('Premiere Pro could not make a new sequence. The clips are in the Project panel, in order.');
            app.project.activeSequence = s;
        }
        function base(list) { for (var k = list.numTracks - 1; k >= 0; k--) if (!cpFree(list[k], from, from + d.length) || (list[k].isLocked && list[k].isLocked())) return k + 1; return 0; } // above everything that is there
        function room(kind, need) { var has = (kind === 'video' ? s.videoTracks : s.audioTracks).numTracks; if (has < need) cpMoreTracks(s, kind, need - has); if ((kind === 'video' ? s.videoTracks : s.audioTracks).numTracks < need) cpFail('Add ' + (need - has) + ' empty ' + kind + ' tracks and try again.'); }
        first = old ? base(s.videoTracks) : 0; sound = base(s.audioTracks);
        room('video', first + video.length); room('audio', sound + audio.length);
        var size = old ? Math.min(s.frameSizeHorizontal / d.W, s.frameSizeVertical / d.H) * 100 : 100;
        function put(kind, no, items, clips) {
            for (var k = 0; k < items.length; k++) {
                var track = (kind === 'video' ? s.videoTracks : s.audioTracks)[no], at = from + clips[k][1];
                track.overwriteClip(items[k], cpTime(at));
                if (kind === 'video' && Math.abs(size - 100) > 0.1) for (var c = track.clips.numItems - 1; c >= 0; c--) if (Math.abs(track.clips[c].start.seconds - at) < 0.02) { cpMotion(track.clips[c]).properties[1].setValue(size, true); break; }
            }
        }
        for (i = old ? 0 : 1; i < video.length; i++) put('video', first + i, video[i], d.video[i].clips);
        for (i = 0; i < audio.length; i++) put('audio', sound + i, audio[i], d.audio[i].clips);
        return '';
    });
}

// A graphic in separate layers with keyframes. In After Effects a composition with real words, shapes and pictures, in Premiere Pro a clip for every part.
// data: { name, W, H, fps, length, at, back: { top, bottom, file } or nothing, parts from the back to the front: [{ name, kind, from, to, keys: [[time, x, y, width %, height %, turn, opacity]], file or text or w, h, round, colour }], sounds: [[path, start, length, dB]] }
function cpRemake(jsonPath) {
    return cpRun(function () {
        var d = cpReadJson(jsonPath), i, j;
        function flat(list, k) { for (var n = 1; n < list.length; n++) if (Math.abs(list[n][k] - list[0][k]) > 0.01) return false; return true; }
        function column(list, a, b) { var out = []; for (var n = 0; n < list.length; n++) out.push(b === undefined ? list[n][a] : [list[n][a], list[n][b]]); return out; }
        if (CP_AE) {
            cpUndo('Add picture graphic', function () {
                var main = cpComp(), folder = cpFolder('Picture graphics'), c = app.project.items.addComp(d.name, d.W, d.H, 1, Math.max(d.length, 0.1), d.fps), l, tr, p, g, t, item; c.parentFolder = folder;
                function shape(w, h, round, colour) {
                    l = c.layers.addShape(); g = l.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group').property('ADBE Vectors Group'); var r = g.addProperty('ADBE Vector Shape - Rect');
                    r.property('ADBE Vector Rect Size').setValue([w, h]); r.property('ADBE Vector Rect Roundness').setValue(round);
                    g.addProperty('ADBE Vector Graphic - Fill').property('ADBE Vector Fill Color').setValue(cpRgb(colour).concat([1]));
                }
                if (d.back) { shape(d.W, d.H, 0, d.back.top); l.name = 'Background'; l.property('ADBE Transform Group').property('ADBE Position').setValue([d.W / 2, d.H / 2]); if (d.back.top !== d.back.bottom) cpRamp(l.property('ADBE Effect Parade'), [d.W / 2, 0], d.back.top, [d.W / 2, d.H], d.back.bottom); }
                for (i = 0; i < d.parts.length; i++) {
                    p = d.parts[i];
                    if (p.kind === 'text') l = cpText(c, p.text);
                    else {
                        if (p.kind === 'shape') shape(p.w, p.h, p.round, p.colour); else { item = app.project.importFile(new ImportOptions(new File(p.file))); item.parentFolder = folder; item.mainSource.alphaMode = AlphaMode.STRAIGHT; l = c.layers.add(item); }
                        tr = l.property('ADBE Transform Group'); t = column(p.keys, 0);
                        var put = function (name, a, b) { var q = tr.property(name), v = column(p.keys, a, b); if (flat(p.keys, a) && (b === undefined || flat(p.keys, b))) q.setValue(v[0]); else q.setValuesAtTimes(t, v); };
                        put('ADBE Position', 1, 2); put('ADBE Scale', 3, 4); put('ADBE Rotate Z', 5); put('ADBE Opacity', 6);
                    }
                    l.name = p.name; l.moveToBeginning(); l.inPoint = p.from; l.outPoint = Math.min(p.to, c.duration);
                }
                l = main.layers.add(c); l.startTime = d.at; l.moveToBeginning();
                for (i = 0; i < d.sounds.length; i++) cpAddFile(d.sounds[i][0], d.at + d.sounds[i][1], d.sounds[i][2], 'audio', d.sounds[i][3]);
            });
            return '';
        }
        var s = cpSeq(), bin = app.project.rootItem.createBin(d.name), list = d.parts.slice(0), paths = [];
        if (d.back) list.unshift({ name: 'Background', file: d.back.file, from: 0, to: d.length, keys: [[0, d.W / 2, d.H / 2, 100, 100, 0, 100]] });
        for (i = 0; i < list.length; i++) paths.push(list[i].file = new File(list[i].file).fsName);
        if (!app.project.importFiles(paths, true, bin, false)) cpFail('Premiere Pro could not import the parts of the graphic. They are in this folder: ' + new File(paths[0]).parent.fsName);
        for (i = 0; i < list.length; i++) {
            var q = list[i], item = cpFindItem(bin, q.file), from = d.at + q.from, to = d.at + q.to, k = null; if (!item) cpFail('This part was not imported: ' + q.file);
            cpClear(item); item.name = q.name; item.setInPoint(0, 4); item.setOutPoint(q.to - q.from, 4);
            var track = cpTrack(s, 'video', from, to, true, q.file); track.overwriteClip(item, cpTime(from));
            for (j = track.clips.numItems - 1; j >= 0; j--) if (Math.abs(track.clips[j].start.seconds - from) < 0.05) { k = track.clips[j]; break; }
            if (!k) cpFail('Premiere Pro did not put "' + q.name + '" on the timeline.');
            cpTrim(k, k.start.seconds, to);
            var m = cpMotion(k).properties, o = null, first = cpSource(k), times = [], even = true;
            for (j = 0; j < k.components.numItems; j++) if (k.components[j].matchName === 'AE.ADBE Opacity') o = k.components[j].properties[0];
            for (j = 0; j < q.keys.length; j++) { times.push(cpTime(first + q.keys[j][0] - q.from)); if (Math.abs(q.keys[j][3] - q.keys[j][4]) > 4) even = false; }
            var set = function (prop, values, still) { if (still) prop.setValue(values[0], true); else cpKeys(prop, times, values); };
            var pos = column(q.keys, 1, 2); for (j = 0; j < pos.length; j++) pos[j] = [pos[j][0] / d.W, pos[j][1] / d.H];
            set(m[0], pos, flat(q.keys, 1) && flat(q.keys, 2)); if (!even) { m[3].setValue(false, true); set(m[2], column(q.keys, 3), flat(q.keys, 3)); }
            set(m[1], column(q.keys, 4), flat(q.keys, 4)); set(m[4], column(q.keys, 5), flat(q.keys, 5)); if (o) set(o, column(q.keys, 6), flat(q.keys, 6));
        }
        for (i = 0; i < d.sounds.length; i++) cpAddFile(d.sounds[i][0], d.at + d.sounds[i][1], d.sounds[i][2], 'audio', d.sounds[i][3]);
        return '';
    });
}

// ---------- glass and shapes (After Effects) ----------
// A look is made of copies of the shape you drew. Each copy follows the drawing and does one job: shadow, glass, edge light.
// The drawing itself becomes an adjustment layer without effects, so it draws nothing but can still be moved, resized and animated.
function cpGroup(l, name) { try { return l.property(name); } catch (e) { return null; } }
function cpIsShape(l) { return !!cpGroup(l, 'ADBE Root Vectors Group'); }
function cpIsText(l) { return !!cpGroup(l, 'ADBE Text Properties'); }
function cpLookId(l) { var m = /\[look (\d+)( a)?\]/.exec(l.comment || ''); return m ? { id: m[1], was: !!m[2], text: m[0] } : null; }
function cpPartOf(l) { var m = /^part of look (\d+)$/.exec(l.comment || ''); return m ? m[1] : null; }

// The layers to work on: the selected ones, else the top shape under the playhead without a look, else a new shape (0)
function cpTargets(c) {
    var out = [], seen = {}, i, j, l, id;
    function add(x) { if (!seen[x.index]) { seen[x.index] = 1; out.push(x); } }
    for (i = 0; i < c.selectedLayers.length; i++) {
        l = c.selectedLayers[i]; id = cpPartOf(l);
        if (id) { for (j = 1; j <= c.numLayers; j++) { var o = cpLookId(c.layer(j)); if (o && o.id === id) add(c.layer(j)); } continue; }
        if (cpIsShape(l) || cpIsText(l)) add(l);
        else if (cpGroup(l, 'ADBE Mask Parade') && l.property('ADBE Mask Parade').numProperties) add(l);
        else cpFail('"' + l.name + '" is not a shape. Draw a rectangle with the Rectangle tool, or select a text layer, then try again.');
    }
    if (!c.selectedLayers.length) for (i = 1; i <= c.numLayers && !out.length; i++) { l = c.layer(i); if (cpIsShape(l) && l.enabled && !l.locked && !cpPartOf(l) && !cpLookId(l) && l.inPoint <= c.time && l.outPoint > c.time) add(l); }
    for (i = 0; i < out.length; i++) if (out[i].threeDLayer) cpFail('Turn off the 3D switch on "' + out[i].name + '" first. These looks work on 2D layers.');
    return out;
}
// The drawn part of a layer, in its own space: left, top, width, height
function cpExtent(c, l) {
    if (cpIsShape(l) || cpIsText(l)) { var r = l.sourceRectAtTime(c.time, false); return [r.left, r.top, r.width, r.height]; }
    var m = l.property('ADBE Mask Parade'), a = 1e9, b = 1e9, x = -1e9, y = -1e9, i, j;
    for (i = 1; i <= m.numProperties; i++) { var v = m.property(i).property('ADBE Mask Shape').value.vertices; for (j = 0; j < v.length; j++) { a = Math.min(a, v[j][0]); b = Math.min(b, v[j][1]); x = Math.max(x, v[j][0]); y = Math.max(y, v[j][1]); } }
    return [a, b, x - a, y - b];
}
// Where a point of a layer lies in the frame
function cpToFrame(l, x, y, t) {
    while (l) {
        var g = l.property('ADBE Transform Group'), p = g.property('ADBE Position'), s = g.property('ADBE Scale').valueAtTime(t, false), a = g.property('ADBE Anchor Point').valueAtTime(t, false);
        p = p.dimensionsSeparated ? [g.property('ADBE Position_0').valueAtTime(t, false), g.property('ADBE Position_1').valueAtTime(t, false)] : p.valueAtTime(t, false);
        var m = cpTurn(s[0] / 100, s[1] / 100, g.property('ADBE Rotate Z').valueAtTime(t, false)), dx = x - a[0], dy = y - a[1];
        x = p[0] + m[0] * dx + m[2] * dy; y = p[1] + m[1] * dx + m[3] * dy; l = l.parent;
    }
    return [x, y];
}
// What was drawn: a rectangle, a circle, or any other path. Corners are only rounded by themselves on rectangles.
function cpKind(l) {
    if (cpIsText(l)) return 'text';
    var found = '', m, i;
    function path(v) { var n = v.vertices.length, k; for (k = 0; k < n; k++) if (v.inTangents[k][0] || v.inTangents[k][1] || v.outTangents[k][0] || v.outTangents[k][1]) return 'path'; return n === 4 ? 'rect' : 'path'; }
    function walk(g) {
        for (var k = 1; k <= g.numProperties; k++) {
            var p = g.property(k), what = /^ADBE Vector Shape - (Rect|Ellipse|Star|Group)$/.exec(p.matchName), is;
            if (what) { is = { Rect: 'rect', Ellipse: 'circle', Star: 'path' }[what[1]] || path(p.property('ADBE Vector Shape').value); found = found && found !== is ? 'path' : is; }
            else if (/^ADBE (Vector Group|Vectors Group)$/.test(p.matchName)) walk(p);
        }
    }
    if (cpIsShape(l)) walk(l.property('ADBE Root Vectors Group'));
    else { m = l.property('ADBE Mask Parade'); for (i = 1; i <= m.numProperties; i++) { var is = path(m.property(i).property('ADBE Mask Shape').value); found = found && found !== is ? 'path' : is; } }
    return found || 'path';
}
// Line 1: width, height, length, playhead, name. Then per shape: number, kind, centre x and y, width, height, turn, start, end, 1 if it has a look, its own width, its words
function cpShapes() {
    return cpRun(function () {
        var c = cpComp(), list = cpTargets(c), out = [[c.width, c.height, c.duration, c.time, encodeURIComponent(c.name)].join('\t')], i;
        for (i = 0; i < list.length; i++) {
            var l = list[i], r = cpExtent(c, l), a = cpToFrame(l, r[0], r[1], c.time), b = cpToFrame(l, r[0] + r[2], r[1], c.time), d = cpToFrame(l, r[0], r[1] + r[3], c.time);
            if (!(r[2] > 0 && r[3] > 0)) cpFail('"' + l.name + '" is empty here. Draw something in it, or move the playhead.');
            out.push([l.index, cpKind(l), (b[0] + d[0]) / 2, (b[1] + d[1]) / 2, Math.sqrt(Math.pow(b[0] - a[0], 2) + Math.pow(b[1] - a[1], 2)), Math.sqrt(Math.pow(d[0] - a[0], 2) + Math.pow(d[1] - a[1], 2)), Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, l.inPoint, l.outPoint, cpLookId(l) ? 1 : 0, r[2], cpIsText(l) ? encodeURIComponent(l.property('ADBE Text Properties').property('ADBE Text Document').value.text) : ''].join('\t'));
        }
        return out.join('\n');
    });
}

// A value, or { v: value, f: expression }. If this version of After Effects refuses the expression, the value stays.
function cpPut(p, v, at) {
    if (!p) return false;
    if (!v || v.f === undefined) { p.setValue(v); return true; }
    if (v.v !== undefined) p.setValue(v.v);
    try { p.expression = at ? v.f.split('@').join(at) : v.f; if (p.expressionError) p.expression = ''; } catch (e) { try { p.expression = ''; } catch (e2) {} }
    return true;
}
function cpStill(p) { while (p.numKeys) p.removeKey(1); if (p.canSetExpression && p.expression) p.expression = ''; }
// Paint is taken out of a copy, and its sizes, places and paths follow the original
var CP_FOLLOW = { 'ADBE Vector Trim Start': 'start', 'ADBE Vector Trim End': 'end', 'ADBE Vector Trim Offset': 'offset', 'ADBE Vector Rect Size': 'size', 'ADBE Vector Rect Position': 'position', 'ADBE Vector Rect Roundness': 'roundness', 'ADBE Vector Ellipse Size': 'size', 'ADBE Vector Ellipse Position': 'position', 'ADBE Vector Star Points': 'points', 'ADBE Vector Star Position': 'position', 'ADBE Vector Star Rotation': 'rotation', 'ADBE Vector Star Inner Radius': 'innerRadius', 'ADBE Vector Star Outer Radius': 'outerRadius', 'ADBE Vector Star Inner Roundess': 'innerRoundness', 'ADBE Vector Star Outer Roundess': 'outerRoundness', 'ADBE Vector Shape': 'path', 'ADBE Vector RoundCorner Radius': 'radius', 'ADBE Vector Anchor': 'transform.anchorPoint', 'ADBE Vector Position': 'transform.position', 'ADBE Vector Scale': 'transform.scale', 'ADBE Vector Rotation': 'transform.rotation' };
function cpBare(group, ref, link) {
    var i, seen = {};
    for (i = group.numProperties; i >= 1; i--) if (/^ADBE Vector Graphic - /.test(group.property(i).matchName)) group.property(i).remove();
    for (i = 1; i <= group.numProperties; i++) {
        var p = group.property(i), way = CP_FOLLOW[p.matchName];
        if (p.propertyType === PropertyType.PROPERTY) {
            if (link && way && p.canSetExpression) cpPut(p, { f: ref + '.' + way }, '');
        } else if (/^ADBE (Vectors|Vector Transform|Vector Skew|Vector Materials)/.test(p.matchName)) cpBare(p, ref, link);
        else { cpBare(p, ref + '.content(' + cpQuote(p.name) + ')', link && !seen[p.name]); seen[p.name] = 1; } // of two with one name only the first can be followed
    }
}
function cpQuote(s) { return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'; }
// A copy of the shape S without paint, effects or movement of its own, tied to S. into: another composition, for maps.
function cpTwin(S, id, into, ref) {
    var l = S.duplicate(), tr, i, fx, names = ['ADBE Anchor Point', 'ADBE Position', 'ADBE Scale', 'ADBE Rotate Z', 'ADBE Opacity'];
    l.locked = false; l.adjustmentLayer = false; l.enabled = true; l.comment = 'part of look ' + id; l.parent = null;
    fx = l.property('ADBE Effect Parade'); for (i = fx.numProperties; i >= 1; i--) fx.property(i).remove();
    tr = l.property('ADBE Transform Group'); if (tr.property('ADBE Position').dimensionsSeparated) { cpStill(tr.property('ADBE Position_0')); cpStill(tr.property('ADBE Position_1')); tr.property('ADBE Position').dimensionsSeparated = false; }
    for (i = 0; i < names.length; i++) cpStill(tr.property(names[i]));
    if (into) { cpOnly(into, []); l.copyToComp(into); l.remove(); l = into.layer(1); /* a copy lands above the selected layer, else on top */ tr = l.property('ADBE Transform Group'); } else l.parent = S;
    l.inPoint = 0; l.outPoint = l.containingComp.duration;
    tr.property('ADBE Anchor Point').setValue([0, 0]); tr.property('ADBE Position').setValue([0, 0]); tr.property('ADBE Scale').setValue([100, 100]); tr.property('ADBE Rotate Z').setValue(0); tr.property('ADBE Opacity').setValue(100);
    if (cpIsShape(l)) cpBare(l.property('ADBE Root Vectors Group'), ref, true);
    else { var text = l.property('ADBE Text Properties').property('ADBE Text Document'); if (text.numKeys || text.expression) cpStill(text); cpPut(text, { f: ref + '.text.sourceText' }, ''); }
    return l;
}
// Paint for a copy: a filled shape, a line along its edge, corner marks, or everything around it
function cpPaint(l, p, at) {
    var white = { v: [1, 1, 1, 1] }, colour = p.kind === 'lens' ? white.v : p.colour, i, g, q;
    if (cpIsText(l)) {
        var src = l.property('ADBE Text Properties').property('ADBE Text Document'), doc = src.value, k = colour.v || colour, w = p.width && p.width.v !== undefined ? p.width.v : p.width, was = src.expression;
        if (was) src.expression = '';
        k = [k[0], k[1], k[2]]; doc.applyFill = p.kind !== 'line'; if (doc.applyFill) doc.fillColor = k;
        doc.applyStroke = p.kind === 'line'; if (doc.applyStroke) { doc.strokeColor = k; doc.strokeWidth = Math.max(0.5, w); }
        src.setValue(doc); if (was) src.expression = was;
        return;
    }
    var root = l.property('ADBE Root Vectors Group');
    if (p.corners) {
        while (root.numProperties) root.property(1).remove();
        for (i = 0; i < 4; i++) { g = root.addProperty('ADBE Vector Group').property('ADBE Vectors Group').addProperty('ADBE Vector Shape - Group'); cpPut(g.property('ADBE Vector Shape'), { f: p.corners[i] }, at); }
    }
    if (p.out) { g = root.addProperty('ADBE Vector Group'); g.name = 'Everything around'; g = g.property('ADBE Vectors Group').addProperty('ADBE Vector Shape - Rect'); g.property('ADBE Vector Rect Size').setValue([20000, 20000]); }
    if (p.trim) { q = root.addProperty('ADBE Vector Filter - Trim'); cpPut(q.property('ADBE Vector Trim Start'), p.trim[0], at); cpPut(q.property('ADBE Vector Trim End'), p.trim[1], at); cpPut(q.property('ADBE Vector Trim Offset'), p.trim[2], at); }
    if (p.kind === 'line') {
        q = root.addProperty('ADBE Vector Graphic - Stroke');
        cpPut(q.property('ADBE Vector Stroke Color'), p.colour, at); cpPut(q.property('ADBE Vector Stroke Width'), p.width, at); q.property('ADBE Vector Stroke Line Join').setValue(2); q.property('ADBE Vector Stroke Line Cap').setValue(p.dash ? 1 : 2);
        if (p.dash) { var d = q.property('ADBE Vector Stroke Dashes'), names = ['ADBE Vector Stroke Dash 1', 'ADBE Vector Stroke Gap 1', 'ADBE Vector Stroke Offset']; for (i = 0; i < 3; i++) { d.addProperty(names[i]); cpPut(d.property(names[i]), p.dash[i], at); } }
        return;
    }
    q = root.addProperty('ADBE Vector Graphic - Fill');
    cpPut(q.property('ADBE Vector Fill Color'), colour, at); q.property('ADBE Vector Fill Rule').setValue(p.out ? 2 : 1);
}
// Effects by their match names, each setting by its number. One that this version does not have is left out.
function cpDress(l, list, at, maps, missing) {
    for (var i = 0; i < list.length; i++) {
        var name = list[i][0], set = list[i][1], fx = null, j, n;
        try { fx = l.property('ADBE Effect Parade').addProperty(name); } catch (e) {}
        if (!fx) { missing[name] = 1; continue; }
        n = l.property('ADBE Effect Parade').numProperties;
        for (j = 0; j < set.length; j++) {
            var v = set[j][1], id = name + '-' + (set[j][0] < 10 ? '000' : '00') + set[j][0];
            try { cpPut(l.property('ADBE Effect Parade').property(n).property(id), typeof v === 'string' ? maps[v.substr(1)].index : v, at); } catch (e2) { missing[id] = 1; }
        }
    }
}
function cpSit(l, place, at) { // anchor, position, size, turn
    var tr = l.property('ADBE Transform Group'), names = ['ADBE Anchor Point', 'ADBE Position', 'ADBE Scale', 'ADBE Rotate Z'];
    for (var i = 0; place && i < place.length; i++) cpPut(tr.property(names[i]), { f: place[i] }, at);
}
function cpMatte(l, matte, type) {
    matte.moveBefore(l);
    if (l.setTrackMatte) l.setTrackMatte(matte, type); else l.trackMatteType = type;
    matte.enabled = false;
}
function cpTwoOf(c) { // expressions find a composition by its name, so it has to be the only one
    var n = 0, i;
    for (i = 1; i <= app.project.numItems; i++) if (app.project.item(i) instanceof CompItem && app.project.item(i).name === c.name) n++;
    return n > 1;
}
function cpFolder(name) {
    for (var i = 1; i <= app.project.numItems; i++) if (app.project.item(i) instanceof FolderItem && app.project.item(i).name === name) return app.project.item(i);
    return app.project.items.addFolder(name);
}
function cpUndress(c, S) {
    var had = cpLookId(S), i, fx = S.property('ADBE Effect Parade'), maps = [], root = cpGroup(S, 'ADBE Root Vectors Group');
    if (!had) return false;
    for (i = c.numLayers; i >= 1; i--) if (cpPartOf(c.layer(i)) === had.id) { var l = c.layer(i); l.locked = false; if (l.source instanceof CompItem) maps.push(l.source); l.remove(); }
    for (i = 0; i < maps.length; i++) maps[i].remove();
    for (i = fx.numProperties; i >= 1; i--) if (/^Look /.test(fx.property(i).name)) fx.property(i).remove();
    if (root) for (i = root.numProperties; i >= 1; i--) if (root.property(i).name === 'Look Corners') root.property(i).remove();
    S.adjustmentLayer = had.was; S.comment = S.comment.replace(had.text, '').replace(/ $/, '');
    return true;
}
// The shape to dress: the layer itself, a mask turned into a shape, or a new rounded rectangle
function cpShapeFor(c, l, d) {
    var S, g, i, m;
    if (l && (cpIsShape(l) || cpIsText(l))) return l;
    S = c.layers.addShape();
    if (l) {
        S.name = l.name + ' shape'; S.comment = 'from masks'; m = l.property('ADBE Mask Parade');
        for (i = 1; i <= m.numProperties; i++) {
            S.comment += ' ' + Number(m.property(i).maskMode); // to put them back when the look is taken off
            g = S.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group').property('ADBE Vectors Group').addProperty('ADBE Vector Shape - Group');
            g.property('ADBE Vector Shape').setValue(m.property(i).property('ADBE Mask Shape').value);
            m.property(i).maskMode = MaskMode.NONE;
        }
        S.moveBefore(l); S.parent = l; S.inPoint = l.inPoint; S.outPoint = l.outPoint;
        g = S.property('ADBE Transform Group'); g.property('ADBE Anchor Point').setValue([0, 0]); g.property('ADBE Position').setValue([0, 0]); g.property('ADBE Scale').setValue([100, 100]); g.property('ADBE Rotate Z').setValue(0);
    } else {
        S.name = 'Shape'; g = S.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group').property('ADBE Vectors Group').addProperty(d.circle ? 'ADBE Vector Shape - Ellipse' : 'ADBE Vector Shape - Rect');
        g.property(d.circle ? 'ADBE Vector Ellipse Size' : 'ADBE Vector Rect Size').setValue([d.w, d.h]);
        S.property('ADBE Transform Group').property('ADBE Position').setValue([d.cx, d.cy]);
        S.inPoint = d.start; S.outPoint = Math.min(d.end, c.duration);
    }
    g = S.property('ADBE Root Vectors Group').addProperty('ADBE Vector Graphic - Fill'); g.property('ADBE Vector Fill Color').setValue([1, 1, 1, 1]);
    return S;
}
// The footage under the shape once more, above it, cut out around the person. d: { path of a black and white clip, start, files }
function cpFront(c, S, id, d) {
    var matte = app.project.importFile(new ImportOptions(new File(d.path))), found = [], last = S, i, j, l, t;
    for (i = c.numLayers; i > S.index; i--) {
        l = c.layer(i);
        if (!l.hasVideo || !l.enabled || cpPartOf(l) || !(l.source instanceof FootageItem) || !l.source.file || l.inPoint >= S.outPoint || l.outPoint <= S.inPoint) continue;
        for (j = 0; j < d.files.length; j++) if (l.source.file.fsName === d.files[j]) { found.push(l); break; }
    }
    for (i = 0; i < found.length; i++) {
        l = found[i].duplicate(); l.locked = false; l.comment = 'part of look ' + id; l.name = S.name + ' person'; if (l.hasAudio) l.audioEnabled = false;
        var from = Math.max(l.inPoint, S.inPoint), to = Math.min(l.outPoint, S.outPoint); l.inPoint = from; l.outPoint = to; l.moveBefore(last); // the end of a duplicate slides when its start is set
        t = c.layers.add(matte); t.comment = l.comment; t.name = S.name + ' person cut'; t.startTime = d.start; cpMatte(l, t, TrackMatteType.LUMA); last = t;
    }
}
// data: { name, items: [{ layer, sliders, maps, parts, round, w, h, cx, cy, circle, start, end }], media }. Returns what this version of After Effects did not have.
function cpLook(jsonPath) {
    return cpRun(function () {
        var d = cpReadJson(jsonPath), c = cpComp(), from = [], done = [], missing = {}, i, j, k, l;
        for (i = 0; i < d.items.length; i++) {
            from.push(d.items[i].layer ? c.layer(d.items[i].layer) : null); // adding layers changes the numbers, so look them all up first
            if (from[i] && cpIsText(from[i]) && d.items[i].noText) cpFail('"' + d.name + '" needs a drawn shape. It does not work on text.');
            if (d.items[i].maps.length && cpTwoOf(c)) cpFail('Another composition is also called "' + c.name + '". Rename this composition first, because the look finds it by name.');
        }
        cpUndo('Add ' + d.name, function () {
            var media = d.media ? app.project.importFile(new ImportOptions(new File(d.media))) : null;
            for (i = 0; i < d.items.length; i++) {
                var o = d.items[i], S = cpShapeFor(c, from[i], o), id = String(new Date().getTime()) + i, maps = {}, name = S.name, n = 1, clash = true;
                cpUndress(c, S);
                while (clash) { clash = false; for (j = 1; j <= c.numLayers; j++) if (c.layer(j) !== S && c.layer(j).name === S.name) clash = true; if (clash) S.name = name + ' ' + (++n); }
                S.comment = (S.comment ? S.comment + ' ' : '') + '[look ' + id + (S.adjustmentLayer ? ' a' : '') + ']';
                S.adjustmentLayer = true; S.blendingMode = BlendingMode.NORMAL;
                for (j = 0; j < o.sliders.length; j++) { var fx = S.property('ADBE Effect Parade').addProperty(o.sliders[j][1]); fx.name = o.sliders[j][0]; S.property('ADBE Effect Parade').property(S.property('ADBE Effect Parade').numProperties).property(1).setValue(o.sliders[j][2]); }
                if (cpIsShape(S) && o.round) { var rc = S.property('ADBE Root Vectors Group').addProperty('ADBE Vector Filter - RC'); rc.name = 'Look Corners'; cpPut(S.property('ADBE Root Vectors Group').property('Look Corners').property('ADBE Vector RoundCorner Radius'), { v: o.round, f: 'effect("Look Corners")(1)' }); }
                var inFrame = 'thisComp.layer(' + cpQuote(S.name) + ')', inMap = 'comp(' + cpQuote(c.name) + ').layer(' + cpQuote(S.name) + ')';
                for (j = 0; j < o.maps.length; j++) {
                    var q = o.maps[j], M = app.project.items.addComp(S.name + ' ' + q.name + ' ' + id, c.width, c.height, c.pixelAspect, c.duration, c.frameRate); M.parentFolder = cpFolder('Look maps');
                    var base = M.layers.addSolid([q.base[0], q.base[1], q.base[2]], 'Middle grey', c.width, c.height, c.pixelAspect, c.duration);
                    cpDress(base, q.fx, inMap, maps, missing);
                    for (k = 0; k < q.parts.length; k++) { l = cpTwin(S, id, M, inMap); l.moveToBeginning(); cpPaint(l, q.parts[k], inMap); cpDress(l, q.parts[k].fx, inMap, maps, missing); cpSit(l, q.parts[k].place, inMap); l.blendingMode = BlendingMode[q.parts[k].mode]; }
                    l = c.layers.add(M); l.name = S.name + ' map'; l.comment = 'part of look ' + id; l.startTime = 0; l.enabled = false; l.moveToEnd(); maps[q.name] = l;
                }
                for (j = 0; j < o.parts.length; j++) {
                    var p = o.parts[j], at = p.kind === 'media' ? inFrame : 'parent';
                    if (p.kind === 'media') {
                        l = c.layers.add(media); l.comment = 'part of look ' + id; l.startTime = S.inPoint; if (l.hasAudio) l.audioEnabled = false;
                        var tr = l.property('ADBE Transform Group'); cpPut(tr.property('ADBE Position'), { f: p.cover[0] }, at); cpPut(tr.property('ADBE Scale'), { f: p.cover[1] }, at); cpPut(tr.property('ADBE Rotate Z'), { f: p.cover[2] }, at);
                    } else { l = cpTwin(S, id, null, 'parent'); cpPaint(l, p, at); }
                    l.name = S.name + ' ' + (j + 1) + ' ' + { media: 'picture', lens: 'glass', line: 'line', fill: 'fill' }[p.kind];
                    l.moveAfter(S);
                    cpDress(l, p.fx, at, maps, missing); cpSit(l, p.place, at);
                    if (p.kind === 'lens') l.adjustmentLayer = true;
                    cpPut(l.property('ADBE Transform Group').property('ADBE Opacity'), p.opacity, at);
                    l.blendingMode = BlendingMode[p.mode];
                    if (p.clip) { var t = cpTwin(S, id, null, 'parent'); t.name = S.name + ' ' + (j + 1) + ' cut'; cpPaint(t, { kind: 'lens' }, 'parent'); cpSit(t, p.whole, 'parent'); cpMatte(l, t, TrackMatteType.ALPHA); }
                }
                if (o.front) cpFront(c, S, id, o.front);
                done.push(S);
                for (j = 1; j <= c.numLayers; j++) if (cpPartOf(c.layer(j)) === id) { c.layer(j).shy = true; c.layer(j).locked = true; }
            }
            for (j = 1; j <= c.numLayers; j++) if (c.layer(j).selected) c.layer(j).selected = false;
            for (j = 0; j < done.length; j++) done[j].selected = true;
        });
        var gone = []; for (k in missing) gone.push(k);
        return gone.join(', ');
    });
}
// Takes the looks off again and leaves the drawings. Returns how many.
function cpLookOff() {
    return cpRun(function () {
        var c = cpComp(), list = cpTargets(c), n = 0, i;
        cpUndo('Remove look', function () {
            for (i = 0; i < list.length; i++) {
                if (!cpUndress(c, list[i])) continue;
                n++; var S = list[i], was = /^from masks ([\d ]+)$/.exec(S.comment), m, j; if (!was || !S.parent) continue;
                was = was[1].split(' '); m = S.parent.property('ADBE Mask Parade'); // this shape was made from the masks of a clip
                for (j = 1; j <= m.numProperties && j <= was.length; j++) if (m.property(j).maskMode === MaskMode.NONE) m.property(j).maskMode = Number(was[j - 1]);
                S.remove();
            }
        });
        if (!n) cpFail('Select a shape that has a look, then try again.');
        return n;
    });
}

// ---------- toolbox ----------
// One call for every button: d.act names the tool. Tools work on the selected clips, or else on the top one at the playhead.
function cpTool(jsonPath) {
    return cpRun(function () {
        var d = cpReadJson(jsonPath), out = null;
        if (/^(now|moment|heard|read)$/.test(d.act)) out = cpTools[d.act](d); // only looks, so nothing for the undo list
        else cpUndo(d.label || 'Toolbox', function () { out = cpTools[d.act](d); });
        return cpJson(out);
    });
}
function cpJson(v) { // Adobe has none
    var a = [], k;
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'number') return isFinite(v) ? String(v) : 'null';
    if (typeof v === 'boolean') return String(v);
    if (typeof v === 'string') return '"' + v.replace(/[\\"\u0000-\u001f\u007f-\uffff]/g, function (c) { return '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4); }) + '"';
    if (v.length !== undefined) { for (k = 0; k < v.length; k++) a.push(cpJson(v[k])); return '[' + a.join(',') + ']'; }
    for (k in v) if (v.hasOwnProperty(k)) a.push(cpJson(k) + ':' + cpJson(v[k]));
    return '{' + a.join(',') + '}';
}
function cpList(v) { var out = [], n = !v ? 0 : (v.numItems === undefined ? v.length : v.numItems), i; for (i = 0; i < n; i++) out.push(v[i]); return out; }
function cpSnap(s, t) { var one = Number(s.timebase) / 254016000000; return Math.round(t / one) * one; } // to the nearest frame
function cpCode(s, t) { var q = s.getSettings(); return cpTime(t).getFormatted(q.videoFrameRate, q.videoDisplayFormat); }
function cpNear(a, b) { return Math.abs(a - b) < 0.002; }

// Premiere Pro: every clip on tracks that are not locked, bottom track first, as { kind: 'v' or 'a', no: track, clip }
function cpEvery(s, locked) {
    var out = [], kinds = [s.videoTracks, s.audioTracks], n, i, j;
    for (n = 0; n < 2; n++) for (i = 0; i < kinds[n].numTracks; i++) {
        var t = kinds[n][i];
        if (locked || !(t.isLocked && t.isLocked())) for (j = 0; j < t.clips.numItems; j++) out.push({ kind: n ? 'a' : 'v', no: i, clip: t.clips[j] });
    }
    return out;
}
// The clips to work on, bottom one first. kind: 'v' only pictures, '' everything. quiet: none is fine too
function cpChosen(kind, quiet) {
    var out = [], i, j, all, t, top = null, k;
    if (CP_AE) {
        var c = cpComp();
        out = c.selectedLayers.slice(0);
        for (i = 1; i <= c.numLayers && !out.length; i++) { k = c.layer(i); if (k.enabled && k.hasVideo && !k.locked && !k.nullLayer && !k.adjustmentLayer && k.inPoint <= c.time && k.outPoint > c.time) out.push(k); }
        for (i = out.length - 1; i >= 0 && kind; i--) if (!out[i].hasVideo) out.splice(i, 1);
        if (!out.length && !quiet) cpFail('Select a layer first, or put the playhead over one.');
        return out.sort(function (a, b) { return b.index - a.index; });
    }
    all = cpEvery(cpSeq()); t = cpSeq().getPlayerPosition().seconds;
    for (i = 0; i < all.length; i++) {
        k = all[i].clip;
        if (k.isSelected()) out.push(all[i]);
        if (all[i].kind === 'v' && !k.disabled && k.start.seconds <= t + 0.001 && k.end.seconds > t + 0.001) top = all[i];
    }
    if (!out.length && top) out = cpUnits([top], all)[0].all;
    for (i = out.length - 1; i >= 0 && kind; i--) if (out[i].kind !== kind) out.splice(i, 1);
    if (!out.length && !quiet) cpFail('Select a ' + (kind ? 'video ' : '') + 'clip first, or put the playhead over one. Clips on locked tracks are left alone.');
    return out;
}
// Premiere Pro: clips together with what is linked to them, as { lead, all }
function cpUnits(chosen, all) {
    var by = {}, used = {}, out = [], i, j;
    for (i = 0; i < all.length; i++) by['c' + all[i].clip.nodeId] = all[i];
    for (i = 0; i < chosen.length; i++) {
        if (used['c' + chosen[i].clip.nodeId]) continue;
        var u = { lead: chosen[i], all: [chosen[i]] }, links = cpList(chosen[i].clip.getLinkedItems());
        used['c' + chosen[i].clip.nodeId] = 1;
        for (j = 0; j < links.length; j++) { var id = 'c' + links[j].nodeId; if (by[id] && !used[id]) { used[id] = 1; u.all.push(by[id]); } }
        out.push(u);
    }
    return out;
}
function cpOnly(c, list) { for (var i = 1; i <= c.numLayers; i++) c.layer(i).selected = false; for (i = 0; i < list.length; i++) list[i].selected = true; } // After Effects
function cpSelect(s, list) {
    var all = cpEvery(s, true), ids = {}, i;
    for (i = 0; i < list.length; i++) ids['c' + list[i].clip.nodeId] = 1;
    for (i = 0; i < all.length; i++) if (!!all[i].clip.isSelected() !== !!ids['c' + all[i].clip.nodeId]) all[i].clip.setSelected(ids['c' + all[i].clip.nodeId] ? 1 : 0, 1);
}
// Premiere Pro: the clip in its unofficial interface, which can change speed and add effects. Gaps count as items there.
function cpQe(s, x) {
    var on = (x.kind === 'v' ? s.videoTracks : s.audioTracks)[x.no].clips, n = -1, i, q;
    for (i = 0; i < on.numItems; i++) if (on[i].nodeId === x.clip.nodeId) n = i;
    app.enableQE();
    q = qe.project.getActiveSequence();
    q = x.kind === 'v' ? q.getVideoTrackAt(x.no) : q.getAudioTrackAt(x.no);
    for (i = 0; i < q.numItems && n >= 0; i++) if (q.getItemAt(i).type === 'Clip') { if (!n) return q.getItemAt(i); n--; }
    cpFail('Premiere Pro lost sight of "' + x.clip.name + '". Try once more.');
}
// Premiere Pro: moves clips, given as { it, by: seconds }, after checking that none would land on another or jump over it
function cpMoveAll(s, moves) {
    var by = {}, all = cpEvery(s), lanes = {}, was = [], i, k, name;
    for (i = 0; i < moves.length; i++) by['c' + moves[i].it.clip.nodeId] = moves[i].by;
    for (i = 0; i < all.length; i++) {
        k = all[i].clip; name = all[i].kind.toUpperCase() + (all[i].no + 1);
        var on = by['c' + k.nodeId] || 0;
        if (k.start.seconds + on < -0.001) cpFail('That would put "' + k.name + '" before the start of the sequence.');
        if (!lanes[name]) lanes[name] = [];
        lanes[name].push([k.start.seconds, k.start.seconds + on, k.end.seconds + on]);
    }
    for (name in lanes) {
        if (!lanes.hasOwnProperty(name)) continue;
        lanes[name].sort(function (a, b) { return a[0] - b[0]; });
        for (i = 1; i < lanes[name].length; i++) if (lanes[name][i - 1][2] > lanes[name][i][1] + 0.002) cpFail('There is not enough empty room on ' + name + '. Make space there first.');
    }
    moves = moves.slice(0).sort(function (a, b) { var x = a.it.clip.start.seconds, y = b.it.clip.start.seconds; if ((a.by > 0) !== (b.by > 0)) return a.by > 0 ? 1 : -1; return a.by > 0 ? y - x : x - y; }); // earlier ones first, from the left; later ones from the right
    for (i = 0; i < moves.length; i++) was.push(moves[i].it.clip.start.seconds);
    for (i = 0; i < moves.length; i++) if (moves[i].by && cpNear(moves[i].it.clip.start.seconds, was[i])) moves[i].it.clip.move(cpTime(moves[i].by)); // some versions take the linked clip along by themselves
}
// Moves everything that starts at or after a time. cut: clips that run across it are cut there first; music and other sound without a picture plays on.
function cpLater(at, by, cut) {
    var i, k, list = [];
    if (CP_AE) {
        var c = cpComp();
        for (i = 1; i <= c.numLayers; i++) list.push(c.layer(i));
        if (by > 0) c.duration += by;
        for (i = 0; i < list.length; i++) {
            k = list[i];
            if (k.locked) continue;
            if (cut && k.inPoint < at - 0.001 && k.outPoint > at + 0.001) {
                if (k.hasVideo && k.source && !k.nullLayer && !k.adjustmentLayer && !(k.source.mainSource && k.source.mainSource.isStill)) k = cpSplit(k, at); else { k.outPoint += by; continue; } // titles, colours and music run on
            }
            if (Math.min(k.inPoint, k.outPoint) > at - 0.001) k.startTime += by;
        }
        return;
    }
    var s = cpSeq(), all = cpEvery(s), code = cpCode(s, at), q;
    for (i = 0; i < all.length && cut; i++) {
        k = all[i].clip;
        if (k.start.seconds > at - 0.001 || k.end.seconds < at + 0.001 || (all[i].kind === 'a' && !cpList(k.getLinkedItems()).length)) continue;
        app.enableQE(); q = qe.project.getActiveSequence();
        (all[i].kind === 'v' ? q.getVideoTrackAt(all[i].no) : q.getAudioTrackAt(all[i].no)).razor(code);
    }
    all = cpEvery(s);
    for (i = 0; i < all.length; i++) if (all[i].clip.start.seconds > at - 0.001) list.push({ it: all[i], by: by });
    cpMoveAll(s, list);
}
function cpSplit(l, t) { var end = l.outPoint, r = l.duplicate(); l.outPoint = t; r.inPoint = t; r.outPoint = end; return r; } // the end slides along when the start of a duplicate is set
function cpForward(l) { if (l.stretch < 0) cpFail('"' + l.name + '" runs backwards. Turn it round first: Layer > Time > Time-Reverse Layer.'); }
// After Effects: holds every keyframed setting at the value it has at t
function cpHalt(group, t) {
    for (var i = 1; i <= group.numProperties; i++) {
        var p = group.property(i), v;
        if (p.propertyType !== PropertyType.PROPERTY) cpHalt(p, t);
        else if (p.numKeys) { v = p.valueAtTime(t, true); while (p.numKeys) p.removeKey(1); p.setValue(v); }
    }
}
function cpHang(l, up) { var was = l.locked; l.locked = false; l.setParentWithJump(up); l.locked = was; } // the settings of the layer stay as they are

function cpEnd(item, media) { // how many seconds its file has, also when it carries an out point
    var was = item.getOutPoint(media).seconds, all;
    try { item.clearOutPoint(); } catch (e) {}
    all = item.getOutPoint(media).seconds; item.setOutPoint(was, media);
    return all;
}
function cpPixels(item) { // width and height of something in Premiere Pro's project
    var m = null;
    try { m = /Column\.Intrinsic\.VideoInfo>(\d+) x (\d+) \(([\d.]+)\)/.exec(item.getProjectMetadata()); } catch (e) {}
    return m ? [m[1] * m[3], Number(m[2])] : null;
}
// The settings of a clip, handled the same way in both apps: place and anchor in pixels, size and see in percent, turn in degrees
function cpHold(x) {
    var h = { per: {} }, s, k, g, i, r;
    if (CP_AE) {
        k = x; s = x.containingComp; g = cpGroup(x, 'ADBE Transform Group');
        if (!g || !x.hasVideo) cpFail('"' + x.name + '" has no position or size to change.');
        h.W = s.width; h.H = s.height; h.at = s.time;
        h.prop = { place: g.property('ADBE Position'), size: g.property('ADBE Scale'), turn: g.property('ADBE Rotate Z'), see: g.property('ADBE Opacity'), anchor: g.property('ADBE Anchor Point') };
        if (h.prop.place.dimensionsSeparated) cpFail('Turn off Separate Dimensions for the Position of "' + x.name + '" first.');
        if (cpIsShape(x) || cpIsText(x)) { r = x.sourceRectAtTime(s.time, false); h.area = [r.left, r.top, r.width, r.height]; } else h.area = [0, 0, x.width, x.height];
    } else {
        k = x.clip; s = cpSeq(); g = cpMotion(k);
        if (!g) cpFail('"' + k.name + '" has no position or size to change.');
        h.W = s.frameSizeHorizontal; h.H = s.frameSizeVertical;
        h.at = (Math.max(k.start.seconds, Math.min(s.getPlayerPosition().seconds, k.end.seconds)) - k.start.seconds + k.inPoint.seconds) * cpPace(k);
        g = g.properties; h.prop = { place: g[0], size: g[1], wide: g[2], turn: g[4], anchor: g[5] };
        for (i = 0; i < k.components.numItems; i++) if (k.components[i].matchName === 'AE.ADBE Opacity') h.prop.see = k.components[i].properties[0];
        r = cpPixels(k.projectItem) || [h.W, h.H];
        h.area = [0, 0, r[0], r[1]]; h.per = { place: [h.W, h.H], anchor: r }; h.even = g[3];
    }
    function times(v, u, back) { return u ? (back ? [v[0] / u[0], v[1] / u[1]] : [v[0] * u[0], v[1] * u[1]]) : v; }
    function full(v, old) { return old && old.length === 3 && v.length === 2 ? [v[0], v[1], old[2]] : v; } // keeps the depth
    h.get = function (what, t) { if (t === undefined) t = h.at; return times(CP_AE ? h.prop[what].valueAtTime(t, false) : cpRest(h.prop[what], t), h.per[what]); };
    h.put = function (what, v, key) { // at the playhead when it has keyframes, or should get one
        var p = h.prop[what]; v = times(v, h.per[what], true);
        if (CP_AE) { v = full(v, p.valueAtTime(h.at, false)); if (key || p.numKeys) p.setValueAtTime(h.at, v); else p.setValue(v); return; }
        if (!key && !p.isTimeVarying()) { p.setValue(v, 1); return; }
        if (!p.isTimeVarying()) p.setTimeVarying(true);
        p.addKey(cpTime(h.at)); p.setValueAtKey(cpTime(h.at), v, 1);
    };
    h.map = function (what, fn) { // the same change for a setting and all its keyframes
        var p = h.prop[what], u = h.per[what], keys, j;
        if (CP_AE) { if (!p.numKeys) p.setValue(full(fn(p.value, h.at), p.value)); for (j = 1; j <= p.numKeys; j++) p.setValueAtKey(j, full(fn(p.keyValue(j), p.keyTime(j)), p.keyValue(j))); return; }
        if (!p.isTimeVarying()) { p.setValue(times(fn(times(p.getValue(), u), h.at), u, true), 1); return; }
        keys = cpList(p.getKeys());
        for (j = 0; j < keys.length; j++) p.setValueAtKey(keys[j], times(fn(times(p.getValueAtKey(keys[j]), u), keys[j].seconds), u, true), j === keys.length - 1 ? 1 : 0);
    };
    h.still = function (what, v) { // one value, no keyframes
        var p = h.prop[what]; v = times(v, h.per[what], true);
        if (CP_AE) { cpStill(p); p.setValue(full(v, p.value)); } else { if (p.isTimeVarying()) p.setTimeVarying(false); p.setValue(v, 1); }
    };
    h.scale = function (t) { var z = h.get('size', t); return CP_AE ? z : [cpRest(h.even, t === undefined ? h.at : t) ? z : h.get('wide', t), z]; };
    h.grow = function (f) { h.map('size', function (v) { return CP_AE ? [v[0] * f, v[1] * f] : v * f; }); if (h.prop.wide) h.map('wide', function (v) { return v * f; }); };
    h.box = function () { // left, top, right and bottom in the frame
        if (CP_AE && x.threeDLayer) cpFail('Turn off the 3D switch on "' + x.name + '" first.');
        var a = h.area, out = [1e9, 1e9, -1e9, -1e9], j, q, z = h.scale(), m = cpTurn(z[0] / 100, z[1] / 100, h.get('turn')), p = h.get('place'), o = h.get('anchor');
        for (j = 0; j < 4; j++) {
            var px = a[0] + (j % 2) * a[2], py = a[1] + (j > 1 ? a[3] : 0);
            q = CP_AE ? cpToFrame(x, px, py, h.at) : [p[0] + m[0] * (px - o[0]) + m[2] * (py - o[1]), p[1] + m[1] * (px - o[0]) + m[3] * (py - o[1])];
            out = [Math.min(out[0], q[0]), Math.min(out[1], q[1]), Math.max(out[2], q[0]), Math.max(out[3], q[1])];
        }
        return out;
    };
    h.shift = function (dx, dy) { // in the frame, also for a layer that hangs on another
        if (CP_AE && x.parent) {
            var o = cpToFrame(x.parent, 0, 0, h.at), a = cpToFrame(x.parent, 1, 0, h.at), b = cpToFrame(x.parent, 0, 1, h.at), m = [a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1]], D = m[0] * m[3] - m[1] * m[2];
            if (!D) cpFail('The layer that "' + x.name + '" hangs on has no size.');
            o = (m[3] * dx - m[2] * dy) / D; dy = (m[0] * dy - m[1] * dx) / D; dx = o;
        }
        h.map('place', function (p) { return [p[0] + dx, p[1] + dy]; });
    };
    h.align = function (x, y) { var b = h.box(); h.shift(x === null ? 0 : (h.W - b[2] + b[0]) * x - b[0], y === null ? 0 : (h.H - b[3] + b[1]) * y - b[1]); }; // 0 left or top, 0.5 middle, 1 right or bottom
    return h;
}
function cpHolds() { var list = cpChosen('v'), out = [], i; for (i = 0; i < list.length; i++) out.push(cpHold(list[i])); return out; }

// One setting with its keyframes, timed from the start of the clip, so it can be put on another clip. In After Effects the pace of each keyframe goes along.
function cpStream(p, clip) {
    var out = [], i, keys, v;
    if (CP_AE) {
        if (p.canSetExpression && p.expressionEnabled && p.expression) return { x: p.expression, v: p.value };
        if (!p.numKeys) return { v: p.value };
        for (i = 1; i <= p.numKeys; i++) out.push([p.keyTime(i) - clip.inPoint, p.keyValue(i), p.keyInInterpolationType(i), p.keyOutInterpolationType(i), cpEase(p.keyInTemporalEase(i)), cpEase(p.keyOutTemporalEase(i))]);
        return { k: out };
    }
    if (!p.isTimeVarying()) {
        v = p.getValue();
        if (typeof v === 'number' && Math.abs(v) > 1e7) { v = p.getColorValue(); return { c: [v[0], v[1], v[2], v[3]] }; } // a colour comes as one huge number
        return { v: v };
    }
    keys = cpList(p.getKeys());
    for (i = 0; i < keys.length; i++) out.push([keys[i].seconds / cpPace(clip) - clip.inPoint.seconds, p.getValueAtKey(keys[i])]);
    return { k: out };
}
function cpEase(list) { var out = [], i; for (i = 0; i < list.length; i++) out.push([list[i].speed, list[i].influence]); return out; }
function cpPour(p, q, clip) {
    var i, t, v, ease = function (rows) { var out = [], j; for (j = 0; j < rows.length; j++) out.push(new KeyframeEase(rows[j][0], Math.max(0.1, Math.min(100, rows[j][1])))); return out; };
    if (CP_AE) {
        if (!q.k) { p.setValue(q.v); if (q.x) p.expression = q.x; return; }
        for (i = 0; i < q.k.length; i++) p.setValueAtTime(clip.inPoint + q.k[i][0], q.k[i][1]);
        for (i = 0; i < q.k.length; i++) { p.setInterpolationTypeAtKey(i + 1, q.k[i][2], q.k[i][3]); if (q.k[i][2] === KeyframeInterpolationType.BEZIER || q.k[i][3] === KeyframeInterpolationType.BEZIER) p.setTemporalEaseAtKey(i + 1, ease(q.k[i][4]), ease(q.k[i][5])); }
        return;
    }
    if (q.c) { p.setColorValue(q.c[0], q.c[1], q.c[2], q.c[3], 1); return; }
    if (!q.k) { p.setValue(q.v, 1); return; }
    t = []; v = [];
    for (i = 0; i < q.k.length; i++) { t.push(cpTime((q.k[i][0] + clip.inPoint.seconds) * cpPace(clip))); v.push(q.k[i][1]); }
    cpKeys(p, t, v);
}
// The effects of a clip as plain data: { n: name, m: match name, p: [[where, setting]] }
function cpReadFx(x) {
    var out = [], i, j, row;
    if (CP_AE) {
        var all = cpGroup(x, 'ADBE Effect Parade');
        for (i = 1; all && i <= all.numProperties; i++) { row = { n: all.property(i).name, m: all.property(i).matchName, p: [] }; cpWalk(all.property(i), [], row.p, x); out.push(row); }
        return out;
    }
    var list = cpList(x.clip.components);
    for (i = 0; i < list.length; i++) {
        if (/^(AE\.ADBE (Motion|Opacity)|Internal .*)$/.test(list[i].matchName)) continue;
        row = { n: list[i].displayName, m: list[i].matchName, p: [] };
        for (j = 0; j < list[i].properties.numItems; j++) try { row.p.push([[j], cpStream(list[i].properties[j], x.clip)]); } catch (e) {} // a few settings, such as curves, are closed to scripts
        out.push(row);
    }
    return out;
}
function cpWalk(group, way, out, l) {
    for (var i = 1; i <= group.numProperties; i++) {
        var p = group.property(i), to = way.concat(i);
        if (p.propertyType !== PropertyType.PROPERTY) cpWalk(p, to, out, l);
        else if (p.isModified && p.propertyValueType !== PropertyValueType.NO_VALUE && p.propertyValueType !== PropertyValueType.CUSTOM_VALUE && p.propertyValueType !== PropertyValueType.LAYER_INDEX && p.propertyValueType !== PropertyValueType.MASK_INDEX) try { out.push([to, cpStream(p, l)]); } catch (e) {}
    }
}
// Puts them on another clip. Returns the names of effects this app does not have
function cpPutFx(s, x, rows) {
    var i, j, k, fx, gone = [];
    for (i = 0; i < rows.length; i++) {
        fx = cpAddFx(s, x, rows[i].n, rows[i].m);
        if (!fx) { gone.push(rows[i].n); continue; }
        for (j = 0; j < rows[i].p.length; j++) try {
            var p = fx, way = rows[i].p[j][0];
            for (k = 0; k < way.length; k++) p = CP_AE ? p.property(way[k]) : p.properties[way[k]];
            cpPour(p, rows[i].p[j][1], CP_AE ? x : x.clip);
        } catch (e) {}
    }
    return gone;
}
function cpAddFx(s, x, pr, ae) {
    if (CP_AE) { var all = cpGroup(x, 'ADBE Effect Parade'); return all && all.canAddProperty(ae) ? all.addProperty(ae) : null; }
    var n = x.clip.components.numItems, fx = null;
    app.enableQE();
    try { fx = x.kind === 'v' ? qe.project.getVideoEffectByName(pr) : qe.project.getAudioEffectByName(pr); } catch (e) {}
    if (!fx) return null;
    if (x.kind === 'v') cpQe(s, x).addVideoEffect(fx); else cpQe(s, x).addAudioEffect(fx);
    return x.clip.components.numItems > n ? x.clip.components[x.clip.components.numItems - 1] : null;
}
// Premiere Pro: everything about a clip that is needed to put it somewhere else, since a script cannot move one to another track
function cpTake(x) {
    var k = x.clip, d = { kind: x.kind, item: k.projectItem, name: k.name, off: !!k.disabled, start: k.start.seconds, end: k.end.seconds, first: cpSource(k), pace: cpPace(k), back: !!(k.isSpeedReversed && k.isSpeedReversed()), sets: [], fx: cpReadFx(x) }, list = cpList(k.components), i, j;
    for (i = 0; i < list.length; i++) if (/^(AE\.ADBE (Motion|Opacity)|Internal Volume.*)$/.test(list[i].matchName)) for (j = 0; j < list[i].properties.numItems; j++) try { d.sets.push([list[i].matchName, j, cpStream(list[i].properties[j], k)]); } catch (e) {}
    return d;
}
// at: seconds on this timeline. cut: seconds left out at its start. span: seconds it lasts. Returns the new clip as { kind, no, clip } and adds to lost what could not be copied
function cpGive(s, d, no, at, cut, span, lost) {
    var item = d.item, was = [item.getInPoint(4), item.getOutPoint(4)], first = d.first + cut * d.pace, other = cpTrackNo(s, d.kind === 'v' ? 'audio' : 'video', at, at + span), i, j, all, x = null, list, gone;
    item.setInPoint(first, 4); item.setOutPoint(first + (d.pace < 1 ? span * d.pace : span), 4); // a slower clip is placed short and stretched after
    try { s.overwriteClip(item, cpTime(at), d.kind === 'v' ? no : other, d.kind === 'v' ? other : no); } finally { item.setInPoint(was[0], 4); item.setOutPoint(was[1], 4); }
    all = cpEvery(s, true);
    for (i = 0; i < all.length; i++) if (cpNear(all[i].clip.start.seconds, at) && all[i].clip.projectItem && all[i].clip.projectItem.nodeId === item.nodeId) {
        if (all[i].kind === d.kind && all[i].no === no) x = all[i];
        else if (all[i].kind !== d.kind && all[i].no === other) all[i].clip.remove(false, false); // its other half, which has its own copy
    }
    if (!x) cpFail('Premiere Pro did not put "' + d.name + '" back on the timeline. Undo, then try again.');
    if (d.pace !== 1 || d.back) cpQe(s, x).setSpeed(d.pace, cpCode(s, span), d.back, true, false);
    x.clip.name = d.name; if (d.off) x.clip.disabled = true;
    list = cpList(x.clip.components);
    for (i = 0; i < d.sets.length; i++) for (j = 0; j < list.length; j++) if (list[j].matchName === d.sets[i][0]) try { cpPour(list[j].properties[d.sets[i][1]], cpEarlier(d.sets[i][2], cut), x.clip); } catch (e) {}
    for (i = 0; i < d.fx.length; i++) for (j = 0; j < d.fx[i].p.length; j++) d.fx[i].p[j][1] = cpEarlier(d.fx[i].p[j][1], cut);
    gone = cpPutFx(s, x, d.fx);
    for (i = 0; i < gone.length; i++) lost.push(gone[i]);
    return x;
}
function cpEarlier(q, by) { var k = [], i; if (!q.k || !by) return q; for (i = 0; i < q.k.length; i++) k.push([q.k[i][0] - by, q.k[i][1]]); return { k: k }; }
function cpInside(item) { // the sequence behind a nest
    var list = app.project.sequences, i;
    if (item && item.isSequence && item.isSequence()) for (i = 0; i < list.numSequences; i++) if (list[i].projectItem && list[i].projectItem.nodeId === item.nodeId) return list[i];
    return null;
}
// After Effects: a composition with its own copies of the compositions inside it
function cpTwinComp(comp, done) {
    if (done['c' + comp.id]) return done['c' + comp.id];
    var c = done['c' + comp.id] = comp.duplicate(), i, l;
    c.name = comp.name + ' copy';
    for (i = 1; i <= c.numLayers; i++) { l = c.layer(i); if (l.source instanceof CompItem) { var off = l.locked; l.locked = false; l.replaceSource(cpTwinComp(l.source, done), false); l.locked = off; } }
    return c;
}

var cpTools = {
    // What the panel shows: how many clips, their names, and the numbers of the top one
    now: function () {
        var list = cpChosen('', true), v = [], names = [], i, h, out;
        for (i = 0; i < list.length; i++) if (CP_AE ? list[i].hasVideo : list[i].kind === 'v') v.push(list[i]);
        if (!CP_AE && v.length) list = v; // not its linked sound too
        for (i = 0; i < list.length; i++) names.unshift((CP_AE ? list[i] : list[i].clip).name);
        out = { n: list.length, names: names.slice(0, 3), picked: CP_AE ? cpComp().selectedLayers.length > 0 : cpSeq().getSelection().length > 0, saved: 0 };
        try { h = CP_AE ? app.project.file : new File(app.project.path); if (h && h.exists) out.saved = h.modified.getTime(); } catch (e) {} // a project that was never saved
        if (!v.length) return out;
        try {
            h = cpHold(v[v.length - 1]);
            i = h.get('anchor');
            out.at = { ax: (i[0] - h.area[0]) / h.area[2], ay: (i[1] - h.area[1]) / h.area[3], x: h.get('place')[0], y: h.get('place')[1], size: Math.abs(h.scale()[CP_AE ? 0 : 1]), turn: h.get('turn'), see: h.get('see') };
            out.keys = {}; for (i in { place: 1, size: 1, turn: 1, see: 1 }) out.keys[i] = CP_AE ? h.prop[i].numKeys > 0 : !!h.prop[i].isTimeVarying();
        } catch (e) { out.note = e.message; }
        return out;
    },
    // The file and second behind the picture at the playhead, for a still
    moment: function () {
        var list = cpChosen('v'), x = list[list.length - 1], s = cpSeq(), k = x.clip, t = cpSnap(s, s.getPlayerPosition().seconds) - k.start.seconds;
        if (t < -0.001 || t > k.duration.seconds - 0.001) cpFail('Put the playhead on the moment of "' + k.name + '" that should stop.');
        if (!cpPathOf(k)) cpFail('"' + k.name + '" is not a video file. Use Clip > Video Options > Insert Frame Hold Segment for it.');
        return { file: cpPathOf(k), at: (k.isSpeedReversed && k.isSpeedReversed() ? k.outPoint.seconds - t : k.inPoint.seconds + t) * cpPace(k) };
    },
    number: function (d) {
        var all = cpHolds(), i, v;
        for (i = 0; i < all.length; i++) {
            var h = all[i];
            if (d.what === 'x' || d.what === 'y') { v = h.get('place'); h.put('place', d.what === 'x' ? [d.value, v[1]] : [v[0], d.value], d.key); }
            else if (d.what === 'size') { v = h.scale(); if (CP_AE) h.put('size', [v[0] < 0 ? -d.value : d.value, v[0] ? d.value * v[1] / Math.abs(v[0]) : d.value], d.key); // a flipped layer stays flipped
                 else { h.put('size', d.value, d.key); if (!cpRest(h.even, h.at)) h.put('wide', v[1] ? d.value * v[0] / v[1] : d.value, d.key); } }
            else h.put(d.what, d.value, d.key);
        }
        return all.length;
    },
    key: function (d) { var all = cpHolds(), i; for (i = 0; i < all.length; i++) all[i].put(d.what, all[i].get(d.what), true); return all.length; },
    reset: function () {
        var all = cpHolds(), i;
        for (i = 0; i < all.length; i++) { var h = all[i], a = h.area; h.still('anchor', [a[0] + a[2] / 2, a[1] + a[3] / 2]); h.still('place', [h.W / 2, h.H / 2]); h.still('size', CP_AE ? [100, 100] : 100); if (h.prop.wide) h.still('wide', 100); h.still('turn', 0); h.still('see', 100); }
        return all.length;
    },
    anchor: function (d) { // the position follows, so the picture stays where it is
        var all = cpHolds(), i;
        for (i = 0; i < all.length; i++) (function (h) {
            h.box(); var a = h.area, to = [a[0] + a[2] * d.x, a[1] + a[3] * d.y], from = h.get('anchor');
            h.map('place', function (p, t) { var z = h.scale(t), m = cpTurn(z[0] / 100, z[1] / 100, h.get('turn', t)), dx = to[0] - from[0], dy = to[1] - from[1]; return [p[0] + m[0] * dx + m[2] * dy, p[1] + m[1] * dx + m[3] * dy]; });
            h.still('anchor', to);
        })(all[i]);
        return all.length;
    },
    align: function (d) { var all = cpHolds(), i; for (i = 0; i < all.length; i++) all[i].align(d.x, d.y); return all.length; },
    fit: function (d) {
        var all = cpHolds(), i;
        for (i = 0; i < all.length; i++) { var h = all[i], b = h.box(), w = b[2] - b[0], t = b[3] - b[1]; if (!(w > 0.01) || !(t > 0.01)) cpFail('One of the clips has no size at the playhead.'); h.grow(d.fill ? Math.max(h.W / w, h.H / t) : Math.min(h.W / w, h.H / t)); h.align(0.5, 0.5); }
        return all.length;
    },
    flip: function (d) {
        var list = cpChosen('v'), i, j;
        for (i = 0; i < list.length; i++) {
            if (CP_AE) { var h = cpHold(list[i]), a = h.box(), b; h.map('size', function (v) { return d.down ? [v[0], -v[1]] : [-v[0], v[1]]; }); b = h.box(); h.shift((a[0] + a[2] - b[0] - b[2]) / 2, (a[1] + a[3] - b[1] - b[3]) / 2); continue; }
            var name = d.down ? 'Vertical Flip' : 'Horizontal Flip', on = cpList(list[i].clip.components), had = false;
            for (j = on.length - 1; j >= 0; j--) if (on[j].displayName === name) { cpQe(cpSeq(), list[i]).getComponentAt(j).remove(); had = true; } // a second press turns it back
            if (!had && !cpAddFx(cpSeq(), list[i], name)) cpFail('This version of Premiere Pro did not add "' + name + '". Search for it in the Effects panel and drag it onto the clip.');
        }
        return list.length;
    },

    // Each clip starts a little later than the one below it, or above it
    stagger: function (d) {
        var list = cpChosen(''), i, j, moves = [];
        if (list.length < 2) cpFail('Select two or more clips on different tracks first.');
        if (CP_AE) { if (d.down) list.reverse(); for (i = 0; i < list.length; i++) list[i].startTime += i * d.step; return list.length; }
        var s = cpSeq(), units = cpUnits(list, cpEvery(s));
        if (units.length < 2) cpFail('Select two or more clips on different tracks first.');
        units.sort(function (a, b) { return a.lead.no - b.lead.no || a.lead.clip.start.seconds - b.lead.clip.start.seconds; });
        if (d.down) units.reverse();
        for (i = 0; i < units.length; i++) for (j = 0; j < units[i].all.length; j++) moves.push({ it: units[i].all[j], by: cpSnap(s, i * d.step) });
        cpMoveAll(s, moves);
        return units.length;
    },
    // The sound changes before the picture (J) or after it (L). which: 'near' the playhead, 'chosen' clips, or 'all'
    split: function (d) {
        if (CP_AE) cpFail('J and L cuts need sound and picture on tracks of their own, so they work in Premiere Pro.');
        var s = cpSeq(), t = s.getPlayerPosition().seconds, by = cpSnap(s, d.frames * Number(s.timebase) / 254016000000) * (d.lead ? -1 : 1), cuts = [], shown = {}, i, j, done = 0, few = 0;
        for (i = 0; i < s.videoTracks.numTracks; i++) for (j = 0; j < s.videoTracks[i].clips.numItems; j++) shown[Math.round(s.videoTracks[i].clips[j].start.seconds * 100)] = 1;
        for (i = 0; i < s.audioTracks.numTracks; i++) {
            if (s.audioTracks[i].isLocked && s.audioTracks[i].isLocked()) continue;
            var on = cpList(s.audioTracks[i].clips);
            for (j = 0; j + 1 < on.length; j++) if (cpNear(on[j].end.seconds, on[j + 1].start.seconds) && shown[Math.round(on[j + 1].start.seconds * 100)] && (d.which !== 'chosen' || (on[j].isSelected() && on[j + 1].isSelected()))) cuts.push([on[j], on[j + 1], Math.abs(on[j].end.seconds - t)]);
        }
        if (d.which === 'near') { cuts.sort(function (a, b) { return a[2] - b[2]; }); cuts = cuts.slice(0, 1); }
        if (!cuts.length) cpFail(d.which === 'chosen' ? 'Select the clips on both sides of a cut first.' : 'No cut found where the sound and the picture change together.');
        for (i = 0; i < cuts.length; i++) {
            var a = cuts[i][0], b = cuts[i][1], at = a.end.seconds + by, spare = by < 0 ? b.inPoint.seconds : cpEnd(a.projectItem, 2) / cpPace(a) - a.outPoint.seconds;
            if (spare < Math.abs(by) - 0.001 || at < a.start.seconds + 0.05 || at > b.end.seconds - 0.05) { few++; continue; } // no more recorded sound there
            if (by < 0) { cpTrim(a, a.start.seconds, at); cpTrim(b, at, b.end.seconds); } else { cpTrim(b, at, b.end.seconds); cpTrim(a, a.start.seconds, at); }
            done++;
        }
        return [done, few];
    },
    // The picture stops for a while. In Premiere Pro the panel brings the still picture as a file
    freeze: function (d) {
        var list = cpChosen('v'), x = list[list.length - 1], t, i;
        if (CP_AE) {
            var c = cpComp(), hold, p; t = c.time;
            if (!x.canSetTimeRemapEnabled) cpFail('"' + x.name + '" cannot stop. It has to be a video or a composition.');
            cpForward(x);
            if (t < x.inPoint || t >= x.outPoint) cpFail('Put the playhead on the moment of "' + x.name + '" that should stop.');
            hold = x.duplicate(); // above the clip
            if (hold.hasAudio) hold.audioEnabled = false;
            hold.timeRemapEnabled = true; p = hold.property('ADBE Time Remapping');
            p.setValueAtTime(t, p.valueAtTime(t, false));
            for (i = p.numKeys; i > 0; i--) if (!cpNear(p.keyTime(i), t)) p.removeKey(i);
            hold.inPoint = t; hold.outPoint = Math.min(t + d.seconds, c.duration);
            for (i = 0; i < 3; i++) if (cpGroup(hold, ['ADBE Transform Group', 'ADBE Effect Parade', 'ADBE Mask Parade'][i])) cpHalt(hold.property(['ADBE Transform Group', 'ADBE Effect Parade', 'ADBE Mask Parade'][i]), t);
            if (d.push) { hold.locked = true; cpLater(t, d.seconds, true); hold.locked = false; }
            hold.outPoint = Math.min(t + d.seconds, c.duration);
            hold.name = x.name + ' (still)';
            return 1;
        }
        var s = cpSeq(), k = x.clip, span = cpSnap(s, d.seconds), item, h = cpHold(x), fx = cpReadFx(x), was, no, j, n = null;
        t = cpSnap(s, s.getPlayerPosition().seconds);
        if (t < k.start.seconds - 0.001 || t > k.end.seconds - 0.001) cpFail('Put the playhead on the moment of "' + k.name + '" that should stop.');
        was = { place: h.get('place'), size: h.get('size'), wide: h.get('wide'), turn: h.get('turn'), anchor: h.get('anchor'), see: h.get('see') };
        var even = cpRest(h.even, h.at);
        for (i = 0; i < fx.length; i++) for (j = 0; j < fx[i].p.length; j++) if (fx[i].p[j][1].k) fx[i].p[j][1] = { v: cpRest(cpFxOf(k, i).properties[fx[i].p[j][0][0]], h.at) }; // as it looks at that moment
        if (d.push) { cpLater(t, span, true); no = x.no; } else no = cpTrackNo(s, 'video', t, t + span, true, d.file);
        item = cpImport(new File(d.file).fsName); item.setInPoint(0, 4); item.setOutPoint(span, 4);
        s.videoTracks[no].overwriteClip(item, cpTime(t));
        list = cpEvery(s);
        for (i = 0; i < list.length; i++) if (list[i].kind === 'v' && list[i].no === no && cpNear(list[i].clip.start.seconds, t)) n = list[i];
        if (!n) cpFail('The still picture is saved, but Premiere Pro did not place it. Drag it from the Project panel: ' + d.file);
        cpTrim(n.clip, t, t + span);
        h = cpHold(n); if (!even) h.even.setValue(false, 1);
        for (i in was) h.still(i, was[i]);
        cpPutFx(s, n, fx);
        return 1;
    },
    // rate: 2 is twice as fast. back: turn the direction round. push: what follows moves along
    speed: function (d) {
        var list = cpChosen(''), i, j, p, a, b, few = 0, seen = {}; // clips that end together push what follows once
        function single(spans) { // others that play at the same time would push it by different amounts
            for (var x = 0; x < spans.length; x++) for (var y = 0; y < x; y++) if (spans[x][0] < spans[y][1] - 0.002 && spans[y][0] < spans[x][1] - 0.002 && !(cpNear(spans[x][0], spans[y][0]) && cpNear(spans[x][1], spans[y][1]))) cpFail('Some of these clips play at the same time. Nest them first, or turn off "Move what follows".');
        }
        if (CP_AE) {
            list.sort(function (x, y) { return y.inPoint - x.inPoint; });
            if (d.push && !d.back) { p = []; for (i = 0; i < list.length; i++) p.push([list[i].inPoint, list[i].outPoint]); single(p); }
            for (i = 0; i < list.length; i++) {
                var l = list[i], f = l.containingComp.frameDuration; cpForward(l); a = l.inPoint; b = l.outPoint;
                if (d.back) {
                    if (!l.canSetTimeRemapEnabled) cpFail('"' + l.name + '" cannot run backwards. It has to be a video, a sound or a composition.');
                    l.timeRemapEnabled = true; p = l.property('ADBE Time Remapping');
                    var way = [[a, p.valueAtTime(a, false)]], on = {};
                    for (j = 1; j <= p.numKeys; j++) if (p.keyTime(j) > a + f / 4 && p.keyTime(j) < b - f * 1.25) way.push([p.keyTime(j), p.keyValue(j)]);
                    way.push([b - f, p.valueAtTime(b - f, false)]);
                    for (j = 0; j < way.length; j++) { p.setValueAtTime(a + b - f - way[j][0], way[j][1]); on[Math.round((a + b - f - way[j][0]) * 1000)] = 1; }
                    for (j = p.numKeys; j > 0; j--) if (!on[Math.round(p.keyTime(j) * 1000)]) p.removeKey(j); // never all of them, or it switches itself off
                    l.inPoint = a; l.outPoint = b; continue;
                }
                var more = (b - a) * (100 / d.rate / l.stretch - 1);
                if (d.push && !seen[Math.round(b * 1000)]) { l.locked = true; cpLater(b, more); l.locked = false; }
                seen[Math.round(b * 1000)] = 1;
                l.stretch = 100 / d.rate; l.startTime += a - l.inPoint; // stays where it starts
            }
            return [list.length, 0];
        }
        var s = cpSeq(), units = cpUnits(list, cpEvery(s));
        units.sort(function (x, y) { return y.lead.clip.start.seconds - x.lead.clip.start.seconds; });
        if (d.push && !d.back) { p = []; for (i = 0; i < units.length; i++) p.push([units[i].lead.clip.start.seconds, units[i].lead.clip.end.seconds]); single(p); }
        for (i = 0; i < units.length; i++) {
            var k = units[i].lead.clip, end = k.end.seconds, was = end - k.start.seconds, rate = d.back ? cpPace(k) : d.rate, span = Math.max(cpSnap(s, was * cpPace(k) / rate), Number(s.timebase) / 254016000000);
            var push = d.push && !seen[Math.round(end * 1000)]; seen[Math.round(end * 1000)] = 1;
            if (push && span > was) cpLater(end, cpSnap(s, span - was));
            for (j = 0; j < units[i].all.length; j++) {
                p = units[i].all[j]; b = d.back ? !(p.clip.isSpeedReversed && p.clip.isSpeedReversed()) : !!(p.clip.isSpeedReversed && p.clip.isSpeedReversed());
                if (!cpQe(s, p).setSpeed(rate, cpCode(s, span), b, true, false)) cpFail('Premiere Pro did not change the speed of "' + p.clip.name + '".');
            }
            if (k.end.seconds - k.start.seconds < span - 0.05) few++; // it ran into the next clip
            if (push && span < was) cpLater(end, k.end.seconds - end);
        }
        return [units.length, few];
    },
    scenes: function () {
        var list = cpChosen('v'), i, n = 0;
        if (CP_AE) {
            for (i = 0; i < list.length; i++) { if (!list[i].doSceneEditDetection) cpFail('This needs After Effects 22.3 or newer.'); if (list[i].timeRemapEnabled) cpFail('"' + list[i].name + '" is frozen or time-remapped, so its cuts cannot be found. Pick a clip that plays normally.'); n += cpList(list[i].doSceneEditDetection(SceneEditDetectionMode.SPLIT)).length; }
            return n;
        }
        var s = cpSeq(), shots = function () { var all = cpEvery(s), k = 0, j; for (j = 0; j < all.length; j++) if (all[j].kind === 'v') k++; return k; }, before = shots();
        cpSelect(s, list); s.performSceneEditDetectionOnSelection('ApplyCuts', true, 'MediumSensitivity');
        return shots() - before;
    },
    // The chosen clips with sound, for lining them up: file, start on the timeline, where in the file that is, speed
    heard: function () {
        var list = cpChosen(''), out = [], i, j, k;
        if (CP_AE) { for (i = 0; i < list.length; i++) { k = list[i]; if (k.hasAudio && k.source instanceof FootageItem && k.source.file) out.push([i, k.source.file.fsName, k.inPoint, (k.inPoint - k.startTime) * 100 / k.stretch, 100 / k.stretch, k.name, k.outPoint]); } return out; }
        var units = cpUnits(list, cpEvery(cpSeq()));
        for (i = 0; i < units.length; i++) { k = units[i].lead.clip; for (j = 0; j < units[i].all.length; j++) if (units[i].all[j].kind === 'a') k = units[i].all[j].clip; if (cpPathOf(k)) out.push([i, cpPathOf(k), k.start.seconds, cpSource(k), cpPace(k), k.name, k.end.seconds]); }
        return out;
    },
    nudge: function (d) { // by: [which of them, seconds]
        var list = cpChosen(''), i, j, moves = [];
        if (CP_AE) { for (i = 0; i < d.by.length; i++) list[d.by[i][0]].startTime += d.by[i][1]; return d.by.length; }
        var s = cpSeq(), units = cpUnits(list, cpEvery(s));
        for (i = 0; i < d.by.length; i++) for (j = 0; j < units[d.by[i][0]].all.length; j++) moves.push({ it: units[d.by[i][0]].all[j], by: cpSnap(s, d.by[i][1]) });
        cpMoveAll(s, moves);
        return d.by.length;
    },

    // Pictures go into a nest or a pre-composition; their sound stays where it is
    nest: function (d) {
        var list = cpChosen('v'), i, j, n, made = [], name = function (x) { return (CP_AE ? x : x.clip).name.replace(/\.\w{2,4}$/, '') + ' nest'; };
        if (CP_AE) {
            var c = cpComp(), all = [], from = 1e9, to = 0;
            for (i = 0; i < list.length; i++) { from = Math.min(from, list[i].inPoint, list[i].outPoint); to = Math.max(to, list[i].inPoint, list[i].outPoint); all.push(list[i].index); }
            var wrap = function (rows, title, a, b) { var sub = c.layers.precompose(rows, title, true); for (var k = 1; k <= c.numLayers; k++) if (c.layer(k).source && c.layer(k).source.id === sub.id) { c.layer(k).inPoint = Math.max(0, a); c.layer(k).outPoint = Math.min(b, c.duration); made.push(c.layer(k)); } };
            if (!d.apart) wrap(all, name(list[list.length - 1]), from, to);
            else for (i = 0; i < list.length; i++) wrap([list[i].index], name(list[i]), Math.min(list[i].inPoint, list[i].outPoint), Math.max(list[i].inPoint, list[i].outPoint));
            cpOnly(c, made); return made.length;
        }
        var s = cpSeq(), groups = [], span = [s.getInPointAsTime ? s.getInPointAsTime() : 0, s.getOutPointAsTime ? s.getOutPointAsTime() : 0];
        if (d.apart) for (i = 0; i < list.length; i++) groups.push([list[i]]); else groups.push(list);
        for (i = 0; i < groups.length; i++) {
            var g = groups[i], start = 1e9, end = 0, low = g[0].no, sub, other;
            for (j = 0; j < g.length; j++) { start = Math.min(start, g[j].clip.start.seconds); end = Math.max(end, g[j].clip.end.seconds); }
            cpSelect(s, g); s.setInPoint(start); s.setOutPoint(end);
            sub = s.createSubsequence(true);
            if (!sub) cpFail('Premiere Pro did not make the nest. Select the clips again, then right-click them and choose Nest.');
            sub.name = name(g[g.length - 1]); app.project.openSequence(s.sequenceID);
            for (j = 0; j < g.length; j++) g[j].clip.remove(false, false);
            if (!cpFree(s.videoTracks[low], start, end)) low = cpTrackNo(s, 'video', start, end, true);
            other = cpTrackNo(s, 'audio', start, end);
            s.overwriteClip(sub.projectItem, cpTime(start), low, other);
            var put = cpList(s.audioTracks[other].clips);
            for (j = 0; j < put.length; j++) if (put[j].projectItem && put[j].projectItem.nodeId === sub.projectItem.nodeId && cpNear(put[j].start.seconds, start)) put[j].remove(false, false);
            put = cpEvery(s); for (j = 0; j < put.length; j++) if (put[j].kind === 'v' && put[j].no === low && cpNear(put[j].clip.start.seconds, start)) made.push(put[j]);
        }
        cpSelect(s, made); // ready for the next button
        try { s.setInPoint(span[0]); s.setOutPoint(span[1]); } catch (e) {} // as they were
        return groups.length;
    },
    unnest: function () {
        var list = cpChosen('v'), i, j, n, done = 0, lost = [], o, out = [];
        if (CP_AE) {
            var c = cpComp();
            for (i = 0; i < list.length; i++) {
                var pre = list[i], src = pre.source, copies = [], g = pre.property('ADBE Transform Group'), z = g.property('ADBE Scale'), p = g.property('ADBE Position'), a = g.property('ADBE Anchor Point'), plain;
                if (!(src instanceof CompItem)) continue;
                if (pre.stretch !== 100 || pre.timeRemapEnabled) cpFail('Set the speed of "' + pre.name + '" back to normal first.');
                plain = !pre.parent && !p.numKeys && !z.numKeys && !a.numKeys && !g.property('ADBE Rotate Z').numKeys && !g.property('ADBE Rotate Z').value && z.value[0] === 100 && z.value[1] === 100 && cpNear(p.value[0] - a.value[0], 0) && cpNear(p.value[1] - a.value[1], 0);
                var up = [], held = {}, why = '', lock, back, lo, hi;
                for (j = 1; j <= c.numLayers; j++) c.layer(j).selected = false; // a copy lands above the selected layer, else on top
                for (j = 1; j <= src.numLayers; j++) { up[j] = src.layer(j).parent ? src.layer(j).parent.index : 0; held[up[j]] = 1; }
                try { // it does not copy a layer that hangs on another, so they come off for a moment
                    for (j = 1; j <= src.numLayers; j++) if (up[j]) cpHang(src.layer(j), null);
                    for (j = src.numLayers; j > 0; j--) { src.layer(j).copyToComp(c); copies[j] = c.layer(1); }
                } catch (e) { why = 'After Effects cannot copy "' + src.layer(j).name + '" by script, so nothing was changed. ' + e.message; }
                for (j = 1; j <= src.numLayers; j++) if (up[j]) cpHang(src.layer(j), src.layer(up[j]));
                if (why) { for (j in copies) if (copies.hasOwnProperty(j)) { copies[j].locked = false; copies[j].remove(); } cpFail(why); }
                for (j = 1; j <= src.numLayers; j++) { // each one right above the pre-composition, so below the one before
                    n = copies[j]; lock = n.locked; n.locked = false;
                    n.startTime += pre.startTime; back = n.inPoint > n.outPoint;
                    lo = Math.max(pre.inPoint, Math.min(n.inPoint, n.outPoint)); hi = Math.min(pre.outPoint, Math.max(n.inPoint, n.outPoint));
                    if (hi - lo < c.frameDuration / 2) { if (!held[j]) { n.remove(); continue; } n.enabled = false; } // never seen through the pre-composition
                    else if (back) { n.outPoint = lo; n.inPoint = hi; } else { n.inPoint = lo; n.outPoint = hi; }
                    n.moveBefore(pre);
                    if (up[j]) n.setParentWithJump(copies[up[j]]); else if (!plain) n.setParentWithJump(pre); // keeps the movement of the pre-composition
                    n.locked = lock; out.push(n);
                }
                if (cpGroup(pre, 'ADBE Effect Parade').numProperties) lost.push('effects on ' + pre.name);
                if (plain) pre.remove(); else { pre.enabled = false; if (pre.hasAudio) pre.audioEnabled = false; }
                done++;
            }
            if (done) cpOnly(c, out);
            return [done, lost];
        }
        var s = cpSeq(); list.reverse(); // top first, so new tracks never move one still to do
        for (i = 0; i < list.length; i++) {
            var x = list[i], k = x.clip, inner = cpInside(k.projectItem), from = k.start.seconds, to = k.end.seconds, zero = from - k.inPoint.seconds, unit, sound = false, rows, up = x.no - 1, lanes = {}, made = {}, h;
            if (!inner) continue;
            if (cpPace(k) !== 1 || (k.isSpeedReversed && k.isSpeedReversed())) cpFail('Set the speed of "' + k.name + '" back to 100% first.');
            h = cpHold(x); if (h.prop.place.isTimeVarying() || h.prop.size.isTimeVarying() || h.scale()[1] !== 100 || h.get('turn') || !cpNear(h.get('place')[0], h.W / 2) || !cpNear(h.get('place')[1], h.H / 2)) lost.push('the movement of the nest itself');
            if (cpReadFx(x).length) lost.push('effects on the nest itself');
            unit = cpUnits([x], cpEvery(s))[0].all; rows = cpEvery(inner, true);
            for (j = 0; j < unit.length; j++) { if (unit[j].kind === 'a') sound = true; unit[j].clip.remove(false, false); }
            for (j = 0; j < rows.length; j++) {
                var c0 = rows[j].clip, start = Math.max(from, zero + c0.start.seconds), end = Math.min(to, zero + c0.end.seconds), lane = rows[j].kind + rows[j].no, mute = (rows[j].kind === 'v' ? inner.videoTracks : inner.audioTracks)[rows[j].no].isMuted();
                if (end <= start + 0.001 || mute || (rows[j].kind === 'a' && !sound)) continue;
                if (lanes[lane] === undefined) {
                    if (rows[j].kind === 'v') { cpNextTrack(s, up + 1, { start: from, end: to, path: k.name }); lanes[lane] = ++up; } else lanes[lane] = cpTrackNo(s, 'audio', from, to);
                }
                n = cpGive(s, cpTake(rows[j]), lanes[lane], start, start - zero - c0.start.seconds, end - start, lost);
                o = cpList(c0.getLinkedItems()); made['c' + c0.nodeId] = n; out.push(n);
                for (var m = 0; m < o.length; m++) if (o[m].nodeId !== c0.nodeId && made['c' + o[m].nodeId]) { cpSelect(s, [made['c' + o[m].nodeId], n]); s.linkSelection(); }
            }
            done++;
        }
        if (done) cpSelect(s, out);
        return [done, lost];
    },
    // A nest or pre-composition gets a copy of its own, so changing one leaves the other alone
    copy: function () {
        var list = cpChosen('v'), i, j, done = 0, lost = [], out = [];
        for (i = 0; i < list.length; i++) {
            if (CP_AE) { if (list[i].source instanceof CompItem) { list[i].replaceSource(cpTwinComp(list[i].source, {}), false); done++; } continue; }
            var s = cpSeq(), inner = cpInside(list[i].clip.projectItem), ids = {}, all = app.project.sequences, twin = null, d;
            if (!inner) continue;
            for (j = 0; j < all.numSequences; j++) ids['s' + all[j].sequenceID] = 1;
            inner.clone(); all = app.project.sequences;
            for (j = 0; j < all.numSequences; j++) if (!ids['s' + all[j].sequenceID]) twin = all[j];
            app.project.openSequence(s.sequenceID);
            if (!twin) cpFail('Premiere Pro did not copy "' + inner.name + '".');
            twin.name = inner.name + ' copy'; d = cpUnits([list[i]], cpEvery(s))[0].all; var made = [], one;
            for (j = 0; j < d.length; j++) if (cpInside(d[j].clip.projectItem) === inner || d[j].clip.projectItem.nodeId === inner.projectItem.nodeId) { one = cpTake(d[j]); one.item = twin.projectItem; one.name = twin.name; made.push(cpGive(cpSeq(), one, d[j].no, one.start, 0, one.end - one.start, lost)); }
            if (made.length > 1) { cpSelect(s, made); s.linkSelection(); }
            out = out.concat(made); done++;
        }
        if (out.length) cpSelect(cpSeq(), out);
        return [done, lost];
    },

    // kind: text, adjust, colour, null. Premiere Pro has no script call for text, and the panel draws the colour there
    layer: function (d) {
        var l, i;
        if (CP_AE) {
            var c = cpComp(), to = Math.min(c.time + d.seconds, c.duration);
            if (d.kind === 'text') {
                l = c.layers.addText('Your text'); var src = l.property('ADBE Text Properties').property('ADBE Text Document'), doc = src.value;
                doc.fontSize = Math.round(c.height * 0.06); doc.applyFill = true; doc.fillColor = cpRgb(d.colour); doc.justification = ParagraphJustification.CENTER_JUSTIFY; src.setValue(doc);
                l.property('ADBE Transform Group').property('ADBE Position').setValue([c.width / 2, c.height / 2]);
            } else if (d.kind === 'null') l = c.layers.addNull(c.duration);
            else { l = c.layers.addSolid(d.kind === 'adjust' ? [1, 1, 1] : cpRgb(d.colour), d.kind === 'adjust' ? 'Adjustment layer' : 'Colour ' + d.colour, c.width, c.height, c.pixelAspect, c.duration); if (d.kind === 'adjust') l.adjustmentLayer = true; }
            l.inPoint = c.time; l.outPoint = to;
            return l.name;
        }
        var s = cpSeq(), t = cpSnap(s, s.getPlayerPosition().seconds), root = app.project.rootItem, item = null, size, ids = {};
        function same(x) { size = x.name.indexOf('Adjustment Layer') === 0 && cpPixels(x); return size && size[0] === s.frameSizeHorizontal && size[1] === s.frameSizeVertical; }
        for (i = 0; i < root.children.numItems; i++) { ids['i' + root.children[i].nodeId] = 1; if (same(root.children[i])) item = root.children[i]; }
        if (!item) {
            app.enableQE(); try { qe.project.newAdjustmentLayer(); } catch (e) {}
            for (i = 0; i < root.children.numItems; i++) if (!ids['i' + root.children[i].nodeId]) item = root.children[i];
        }
        if (!item) cpFail('This version of Premiere Pro did not make an adjustment layer. Use File > New > Adjustment Layer.');
        item.setInPoint(0, 4); item.setOutPoint(d.seconds, 4);
        cpTrack(s, 'video', t, t + d.seconds, true).overwriteClip(item, cpTime(t));
        return item.name;
    },

    // An effect of the app itself on every chosen clip
    fx: function (d) {
        var list = cpChosen('v'), i, k, fx;
        if (CP_AE && d.name === 'Crop') { // a mask with room at the top and bottom, to pull into shape
            for (i = 0; i < list.length; i++) {
                var a = cpHold(list[i]).area, m = cpGroup(list[i], 'ADBE Mask Parade').addProperty('ADBE Mask Atom'), s = new Shape(), top = a[1] + a[3] * 0.12, low = a[1] + a[3] * 0.88;
                s.vertices = [[a[0], top], [a[0] + a[2], top], [a[0] + a[2], low], [a[0], low]]; s.closed = true; m.property('ADBE Mask Shape').setValue(s); m.name = 'Crop';
            }
            return list.length;
        }
        if (!(CP_AE ? d.ae : d.pr)) cpFail((CP_AE ? 'After Effects' : 'Premiere Pro') + ' has no "' + d.name + '".');
        for (i = 0; i < list.length; i++) {
            fx = cpAddFx(CP_AE ? null : cpSeq(), list[i], d.pr, d.ae);
            if (!fx) cpFail('This version of ' + (CP_AE ? 'After Effects' : 'Premiere Pro') + ' did not add "' + d.name + '". Look for it in the Effects panel and drag it onto the clip.');
            for (k in d.set) if (d.set.hasOwnProperty(k)) try { (CP_AE ? fx.property(Number(k)) : fx.properties[Number(k)]).setValue(d.set[k] !== 'middle' ? d.set[k] : (CP_AE ? [list[i].width / 2, list[i].height / 2] : [0.5, 0.5]), 1); } catch (e) {}
        }
        return list.length;
    },
    read: function () { var list = cpChosen('v'), rows = cpReadFx(list[list.length - 1]); if (!rows.length) cpFail('The clip has no effects to keep yet.'); return rows; },
    dress: function (d) {
        var list = cpChosen('v'), i, j, gone = [], one;
        for (i = 0; i < list.length; i++) { one = cpPutFx(CP_AE ? null : cpSeq(), list[i], d.rows); if (!i) gone = one; }
        return [list.length, gone];
    },
    ffx: function (d) {
        if (!CP_AE) cpFail('These presets are for After Effects.');
        var list = cpChosen(''), c = cpComp(), i, j, f = new File(d.path);
        for (i = 0; i < list.length; i++) { for (j = 1; j <= c.numLayers; j++) c.layer(j).selected = false; list[i].selected = true; list[i].applyPreset(f); } // it goes on every selected layer, whichever one is asked
        for (i = 0; i < list.length; i++) list[i].selected = true;
        return list.length;
    },

    // Notes on the timeline from the check: [[seconds, words]]. Without a list the old ones only go away
    marks: function (d) {
        var i, m, all = [];
        if (CP_AE) {
            var p = cpComp().markerProperty;
            for (i = p.numKeys; i > 0; i--) if (p.keyValue(i).comment.indexOf('Check: ') === 0) p.removeKey(i);
            for (i = 0; d.list && i < d.list.length; i++) p.setValueAtTime(d.list[i][0], new MarkerValue('Check: ' + d.list[i][1]));
            return 0;
        }
        var s = cpSeq().markers;
        for (m = s.numMarkers ? s.getFirstMarker() : null; m; m = s.getNextMarker(m)) if (m.name.indexOf('Check: ') === 0) all.push(m);
        for (i = 0; i < all.length; i++) s.deleteMarker(all[i]);
        for (i = 0; d.list && i < d.list.length; i++) { m = s.createMarker(d.list[i][0]); m.name = 'Check: ' + d.list[i][1]; m.setColorByIndex(1); }
        return all.length;
    },
    gap: function (d) { cpLater(d.to, (CP_AE ? d.to : cpSnap(cpSeq(), d.to)) * -1 + (CP_AE ? d.from : cpSnap(cpSeq(), d.from))); return 0; },

    // The same edit in another shape. The original stays as it is
    frame: function (d) {
        var i;
        if (!CP_AE) {
            var s = cpSeq(), n = s.autoReframeSequence(d.w, d.h, 'default', s.name + ' ' + d.w + 'x' + d.h, false);
            if (!n) cpFail('Premiere Pro did not make the new sequence. Try Sequence > Auto Reframe Sequence.');
            return n.name;
        }
        var from = cpComp(), c = from.duplicate(), W = from.width, H = from.height, tall = Math.min(W, H), nul, f, l;
        c.name = from.name + ' ' + d.w + 'x' + d.h;
        c.width = Math.round((d.w > d.h ? tall * d.w / d.h : tall) / 2) * 2; c.height = Math.round((d.w > d.h ? tall : tall * d.h / d.w) / 2) * 2;
        f = Math.max(c.width / W, c.height / H) * 100;
        nul = c.layers.addNull(c.duration); nul.name = 'Reframe'; nul = nul.property('ADBE Transform Group');
        nul.property('ADBE Anchor Point').setValue([0, 0]); nul.property('ADBE Position').setValue([W / 2, H / 2]);
        for (i = 2; i <= c.numLayers; i++) { l = c.layer(i); if (!l.parent && !(l instanceof CameraLayer) && !(l instanceof LightLayer)) { var lock = l.locked; l.locked = false; l.parent = c.layer(1); l.locked = lock; } }
        nul.property('ADBE Position').setValue([c.width / 2, c.height / 2]); nul.property('ADBE Scale').setValue([f, f]);
        c.openInViewer();
        return c.name;
    },
    // Files that no timeline uses go into a folder. Nothing is deleted
    tidy: function () {
        var i, j, n = 0, list = [], it;
        if (CP_AE) {
            for (i = 1; i <= app.project.numItems; i++) { it = app.project.item(i); if (it instanceof FootageItem && !it.usedIn.length && it.parentFolder.name !== 'Unused') list.push(it); }
            if (list.length) it = cpFolder('Unused');
            for (i = 0; i < list.length; i++) list[i].parentFolder = it;
            return list.length;
        }
        var used = {}, all = app.project.sequences, bin = null, root = app.project.rootItem;
        for (i = 0; i < all.numSequences; i++) { it = cpEvery(all[i], true); for (j = 0; j < it.length; j++) if (it[j].clip.projectItem) used['i' + it[j].clip.projectItem.nodeId] = 1; }
        function look(folder) {
            for (var k = 0; k < folder.children.numItems; k++) {
                var x = folder.children[k];
                if (x.type === ProjectItemType.BIN) { if (x.name === 'Unused') bin = bin || x; else look(x); }
                else if (!used['i' + x.nodeId] && !(x.isSequence && x.isSequence())) list.push(x);
            }
        }
        look(root);
        if (list.length && !bin) bin = root.createBin('Unused');
        for (i = 0; i < list.length; i++) list[i].moveBin(bin);
        return list.length;
    },
    purge: function () { if (!CP_AE) cpFail('Premiere Pro has no script call for this. Use Edit > Preferences > Media Cache.'); app.purge(PurgeTarget.ALL_CACHES); return 1; }
};
function cpFxOf(clip, n) { // the nth effect, not counting Motion, Opacity and Volume
    for (var i = 0; i < clip.components.numItems; i++) if (!/^(AE\.ADBE (Motion|Opacity)|Internal .*)$/.test(clip.components[i].matchName)) { if (!n) return clip.components[i]; n--; }
    return null;
}
