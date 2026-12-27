// One renderer for the preset wall, the preview, the exported clip and the After Effects layers.
(function (root) {
  const { FONTS } = root.Styles;
  const { clean } = root.Captions;

  const isDev = s => /[\u0900-\u097F]/.test(s);
  const css = id => `"CP-${id}"`;
  const TIGHT = new Set(['poppins', 'semibold', 'slant', 'archivo', 'bowlby']);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, p) => a + (b - a) * p;

  async function loadFonts() {
    await Promise.all(Object.entries(FONTS).map(async ([id, f]) => {
      const face = new FontFace('CP-' + id, `url("fonts/${f.file}.ttf")`);
      document.fonts.add(await face.load());
    }));
    // These four draw Nepali digits in English shapes, so their digits come from another font
    await Promise.all(['poppins', 'semibold', 'khand', 'rozha'].map(async id => document.fonts.add(await new FontFace('CP-' + id, 'url("fonts/Baloo2-ExtraBold.ttf")', { unicodeRange: 'U+0966-096F' }).load())));
  }

  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, p) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(lerp(v, y[i], p)).toString(16).padStart(2, '0')).join(''); };
  const alpha = (h, a) => `rgba(${rgb(h).join(',')},${a})`;

  const scratch = document.createElement('canvas').getContext('2d');
  function setFont(ctx, id, size, text) {
    if (id === 'emoji') { ctx.font = `${size}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`; ctx.letterSpacing = '0px'; return id; }
    const f = isDev(text) ? FONTS[id].dev : id;
    ctx.font = `${size}px ${css(f)}, ${css(FONTS[id].dev)}, sans-serif`;
    ctx.letterSpacing = TIGHT.has(f) && !isDev(text) ? `${-0.035 * size}px` : '0px';
    return f;
  }
  function measure(text, id, size) {
    setFont(scratch, id, size, text);
    const m = scratch.measureText(text);
    return { w: m.width, asc: m.actualBoundingBoxAscent, desc: Math.max(m.actualBoundingBoxDescent, 0) };
  }

  // ---------- layout ----------
  function layout(cap, st, W, H) {
    const u = Math.min(W, H) / 1080, big = 232 * u * st.size, maxW = 0.86 * W;
    const sameSize = st.follow || st.layout === 'line' || st.layout === 'bubble';
    const small = sameSize ? big * (st.layout === 'bubble' ? 1 : 0.8) : big * 0.43;
    const up = role => st.up === 'all' || (st.up === 'key' && role === 'key');
    const boxed = !st.follow && st.layout !== 'bubble' && ['solid', 'marker', 'circle', 'frame', 'glass'].includes(st.box);

    const unit = (w, i, forceSide) => {
      const role = i === cap.key && !forceSide && !st.follow ? 'key' : 'side';
      const text = up(role) || (st.follow && st.up) ? clean(w.t).toUpperCase() : clean(w.t);
      return { text: text || w.t, role, font: role === 'key' ? st.font : st.side, size: role === 'key' && !sameSize ? big : small, start: w.s, i };
    };
    // Put units side by side; shrink the row if it is too wide.
    const row = (units, target) => {
      const place = k => {
        let x = 0, asc = 0, desc = 0;
        units.forEach((n, j) => {
          n.size *= k;
          Object.assign(n, measure(n.text, n.font, n.size));
          const pad = boxed && n.role === 'key' ? n.size * 0.2 : 0;
          if (j) x += n.size * 0.24;
          n.x = x + pad + n.w / 2; x += n.w + pad * 2;
          asc = Math.max(asc, n.asc + pad * 0.8); desc = Math.max(desc, n.desc + pad * 0.8 + (st.box === 'underline' && n.role === 'key' ? n.size * 0.14 : 0));
        });
        return { units, w: x, asc, desc };
      };
      let r = place(1);
      const want = target ? clamp(target / r.w, 0, (big * 1.25) / Math.max(...units.map(n => n.size))) : 1;
      const k = Math.min(want, maxW / r.w);
      if (Math.abs(k - 1) > 0.001) r = place(k);
      return r;
    };

    let rows;
    const all = cap.words.map((w, i) => unit(w, i, st.layout === 'bubble'));
    if (sameSize) {
      rows = [];
      let line = [];
      const width = l => l.reduce((n, a) => n + measure(a.text, a.font, a.size).w + a.size * 0.24, 0);
      all.forEach(n => {
        if (line.length && width([...line, n]) > (st.layout === 'bubble' ? maxW * 0.9 : maxW)) { rows.push(row(line)); line = []; }
        line.push(n);
      });
      rows.push(row(line));
    } else {
      const t = st.layout === 'poster' ? W * 0.72 : 0;
      rows = [all.slice(0, cap.key), [all[cap.key]], all.slice(cap.key + 1)].filter(r => r.length).map(r => row(r, t));
    }

    const gap = sameSize ? big * 0.2 : big * (st.layout === 'poster' ? 0.1 : 0.09);
    if (sameSize) { // even line spacing, whatever letters each line has
      const asc = Math.max(...rows.map(r => r.asc)), desc = Math.max(...rows.map(r => r.desc));
      rows.forEach(r => { r.asc = asc; r.desc = desc; });
    }
    const h = rows.reduce((n, r) => n + r.asc + r.desc, 0) + gap * (rows.length - 1);
    let y = clamp(st.y * H - h / 2, H * 0.04, Math.max(H * 0.04, H * 0.96 - h));
    const key = rows.find(r => r.units.some(n => n.role === 'key'));
    const keyLeft = key ? (W - key.w) / 2 : 0;
    const top = y;
    let left = W, right = 0;
    rows.forEach((r, ri) => {
      let x = (W - r.w) / 2;
      if (key && r !== key && st.layout === 'stack' && r.w < key.w) x = rows.indexOf(key) > ri ? keyLeft + key.w * 0.02 : keyLeft + key.w * 0.98 - r.w;
      if (st.layout === 'zigzag') x += W * (r === key ? 0.07 : -0.12);
      x = clamp(x, W * 0.05, Math.max(W * 0.05, W * 0.95 - r.w));
      y += r.asc;
      r.units.forEach(n => { n.x += x; n.y = y; });
      y += r.desc + gap;
      left = Math.min(left, x); right = Math.max(right, x + r.w);
    });
    const units = rows.reduce((a, r) => a.concat(r.units), []).sort((a, b) => a.i - b.i);
    let emoji = null;
    if (cap.emoji) { // over the key word, or under the caption when that is chosen or there is no room above
      const size = big * (sameSize ? 0.95 : 0.7), m = measure(cap.emoji.t, 'emoji', size), on = units.find(n => n.role === 'key'), room = size * (st.layout === 'bubble' ? 0.42 : boxed ? 0.3 : 0.2), over = top - room - m.desc;
      const y = st.emoji !== 'below' && over - m.asc > H * 0.02 ? over : top + h + room + m.asc;
      emoji = Object.assign({ text: cap.emoji.t, font: 'emoji', size, start: cap.emoji.s, x: clamp(on ? on.x : W / 2, W * 0.05 + m.w / 2, W * 0.95 - m.w / 2), y: Math.min(y, H * 0.98 - m.desc) }, m);
    }
    return { units, emoji, box: { x: left, y: top, w: right - left, h }, cx: W / 2, cy: top + h / 2 };
  }

  // ---------- drawing one word (or letter) once, then reusing the picture ----------
  const sprites = new Map();
  // span: where this letter sits inside its word, so sideways effects line up. y range comes from the whole word.
  function sprite(text, font, size, paint, asc, desc) {
    const id = [text, font, size.toFixed(1), paint.id, asc.toFixed(0)].join('|');
    let s = sprites.get(id);
    if (s) return s;
    const m = measure(text, font, size), pad = Math.ceil(size * 0.75);
    const c = document.createElement('canvas');
    c.width = Math.ceil(m.w + pad * 2); c.height = Math.ceil(asc + desc + pad * 2);
    const ctx = c.getContext('2d');
    setFont(ctx, font, size, text);
    ctx.lineJoin = 'round';
    drawText(ctx, text, pad, pad + asc, size, asc, desc, paint);
    s = { c, ox: pad + m.w / 2, oy: pad + asc };
    if (sprites.size > 500) sprites.clear();
    sprites.set(id, s);
    return s;
  }

  function drawText(ctx, text, x, y, size, asc, desc, p) {
    const [c1, c2] = p.fill, e = p.glow, lit = e || p.lit || c2, dark = (a, k = '#000000') => alpha(e || k, a);
    const grad = (...stops) => { const g = p.across ? ctx.createLinearGradient(x, 0, x + ctx.measureText(text).width, 0) : ctx.createLinearGradient(0, y - asc, 0, y + desc * 0.6); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
    const fill = f => { ctx.fillStyle = f; ctx.fillText(text, x, y); };
    const stroke = (c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.strokeText(text, x, y); };
    const shadow = (c, b, dy) => { ctx.shadowColor = c; ctx.shadowBlur = b; ctx.shadowOffsetY = dy || 0; };
    const off = () => shadow('transparent', 0), edged = () => { if (p.edge) stroke(p.edge, size * 0.17); }; // a stroke under the letters, over their light
    const body = grad([0.1, c1], [1, c2]);

    switch (p.light) {
      case 'glow':
        shadow(alpha(lit, 0.75), size * 0.55 * (p.wide || 1)); fill(c2);
        shadow(alpha(lit, 0.9), size * 0.2 * (p.wide || 1)); fill(c2);
        off(); edged(); fill(body);
        break;
      case 'neon':
        shadow(lit, size * 0.6); stroke(lit, size * 0.03); fill(c2);
        shadow(lit, size * 0.25); fill(c2);
        if (p.edge) { off(); edged(); }
        shadow(c1, size * 0.08); fill(mix(c1, '#ffffff', 0.86));
        off();
        break;
      case 'shine':
        shadow('rgba(0,0,0,.6)', size * 0.14, size * 0.05); fill(c2);
        off(); edged();
        fill(grad([0, c1], [0.42, mix(c1, c2, 0.45)], [0.5, c2], [0.56, mix(c2, '#000000', 0.12)], [0.8, mix(c1, c2, 0.4)], [1, c1]));
        ctx.save(); ctx.globalAlpha = 0.55; stroke(grad([0, '#ffffff'], [0.35, 'rgba(255,255,255,0)']), size * 0.014); ctx.restore();
        break;
      case 'depth': {
        const side = e || p.depth || mix(c2, '#000000', 0.55), n = Math.ceil(size * 0.1);
        shadow('rgba(0,0,0,.55)', size * 0.16, size * 0.14); fill(side); off();
        if (p.edge) { ctx.save(); ctx.translate(0, n); edged(); ctx.restore(); edged(); }
        for (let i = n; i > 0; i--) { ctx.fillStyle = side; ctx.fillText(text, x, y + i); }
        fill(body);
        ctx.save(); ctx.globalAlpha = 0.6; stroke(grad([0, '#ffffff'], [0.3, 'rgba(255,255,255,0)']), size * 0.016); ctx.restore();
        break;
      }
      case 'outline':
        shadow('rgba(0,0,0,.45)', size * 0.08, size * 0.05); stroke(p.edge || e || '#000000', size * 0.2); off();
        fill(body);
        break;
      case 'halo': // a white edge with coloured light around it
        shadow(alpha(e || c2, 0.95), size * 0.4); stroke('#ffffff', size * 0.17); stroke('#ffffff', size * 0.17); off(); stroke('#ffffff', size * 0.17); fill(body);
        break;
      case 'echo':
        for (const [k, a] of [[3, 0.25], [2, 0.45], [1, 0.75]]) for (const d of [-1, 1]) {
          ctx.strokeStyle = alpha(e || c1, a); ctx.lineWidth = size * 0.012;
          ctx.strokeText(text, x, y + d * k * size * 0.13);
        }
        shadow('rgba(0,0,0,.5)', size * 0.1); if (p.edge) { edged(); off(); } fill(body); off();
        break;
      case 'rgb':
        edged();
        ctx.fillStyle = e || '#ff1744'; ctx.fillText(text, x - size * 0.04, y);
        ctx.fillStyle = '#00e5ff'; ctx.fillText(text, x + size * 0.04, y + size * 0.012);
        fill(body);
        break;
      case 'shadow':
        shadow(dark(0.65), size * 0.2, size * 0.04); if (p.edge) { edged(); off(); } fill(body); off();
        break;
      default: edged(); fill(body);
    }
  }

  // ---------- motion: p runs 0 to 1 while a word (or letter) comes in ----------
  const out = p => 1 - Math.pow(1 - p, 3);
  const back = p => 1 + 2.7 * Math.pow(p - 1, 3) + 1.7 * Math.pow(p - 1, 2);
  const bounce = p => p < 0.36 ? 7.56 * p * p : p < 0.73 ? 7.56 * (p -= 0.545) * p + 0.75 : p < 0.91 ? 7.56 * (p -= 0.818) * p + 0.9375 : 7.56 * (p -= 0.955) * p + 0.984;
  const IN = 0.3;
  // size = letter height in px. Returns offsets (px), scale, turn (rad), opacity, blur (px).
  const MOVE = {
    cut: () => ({}),
    rise: (p, z) => ({ dy: (1 - back(p)) * z * 0.45, a: out(p), b: (1 - out(p)) * z * 0.04 }),
    blur: (p, z) => ({ sx: lerp(1.12, 1, out(p)), sy: lerp(1.12, 1, out(p)), a: out(p), b: (1 - out(p)) * z * 0.16 }),
    pop: p => ({ sx: lerp(0.5, 1, back(p)), sy: lerp(0.5, 1, back(p)), a: clamp(p * 4, 0, 1) }),
    punch: (p, z) => ({ sx: lerp(1.8, 1, out(p)), sy: lerp(1.8, 1, out(p)), a: clamp(p * 3, 0, 1), b: (1 - out(p)) * z * 0.06 }),
    drop: (p, z) => ({ dy: -(1 - bounce(p)) * z * 0.9, a: clamp(p * 5, 0, 1) }),
    flip: p => ({ sy: Math.max(0.02, back(p)), a: clamp(p * 4, 0, 1) }),
    whip: (p, z) => ({ dx: -(1 - out(out(p))) * z * 1.6, r: (1 - out(p)) * -0.08, a: clamp(p * 3, 0, 1), b: (1 - out(p)) * z * 0.08 }),
    roll: (p, z) => ({ dy: (1 - back(p)) * z, clip: p < 1 }),
    flicker: p => ({ a: p >= 1 ? 1 : [0.9, 0.1, 0.7, 0.2, 1, 0.45, 1][Math.floor(p * 7)] }),
  };
  const LETTERS = { letters: 'rise', focus: 'blur', type: 'cut' };
  // Whole-word stand-in for After Effects layers
  const WORD_MOVE = { letters: 'rise', focus: 'blur', type: 'cut', roll: 'rise' };
  const FADE = 0.12;

  function move(name, t, start, end, size) {
    const p = clamp((t - start) / IN, 0, 1);
    const m = Object.assign({ dx: 0, dy: 0, sx: 1, sy: 1, r: 0, a: 1, b: 0, clip: false }, t < start ? { a: 0 } : MOVE[name](p, size));
    if (end - t < FADE && name !== 'cut') m.a *= clamp((end - t) / FADE, 0, 1);
    return m;
  }

  function boxShape(ctx, type, color, n, g, u, to) { // to: a second colour, blended from left to right
    const z = n.size, w = n.w, x = n.x - w / 2, top = n.y - n.asc, h = n.asc + n.desc, px = z * 0.2, py = z * 0.15;
    ctx.save();
    if (to) { const f = ctx.createLinearGradient(x - px, 0, x + w + px, 0); f.addColorStop(0, color); f.addColorStop(1, to); color = f; }
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineCap = ctx.lineJoin = 'round';
    const round = (X, Y, Wd, Ht, r) => { r = Math.min(r, Wd / 2, Ht / 2); ctx.beginPath(); ctx.moveTo(X + r, Y); ctx.arcTo(X + Wd, Y, X + Wd, Y + Ht, r); ctx.arcTo(X + Wd, Y + Ht, X, Y + Ht, r); ctx.arcTo(X, Y + Ht, X, Y, r); ctx.arcTo(X, Y, X + Wd, Y, r); ctx.closePath(); };
    if (type === 'solid') { const k = lerp(0.6, 1, g); round(n.x - (w / 2 + px) * k, top - py, (w + px * 2) * k, h + py * 2, z * 0.14); ctx.globalAlpha = clamp(g * 3, 0, 1); ctx.fill(); }
    if (type === 'marker') {
      const L = x - px, R = L + (w + px * 2) * g, T = top - py * 0.6, B = top + h + py * 0.6;
      ctx.beginPath(); ctx.moveTo(L + z * 0.03, T + z * 0.05); ctx.lineTo(R, T); ctx.lineTo(R - z * 0.05, B - z * 0.03); ctx.lineTo(L - z * 0.02, B); ctx.closePath(); ctx.fill();
    }
    if (type === 'underline') {
      const Y = n.y + Math.max(n.desc, z * 0.08) + z * 0.1;
      ctx.lineWidth = z * 0.055; ctx.beginPath(); ctx.moveTo(x, Y); ctx.quadraticCurveTo(x + w * g * 0.5, Y - z * 0.05, x + w * g, Y); if (g > 0.01) ctx.stroke();
    }
    if (type === 'circle') {
      ctx.lineWidth = z * 0.045; ctx.beginPath();
      for (let i = 0; i <= 60 * g; i++) { const a = -2.2 + (i / 60) * 6.7, k = 1 + 0.05 * (i / 60); ctx.lineTo(n.x + Math.cos(a) * (w / 2 + z * 0.24) * k, top + h / 2 + Math.sin(a) * (h / 2 + z * 0.17) * k); }
      ctx.stroke();
    }
    if (type === 'frame') {
      ctx.lineWidth = z * 0.03; ctx.lineCap = 'butt'; ctx.globalAlpha = g;
      const e = lerp(z * 0.3, 0, g), L = x - px - e, T = top - py - e, R = x + w + px + e, B = top + h + py + e, c = z * 0.22;
      ctx.beginPath();
      for (const [X, Y, sx, sy] of [[L, T, 1, 1], [R, T, -1, 1], [R, B, -1, -1], [L, B, 1, -1]]) { ctx.moveTo(X + c * sx, Y); ctx.lineTo(X, Y); ctx.lineTo(X, Y + c * sy); }
      ctx.stroke();
    }
    if (type === 'glass') {
      round(x - px * 1.5, top - py * 2, w + px * 3, h + py * 4, z);
      ctx.globalAlpha = clamp(g * 2, 0, 1); ctx.fillStyle = 'rgba(18,20,26,.55)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = Math.max(1, 2 * u); ctx.stroke();
    }
    ctx.restore();
  }

  function make(caps, st, W, H) {
    const layouts = new Map(), u = Math.min(W, H) / 1080;
    const keyPaint = { fill: st.fill, light: st.light, depth: st.depth, glow: st.glow };
    const sideLight = st.light === 'outline' ? 'outline' : st.light === 'flat' && st.layout === 'bubble' ? 'flat' : 'shadow';
    const sidePaint = { fill: [st.other, st.other], light: sideLight, glow: st.light === sideLight ? st.glow : undefined };
    const named = p => { p.id = [p.fill, p.light, p.depth, p.glow, p.edge, p.lit, p.across].join(); return p; };
    [keyPaint, sidePaint].forEach(named);
    // Colours from a logo: each word has its own paint, the style keeps its light, box and movement
    const dye = st.logo && root.Logo.paints(st.logo), kinds = st.logo && root.Logo.roles(caps, st.logo, st.y), made = {}, inked = st.box === 'solid' || st.box === 'marker';
    const paintFor = (ci, n, lit) => {
      if (!dye) return lit ? keyPaint : sidePaint;
      let kind = kinds[ci][n.i]; const light = lit ? st.light : sideLight;
      if (lit && inked) kind = 'ink'; else if (st.follow) kind = !lit ? (kinds[ci].includes('firm') ? 'firm' : '') : !kind || kind === 'firm' ? 'plain' : kind;
      const id = kind + light; if (made[id]) return made[id];
      return made[id] = named(Object.assign({ light, fill: [st.other, st.other], depth: light === 'depth' ? mix(st.logo.main, '#000000', 0.5) : undefined }, kind === 'ink' ? { fill: [dye.box.ink, dye.box.ink] } : dye[kind]));
    };
    const boxFor = ci => !dye ? { color: st.boxColor } : !inked ? { color: dye.plain.fill[0], to: kinds[ci].includes('blend') ? dye.blend.fill[1] : '' } : { color: st.logo.main, to: kinds[ci].includes('blend') ? dye.box.to : '' };
    const emojiPaint = { fill: ['#ffffff', '#ffffff'], light: 'shadow', id: 'emoji' };
    const get = i => { if (!layouts.has(i)) layouts.set(i, layout(caps[i], st, W, H)); return layouts.get(i); };
    const activeUnit = (L, t) => { let k = 0; L.units.forEach((n, j) => { if (t >= n.start) k = j; }); return k; };

    function ops(t) {
      const ci = caps.findIndex(c => t >= c.start && t < c.end);
      if (ci < 0) return [];
      const cap = caps[ci], L = get(ci), list = [];
      const together = st.follow || st.layout === 'bubble';
      const act = st.follow ? activeUnit(L, t) : -1;
      const fade = st.motion === 'cut' ? 1 : clamp((cap.end - t) / FADE, 0, 1);

      if (st.layout === 'bubble') {
        const b = L.box, m = move(st.motion, t, cap.start, cap.end, b.h);
        list.push({ box: 'glass', n: { x: b.x + b.w / 2, y: b.y + b.h, w: b.w, asc: b.h, desc: 0, size: L.units[0].size }, g: clamp((t - cap.start) / 0.2, 0, 1), a: fade, dy: m.dy });
      } else if (st.box !== 'none') {
        const n = st.follow ? L.units[act] : L.units.find(v => v.role === 'key');
        if (n && t >= n.start) {
          let at = n, g = out(clamp((t - n.start) / 0.28, 0, 1));
          if (st.follow && act > 0) { // the box slides from the last word to this one
            const o = L.units[act - 1], p = out(clamp((t - n.start) / 0.14, 0, 1));
            if (o.y === n.y) at = Object.assign({}, n, { x: lerp(o.x, n.x, p), w: lerp(o.w, n.w, p) });
            g = 1;
          }
          if (st.follow) { const line = L.units.filter(v => v.y === n.y); at = Object.assign({}, at, { asc: Math.max(...line.map(v => v.asc)), desc: Math.max(...line.map(v => v.desc)) }); }
          list.push(Object.assign({ box: st.box, n: at, g, a: fade, dy: 0, key: true }, boxFor(ci)));
        }
      }

      L.units.forEach((n, j) => {
        const start = together ? cap.start : Math.max(n.start, cap.start);
        if (t < start) return;
        const lit = st.follow ? j === act : n.role === 'key';
        const paint = paintFor(ci, n, lit), font = lit && !st.follow ? st.font : n.font;
        const perLetter = LETTERS[st.motion];
        const mid = (n.asc - n.desc) / 2; // scale around the middle of the letters, not the baseline
        const push = (text, x, m) => { if (m.a > 0.004) list.push(Object.assign({ text, key: lit, font, size: n.size, asc: n.asc, desc: n.desc, paint, x, y: n.y, mid }, m)); };
        if (perLetter && !isDev(n.text) && !together) {
          const chars = [...n.text];
          const next = L.units[j + 1], room = Math.min((next ? next.start : cap.end) - start, 0.6);
          const step = st.motion === 'type' ? (room * 0.8) / chars.length : Math.min(0.035, (room * 0.6) / chars.length);
          chars.forEach((ch, k) => {
            if (ch === ' ') return;
            const upTo = measure(chars.slice(0, k + 1).join(''), font, n.size).w, own = measure(ch, font, n.size).w;
            push(ch, n.x - n.w / 2 + upTo - own / 2, move(perLetter, t, start + k * step, cap.end, n.size));
          });
        } else {
          const m = move(perLetter || st.motion, t, start, cap.end, n.size);
          if (st.follow && lit) { const p = clamp((t - n.start) / 0.16, 0, 1), k = 1 + 0.08 * out(p); m.sx *= k; m.sy *= k; }
          push(n.text, n.x, m);
        }
      });
      if (L.emoji) { const n = L.emoji, m = move('pop', t, Math.max(n.start, cap.start), cap.end, n.size); if (m.a > 0.004) list.push(Object.assign({}, n, { paint: emojiPaint, mid: (n.asc - n.desc) / 2 }, m)); }
      list.forEach(o => { o.L = L; });
      return list;
    }

    function draw(ctx, list) {
      ctx.clearRect(0, 0, W, H);
      if (!list.length) return;
      const L = list[0].L;
      ctx.save();
      if (st.tilt) { ctx.translate(L.cx, L.cy); ctx.rotate(st.tilt * Math.PI / 180); ctx.translate(-L.cx, -L.cy); }
      for (const o of list) {
        ctx.save();
        ctx.globalAlpha = o.a;
        if (o.box) {
          ctx.translate(0, o.dy);
          if (o.a < 1) { // boxShape sets its own opacity, so fade it through a separate picture
            const c = document.createElement('canvas'); c.width = W; c.height = H;
            boxShape(c.getContext('2d'), o.box, o.color || st.boxColor, o.n, o.g, u, o.to); ctx.drawImage(c, 0, 0);
          } else boxShape(ctx, o.box, o.color || st.boxColor, o.n, o.g, u, o.to);
        } else {
          const s = sprite(o.text, o.font, o.size, o.paint, o.asc, o.desc);
          if (o.clip) { ctx.beginPath(); { const pad = o.size * (o.paint.edge ? 0.12 : 0.06); ctx.rect(0, o.y - o.asc - pad, W, o.asc + o.desc + pad * 2); } ctx.clip(); }
          if (o.b > 0.4) ctx.filter = `blur(${o.b.toFixed(1)}px)`;
          ctx.translate(o.x + o.dx, o.y - o.mid + o.dy);
          ctx.rotate(o.r); ctx.scale(o.sx, o.sy);
          ctx.drawImage(s.c, -s.ox, o.mid - s.oy);
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // Two frames with the same signature look the same, so the export can reuse the pixels.
    const sig = list => list.map(o => o.box ? ['b', o.color, o.to, o.n.x.toFixed(1), o.n.y.toFixed(1), o.n.w.toFixed(1), o.g.toFixed(3), o.a.toFixed(3), o.dy.toFixed(1)].join()
      : [o.text, o.paint.id, (o.x + o.dx).toFixed(1), (o.y + o.dy).toFixed(1), o.sx.toFixed(3), o.sy.toFixed(3), o.r.toFixed(3), o.a.toFixed(3), o.b.toFixed(1)].join()).join('|');

    // Editable text layers for After Effects: same places and times, one layer per word.
    function layers(fps) {
      const res = [], frame = 1 / fps, name = WORD_MOVE[st.motion] || st.motion;
      const turn = (L, x, y) => { const a = st.tilt * Math.PI / 180, dx = x - L.cx, dy = y - L.cy; return [L.cx + dx * Math.cos(a) - dy * Math.sin(a), L.cy + dx * Math.sin(a) + dy * Math.cos(a)]; };
      caps.forEach((cap, ci) => {
        const L = get(ci), together = st.follow || st.layout === 'bubble';
        const add = (n, lit, start, end, still) => {
          const mid = (n.asc - n.desc) / 2, keys = [], paint = paintFor(ci, n, lit), neon = paint.light === 'neon';
          const [a, z] = still ? [cap.start, cap.end] : [start, end]; // the word being said comes and goes with its caption
          const at = t => {
            const m = move(name, t, a, z, n.size); if (still) { m.sx *= 1.08; m.sy *= 1.08; }
            const [x, y] = turn(L, n.x + m.dx, n.y - mid + m.dy);
            keys.push([t, x, y, m.sx * 100, m.sy * 100, m.r * 180 / Math.PI + st.tilt, m.a * 100, m.b].map(v => +v.toFixed(3)));
          };
          if (name === 'cut') at(start);
          else {
            const times = [start];
            for (let t = a; t < a + IN; t += frame) times.push(t);
            times.push(a + IN, z - FADE);
            const last = end - 0.001; // a short word can end while it is still coming in
            times.filter(t => t >= start && t < last - 0.005).sort((a, b) => a - b).filter((t, i, l) => !i || t - l[i - 1] > 0.005).concat(last).forEach(at);
          }
          const f = lit && !st.follow ? st.font : n.font;
          res.push({ text: n.text, font: FONTS[isDev(n.text) ? FONTS[f].dev : f].file, size: +n.size.toFixed(1), track: TIGHT.has(f) && !isDev(n.text) ? -35 : 0, mid: +mid.toFixed(1), asc: +n.asc.toFixed(1), desc: +n.desc.toFixed(1), fill: neon ? [0, 0].map(() => mix(paint.fill[0], '#ffffff', 0.86)) : paint.fill, across: !!paint.across, w: +n.w.toFixed(1), edge: paint.edge || '', light: paint.light, depth: paint.glow || paint.depth || mix(paint.fill[1], '#000000', 0.55), glow: paint.glow || paint.lit || (neon ? paint.fill[1] : ''), start, end, keys });
        };
        const box = (type, n, start, end) => {
          const [x, y] = turn(L, n.x, n.y - (n.asc - n.desc) / 2);
          const b = boxFor(ci); res.push({ box: type, color: type === 'glass' ? '#12141a' : b.color, to: type === 'glass' ? '' : b.to || '', x, y, w: n.w, h: n.asc + n.desc, size: n.size, tilt: st.tilt, start, end });
        };
        const line = n => { const l = L.units.filter(v => v.y === n.y); return Object.assign({}, n, { asc: Math.max(...l.map(v => v.asc)), desc: Math.max(...l.map(v => v.desc)) }); };
        if (st.layout === 'bubble') box('glass', { x: L.box.x + L.box.w / 2, y: L.box.y + L.box.h, w: L.box.w, asc: L.box.h, desc: 0, size: L.units[0].size }, cap.start, cap.end);
        L.units.forEach((n, j) => {
          const start = together ? cap.start : Math.max(n.start, cap.start), from = Math.max(n.start, cap.start);
          const until = L.units[j + 1] ? Math.max(L.units[j + 1].start, from + frame) : cap.end;
          if (st.box !== 'none' && st.layout !== 'bubble' && (st.follow || n.role === 'key')) box(st.box, st.follow ? line(n) : n, from, st.follow ? until : cap.end);
          add(n, !st.follow && n.role === 'key', start, cap.end, false);
          if (st.follow) add(n, true, from, until, true);
        });
      });
      return res;
    }

    return { ops, draw, sig, layers, layout: get, moving: st.follow || st.layout === 'bubble' };
  }

  root.Render = { tight: TIGHT, loadFonts, make, css, isDev, sprite, measure, move, mix, font: setFont };
})(window);
