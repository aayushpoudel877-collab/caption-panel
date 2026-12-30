// Free photos, sounds and videos from the internet. Openverse, Wikimedia Commons and Dareful need no account; Pexels and Pixabay need the user's own free key. Openverse answers about ten searches a day.
// Only the words you search for are sent. Works in the panels and, for the checks, in Node.
(function (root) {
  // Wikimedia asks programs for a contact and slows down those without one. Only its own sites get the link
  const agent = url => 'caption-panel/1.6' + (/(^|\.)wikimedia\.org$/.test(new URL(url).hostname) ? ' (https://github.com/aayushpoudel877-collab/caption-panel)' : ''), wait = ms => new Promise(ok => setTimeout(ok, ms));
  const plain = html => String(html || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&#0?39;|&quot;/g, "'").replace(/\s+/g, ' ').trim();
  const nice = title => plain(title).replace(/^File:/, '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_/g, ' ').slice(0, 80);
  // Reads an address. Web addresses only, at most five steps further, and never more than `limit` bytes.
  function get(address, limit = 9e7, steps = 5, onPart, more) {
    return new Promise((ok, no) => {
      const u = new URL(address); if (!/^https?:$/.test(u.protocol)) return no(new Error('That is not a web address.'));
      const away = () => no(new Error('No answer from the internet. Check your connection, then try again.'));
      const q = require(u.protocol.slice(0, -1)).get(u, { headers: Object.assign({ 'User-Agent': agent(u) }, more), timeout: 20000 }, r => {
        if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) { r.resume(); return steps ? ok(get(new URL(r.headers.location, u).href, limit, steps - 1, onPart)) : away(); }
        const list = [], all = +r.headers['content-length'] || 0; let n = 0;
        r.on('data', d => { n += d.length; if (n > limit) { q.destroy(); return no(new Error('That file is too large.')); } list.push(d); if (onPart && all) onPart(n / all); });
        r.on('error', away); r.on('end', () => r.statusCode === 200 ? ok(Buffer.concat(list)) : no(Object.assign(new Error(r.statusCode === 429 ? 'That site has had enough searches for now. Try again later.' : `The site answered with error ${r.statusCode}.`), { status: r.statusCode })));
      });
      q.on('timeout', () => q.destroy()); q.on('error', away);
    });
  }
  const LICENCES = { cc0: 'CC0', pdm: 'public domain', pd: 'public domain' };
  // Each site: the address for some words, and its answer as { name, by, licence, credit, link, url, thumb, w, h, length }. credit is empty when none is needed.
  const SITES = {
    openverse: {
      address: (kind, words, free, form) => `https://api.openverse.org/v1/${kind === 'photos' ? 'images' : 'audio'}/?` + new URLSearchParams(Object.assign({ q: words, license: free ? 'cc0,pdm' : 'cc0,pdm,by', page_size: 20 }, kind === 'photos' ? { extension: 'jpg,jpeg,png,webp' } : {}, form ? { aspect_ratio: form } : {})),
      read: d => (d.results || []).filter(x => x.url).map(x => ({ name: nice(x.title || 'Untitled'), by: plain(x.creator) || 'unknown', licence: LICENCES[x.license] || `CC ${x.license.toUpperCase()} ${x.license_version || ''}`.trim(), credit: LICENCES[x.license] ? '' : plain(x.attribution), link: x.foreign_landing_url, url: x.url, thumb: x.thumbnail || x.url, w: x.width || 0, h: x.height || 0, length: (x.duration || 0) / 1000 })),
    },
    commons: {
      address: (kind, words) => 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, generator: 'search', gsrnamespace: 6, gsrlimit: 50, gsrsearch: `${words} filetype:${kind === 'photos' ? 'bitmap' : 'audio'}`, prop: 'imageinfo', iiprop: 'url|extmetadata|size|mime', iiurlwidth: 320, iiextmetadatafilter: 'License|LicenseShortName|Artist' }),
      read: (d, free, form) => {
        if (d.error) throw new Error('Wikimedia Commons is busy.');
        return ((d.query || {}).pages || []).filter(p => p.imageinfo).sort((a, b) => a.index - b.index).map(p => {
          const i = p.imageinfo[0], m = i.extmetadata || {}, code = ((m.License || {}).value || '').toLowerCase(), by = plain((m.Artist || {}).value) || 'unknown', licence = LICENCES[code] || (m.LicenseShortName || {}).value || '', name = nice(p.title);
          return { code, name, by: by.slice(0, 80), licence, credit: LICENCES[code] ? '' : `"${name}" by ${by}, ${licence}, ${i.descriptionurl}`, link: i.descriptionurl, url: i.url, thumb: i.thumburl || i.url, w: i.width || 0, h: i.height || 0, length: i.duration || 0 };
        }).filter(x => (LICENCES[x.code] || !free && /^cc-by-\d/.test(x.code)) && (!form || !x.h || (x.w / x.h > 1.2 ? 'wide' : x.w / x.h < 0.85 ? 'tall' : 'square') === form));
      },
    },
  };
  const kept = new Map(); // the same search is not sent twice
  // Asks both sites at once. One of them may be busy or used up; only when both fail is it an error.
  async function search(kind, words, free, form = '') {
    const key = JSON.stringify([kind, words.toLowerCase(), free, form]); if (kept.has(key)) return kept.get(key);
    const got = await Promise.all(Object.values(SITES).map(async s => { try { return s.read(JSON.parse(await api.get(s.address(kind, words, free, form), 9e6)), free, form); } catch (e) { return e; } }));
    const lists = got.filter(Array.isArray); if (!lists.length) throw got[0].status === 429 ? got[1] : got[0];
    const seen = new Set(), all = lists.flat().filter(x => !(kind === 'photos' && x.w && Math.max(x.w, x.h) < 900) && !seen.has(x.url) && seen.add(x.url)); if (lists.length === got.length) kept.set(key, all);
    return all;
  }

  // ---------- videos ----------
  // Each answer: { site, name, by, licence, credit, link, thumb, w, h, length, files: [{ url, w, h }] or page }. page: the address of the video is on it
  const pairs = (a, b) => ({ url: a, w: b[0] || 0, h: b[1] || 0 }), VIDEOS = {
    pexels: {
      name: 'Pexels', key: true, address: (words, form) => 'https://api.pexels.com/v1/videos/search?' + new URLSearchParams(Object.assign({ query: words, per_page: 24 }, form ? { orientation: { tall: 'portrait', wide: 'landscape', square: 'square' }[form] } : {})), head: key => ({ Authorization: key }),
      read: d => (d.videos || []).map(v => ({ name: nice((/video\/([^/]+?)-?\d*\/?$/.exec(v.url) || [])[1] || '').replace(/-/g, ' ') || 'Video ' + v.id, by: plain((v.user || {}).name) || 'unknown', licence: 'Pexels licence', credit: '', link: v.url, thumb: ((v.video_pictures || [])[0] || {}).picture || v.image, w: v.width, h: v.height, length: v.duration, files: (v.video_files || []).filter(f => f.width && /mp4/.test(f.file_type)).map(f => pairs(f.link, [f.width, f.height])) })),
    },
    pixabay: {
      name: 'Pixabay', key: true, address: (words, form, key) => 'https://pixabay.com/api/videos/?' + new URLSearchParams({ key, q: words.slice(0, 100), safesearch: true, per_page: 30 }),
      read: d => (d.hits || []).map(v => { const f = Object.values(v.videos || {}).filter(x => x.url), top = f.slice().sort((a, b) => b.width - a.width)[0] || {}; return { name: nice(v.tags) || 'Video ' + v.id, by: plain(v.user) || 'unknown', licence: 'Pixabay licence', credit: '', link: v.pageURL, thumb: ((v.videos || {}).tiny || top).thumbnail, w: top.width, h: top.height, length: v.duration, files: f.map(x => pairs(x.url, [x.width, x.height])) }; }),
    },
    commons: {
      name: 'Wikimedia Commons', address: words => 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, generator: 'search', gsrnamespace: 6, gsrlimit: 30, gsrsearch: `${words} filetype:video`, prop: 'videoinfo', viprop: 'url|size|mime|extmetadata|derivatives', viurlwidth: 320, viextmetadatafilter: 'License|LicenseShortName|Artist' }),
      read: d => {
        if (d.error) throw Object.assign(new Error('Wikimedia Commons is busy.'), { busy: true });
        return ((d.query || {}).pages || []).filter(p => p.videoinfo).sort((a, b) => a.index - b.index).map(p => {
          const i = p.videoinfo[0], m = i.extmetadata || {}, code = ((m.License || {}).value || '').toLowerCase(), by = (plain((m.Artist || {}).value) || 'unknown').slice(0, 80), licence = LICENCES[code] || (m.LicenseShortName || {}).value || '', name = nice(p.title);
          return { code, name, full: p.title, by, licence, credit: LICENCES[code] ? '' : `"${name}" by ${by}, ${licence}, ${i.descriptionurl}`, link: i.descriptionurl, thumb: i.thumburl, w: i.width || 0, h: i.height || 0, length: i.duration || 0, files: [pairs(i.url, i.size / Math.max(1, i.duration) < 4e6 ? [i.width, i.height] : [])].concat((i.derivatives || []).filter(x => /vp9|mpeg4|h264|webm/.test(x.transcodekey || '')).map(x => pairs(x.src, [x.width, x.height]))) };
        }).filter(x => LICENCES[x.code] || /^cc-by-\d/.test(x.code));
      },
    },
    dareful: { // nature, cities and skies; one plain word finds the most
      name: 'Dareful', address: words => 'https://dareful.com/wp-json/wp/v2/posts?' + new URLSearchParams({ search: words.split(' ').pop(), per_page: 20, _embed: 'wp:featuredmedia' }),
      read: d => (Array.isArray(d) ? d : []).map(p => { const name = nice(p.title.rendered); return { name, by: 'Dareful', licence: 'CC BY 4.0', credit: `"${name}" by Dareful, CC BY 4.0, ${p.link}`, link: p.link, thumb: ((((p._embedded || {})['wp:featuredmedia'] || [])[0]) || {}).source_url, w: 1920, h: 1080, length: 0, page: p.link }; }),
    },
  };
  const last = {}, films = new Map(); // one search at a time for each site, and the same one not twice a day
  async function ask(id, words, form, key) {
    const s = VIDEOS[id], name = [id, words.toLowerCase(), form].join('|'), old = films.get(name); if (old && Date.now() - old.t < 864e5) return old.list;
    for (let more = 2; ; more--) {
      await wait(Math.max(0, (last[id] || 0) + (s.key ? 250 : 900) - Date.now())); last[id] = Date.now();
      try { const list = s.read(JSON.parse(await api.get(s.address(words, form, key), 2e7, 5, undefined, s.head && s.head(key)))).map(x => Object.assign(x, { site: s.name, open: !s.key })); films.set(name, { t: Date.now(), list }); return list; } catch (e) { if (s.key && /40[013]/.test(e.status)) throw Object.assign(new Error(`${s.name} did not accept your key. Copy it again from their site.`), { key: true }); if (!e.busy || !more) throw e; await wait(2500); }
    }
  }
  // Sites with a key first, because they have by far the most. The others are asked only when those found too little
  async function videos(words, form, keys = {}, enough = 3) {
    const out = [], all = Object.keys(VIDEOS); let bad = null; const from = async (...ids) => { for (const r of await Promise.all(ids.map(id => ask(id, words, form, keys[id]).catch(e => e)))) if (Array.isArray(r)) out.push(...r); else if (r.key) throw r; else bad = bad || r; };
    for (const id of all.filter(i => keys[i])) if (out.length < enough) await from(id); if (out.length < enough) await from(...all.filter(i => !VIDEOS[i].key));
    if (!out.length && bad) throw bad; return out;
  }
  // The address of the film itself, for sites that show it on a page
  async function film(x) { if (!x.page) return x; const m = /<a[^>]*href="(https:\/\/stream\.mux\.com\/[\w]+\.m3u8)"[^>]*\bdownload\b/.exec(String(await api.get(x.page, 9e6))); if (!m) throw new Error('This clip has no download.'); x.files = [{ url: m[1], w: 1920, h: 1080 }]; delete x.page; return x; }
  const api = { SITES, VIDEOS, agent, get, search, videos, film };
  root.Online = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
