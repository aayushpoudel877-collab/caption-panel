// The drawing tools of the Reel Editor: words, icons, cards, backgrounds and charts. Sizes are parts of the picture's width, so any shape works.
(function (root) {
  const { measure, sprite, move, mix } = root.Render, Icons = root.Icons, clean = root.Captions.clean, TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, p) => a + (b - a) * p, rand = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const out = p => 1 - (1 - clamp(p)) ** 3, both = p => { p = clamp(p); return p * p * (3 - 2 * p); }, back = p => { p = clamp(p) - 1; return 1 + 2.4 * p * p * p + 1.4 * p * p; };
  const see = (c, a) => c + Math.round(clamp(a) * 255).toString(16).padStart(2, '0'); // a colour with an opacity
  const bright = c => { const n = parseInt(c.slice(1), 16); return (n >> 16) * 0.299 + (n >> 8 & 255) * 0.587 + (n & 255) * 0.114; };
  // 'a' is the look's main colour, 'b' the second, 'c' the third, 'ink' the words, 'card' the surfaces; 'a+40' is 40% lighter, 'a-30' 30% darker
  const tint = (L, c) => { const m = /^(a|b|c|ink|card)([+-]\d+)?$/.exec(c); if (!m) return c; const k = +(m[2] || 0); return k ? mix(L[m[1]], k > 0 ? '#ffffff' : '#000000', Math.abs(k) / 100) : L[m[1]]; };
  const rr = (g, x, y, w, h, r) => { r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const wash = (g, x0, y0, x1, y1, ...stops) => { const f = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => f.addColorStop(i / (stops.length - 1), c)); return f; };
  const glow = (g, x, y, r, ...stops) => { const f = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach((c, i) => f.addColorStop(i / (stops.length - 1), c)); return f; };
  const drop = (g, blur, dy, c = 'rgba(0,0,0,.45)') => { g.shadowColor = c; g.shadowBlur = blur; g.shadowOffsetY = dy; };

  // ---------- words ----------
  const half = words => { const len = words.map(w => w.t.length + 1), all = len.reduce((a, b) => a + b, 0); let at = 1, best = 1e9, n = 0; len.slice(0, -1).forEach((l, i) => { n += l; if (Math.abs(all - 2 * n) < best) { best = Math.abs(all - 2 * n); at = i + 1; } }); return at; }; // the most even split
  function paint(L, s, fill = s.fill, light = s.light || 'flat') { const p = { fill: fill.map(c => tint(L, c)), light, glow: s.glow && tint(L, s.glow), depth: s.depth && tint(L, s.depth), across: s.across, wide: s.wide }; p.id = p.fill.join() + light + (p.glow || '') + (p.depth || '') + (s.across ? 'x' : '') + (s.wide || ''); return p; }
  // Finds a place for every word. spec: the lines of the look; "of" says which words a line takes, "size" is the smallest and largest letter size.
  function set(L, W, words, key, spec, { x = 0.5, max = 0.84, align = 'stagger' } = {}) {
    const h = words.length > 1 ? half(words) : 1, pool = { lead: words.slice(0, key), key: [words[key]], tail: words.slice(key + 1), all: words, first: words.slice(0, h), second: words.slice(h) }, lines = [];
    const line = (list, s) => {
      const [lo, hi] = [].concat(s.size, s.size), z = hi * W, tall = s.tall || 1, gap = z * (s.space || 0.25), pad = s.box ? z * (s.pad || 0.5) : 0;
      const u = list.map(w => { let t = clean(w.t) || w.t; t = s.up ? t.toUpperCase() : s.low ? t.toLowerCase() : t; if (s.thin) t = [...t].join('\u200a'); const m = measure(t, s.font, z * tall); return { text: t, start: w.on === undefined ? w.s : w.on, w: m.w / tall, asc: m.asc, desc: m.desc }; });
      const k = Math.min(1, (s.max || max) * W / (u.reduce((a, n) => a + n.w + gap, -gap) + pad * 2));
      if (k < lo / hi * 0.98 && list.length > 1) { const at = half(list); line(list.slice(0, at), s); line(list.slice(at), Object.assign({}, s, { gap: s.wrap === undefined ? 0.012 : s.wrap })); return; }
      let at = pad * k; u.forEach(n => { n.w *= k; n.asc *= k; n.desc *= k; n.x = at + n.w / 2; at += n.w + gap * k; });
      const py = s.box ? z * k * (s.padY || 0.3) : 0, asc = Math.max(...u.map(n => n.asc)), desc = Math.max(...u.map(n => n.desc));
      lines.push({ s, u, w: at + (pad - gap) * k, size: z * k, tall, asc, desc, py, pad: pad * k, paint: paint(L, s), hot: s.follow && paint(L, s, [s.hot || 'ink', s.hot || 'ink']) });
    };
    spec.forEach(s => { const list = pool[s.of]; if (list && list.length) line(list, s); });
    const dev = l => l.u.some(n => /[\u0900-\u097f]/.test(n.text)); // Nepali letters hang from a line and have signs below: lines never touch
    let y = 0; lines.forEach((l, i) => { const gap = l.s.gap === undefined ? 0.016 : l.s.gap; if (i) y += (dev(l) || dev(lines[i - 1]) ? Math.max(0.018, gap) : gap) * W; y += l.py + l.asc; l.y = y; y += l.desc + l.py; });
    const main = lines.find(l => l.s.of === 'key') || lines.reduce((a, l) => l.w > a.w ? l : a, lines[0]), at = lines.indexOf(main), X = x * W, left = X - main.w / 2, wide = Math.max(...lines.map(l => l.w));
    lines.forEach((l, i) => { const a = l.s.align || align; let q = l === main || a === 'center' || l.w >= main.w * 0.98 ? X - l.w / 2 : a === 'left' || i < at ? left : left + main.w - l.w; if (a === 'left' && wide > main.w) q = X - wide / 2; l.x = clamp(q + (l.s.dx || 0) * W, 0.05 * W, Math.max(0.05 * W, 0.95 * W - l.w)); });
    const x0 = Math.min(...lines.map(l => l.x)); return { lines, h: y, x: x0, w: Math.max(...lines.map(l => l.x + l.w)) - x0, from: Math.min(...words.map(w => w.on === undefined ? w.s : w.on)) };
  }
  function say(g, W, L, b, y, t, end, motion) { // y: top of the block
    const gone = clamp((end - t) / 0.1); if (gone <= 0) return;
    b.lines.slice().sort((p, q) => q.size - p.size).forEach(l => { // small words lie on top of big ones
      const s = l.s, first = s.whole ? b.from : l.u[0].start, by = y + l.y; if (t < first) return; g.save(); if (s.tilt) { g.translate(l.x + l.w / 2, by); g.rotate(s.tilt * Math.PI / 180); g.translate(-l.x - l.w / 2, -by); }
      if (s.box) { const p = back((t - first) / 0.24), w = l.w * p, h = l.asc + l.desc + l.py * 2; g.save(); g.globalAlpha = gone * (s.dim || 1); if (s.lift) drop(g, l.size * 0.35, l.size * 0.08, 'rgba(0,0,0,.35)'); if (s.shine) drop(g, l.size * 0.5, 0, tint(L, s.shine)); rr(g, l.x + (s.open === 'left' ? 0 : (l.w - w) / 2), by - l.asc - l.py, w, h, (s.round === undefined ? 0.16 : s.round) * l.size); g.fillStyle = Array.isArray(s.box) ? wash(g, l.x, 0, l.x + l.w, 0, ...s.box.map(c => tint(L, c))) : tint(L, s.box); g.fill(); if (s.edge) { g.shadowColor = 'transparent'; g.lineWidth = Math.max(1, l.size * 0.05); g.strokeStyle = tint(L, s.edge); g.stroke(); } g.restore(); }
      if (s.rule) { const p = out((t - first) / 0.35), a = l.x - W * 0.03, c = l.x + l.w + W * 0.03, q = by - l.asc * 0.4; g.save(); g.globalAlpha = gone * 0.8; g.strokeStyle = tint(L, s.fill[0]); g.lineWidth = Math.max(1, W * 0.002); g.beginPath(); g.moveTo(a, q); g.lineTo(a - W * 0.14 * p, q); g.moveTo(c, q); g.lineTo(c + W * 0.14 * p, q); g.stroke(); g.restore(); }
      let now = 0; l.u.forEach((n, i) => { if (t >= n.start) now = i; });
      l.u.forEach((n, i) => {
        const start = (s.whole ? first : Math.max(n.start, first)) + (s.box ? 0.06 : 0), hot = s.follow && i === now; if (t < start) return;
        if (hot) { const o = l.u[i - 1], p = o ? out((t - n.start) / 0.12) : 1, x = lerp(o ? o.x : n.x, n.x, p), w = lerp(o ? o.w : n.w, n.w, p) + l.size * 0.36; g.save(); g.globalAlpha = gone; g.fillStyle = tint(L, s.follow); rr(g, l.x + x - w / 2, by - l.asc - l.py * 0.55, w, l.asc + l.desc + l.py * 1.1, l.size * 0.14); g.fill(); g.restore(); }
        const kind = s.motion || motion || L.motion, cut = kind === 'wipe' || kind === 'grow', z = l.size, p = out((t - start) / 0.26), m = move(cut ? 'cut' : kind, t, start, end, z), mid = (n.asc - n.desc) / 2, pic = sprite(l.count ? counted(n.text, (t - start) / 0.8) : n.text, s.font, z * l.tall, hot ? l.hot : l.paint, n.asc, n.desc);
        g.save(); g.globalAlpha = m.a * gone * (cut ? clamp(p * 3) : 1); if (m.b > 0.4) g.filter = `blur(${m.b.toFixed(1)}px)`;
        g.translate(l.x + n.x + m.dx, by - mid + m.dy + (kind === 'grow' ? (1 - p) * n.asc * 0.3 : 0)); g.rotate(m.r); g.scale(m.sx / l.tall, m.sy);
        if (cut && p < 0.999) { const w = pic.c.width, hh = pic.c.height; g.beginPath(); if (kind === 'wipe') g.rect(-w / 2, -hh, w * p, hh * 2); else g.rect(-w, mid - n.asc - z * 0.3, w * 2, (n.asc + n.desc + z * 0.6) * p); g.clip(); }
        g.drawImage(pic.c, -pic.ox, mid - pic.oy); g.restore();
      });
      g.restore();
    });
  }

  // The same words as say() draws, as a list for real text layers in After Effects: boxes first, then words, each with its keyframes
  const solid = c => c.length > 7 ? c.slice(0, 7) : c;
  function texts(L, b, y, end, motion, fps = 30) {
    const out = []; b.lines.slice().sort((p, q) => q.size - p.size).forEach(l => {
      const s = l.s, z = l.size, first = s.whole ? b.from : l.u[0].start, by = y + l.y, a0 = (s.tilt || 0) * Math.PI / 180, turn = (x, q) => { const cx = l.x + l.w / 2, dx = x - cx, dy = q - by; return [cx + dx * Math.cos(a0) - dy * Math.sin(a0), by + dx * Math.sin(a0) + dy * Math.cos(a0)]; }; if (first >= end - 0.05) return;
      const box = (color, to, x, q, w, h, start, stop) => { const [X, Y] = turn(x, q); out.push({ box: 'solid', color: solid(color), to: to ? solid(to) : '', x: X, y: Y, w: w - z * 0.4, h: h - z * 0.3, size: z, tilt: s.tilt || 0, start, end: stop }); }; // cpBox makes its box this much larger
      if (s.box) { const c = [].concat(s.box).map(k => tint(L, k)); box(c[0], c[1], l.x + l.w / 2, by + (l.desc - l.asc) / 2, l.w, l.asc + l.desc + l.py * 2, first, end); }
      if (s.follow) l.u.forEach((n, i) => { const start = Math.max(first, n.start), stop = l.u[i + 1] ? Math.max(start + 0.04, l.u[i + 1].start) : end; if (stop <= end) box(tint(L, s.follow), '', l.x + n.x, by + (l.desc - l.asc) / 2, n.w + z * 0.36, l.asc + l.desc + l.py * 1.1, start, stop); });
      l.u.forEach(n => {
        const start = (s.whole ? first : Math.max(n.start, first)) + (s.box ? 0.06 : 0), kind = s.motion || motion || L.motion, cut = kind === 'wipe' || kind === 'grow', mid = (n.asc - n.desc) / 2, keys = [], times = [start]; if (start >= end - 0.03) return;
        for (let t = start + 1 / fps; t < Math.min(start + 0.4, end - 0.1); t += 1 / fps) times.push(t); if (end - 0.1 > times[times.length - 1] + 0.005) times.push(end - 0.1); times.push(end - 0.001);
        times.forEach(t => { const m = move(cut ? 'cut' : kind, t, start, end, z), [x, q] = turn(l.x + n.x + m.dx, by - mid + m.dy); keys.push([t, x, q, m.sx * 100 / l.tall, m.sy * 100, m.r * 180 / Math.PI + (s.tilt || 0), 100 * m.a * clamp((end - t) / 0.1) * (cut ? clamp(out3(t, start) * 3) : 1), m.b].map(v => +v.toFixed(3))); });
        const F = root.Styles.FONTS, dev = root.Render.isDev(n.text), f = dev ? F[s.font].dev : s.font, p = l.paint; out.push({ text: n.text, font: F[f].file, size: +(z * l.tall).toFixed(1), track: !dev && root.Render.tight.has(f) ? -35 : 0, mid: +mid.toFixed(1), asc: +n.asc.toFixed(1), desc: +n.desc.toFixed(1), w: n.w * l.tall, fill: [solid(p.fill[0]), solid(p.fill[p.fill.length - 1])], across: !!p.across, light: p.light, glow: p.glow ? solid(p.glow) : '', depth: p.depth ? solid(p.depth) : '#000000', edge: '', keys, start, end });
      });
    });
    return out;
  }
  const out3 = (t, start) => out((t - start) / 0.26);

  // ---------- icons ----------
  const OWN = { instagram: ['#6a3df5', '#e1306c', '#fcaf45'], youtube: ['#ff2a2a', '#d80000'], tiktok: ['#1c1c1e', '#000000'], facebook: ['#2f8dff', '#0a5fe0'], whatsapp: ['#4be073', '#12a83f'], messenger: ['#2aa3ff', '#a03bff'], telegram: ['#46bcf0', '#1c8fd0'], viber: ['#8f6bf5', '#6b46d9'], spotify: ['#2bdc6b', '#159f45'], netflix: ['#e50914', '#8f050c'], snapchat: ['#ffe92e', '#f5d400'], pinterest: ['#f0384b', '#b30b1c'], shopify: ['#a7d04c', '#6f9a22'], paypal: ['#1f6fd6', '#0a3b8f'], zoom: ['#4b9bff', '#1a62e0'], discord: ['#7785ff', '#4954d9'], duolingo: ['#79e02a', '#4fb000'], claude: ['#e08a66', '#c55f3a'], figma: ['#ff7a5c', '#a259ff'], google: ['#ffffff', '#e9edf5'], gmail: ['#ffffff', '#e9edf5'] };
  function glyph(g, name, x, y, z, color, { width = 2, fill } = {}) {
    const b = name.startsWith('brand:') && Icons.mark(name.slice(6)), p = b ? b.path : Icons.shape(name) || Icons.shape('star'); g.save(); g.translate(x - z / 2, y - z / 2); g.scale(z / 24, z / 24);
    if (b) { g.fillStyle = color; g.fill(p); } else { if (fill) { g.fillStyle = fill; g.fill(p); } g.strokeStyle = color; g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; g.stroke(p); } g.restore();
  }
  // One icon on the kind of tile the look uses. p: how far it has popped in
  function tile(g, L, kind, name, x, y, z, p, t, n = 0) {
    if (p <= 0) return; const own = name.startsWith('brand:') && (OWN[name.slice(6)] || ['#ffffff', '#e9edf5']), white = own && own[0] === '#ffffff'; g.save(); g.translate(x, y); g.scale(Math.max(0.01, p), Math.max(0.01, p)); g.globalAlpha *= clamp(p * 3);
    const base = (r, f, s) => { rr(g, -z / 2, -z / 2, z, z, z * r); g.fillStyle = f; g.fill(); if (s) { g.shadowColor = 'transparent'; g.strokeStyle = s; g.lineWidth = z * 0.03; g.stroke(); } }, own2 = () => wash(g, -z / 2, z / 2, z / 2, -z / 2, ...own.slice().reverse());
    if (own && kind !== 'ring' && kind !== 'glow' && kind !== 'gold') { drop(g, z * 0.25, z * 0.08); base(0.24, own2()); g.shadowColor = 'transparent'; glyph(g, name, 0, 0, z * 0.6, white ? Icons.mark(name.slice(6)).color : '#ffffff'); }
    else if (kind === 'ring') { const c = [L.a, L.b, '#7fce6a', '#e88a5a', '#a98bf0'][n % 5]; g.fillStyle = 'rgba(0,0,0,.32)'; g.beginPath(); g.arc(0, 0, z / 2, 0, TAU); g.fill(); g.save(); g.rotate(t * 0.7); g.setLineDash([z * 0.13, z * 0.075]); g.lineWidth = z * 0.04; g.strokeStyle = c; drop(g, z * 0.12, 0, c); g.beginPath(); g.arc(0, 0, z / 2, 0, TAU); g.stroke(); g.restore(); drop(g, z * 0.14, 0, 'rgba(255,255,255,.8)'); glyph(g, name, 0, 0, z * 0.5, '#ffffff', { width: 2.2, fill: 'rgba(255,255,255,.92)' }); g.shadowColor = 'transparent'; glyph(g, name, 0, 0, z * 0.5, mix(L.card, '#000000', 0.2), { width: 0.8 }); }
    else if (kind === 'solid') { drop(g, z * 0.35, z * 0.06, see(tint(L, 'a'), 0.7)); base(0.2, wash(g, 0, -z / 2, 0, z / 2, tint(L, 'a+12'), tint(L, 'a-10'))); drop(g, z * 0.05, z * 0.03, 'rgba(0,0,0,.35)'); glyph(g, name, 0, 0, z * 0.58, '#ffffff', { width: 2.6 }); }
    else if (kind === 'glass') { drop(g, z * 0.2, z * 0.06); base(0.24, wash(g, 0, -z / 2, 0, z / 2, '#2b2622', '#14110f'), 'rgba(255,255,255,.14)'); drop(g, z * 0.2, 0, see(L.a, 0.6)); glyph(g, name, 0, 0, z * 0.54, L.a, { width: 2.2 }); }
    else if (kind === 'glow') { [0.5, 0.2].forEach(k => { drop(g, z * k, 0, L.a); glyph(g, name, 0, 0, z * 0.8, mix(L.a, '#ffffff', 0.55), { width: 2 }); }); }
    else if (kind === 'line') { drop(g, z * 0.12, z * 0.03); glyph(g, name, 0, 0, z * 0.8, L.ink, { width: 1.7 }); }
    else if (kind === 'gold') { const d = z * 0.13; for (let i = 6; i >= 0; i--) { rr(g, -z / 2 + d * i / 6 * 0.5, -z / 2 + d * i / 6, z, z, z * 0.24); g.fillStyle = i ? mix(L.b, '#1a0d05', 0.55 - i * 0.03) : wash(g, -z / 2, -z / 2, z / 2, z / 2, mix(L.b, '#ffffff', 0.12), mix(L.b, '#1a0d05', 0.35)); if (i === 6) drop(g, z * 0.3, z * 0.12); g.fill(); g.shadowColor = 'transparent'; } drop(g, z * 0.04, z * 0.03, 'rgba(40,18,4,.7)'); glyph(g, name, 0, 0, z * 0.62, '#f6e3bd', { width: 2.6 }); }
    else if (kind === 'window') { const w = z * 1.15, h = z; drop(g, z * 0.2, z * 0.08); frame95(g, -w / 2, -h / 2, w, h, z * 0.14); g.shadowColor = 'transparent'; glyph(g, name, 0, z * 0.07, z * 0.58, '#111111', { width: 2.1, fill: L.a }); }
    else if (kind === 'sticker') { g.lineJoin = 'round'; drop(g, z * 0.12, z * 0.04, 'rgba(0,0,0,.4)'); glyph(g, name, 0, 0, z * 0.86, '#ffffff', { width: 6.5, fill: '#ffffff' }); g.shadowColor = 'transparent'; glyph(g, name, 0, 0, z * 0.86, tint(L, 'a'), { width: 2.3, fill: mix(L.b, '#ffffff', 0.45) }); }
    else { drop(g, z * 0.25, z * 0.07, 'rgba(0,0,0,.35)'); base(0.22, '#ffffff'); g.shadowColor = 'transparent'; glyph(g, name, 0, 0, z * 0.64, tint(L, 'a'), { width: 2, fill: mix(L.b, '#ffffff', 0.6) }); }
    g.restore();
  }
  function frame95(g, x, y, w, h, bar, title) { // an old computer window
    const e = Math.max(1, bar * 0.09); g.fillStyle = '#c6c6c6'; g.fillRect(x, y, w, h); g.shadowColor = 'transparent'; g.fillStyle = '#ffffff'; g.fillRect(x, y, w, e); g.fillRect(x, y, e, h); g.fillStyle = '#5a5a5a'; g.fillRect(x, y + h - e, w, e); g.fillRect(x + w - e, y, e, h);
    g.fillStyle = wash(g, x, 0, x + w, 0, '#0a0c86', '#2447d8'); g.fillRect(x + e * 2, y + e * 2, w - e * 4, bar); if (title) { g.fillStyle = '#fff'; g.font = `${bar * 0.62}px "CP-semibold"`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(title, x + e * 2 + bar * 0.4, y + e * 2 + bar * 0.55); }
    [0, 1, 2].forEach(i => { const q = bar * 0.7, X = x + w - e * 3 - (i + 1) * q * 1.12, Y = y + e * 2 + bar * 0.15; g.fillStyle = '#c6c6c6'; g.fillRect(X, Y, q, q); g.strokeStyle = '#222'; g.lineWidth = Math.max(1, bar * 0.07); g.beginPath(); if (!i) { g.moveTo(X + q * 0.28, Y + q * 0.28); g.lineTo(X + q * 0.72, Y + q * 0.72); g.moveTo(X + q * 0.72, Y + q * 0.28); g.lineTo(X + q * 0.28, Y + q * 0.72); } else if (i === 1) g.rect(X + q * 0.25, Y + q * 0.25, q * 0.5, q * 0.5); else { g.moveTo(X + q * 0.25, Y + q * 0.72); g.lineTo(X + q * 0.7, Y + q * 0.72); } g.stroke(); });
  }

  // ---------- surfaces ----------
  const label = (g, s, x, y, z, color, { font = 'semibold', align = 'left', max } = {}) => { s = String(s); if (!s) return 0; let m = measure(s, font, z); if (max && m.w > max) { z *= max / m.w; m = measure(s, font, z); } root.Render.font(g, font, z, s); g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = color; g.fillText(s, x, y); return m.w; };
  // The card of a look. Returns where things go on it and in which colours.
  function panel(g, W, L, x, y, w, h, title) {
    const k = L.panel, r = W * 0.035; g.save(); drop(g, W * 0.06, W * 0.02);
    if (k === 'window') { const bar = W * 0.05; frame95(g, x, y, w, h, bar, title || ''); const e = W * 0.012, X = x + e, Y = y + bar + e * 1.4, H2 = h - bar - e * 2.4; g.fillStyle = '#ffffff'; g.fillRect(X, Y, w - e * 2, H2); g.restore(); return { x: X + W * 0.03, y: Y + W * 0.025, w: w - e * 2 - W * 0.06, h: H2 - W * 0.05, ink: '#111111', sub: '#6a6a6a', line: '#d0d0d0', a: '#1a35c8' }; }
    rr(g, x, y, w, h, r); let ink = '#ffffff', sub = 'rgba(255,255,255,.62)', line = 'rgba(255,255,255,.14)', a = L.a;
    if (k === 'glass') { g.fillStyle = wash(g, x, y, x, y + h, 'rgba(46,38,33,.93)', 'rgba(18,14,12,.9)'); g.fill(); g.shadowColor = 'transparent'; g.lineWidth = W * 0.0022; g.strokeStyle = 'rgba(255,255,255,.2)'; g.stroke(); }
    else if (k === 'phone') { g.fillStyle = '#0c0e12'; g.fill(); g.shadowColor = 'transparent'; g.lineWidth = W * 0.013; g.strokeStyle = '#f4f4f4'; g.stroke(); }
    else if (k === 'neon') { g.fillStyle = wash(g, x, y, x + w, y + h, '#050706', mix(L.a, '#000000', 0.72)); g.fill(); g.shadowColor = 'transparent'; g.lineWidth = W * 0.003; g.strokeStyle = see(L.a, 0.7); g.stroke(); }
    else if (k === 'soft') { g.fillStyle = wash(g, x, y, x, y + h, mix(L.card, '#ffffff', 0.08), L.card); g.fill(); drop(g, W * 0.05, 0, see(L.a, 0.8)); g.lineWidth = W * 0.004; g.strokeStyle = L.a; g.stroke(); g.shadowColor = 'transparent'; }
    else if (k === 'dark') { g.fillStyle = see(L.card, 0.94); g.fill(); g.shadowColor = 'transparent'; g.lineWidth = W * 0.0025; g.strokeStyle = see(L.a, 0.55); g.stroke(); }
    else if (k === 'plain') { g.fillStyle = 'rgba(14,14,15,.95)'; g.fill(); }
    else { g.fillStyle = '#ffffff'; g.fill(); ink = tint(L, bright(L.a) < 110 ? 'a' : 'a-55'); sub = '#5c6570'; line = '#e4e8ee'; }
    g.restore(); const p = W * 0.045; return { x: x + p, y: y + p, w: w - p * 2, h: h - p * 2, ink, sub, line, a };
  }
  // The full-screen backgrounds
  function ground(g, W, H, L, kind, t) {
    const X = W / 2, Y = H * 0.45, R = Math.hypot(W, H) / 2; g.save(); g.fillStyle = L.card; g.fillRect(0, 0, W, H);
    const full = f => { g.fillStyle = f; g.fillRect(0, 0, W, H); };
    if (kind === 'grid') { full(glow(g, X, Y, R, mix(L.card, L.a, 0.3), mix(L.card, L.a, 0.08), mix(L.card, '#000000', 0.5))); g.strokeStyle = see(L.a, 0.07); g.lineWidth = Math.max(1, W * 0.0018); const s = W / 9, d = t * s * 0.25 % s; g.beginPath(); for (let x = d; x < W; x += s) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = d; y < H; y += s) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke(); full(glow(g, X, Y, R, 'rgba(0,0,0,0)', 'rgba(0,0,0,.1)', 'rgba(0,0,0,.7)')); }
    else if (kind === 'sun') { full(glow(g, X, Y, R * 1.05, tint(L, 'a+16'), tint(L, 'a'), tint(L, 'a-34'))); }
    else if (kind === 'paper') { full(L.a); g.fillStyle = 'rgba(0,0,0,.05)'; const s = W / 46; for (let y = 0; y < H / s; y++) for (let x = (y % 2) / 2; x < W / s; x++) { const q = clamp(Math.hypot(x * s - X, y * s - Y) / R); if (q > 0.35) { g.beginPath(); g.arc(x * s, y * s, s * 0.34 * q, 0, TAU); g.fill(); } } }
    else if (kind === 'white') full(glow(g, X, Y, R, '#ffffff', '#f3f2ef', '#d9d7d2'));
    else if (kind === 'alert') { full('#050505'); full(glow(g, X, H * 0.5, R * 0.95, see(mix(L.a, '#000000', 0.35), 0.95), see(mix(L.a, '#000000', 0.7), 0.7), 'rgba(0,0,0,0)')); g.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < H; y += W * 0.011) g.fillRect(0, y, W, W * 0.004); }
    else if (kind === 'gold') { const d = 0.1 * Math.sin(t * 0.8); full(wash(g, W * d, 0, W * (1 + d), H, '#b98f2a', '#f1dc7d', '#fdf6d2', '#cfa63d', '#5c4a16')); [[0.9, 0.09, 0.3, 0.3], [0.1, 0.86, 0.33, -0.25], [0.88, 0.8, 0.48, 0.2]].forEach(([x, y, z, r], i) => { g.save(); g.translate(W * x, H * (y + 0.008 * Math.sin(t * 1.6 + i))); g.rotate(r + t * 0.05 * (i % 2 ? 1 : -1)); tile(g, L, 'gold', ground.icon || 'star', 0, 0, W * z, back(t / 0.45 - i * 0.12), t); g.restore(); }); }
    else if (kind === 'orb') { full(wash(g, 0, 0, W, H, mix(L.card, '#ffffff', 0.04), mix(L.card, '#ffffff', 0.14), mix(L.card, '#000000', 0.2))); g.fillStyle = see(L.a, 0.14); g.fillRect(0, 0, W * 0.03, H); const p = back(t / 0.35), r = W * 0.27 * p; g.save(); drop(g, W * 0.18, 0, see(L.a, 0.85)); g.fillStyle = wash(g, X, Y - r, X, Y + r, tint(L, 'a+10'), tint(L, 'a-38')); g.beginPath(); g.arc(X, Y, Math.max(0, r), 0, TAU); g.fill(); g.restore(); }
    else if (kind === 'sky') { full(wash(g, 0, 0, W * 0.4, H, mix(L.b, '#ffffff', 0.25), L.b, L.a)); g.fillStyle = 'rgba(255,255,255,.1)'; [[0.95, 0.1, 0.5], [0.02, 0.62, 0.42], [0.8, 0.95, 0.6]].forEach(([x, y, r], i) => { g.beginPath(); g.arc(W * x, H * y + Math.sin(t + i) * W * 0.02, W * r, 0, TAU); g.fill(); }); }
    else if (kind === 'light') { full(wash(g, 0, 0, W, H, '#ffffff', '#eef6fc', mix(L.b, '#ffffff', 0.62))); full(glow(g, W * 0.95, H * 0.05, W * 0.9, see(L.a, 0.38), see(L.a, 0))); full(glow(g, W * 0.02, H * 0.98, W, see(L.b, 0.45), see(L.b, 0))); }
    else if (kind === 'stripes') { full(wash(g, 0, 0, W, H, tint(L, 'a+8'), L.a, tint(L, 'a-35'))); g.fillStyle = 'rgba(255,255,255,.05)'; g.translate(X, Y); g.rotate(-0.5); const s = W * 0.16, d = t * s * 0.3 % (s * 2); for (let i = -9; i < 9; i++) g.fillRect(i * s * 2 + d, -R * 1.5, s, R * 3); }
    g.restore();
  }

  // ---------- numbers and charts ----------
  function chart(g, x, y, w, h, color, down, p, z) { // a line that climbs or falls, with an arrow head
    const n = 9, pts = Array.from({ length: n }, (_, i) => { const q = i / (n - 1), v = (down ? 1 - q : q) * 0.86 + (i && i < n - 1 ? (rand(i * 3.7 + 2) - 0.5) * 0.3 : 0); return [x + w * q, y + h * (1 - clamp(v, 0.02, 0.98))]; }), shown = both(p) * (n - 1), i = Math.min(n - 2, Math.floor(shown)), f = shown - i, end = [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f)], cut = pts.slice(0, i + 1).concat([end]);
    g.save(); g.beginPath(); cut.forEach((q, j) => j ? g.lineTo(...q) : g.moveTo(...q)); g.lineTo(end[0], y + h); g.lineTo(x, y + h); g.closePath(); g.fillStyle = wash(g, 0, y, 0, y + h, see(color, 0.42), see(color, 0)); g.fill();
    g.beginPath(); cut.forEach((q, j) => j ? g.lineTo(...q) : g.moveTo(...q)); drop(g, z * 3, 0, see(color, 0.9)); g.strokeStyle = color; g.lineWidth = z; g.lineCap = g.lineJoin = 'round'; g.stroke(); const a = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]); g.translate(...end); g.rotate(a); g.fillStyle = color; g.beginPath(); g.moveTo(z * 3.2, 0); g.lineTo(-z * 1.4, -z * 2.4); g.lineTo(-z * 1.4, z * 2.4); g.closePath(); g.fill(); g.restore();
  }
  const counted = (text, p) => { const f = root.Graphics.format(text); return f.write(f.value * out(p)); };

  const S = (of, font, size, fill, more) => Object.assign({ of, font, size, fill: [].concat(fill, fill).slice(0, 2) }, more);
  root.Reel = { set, say, texts, tile, glyph, panel, ground, chart, counted, label, tint, S, rr, wash, glow, drop, see, bright, frame95, out, both, back, clamp, lerp, rand, mix };
})(window);
