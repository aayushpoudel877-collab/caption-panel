// Studies a finished video: cuts, zooms, flashes, where the words are and what they look like, the colour look and the sounds. Only measuring, no learned model.
// Frames are { n, w, h, at(i) -> RGB bytes }. "small" has every frame, "fine" has a few larger ones a second.
(function (root) {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mean = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0, mid = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; }, part = (l, q) => { const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))] || 0; };
  const luma = (r, g, b) => (r * 54 + g * 183 + b * 19) >> 8, hex = c => '#' + c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  const hsv = (r, g, b) => { const hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo; let h = 0; if (c) h = hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4; return [h * 60, hi ? c / hi : 0, hi / 255]; };

  // ---------- cuts ----------
  function grey(f) { const o = new Uint8Array(f.w * f.h * f.n), z = f.w * f.h; for (let i = 0; i < f.n; i++) { const p = f.at(i); for (let j = 0, k = i * z; j < z; j++) o[k + j] = luma(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]); } return i => o.subarray(i * z, (i + 1) * z); }
  const apart = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length / 255; };
  const sharp = (a, w) => { let s = 0; for (let i = w + 1; i < a.length - w - 1; i++) s += Math.abs(4 * a[i] - a[i - 1] - a[i + 1] - a[i - w] - a[i + w]); return s / a.length; };
  // How much closer the second picture is than the first, if it is the same scene. The worst third of the pixels (hands, words) does not count.
  function closer(a, b, w, h) {
    let best = { err: 1e9, s: 1, x: 0, y: 0 }; const pts = []; for (let y = Math.round(h * 0.06); y < h * 0.94; y += 3) for (let x = Math.round(w * 0.06); x < w * 0.94; x += 3) pts.push([x, y]);
    const score = (s, dx, dy) => { const d = new Uint16Array(256); let c = 0; for (const [x, y] of pts) { const u = Math.round((x - w / 2) / s + w / 2 - dx), v = Math.round((y - h / 2) / s + h / 2 - dy); if (u < 0 || v < 0 || u >= w || v >= h) continue; d[Math.abs(b[y * w + x] - a[v * w + u])]++; c++; } if (c < pts.length * 0.45) return 1e9; let t = 0, left = Math.floor(c * 0.66); const n = left; for (let i = 0; left > 0; i++) { const k = Math.min(left, d[i]); t += k * i; left -= k; } return t / n / 255; };
    const seek = (ss, r, step) => { const c = Object.assign({}, best); for (const s of ss) for (let x = -r; x <= r; x += step) for (let y = -r; y <= r; y += step) { const e = score(c.s * s, c.x + x, c.y + y); if (e < best.err) best = { err: e, s: c.s * s, x: c.x + x, y: c.y + y }; } };
    seek([0.66, 0.72, 0.78, 0.84, 0.9, 0.95, 1, 1.05, 1.11, 1.19, 1.28, 1.39, 1.52], 12, 4); seek([0.96, 0.98, 1, 1.02, 1.04], 3, 1); return best;
  }
  function cuts(f, g, fps) {
    const n = f.n, d = [0], level = [], out = [], k = Math.round(fps * 0.2), far = new Float32Array(n); for (let i = 1; i < n; i++) d.push(apart(f.at(i - 1), f.at(i))); for (let i = 0; i < n; i++) level.push(mean(Array.from(g(i))) / 255);
    for (let i = k; i < n - k; i++) far[i] = apart(f.at(i - k), f.at(i + k)); const usual = mid(Array.from(far));
    const spike = i => { const near = []; for (let j = Math.max(1, i - 9); j <= Math.min(n - 1, i + 9); j++) if (Math.abs(j - i) > 1) near.push(d[j]); return d[i] > 0.035 && d[i] > 3 * mid(near) + 0.012; }, hard = d.map((_, i) => i > 0 && spike(i));
    for (let i = 1; i < n - 1; i++) {
      const near = Array.from(far.subarray(Math.max(0, i - k * 2), i + k * 2 + 1)), soft = !hard[i] && far[i] > 0.1 && far[i] > usual * 4 && far[i] === Math.max(...near) && !hard.slice(Math.max(0, i - k), i + k + 1).some(Boolean);
      if (!hard[i] && !soft) continue; const p = out[out.length - 1]; if (p && i - p.b <= Math.round(fps * 0.27)) { p.b = i; p.hard = p.hard && hard[i]; if (d[i] > d[p.at]) p.at = i; } else out.push(soft ? { a: i - 3, b: i + 3, at: i, hard: false } : { a: i, b: i, at: i, hard: true });
    }
    return out.map(c => { // what lies between the two shots
      const a = Math.max(0, c.a - 4), b = Math.min(n - 1, c.b + 4), pre = level[Math.max(0, a - 1)], post = level[Math.min(n - 1, b + 1)]; let hi = a, lo = a; for (let i = a; i <= b; i++) { if (level[i] > level[hi]) hi = i; if (level[i] < level[lo]) lo = i; }
      const crisp = [a, c.at, b].map(i => sharp(g(i), f.w)); let kind = '';
      if (level[hi] > Math.max(pre, post) + 0.16) { const p = f.at(hi), q = [0, 0, 0]; for (let i = 0; i < p.length; i++) q[i % 3] += p[i]; const [h, s] = hsv(...q); kind = s < 0.14 ? 'White flash' : h < 70 ? 'Warm light leak' : h > 280 ? 'Pink light leak' : h > 170 ? 'Blue light leak' : 'White flash'; }
      else if (level[lo] < 0.05 && level[lo] < Math.min(pre, post) - 0.08) kind = 'Dip to black';
      else if (c.b - c.a >= 3 && crisp[1] < 0.6 * Math.min(crisp[0], crisp[2])) kind = 'Blur through';
      return { at: kind && /leak|flash|black/i.test(kind) ? Math.round((c.a + c.b) / 2) : c.at, kind };
    }).filter((c, i, l) => c.at > 2 && c.at < n - 3 && (!i || c.at - l[i - 1].at > 3));
  }

  // ---------- words and graphics ----------
  // Letters are many strong edges close together that were not there a moment ago.
  function letters(f, rate, shotOf, seat) {
    const { w, h, n } = f, z = w * h, lum = []; const L = i => { if (lum[i]) return lum[i]; const p = f.at(i), o = new Uint8Array(z); for (let j = 0; j < z; j++) o[j] = luma(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]); lum[i] = o; delete lum[i - 14]; return o; };
    const rx = Math.round(w * 0.04), ry = Math.round(w * 0.018), out = [];
    for (let i = 0; i < n; i++) {
      const a = L(i), was = [6, 4, 3, 2, 1].map(k => i - k).find(j => j >= 0 && shotOf(j) === shotOf(i)), p = f.at(i), old = was === undefined ? null : f.at(was), box = new Int32Array((w + 1) * (h + 1)), s = seat && seat(i / rate);
      const face = (x, y) => s && y / h > s.top - 0.01 && y / h < s.chin - 0.01 && Math.abs(x / w - s.x) < (s.chin - s.top) * h / w * 0.42;
      const fresh = j => !old || Math.abs(p[j * 3] - old[j * 3]) + Math.abs(p[j * 3 + 1] - old[j * 3 + 1]) + Math.abs(p[j * 3 + 2] - old[j * 3 + 2]) > 90;
      for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { const j = y * w + x; if (x > 0 && x < w - 1 && Math.abs(a[j + 1] - a[j - 1]) > 55 && fresh(j) && !face(x, y)) row++; box[(y + 1) * (w + 1) + x + 1] = box[y * (w + 1) + x + 1] + row; } }
      const sum = (x0, y0, x1, y1) => { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1); return box[y1 * (w + 1) + x1] - box[y0 * (w + 1) + x1] - box[y1 * (w + 1) + x0] + box[y0 * (w + 1) + x0]; };
      const m = new Uint8Array(z); let count = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (sum(x - rx, y - ry, x + rx + 1, y + ry + 1) > (2 * rx + 1) * (2 * ry + 1) * 0.17) { m[y * w + x] = 1; count++; }
      const ink = []; for (let j = 0; j < z; j++) if (m[j] && old && fresh(j)) { const [H, S, V] = hsv(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]); if (S > 0.42 && V > 0.45 || V > 0.72 && S < 0.2) ink.push(j); }
      out.push({ mask: m, count, seat: s, ink });
    }
    return out;
  }
  function blobs(m, w, h, least) { // touching pixels, as boxes
    const seen = new Uint8Array(m.length), out = [], stack = []; for (let i = 0; i < m.length; i++) if (m[i] && !seen[i]) { let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0; stack.push(i); seen[i] = 1; while (stack.length) { const j = stack.pop(), x = j % w, y = (j - x) / w; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < m.length && m[k] && !seen[k]) { seen[k] = 1; stack.push(k); } } if (n >= least) out.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, n }); }
    return out;
  }

  // The strongest colours among the letters: white is kept apart from the others. list: [[r, g, b], ...]
  function inks(list) {
    const bins = Array.from({ length: 36 }, () => [0, 0, 0, 0, 0]); let white = 0; list.forEach(c => { const [h, s, v] = hsv(...c); if (s < 0.2) { white++; return; } const b = bins[Math.floor(h / 10) % 36], k = s * v ** 4; // the light part of a letter is its colour, the rest is shading or glow
      c.forEach((x, i) => { b[i] += x * k; }); b[4] += k; b[3] += s * v; });
    const near = bins.map((b, i) => b[3] + 0.6 * (bins[(i + 1) % 36][3] + bins[(i + 35) % 36][3])), tops = [], all = near.reduce((a, b) => a + b, 0) || 1; let left = near.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
    for (const [v, i] of left) { if (tops.length > 1 || v < all * 0.09) break; if (tops.some(t => Math.min(Math.abs(t.i - i), 36 - Math.abs(t.i - i)) < 4)) continue; const b = bins[i]; if (b[3]) tops.push({ i, c: b.slice(0, 3).map(x => x / b[4]), weight: b[3] / list.length }); }
    return { white: white / (list.length || 1), tops };
  }
  // The colour look, against a plainly graded picture: how dark, how strong, and the tint of the dark and the light parts
  function mood(f, frames) {
    const hist = new Float64Array(256); let n = 0, chroma = 0; const low = [0, 0, 0, 0], high = [0, 0, 0, 0];
    frames.forEach(i => { const p = f.at(i); for (let j = 0; j < p.length; j += 3) { const r = p[j], g = p[j + 1], b = p[j + 2], y = luma(r, g, b), t = y < 76 ? low : y > 120 && y < 235 ? high : null; hist[y]++; n++; chroma += Math.max(r, g, b) - Math.min(r, g, b); if (t) { t[0] += r - y; t[1] += g - y; t[2] += b - y; t[3]++; } } });
    const at = q => { let s = 0; for (let i = 0; i < 256; i++) { s += hist[i]; if (s >= q * n) return i / 255; } return 1; }, tone = (t, k) => t.slice(0, 3).map(v => clamp(v / (t[3] || 1) / 255 * k, -0.09, 0.09)); return { dark: at(0.04), middle: at(0.5), light: at(0.97), chroma: chroma / (n || 1) / 255, low: tone(low, 0.8), high: tone(high, 0.55) };
  }
  // That look as a colour function for the grade, on a picture that has been corrected first
  function gradeOf(m) {
    const middle = clamp(0.43 + (m.middle - 0.43) * 0.5, 0.26, 0.56), bend = Math.log(middle) / Math.log(0.43), top = clamp(m.light, 0.8, 1), base = clamp(m.dark * 0.7, 0, 0.09), sat = clamp(Math.sqrt(m.chroma / 0.2), 0.45, 1.4);
    return c => { let o = c.map(v => base + Math.pow(clamp(v), bend) * (top - base)); const y = o[0] * 0.2126 + o[1] * 0.7152 + o[2] * 0.0722, a = (1 - y) * (1 - y) * Math.min(1, y * 8), b = y * y * (1 - clamp((y - 0.9) * 6, 0, 0.6)); o = o.map((v, i) => clamp(y + (v - y) * sat + m.low[i] * a * 0.8 + m.high[i] * b)); return o; };
  }
  // ---------- letter shapes ----------
  // m: 1 where there is ink. Gives how tall, wide, thick and slanted the letters are, as parts of their height, so two pieces of text can be compared without reading them.
  function shapes(m, w, h) {
    const all = blobs(m, w, h, 8).filter(b => b.h > 7 && b.w > 1 && b.w < b.h * 9 && b.x > 0 && b.x + b.w < w && b.y > 0 && b.y + b.h < h), row = a => all.filter(b => b.h < a.h * 1.12 && b.h > a.h * 0.5 && b.y + b.h > a.y + a.h * 0.6 && b.y + b.h < a.y + a.h * 1.4); // letters stand in a row and are about as tall
    let l = [], most = 0; all.forEach(a => { const r = row(a), k = r.length > 2 ? Math.sqrt(r.length) * r.reduce((n, b) => n + b.w, 0) : 0; if (k > most) { most = k; l = r; } }); if (l.length < 3) return null;
    const H = part(l.map(b => b.h), 0.75), across = [], down = []; let ink = 0, room = 0;
    l.forEach(b => { ink += b.n; room += b.w * b.h; for (let y = b.y; y < b.y + b.h; y += 2) { let run = 0; for (let x = b.x; x <= b.x + b.w; x++) if (x < w && m[y * w + x]) run++; else if (run) { across.push(run); run = 0; } } for (let x = b.x; x < b.x + b.w; x += 2) { let run = 0; for (let y = b.y; y <= b.y + b.h; y++) if (y < h && m[y * w + x]) run++; else if (run) { down.push(run); run = 0; } } });
    let slant = 0, best = -1; for (let k = -0.06; k <= 0.36; k += 0.03) { let v = 0; l.forEach(b => { const c = new Float64Array(b.w + b.h); for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (m[y * w + x]) c[Math.max(0, Math.round(x - b.x + (y - b.y) * k))]++; for (const q of c) v += q * q; }); if (v > best * 1.01) { best = v; slant = k; } }
    return { H, wide: mid(l.map(b => b.w / b.h)), stroke: mid(across) / H, thin: part(down, 0.25) / H, fill: ink / room, slant, even: l.filter(b => Math.abs(b.h - H) < H * 0.1).length / l.length, n: l.length };
  }
  const unlike = (a, b) => Math.abs(Math.log(a.wide / b.wide)) * 1.2 + Math.abs(a.stroke - b.stroke) * 5 + Math.abs(a.thin - b.thin) * 5 + Math.abs(a.slant - b.slant) * 3 + Math.abs(a.fill - b.fill) * 1.5;
  // One close picture of a caption. colour: the ink to look for, or null for white. box: where the words are, as parts of the picture
  function closeUp(p, w, h, colour, box) {
    const x0 = Math.max(0, Math.floor((box.x0 - 0.05) * w)), x1 = Math.min(w, Math.ceil((box.x1 + 0.05) * w)), y0 = Math.max(0, Math.floor((box.y0 - 0.03) * h)), y1 = Math.min(h, Math.ceil((box.y1 + 0.03) * h)), W = x1 - x0, H = y1 - y0, m = new Uint8Array(W * H), px = (x, y) => { const j = ((y + y0) * w + x + x0) * 3; return [p[j], p[j + 1], p[j + 2]]; }, want = colour && hsv(...colour);
    let n = 0; let bar = 0; const sum = new Float64Array((W + 1) * (H + 1)), rad = Math.max(6, Math.round(w * 0.07)); if (!want) for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += Math.max(...px(x, y)); sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + row; } }
    const round = (x, y) => { const a = Math.max(0, x - rad), b = Math.min(W, x + rad), c = Math.max(0, y - rad), d = Math.min(H, y + rad); return (sum[d * (W + 1) + b] - sum[c * (W + 1) + b] - sum[d * (W + 1) + a] + sum[c * (W + 1) + a]) / (b - a) / (d - c) / 255; }; // white letters are lighter than what is round them; a white shirt is not
    const is = (c, x, y) => { const [a, s, v] = hsv(...c); if (!want) return s < 0.2 && v > 0.45 && v > round(x, y) + 0.16; const d = Math.abs(a - want[0]); return Math.min(d, 360 - d) < 22 && s > Math.max(0.22, want[1] * 0.45) && v > Math.max(bar, want[2] * 0.62); };
    if (want) { const all = []; for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const c = px(x, y); if (is(c)) all.push(Math.max(...c) / 255); } bar = part(all, 0.92) * 0.62; } // a glow has the same colour but is darker than its letters
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (is(px(x, y), x, y)) { m[y * W + x] = 1; n++; }
    if (n < W * H * 0.012) return null; const strips = want ? blobs(m, W, H, w * w * 0.0012).filter(q => q.w > q.h * 1.25 && q.n > q.w * q.h * 0.55 && q.h > w * 0.03 && q.y > 0 && q.y + q.h < H) : [], solid = strips.some(q => { let full = 0; for (const y of [q.y + 2, q.y + q.h - 3]) { let k = 0; for (let x = q.x + (q.w >> 3); x < q.x + q.w - (q.w >> 3); x++) k += m[y * W + x]; if (k > q.w * 0.66) full++; } return full > 1; }), f = shapes(m, W, H); if (solid) return { label: true, tall: strips[0].h * 0.5 / w, n: 0, even: 0, mask: { m, W, H }, wide: 0, stroke: 0, thin: 0, slant: 0, fill: 0, box: 0, glow: 0, white: 0 }; if (!f) return null; // a coloured strip is full along its top and its bottom
    // what lies round the letters: an edge, a glow or nothing; and is it a label with letters cut out of it?
    let white = 0, same = 0, ring = 0; const far = Math.max(2, Math.round(f.H * 0.07)); for (let y = far; y < H - far; y += 2) for (let x = far; x < W - far; x += 2) { const j = y * W + x; if (m[j] || !(m[j - far] || m[j + far] || m[j - far * W] || m[j + far * W])) continue; ring++; const [a, s, v] = hsv(...px(x, y)); if (s < 0.22 && v > 0.78) white++; else if (want && Math.min(Math.abs(a - want[0]), 360 - Math.abs(a - want[0])) < 28 && s > 0.3 && v > 0.22) same++; }
    const b = blobs(m, W, H, f.H * f.H * 0.4);
    // a straight edge above and below the words is a box behind them
    const g = (x, y) => luma(...px(x, y)), l = b.length ? [Math.min(...b.map(q => q.x)), Math.max(...b.map(q => q.x + q.w)), Math.min(...b.map(q => q.y)), Math.max(...b.map(q => q.y + q.h))] : [0, W, 0, H], edge = (from, to) => { let most = 0; for (let y = Math.max(2, Math.round(from)); y < Math.min(H - 2, to); y++) { let k = 0, all = 0; for (let x = l[0]; x < l[1]; x += 2) { all++; if (Math.abs(g(x, y - 1) - g(x, y + 1)) > 16) k++; } most = Math.max(most, k / (all || 1)); } return most; };
    return Object.assign(f, { tall: f.H / w, white: white / (ring || 1), glow: same / (ring || 1), label: false, box: Math.min(edge(l[2] - f.H * 1.1, l[2] - 2), edge(l[3] + 3, l[3] + f.H * 1.1)), mask: { m, W, H } });
  }

  // ---------- all of it ----------
  // seat(t) -> { top, chin, x } or null when nobody is seen; share(t) -> how much of the picture the person fills
  function study({ small, fine, fps, rate, seat }) {
    const g = grey(small), found = cuts(small, g, fps), edges = [0, ...found.map(c => c.at), small.n], sec = small.n / fps, someone = t => seat ? seat(t) : { x: 0.5, top: 0.18, chin: 0.42 };
    let shots = found.concat([null]).map((c, i) => ({ from: edges[i], to: edges[i + 1], join: i ? found[i - 1].kind : '' }));
    shots.forEach(s => { const at = [0.2, 0.5, 0.8].map(k => (s.from + (s.to - s.from) * k) / fps), k = at.filter(t => someone(t)).length; s.talk = seat ? k > 1 : true; });
    // the same scene before and after: a zoom, or no cut at all but something that popped up
    shots.forEach((s, i) => { const p = shots[i - 1]; if (!p || p.gone) return; const a = Math.max(p.from, s.from - 4), b = Math.min(s.to - 1, s.from + 4), m = closer(g(a), g(b), small.w, small.h); s.same = m.err < 0.045; s.ratio = m.s; });
    const kept = []; shots.forEach(s => { const p = kept[kept.length - 1]; if (p && s.same && !s.join && Math.abs(s.ratio - 1) < 0.035) p.to = s.to; else kept.push(s); }); shots = kept;
    const talk = shots.filter(s => s.talk), most = talk.length ? talk : shots; let prev = null, z = 1, chain = 0;
    most.forEach(s => { const f1 = Math.min(s.to - 1, s.from + 4), f2 = Math.max(f1, s.to - 5); if (prev) { const m = closer(g(prev), g(f1), small.w, small.h); s.fresh = m.err >= 0.05 || m.s > 1.5 || m.s < 0.67; z = s.fresh ? 1 : z * m.s; if (s.fresh) chain++; } s.chain = chain; s.zoom = z; const l = f2 - f1 > fps * 0.7 ? closer(g(f1), g(f2), small.w, small.h) : null; s.grow = l && l.err < 0.05 && l.s < 1.45 && l.s > 0.7 ? l.s : 1; z *= s.grow; prev = f2; });
    const least = c => Math.min(...most.filter(s => s.chain === c).map(s => s.zoom)), zooms = most.map(s => clamp(s.zoom / least(s.chain), 1, 1.45)), push = clamp(mid(most.filter(s => s.to - s.from > fps * 0.7).map(s => Math.max(0, s.grow - 1))) / 0.3, 0, 0.7);
    // words
    const shotAt = i => shots.findIndex(s => i / rate * fps < s.to), l = letters(fine, rate, shotAt, seat), { w, h } = fine, talks = l.map((o, i) => { const s = shots[shotAt(i)]; return s && s.talk; });
    const rows = new Float64Array(h), chinOf = o => o.seat ? o.seat.chin : 0.42; l.forEach((o, i) => { if (!talks[i]) return; for (let y = Math.round(chinOf(o) * h); y < h * 0.93; y++) { let n = 0; for (let x = Math.round(w * 0.06); x < w * 0.94; x++) n += o.mask[y * w + x]; if (n > w * 0.07) rows[y] += Math.min(n, w * 0.5); } });
    const band = Math.round(h * 0.13); let sum = 0, best = 0, place = 0; for (let y = 0; y < h; y++) { sum += rows[y] - (y >= band ? rows[y - band] : 0); if (sum > best) { best = sum; place = y - band / 2; } }
    const lo = Math.max(0, place - band * 0.75), hi = Math.min(h, place + band * 0.75), hue = [], shown = [], tall = [], wide = [], heads = [], other = [];
    l.forEach((o, i) => {
      const list = blobs(o.mask, w, h, w * 0.12), low = list.filter(b => b.y + b.h / 2 > lo && b.y + b.h / 2 < hi && b.x > w * 0.02), p = fine.at(i);
      if (talks[i]) {
        const n = low.reduce((a, b) => a + b.n, 0); shown.push(n > w * 0.6 ? 1 : 0); if (n > w * 0.6) { const big = low.reduce((a, b) => b.n > a.n ? b : a); tall.push(big.h / w); const x0 = Math.min(...low.map(b => b.x)), x1 = Math.max(...low.map(b => b.x + b.w)); wide.push((x1 - x0) / w); heads.push({ i, n, x0: x0 / w, x1: x1 / w, y0: Math.min(...low.map(b => b.y)) / h, y1: Math.max(...low.map(b => b.y + b.h)) / h }); }
        const up = list.filter(b => o.seat && b.y + b.h / 2 < h * o.seat.top + h * 0.08 && b.y > h * 0.03 && b.n > w * 0.7); other.push(up.length ? Math.max(...up.map(b => b.h)) / w : 0);
      }
      o.ink.forEach(j => { const y = Math.floor(j / w); if (!talks[i] || y > lo && y < hi) hue.push([p[j * 3], p[j * 3 + 1], p[j * 3 + 2]]); });
    });
    const ink = inks(hue), changes = l.reduce((n, o, i) => { const a = l[i - 1]; if (!a || !talks[i]) return n; let one = 0, two = 0; for (let y = Math.round(lo); y < hi; y++) for (let x = 0; x < w; x += 2) { const j = y * w + x; if (o.mask[j] && !a.mask[j]) one++; if (o.mask[j]) two++; } return n + (two > w * 0.3 && one > two * 0.55 ? 1 : 0); }, 0);
    // things that come up away from the captions
    const runs = v => { let n = 0; v.forEach((x, i) => { if (x && !v[i - 1]) n++; }); return n; }, above = other.map(x => x > 0), big = other.map(x => x > 0.13), talkTime = most.reduce((a, s) => a + s.to - s.from, 0) / fps, away = shots.filter(s => !s.talk);
    away.forEach(s => { const i = Math.round((s.from + s.to) / 2), p = small.at(i), v = []; for (let j = 0; j < p.length; j += 3) v.push(luma(p[j], p[j + 1], p[j + 2])); const spread = v.reduce((a, y) => a + (Math.abs(y - mid(v)) < 14 ? 1 : 0), 0) / v.length; s.card = spread > 0.55; });
    const grades = []; most.forEach(s => { for (let i = s.from + 6; i < s.to - 3; i += Math.round(fps / 2)) grades.push(i); });
    return { seconds: sec, shots: shots.map(s => ({ from: s.from / fps, to: s.to / fps, talk: s.talk, card: !!s.card, join: s.join, zoom: s.zoom })), angles: chain + 1, pace: mid(most.map(s => (s.to - s.from) / fps)), joins: shots.slice(1).map(s => s.join), zooms, push,
      words: { share: mean(shown), place: place / h, gap: mean(l.filter((o, i) => talks[i] && o.seat).map(o => place / h - o.seat.chin)) || 0, tall: mid(tall), wide: part(wide, 0.8), rate: changes / Math.max(1, talkTime), white: ink.white, looks: heads.sort((a, b) => b.n - a.n) },
      colours: ink.tops.map(t => hex(t.c)), above: { behind: runs(big), other: runs(above), share: mean(above.map(Number)) }, away: { cards: away.filter(s => s.card).length, clips: away.filter(s => !s.card).length, share: 1 - talkTime / sec }, mood: mood(small, grades.length ? grades : [small.n >> 1])  };
  }

  // ---------- sounds ----------
  // Below a voice (thumps) and above it (whooshes) there is little but music and effects. low, high: loudness 50 times a second. Is it louder at the cuts than at other times?
  function heard(low, high, times) {
    const top = (e, t) => { const c = Math.round(t * 50); return Math.max(...e.slice(Math.max(0, c - 10), c + 13)); }, list = times.filter(t => t > 0.5 && t < low.length / 50 - 0.3); if (list.length < 3 || part(low, 0.95) < -75) return null;
    const share = e => { const other = []; for (let t = 0.6; t < e.length / 50 - 0.6; t += 0.2) if (!list.some(c => Math.abs(c - t) < 0.45)) other.push(top(e, t)); return list.filter(t => other.filter(x => x < top(e, t)).length > other.length * 0.85).length / list.length; };
    return { thump: share(low), hiss: share(high), of: list.length }; // by chance both are about 0.15
  }

  // ---------- from findings to a style ----------
  // The settings the user sees and can correct. fonts: { main, side, caps, tall } measured from the letters, or null
  function settings(s, name, fonts) {
    const w = s.words, k = s.colours, looks = fonts || {}, few = s.shots.length < 3, every = n => n ? clamp(Math.round(s.seconds / n), 4, 30) : 0, zoomed = Math.max(...s.zooms) - 1, h = s.heard, soft = s.joins.filter(Boolean), white = w.white > 0.25 || !k.length, box = looks.lit ? 'pill' : looks.label ? 'label' : 'none';
    const thump = h && h.thump >= 0.4, hiss = h && h.hiss >= 0.4;
    return { name, base: '', hold: +clamp(s.pace || 3, 0.8, 8).toFixed(1), zoom: few && zoomed < 0.03 ? 6 : Math.round(clamp(zoomed, 0, 0.45) * 100), push: Math.round(s.push * 100), join: soft.length ? soft.sort((a, b) => soft.filter(x => x === b).length - soft.filter(x => x === a).length)[0] : '', often: Math.round(100 * soft.length / Math.max(1, s.joins.length)),
      main: k[0] || '#ffffff', second: k[1] || k[0] || '#ffffff', ink: white ? '#ffffff' : k[1] || k[0], font: looks.main || 'poppins', side: looks.side || looks.main || 'semibold', caps: !!looks.caps, size: Math.round(clamp(looks.tall ? looks.tall / (looks.caps ? 0.7 : 0.62) : w.tall * 0.8, 0.035, 0.2) * 100), small: Math.round(clamp(looks.small ? looks.small / (looks.caps ? 0.7 : 0.62) : w.tall * 0.55, 0.03, 0.2) * 100),
      place: Math.round(clamp(w.place, 0.12, 0.9) * 100), words: clamp(Math.round((looks.letters || 14) / 4.6) + (box === 'none' ? 0 : 1), 2, 6), box, light: looks.glow ? 'glow' : looks.edge ? 'outline' : 'shadow', key: box === 'pill' ? 'follow' : !k.length || looks.even ? 'same' : 'big',
      cards: every(s.away.cards), behind: every(s.above.behind), top: every(s.above.other - s.above.behind), grade: 80, cut: thump ? 'boom' : hiss ? 'whoosh' : soft.length ? 'whoosh' : '', loud: 0 };
  }
  // What was found, in words
  function told(s) {
    const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`, name = c => { const [h, q, v] = hsv(...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))); return q < 0.15 ? v > 0.7 ? 'white' : v > 0.25 ? 'grey' : 'black' : ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'red'][[14, 40, 68, 160, 200, 250, 290, 344, 361].findIndex(x => h < x)]; }, n = s.shots.length - 1, pct = v => Math.round(v * 100) + '%', o = [], soft = s.joins.filter(Boolean), z = Math.max(...s.zooms) - 1;
    o.push(n ? `${many(n, 'cut')} in ${s.seconds.toFixed(0)} seconds. The person stays on screen about ${s.pace.toFixed(1)} seconds between them.` : `No cuts in ${s.seconds.toFixed(0)} seconds.`);
    if (soft.length) o.push(`${soft.length} of the cuts ${soft.length > 1 ? 'have' : 'has'} an effect: ${[...new Set(soft)].join(', ').toLowerCase()}.`);
    o.push(z > 0.03 ? `The picture is up to ${pct(z)} closer in some shots${s.push > 0.05 ? ', and moves in slowly while they talk' : ''}.` : s.push > 0.05 ? 'The picture moves in slowly while they talk.' : 'No zooms between shots.');
    o.push(s.words.share > 0.12 ? `Words are on screen ${pct(s.words.share)} of the time, ${pct(s.words.place)} of the way down, about ${s.words.rate.toFixed(1)} changes a second.` : 'Few or no words were found, so the word settings below are a guess.');
    if (s.colours.length) o.push(`Word colours: ${s.words.white > 0.25 ? 'white with ' : ''}${s.colours.map(name).join(' and ')}.`); else if (s.words.share > 0.12) o.push('The words are white.');
    if (s.away.cards + s.away.clips) o.push(`Without the person: ${[s.away.cards && many(s.away.cards, 'full-screen card'), s.away.clips && many(s.away.clips, 'other clip')].filter(Boolean).join(' and ')}.`);
    if (s.above.other) o.push(`Something comes up above the person ${many(s.above.other, 'time')}${s.above.behind ? ', often big' : ''}.`);
    const h = s.heard, t = h && (h.thump >= 0.4 || h.hiss >= 0.4); o.push(t ? `A ${h.thump >= 0.4 ? 'low hit' : 'whoosh'} is heard on ${Math.round((h.thump >= 0.4 ? h.thump : h.hiss) * h.of)} of ${h.of} cuts.` : 'The sound effects could not be told apart from the voice and music, so the usual sounds for this kind of edit are used.');
    return o;
  }
  // The style itself. base: the panel style whose cards, icons and charts are used, already in the right colours
  function look(r, base, grade) {
    const up = r.caps, k = v => [v * 0.0088, v * 0.0118], big = k(r.size), small = k(Math.min(r.small, r.size)), S = (of, font, size, fill, more) => Object.assign({ of, font, size, fill: [fill, fill], up, light: r.light }, r.light === 'outline' ? { glow: '#ffffff' } : {}, more), plain = r.key === 'same';
    const label = r.box === 'label' ? { box: 'a', pad: 0.4, padY: 0.24, round: 0.1, light: undefined } : {}, on = luma(...[1, 3, 5].map(i => parseInt(r.main.slice(i, i + 2), 16))) > 150 ? '#14100c' : '#ffffff';
    const one = c => [S('lead', r.side, small, 'ink', { align: 'center' }), S('key', r.font, big, r.box === 'label' ? on : c, Object.assign({ gap: r.box === 'label' ? 0.03 : 0.012 }, label)), S('tail', r.side, small, 'ink', { gap: r.box === 'label' ? 0.03 : 0.014, align: 'center' })];
    const chest = r.key === 'follow' ? [[S('all', r.font, big, 'ink', { whole: true, box: 'card', dim: 0.94, pad: 0.6, padY: 0.42, round: 0.42, follow: 'a', hot: on, space: 0.42, light: undefined, lift: true })]] : plain ? [[S('all', r.font, big, r.box === 'label' ? on : 'ink', label)]] : r.second !== r.main && r.box !== 'label' ? [one('a'), one('b')] : [one('a')];
    const cuts = r.join && r.often ? Array.from({ length: clamp(Math.round(100 / r.often), 1, 5) }, (_, i) => i ? '' : r.join) : [''], z = 1 + r.zoom / 100, menu = n => n || false;
    return Object.assign({}, base, { name: r.name, about: `Made from your reference. The cards and icons are those of ${base.name}.`, a: r.main, b: r.second, ink: r.ink, zoom: r.zoom ? [1, z, 1 + r.zoom / 220, 1 + r.zoom / 125] : [1], push: r.push / 100, cuts, hold: r.hold, max: r.words, wide: Math.round(clamp(84 / (r.key === 'big' ? r.small * 1.15 : r.size), 8, 34)), place: r.place / 100, chest, small: [S('all', r.side, small, 'ink', {})], cutHit: r.cut, busy: r.loud,
      menu: Object.assign({}, base.menu, { card: menu(r.cards), stage: r.cards && r.behind ? r.cards * 1.5 : false, behind: menu(r.behind), top: menu(r.top) }) }, r.key === 'follow' ? { always: true, word: 'tick' } : { always: false }, grade ? { grade, strength: r.grade / 100 } : {});
  }

  root.Reference = { heard, settings, told, look, study, cuts, grey, closer, apart, letters, blobs, inks, mood, gradeOf, shapes, unlike, closeUp, hsv, hex, luma, mean, mid, part, clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Reference;
})(typeof window === 'undefined' ? globalThis : window);
