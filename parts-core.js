// Finds the moving parts of a motion graphic: where each one is in every frame, how big, how turned and how see-through, and turns that into a few keyframes. Only measuring, no learned model.
// Frames are { n, w, h, at(i) -> RGB bytes }, every frame of the graphic.
(function (root) {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mid = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; }, mean = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0, hex = c => '#' + c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

  // The background: one colour, or a soft change from top to bottom. Taken from the edge of the picture, where parts seldom are.
  function backdrop(f) {
    const { w, h, n } = f, step = Math.max(1, Math.floor(n / 24)), rows = []; for (const y of [0.03, 0.27, 0.5, 0.73, 0.97]) { const Y = Math.min(h - 1, Math.round(y * h)), l = [[], [], []]; for (let i = 0; i < n; i += step) { const p = f.at(i); for (const x of y < 0.1 || y > 0.9 ? [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95] : [0.02, 0.05, 0.95, 0.98]) { const j = (Y * w + Math.min(w - 1, Math.round(x * w))) * 3; for (let k = 0; k < 3; k++) l[k].push(p[j + k]); } } rows.push(l.map(mid)); }
    const flat = Math.max(...[0, 1, 2].map(k => Math.max(...rows.map(r => r[k])) - Math.min(...rows.map(r => r[k])))) < 14, one = [0, 1, 2].map(k => mid(rows.map(r => r[k]))), stops = flat ? rows.map(() => one) : rows, line = new Float32Array(h * 3);
    for (let y = 0; y < h; y++) { const v = clamp((y / (h - 1) - 0.03) / 0.94) * 4, a = Math.min(3, Math.floor(v)); for (let k = 0; k < 3; k++) line[y * 3 + k] = stops[a][k] + (stops[a + 1][k] - stops[a][k]) * (v - a); }
    // how well that fits the edges: a photo or a video behind the graphic does not
    let off = 0, all = 0; for (let i = 0; i < n; i += step) { const p = f.at(i); for (let y = 0; y < h; y += 4) for (const x of [1, w - 2]) { const j = (y * w + x) * 3; all++; if (Math.abs(p[j] - line[y * 3]) + Math.abs(p[j + 1] - line[y * 3 + 1]) + Math.abs(p[j + 2] - line[y * 3 + 2]) > 60) off++; } }
    return { line, top: hex(stops[0]), bottom: hex(stops[4]), plain: 1 - off / all };
  }
  // Glows and dark corners belong to the background: from the edges of the picture inwards, as long as the colour changes softly
  function shade(p, bg, w, h) {
    const far = new Uint16Array(w * h), on = new Uint8Array(w * h), stack = [], go = j => { on[j] = 1; stack.push(j); }; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const j = y * w + x; far[j] = Math.abs(p[j * 3] - bg.line[y * 3]) + Math.abs(p[j * 3 + 1] - bg.line[y * 3 + 1]) + Math.abs(p[j * 3 + 2] - bg.line[y * 3 + 2]); if ((!x || !y || x === w - 1 || y === h - 1) && far[j] < 200) go(j); }
    while (stack.length) { const j = stack.pop(), x = j % w; for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < on.length && !on[k] && (far[k] <= 42 || far[k] < 200 && Math.abs(p[k * 3] - p[j * 3]) + Math.abs(p[k * 3 + 1] - p[j * 3 + 1]) + Math.abs(p[k * 3 + 2] - p[j * 3 + 2]) < 13)) go(k); } return on;
  }
  // Things that stand out from it. Pieces close together (the letters of a word) count as one.
  function things(p, bg, w, h) {
    const m = new Uint8Array(w * h), z = Math.max(1, Math.round(w * 0.022)), soft = shade(p, bg, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const j = y * w + x, d = Math.abs(p[j * 3] - bg.line[y * 3]) + Math.abs(p[j * 3 + 1] - bg.line[y * 3 + 1]) + Math.abs(p[j * 3 + 2] - bg.line[y * 3 + 2]); if (d > 42 && !soft[j]) m[j] = 1; }
    const wide = new Uint8Array(w * h); for (let y = 0; y < h; y++) { let left = 0; for (let x = 0; x < w; x++) { if (m[y * w + x]) left = z * 2 + 1; if (left) { wide[y * w + Math.max(0, x - z)] = 1; left--; } } }
    const tag = new Int32Array(w * h), out = [], stack = []; let id = 0;
    for (let i = 0; i < tag.length; i++) if (wide[i] && !tag[i]) {
      id++; stack.push(i); tag[i] = id; const pts = []; while (stack.length) { const j = stack.pop(), x = j % w, y = (j - x) / w; if (m[j]) pts.push(j); for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < tag.length && wide[k] && !tag[k]) { tag[k] = id; stack.push(k); } }
      if (pts.length < w * h * 0.0012) continue; const b = box(pts, w); if (b.w < w * 0.02 || b.h < h * 0.008) continue; out.push(Object.assign(b, { pts }));
    }
    return out;
  }
  function box(pts, w) { // the smallest box round it, turned if that fits clearly better
    const left = new Map(), right = new Map(); pts.forEach(j => { const x = j % w, y = (j - x) / w; if (!left.has(y) || x < left.get(y)) left.set(y, x); if (!right.has(y) || x > right.get(y)) right.set(y, x); });
    const rim = [...left].map(([y, x]) => [x - 0.5, y]).concat([...right].map(([y, x]) => [x + 0.5, y])), at = a => { const c = Math.cos(a), s = Math.sin(a); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of rim) { const u = x * c + y * s, v = y * c - x * s; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; } const W = x1 - x0, H = y1 - y0 + 1, U = (x0 + x1) / 2, V = (y0 + y1) / 2; return { w: W, h: H, x: U * c - V * s + 0.5, y: V * c + U * s + 0.5, r: a * 180 / Math.PI, area: W * H }; };
    const flat = at(0); let best = flat; for (let a = -44; a <= 44; a += 2) { const b = at(a * Math.PI / 180); if (b.area < best.area) best = b; } if (best !== flat) for (let a = best.r - 1.5; a <= best.r + 1.5; a += 0.5) { const b = at(a * Math.PI / 180); if (b.area < best.area) best = b; }
    const o = best.area < flat.area * 0.93 && pts.length > best.area * 0.8 ? best : flat; return Object.assign({ fill: pts.length / o.area }, o);
  }
  // Follow every thing from frame to frame
  function follow(f, bg) {
    const { w, h, n } = f, live = [], done = [];
    for (let i = 0; i < n; i++) {
      const list = things(f.at(i), bg, w, h), used = new Set(), pairs = [];
      live.forEach(t => { const a = t.last, g = t.go; list.forEach((b, k) => { const gap = i - t.at, dx = Math.abs(b.x - a.x - g[0] * gap) / w, dy = Math.abs(b.y - a.y - g[1] * gap) / w, size = Math.abs(Math.log((b.w * b.h) / (a.w * a.h))); if (dx + dy < 0.2 && size < 1.1) pairs.push([dx + dy + size * 0.12, t, k]); }); });
      const taken = new Set(); pairs.sort((p, q) => p[0] - q[0]).forEach(([, t, k]) => { if (taken.has(t) || used.has(k)) return; taken.add(t); used.add(k); const b = list[k], gap = i - t.at; t.go = [(b.x - t.last.x) / gap * 0.7, (b.y - t.last.y) / gap * 0.7]; t.last = b; t.at = i; t.list.push(keep(b, i)); });
      list.forEach((b, k) => { if (!used.has(k)) live.push({ last: b, at: i, go: [0, 0], list: [keep(b, i)] }); });
      for (let k = live.length - 1; k >= 0; k--) if (i - live[k].at > 4) done.push(...live.splice(k, 1));
    }
    return done.concat(live).filter(t => t.list.length > 6);
    function keep(b, i) { const p = f.at(i); let c = 0; const col = [0, 0, 0]; for (let q = 0; q < b.pts.length; q += 3) { const j = b.pts[q], y = Math.floor(j / w); for (let k = 0; k < 3; k++) { col[k] += p[j * 3 + k]; c += Math.abs(p[j * 3 + k] - bg.line[y * 3 + k]); } } const s = Math.ceil(b.pts.length / 3); return { i, x: b.x, y: b.y, w: b.w, h: b.h, r: b.r, fill: b.fill, look: c / s, col: col.map(v => v / s) }; }
  }
  // Few keyframes that stay close to the measured path
  function thin(list, near) { // list: [[t, v...]], near: how far each value may be off
    if (list.length < 3) return list; const keep = new Set([0, list.length - 1]), split = (a, b) => { let worst = 0, at = -1; for (let i = a + 1; i < b; i++) { const p = (list[i][0] - list[a][0]) / (list[b][0] - list[a][0]), d = Math.max(...near.map((e, k) => Math.abs(list[a][k + 1] + (list[b][k + 1] - list[a][k + 1]) * p - list[i][k + 1]) / e)); if (d > worst) { worst = d; at = i; } } if (worst > 1) { keep.add(at); split(a, at); split(at, b); } }; split(0, list.length - 1); return [...keep].sort((a, b) => a - b).map(i => list[i]);
  }
  const smooth = (l, k) => l.map((v, i) => i && i < l.length - 1 ? mid([l[i - 1][k], v[k], l[i + 1][k]]) : v[k]);
  function kindOf(f, bg, t) { // a picture has many colours, words are many small marks, a shape is one colour
    const best = t.list.filter(q => q.look > 0.8 * Math.max(...t.list.map(x => x.look))).sort((a, b) => b.w * b.h - a.w * a.h)[0] || t.list[t.list.length >> 1], { w, h } = f, p = f.at(best.i), bins = new Map(); let n = 0, edges = 0, on = 0, all = 0; const inside = (x, y) => x > 0 && y >= 0 && x < w - 1 && y < h, x0 = Math.round(best.x - best.w / 2), x1 = Math.round(best.x + best.w / 2), y0 = Math.round(best.y - best.h / 2), y1 = Math.round(best.y + best.h / 2);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { if (!inside(x, y)) continue; all++; const j = (y * w + x) * 3, d = Math.abs(p[j] - bg.line[y * 3]) + Math.abs(p[j + 1] - bg.line[y * 3 + 1]) + Math.abs(p[j + 2] - bg.line[y * 3 + 2]); if (d < 42) continue; on++; const id = (p[j] >> 5) * 64 + (p[j + 1] >> 5) * 8 + (p[j + 2] >> 5); bins.set(id, (bins.get(id) || 0) + 1); n++; if (Math.abs(p[j + 3] - p[j - 3]) + Math.abs(p[j + 4] - p[j - 2]) + Math.abs(p[j + 5] - p[j - 1]) > 90) edges++; }
    const top = [...bins].sort((a, b) => b[1] - a[1]), many = top.filter(b => b[1] > n * 0.02).length, main = top.slice(0, 1), first = (main[0] ? main[0][1] : 0) / (n || 1), solid = on / (all || 1), col = [0, 0, 0]; let c = 0; if (main[0]) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { if (!inside(x, y)) continue; const j = (y * w + x) * 3; if ((p[j] >> 5) * 64 + (p[j + 1] >> 5) * 8 + (p[j + 2] >> 5) === main[0][0]) { for (let k = 0; k < 3; k++) col[k] += p[j + k]; c++; } }
    const at = (x, y) => { const X = Math.round(best.x + x * best.w / 2), Y = Math.round(best.y + y * best.h / 2), j = (Y * w + X) * 3; return !inside(X, Y) || Math.abs(p[j] - bg.line[Y * 3]) + Math.abs(p[j + 1] - bg.line[Y * 3 + 1]) + Math.abs(p[j + 2] - bg.line[Y * 3 + 2]) >= 42; }, corner = d => [[-1, -1], [1, -1], [-1, 1], [1, 1]].filter(([a, b]) => at(a * (1 - d * Math.min(1, best.h / best.w)), b * (1 - d * Math.min(1, best.w / best.h)))).length;
    const tries = [0.04, 0.08, 0.12, 0.17, 0.23, 0.29], hit = tries.findIndex(d => corner(d) > 2), round = hit < 0 ? 1 : hit < 2 ? 0 : tries[hit - 1] / 0.29; // 1: a circle or a pill
    return { kind: solid < 0.62 ? many > 7 && solid > 0.45 ? 'picture' : 'text' : first > 0.72 ? 'shape' : first < 0.5 || many > 5 || edges / (n || 1) > 0.2 ? 'picture' : 'shape', colour: hex(col.map(v => v / (c || 1))), round: Math.round(round * 100), best };
  }
  // The whole graphic: background, parts with keyframes, and the moments that want a sound
  function read(f, fps) {
    const bg = backdrop(f), { w, h, n } = f, far = i => i / fps, seen = follow(f, bg).filter(t => t.list.length > 7), strong = t => mid(t.list.map(q => q.look)), most = Math.max(0, ...seen.map(strong)); let parts = seen.filter(t => strong(t) > Math.min(75, most * 0.6)).map(t => { // fainter ones are shading of the background
      const L = t.list, k = kindOf(f, bg, t), most = mid(L.map(q => q.look).sort((a, b) => b - a).slice(0, Math.ceil(L.length / 2))), X = smooth(L, 'x'), Y = smooth(L, 'y'), W = smooth(L, 'w'), H = smooth(L, 'h'); let turn = 0; const R = L.map((q, i) => { if (i) { const d = q.r - L[i - 1].r; if (d > 60) turn -= 90; else if (d < -60) turn += 90; } return q.r + turn; });
      const size = { w: Math.max(...W.slice(1)), h: Math.max(...H.slice(1)) }, path = L.map((q, i) => { const swap = Math.round(Math.abs(R[i] - q.r) / 90) % 2; return [far(q.i), X[i] / w, Y[i] / h, (swap ? H[i] : W[i]) / w, (swap ? W[i] : H[i]) / h, R[i], clamp(q.look / most * 1.03)]; }); path.forEach(q => { if (q[6] > 0.86) q[6] = 1; if (Math.abs(q[5]) < 1.2) q[5] = 0; });
      if (k.round > 85 && Math.abs(Math.log(size.w / size.h)) < 0.25) size.w = size.h = Math.sqrt(size.w * size.h); // a circle
      return { best: k.best, kind: k.kind, colour: k.colour, round: k.round, from: far(L[0].i), to: L[L.length - 1].i >= n - 2 ? n / fps : far(L[L.length - 1].i + 1), w: size.w / w, h: size.h / h, keys: thin(path, [0.007, 0.005, 0.012, 0.009, 2, 0.12]), start: L[0].i === 0 };
    });
    parts.sort((a, b) => b.w * b.h - a.w * a.h); const cut = parts.length - 12; parts = parts.slice(0, 12); // the biggest lie at the back
    return { seconds: n / fps, ratio: h / w, back: { top: bg.top, bottom: bg.bottom, plain: bg.plain }, parts, missed: Math.max(0, cut), hits: hits(parts, n / fps) };
  }
  function hits(parts, end) { // a sound for every arrival and every fast move
    const out = []; parts.filter(p => !p.off).forEach(p => {
      const k = p.keys, a = k[0]; if (!p.start) { let e = k[k.length - 1]; for (const q of k) if (q[0] - a[0] > 0.12) { e = q; break; } const far = Math.hypot(e[1] - a[1], e[2] - a[2]), grown = e[3] / Math.max(0.001, a[3]); out.push({ at: a[0] + (far > 0.12 ? 0.1 : 0.04), kind: p.kind === 'text' ? 'tick' : far > 0.12 ? 'whoosh' : grown > 1.3 ? 'pop' : 'click' }); if (p.w * p.h > 0.18) out.push({ at: e[0], kind: 'hit' }); }
      for (let i = 1; i < k.length; i++) { const d = Math.hypot(k[i][1] - k[i - 1][1], k[i][2] - k[i - 1][2]), t = k[i][0] - k[i - 1][0]; if (d > 0.14 && d / t > 0.7 && k[i - 1][0] > a[0] + 0.35) out.push({ at: k[i - 1][0] + t * 0.4, kind: 'swipe' }); } if (p.to < end - 0.15) out.push({ at: p.to - 0.1, kind: 'swipe' });
    });
    out.sort((a, b) => a.at - b.at); return out.filter((q, i) => !i || !out.slice(0, i).some(o => q.at - o.at < 0.12));
  }
  // Where a part is at a time: [x, y, w, h, turn, opacity], or null
  function at(p, t) { const k = p.keys; if (t < p.from - 1e-6 || t >= p.to) return null; let i = k.findIndex(q => q[0] > t); if (i < 0) return k[k.length - 1].slice(1); if (!i) return k[0].slice(1); const a = k[i - 1], b = k[i], q = (t - a[0]) / (b[0] - a[0]); return a.slice(1).map((v, j) => v + (b[j + 1] - v) * q); }

  root.Parts = { read, at, hits, thin, backdrop, things };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Parts;
})(typeof window === 'undefined' ? globalThis : window);
