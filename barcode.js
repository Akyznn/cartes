// Codes-barres Code 128 : création (pour les étiquettes) et lecture par la caméra dans l'app
const Bar = (() => {
  // Table officielle des 107 motifs (largeurs barre/espace alternées, en modules)
  const P = '212222,222122,222221,121223,121322,131222,122213,122312,132212,221213,221312,231212,112232,122132,122231,113222,123122,123221,223211,221132,221231,213212,223112,312131,311222,321122,321221,312212,322112,322211,212123,212321,232121,111323,131123,131321,112313,132113,132311,211313,231113,231311,112133,112331,132131,113123,113321,133121,313121,211331,231131,213113,213311,213131,311123,311321,331121,312113,312311,332111,314111,221411,431111,111224,111422,121124,121421,141122,141221,112214,112412,122114,122411,142112,142211,241211,221114,413111,241112,134111,111242,121142,121241,114212,124112,124211,411212,421112,421211,212141,214121,412121,111143,111341,131141,114113,114311,411113,411311,113141,114131,311141,411131,211412,211214,211232,2331112'.split(',');
  const PAT = P.map((p) => [...p].map(Number));
  // ---------- Création ----------
  // Encode une suite de chiffres (longueur paire) en jeu C : 2 chiffres par motif
  function encode(digits) {
    const vals = [105];
    for (let i = 0; i < digits.length; i += 2) vals.push(Number(digits.slice(i, i + 2)));
    let sum = vals[0]; for (let i = 1; i < vals.length; i++) sum += vals[i] * i;
    vals.push(sum % 103, 106);
    return vals.flatMap((v) => PAT[v]);          // largeurs, en commençant par une barre
  }
  // Code de fiche (6 premiers caractères hexadécimaux de l'id) ⇄ 8 chiffres
  const digitsOf = (id) => {
    const h = String(id).slice(0, 6).toLowerCase();
    if (/^[0-9a-f]{6}$/.test(h)) return String(parseInt(h, 16)).padStart(8, '0');
    // identifiant non hexadécimal : empreinte FNV-1a sur 8 chiffres
    let x = 0x811c9dc5; for (const ch of String(id)) { x ^= ch.charCodeAt(0); x = Math.imul(x, 0x01000193) >>> 0; }
    return String(x % 1e8).padStart(8, '0');
  };
  const hexOf = (digits) => Number(digits).toString(16).padStart(6, '0');
  const modules = (w) => w.reduce((s, x) => s + x, 0);
  // SVG (affichage) : quiet = zone blanche de chaque côté, en modules
  function svg(digits, h = 60, quiet = 10) {
    const w = encode(digits), n = modules(w) + 2 * quiet; let x = quiet, d = '';
    w.forEach((v, i) => { if (i % 2 === 0) d += 'M' + x + ' 0h' + v + 'v' + h + 'h-' + v + 'z'; x += v; });
    return '<svg viewBox="0 0 ' + n + ' ' + h + '" preserveAspectRatio="none" shape-rendering="crispEdges"><rect width="' + n + '" height="' + h + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }
  // Dessin sur un canvas (imprimante thermique) : x, y, largeur, hauteur en px, sans zone blanche
  function draw(ctx, digits, x, y, width, height) {
    const w = encode(digits), m = width / modules(w); let p = x;
    ctx.fillStyle = '#000';
    w.forEach((v, i) => { if (i % 2 === 0) ctx.fillRect(Math.round(p), y, Math.round(p + v * m) - Math.round(p), height); p += v * m; });
  }
  // Barres pour le PDF : liste [début, largeur] en fraction de la largeur totale
  function bars(digits) { const w = encode(digits), n = modules(w), out = []; let p = 0; w.forEach((v, i) => { if (i % 2 === 0) out.push([p / n, v / n]); p += v; }); return out; }

  // ---------- Lecture ----------
  const START = { 103: 'A', 104: 'B', 105: 'C' };
  // Décode une suite de longueurs alternées commençant par un BLANC (r[0]) : les barres sont aux indices impairs
  function decodeRuns(r) {
    const best = (o, n) => {
      const tot = r.slice(o, o + n).reduce((a, b) => a + b, 0), u = tot / (n === 7 ? 13 : 11);
      let bi = -1, bd = 99;
      for (let k = 0; k < 107; k++) { const p = PAT[k]; if (p.length !== n) continue; let d = 0; for (let j = 0; j < n; j++) d += Math.abs(r[o + j] / u - p[j]); if (d < bd) { bd = d; bi = k; } }
      return { v: bi, d: bd, u };
    };
    for (let s = 1; s + 6 <= r.length; s += 2) {
      const st = best(s, 6);
      if (st.v < 103 || st.v > 105 || st.d > 1.6 || st.u < 1) continue;
      if (r[s - 1] < 3 * st.u) continue;                       // blanc avant le départ
      const vals = [st.v]; let o = s + 6, ok = false;
      while (o + 6 <= r.length) {
        if (o + 7 <= r.length) { const sp = best(o, 7); if (sp.v === 106 && sp.d < 2 && Math.abs(sp.u - st.u) < st.u * 0.35) { ok = true; break; } }
        const g = best(o, 6);
        if (g.v < 0 || g.v > 105 || g.d > 1.8 || Math.abs(g.u - st.u) > st.u * 0.35) break;
        vals.push(g.v); o += 6;
      }
      if (!ok || vals.length < 3) continue;
      let sum = vals[0]; for (let i = 1; i < vals.length - 1; i++) sum += vals[i] * i;
      if (sum % 103 !== vals[vals.length - 1]) continue;
      let set = START[vals[0]], out = '';
      for (const v of vals.slice(1, -1)) {
        if (set === 'C') { if (v < 100) out += String(v).padStart(2, '0'); else if (v === 100) set = 'B'; else if (v === 101) set = 'A'; }
        else if (v === 99) set = 'C'; else if (v === 100 && set === 'A') set = 'B'; else if (v === 101 && set === 'B') set = 'A';
        else if (v < 96) out += set === 'B' ? String.fromCharCode(v + 32) : String.fromCharCode(v < 64 ? v + 32 : v - 64);
      }
      return out;
    }
    return null;
  }
  // Une ligne de luminances → texte ou null (seuil local, lecture dans les deux sens)
  function decodeLine(L) {
    const n = L.length, rad = Math.max(8, n >> 5), thr = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      let lo = 255, hi = 0; const a = Math.max(0, i - rad), b = Math.min(n - 1, i + rad);
      for (let j = a; j <= b; j += 2) { const v = L[j]; if (v < lo) lo = v; if (v > hi) hi = v; }
      thr[i] = hi - lo < 28 ? -1 : (lo + hi) >> 1;
    }
    const runs = []; let cur = false, len = 0;   // on commence par du blanc (longueur 0 si l'image commence par une barre)
    for (let i = 0; i < n; i++) {
      const dark = thr[i] >= 0 && L[i] < thr[i];
      if (dark === cur) len++; else { runs.push(len); cur = dark; len = 1; }
    }
    runs.push(len);
    if (!cur) runs.reverse(); else { runs.push(0); runs.reverse(); }   // version inversée : commence aussi par du blanc
    const fwd = [...runs].reverse();
    return decodeRuns(fwd) || decodeRuns(runs);
  }
  // Image (ImageData) → texte : plusieurs lignes horizontales autour du centre
  function decodeImage(img, band = 0.5) {
    const { width: w, height: h, data } = img, L = new Uint8Array(w);
    const rows = []; for (let k = 0; k < 15; k++) rows.push(Math.round(h * (0.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * band / 15)));
    for (const y of rows) {
      if (y < 0 || y >= h) continue;
      for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; L[x] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8; }
      const t = decodeLine(L); if (t) return t;
    }
    return null;
  }

  // ---------- Scanner (caméra) ----------
  async function scan(onCode) {
    const z = document.createElement('div'); z.id = 'barscan';
    z.innerHTML = '<video playsinline muted autoplay></video><div class="frame"><i></i></div>' +
      '<p class="hint">Place le code-barres dans le cadre, bien à plat</p>' +
      '<form class="man"><input inputmode="text" autocomplete="off" placeholder="ou tape le code (ex. 35CACF)" aria-label="Code"><button>OK</button></form>' +
      '<button type="button" class="x" aria-label="Fermer">×</button>';
    document.body.appendChild(z);
    const video = z.querySelector('video'), hint = z.querySelector('.hint');
    let stream = null, stop = false, last = null;
    const close = () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); z.remove(); };
    z.querySelector('.x').addEventListener('click', close);
    z.querySelector('.man').addEventListener('submit', (e) => { e.preventDefault(); const v = z.querySelector('.man input').value.trim(); if (v) { close(); onCode(v); } });
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch (e) { hint.textContent = 'Caméra indisponible (' + (e.name === 'NotAllowedError' ? 'accès refusé : autorise la caméra pour ce site dans Réglages > Safari' : e.message) + '). Tu peux taper le code.'; return; }
    video.srcObject = stream; await video.play().catch(() => {});
    const native = 'BarcodeDetector' in window ? await BarcodeDetector.getSupportedFormats().then((f) => f.includes('code_128') ? new BarcodeDetector({ formats: ['code_128'] }) : null).catch(() => null) : null;
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    const tick = async () => {
      if (stop) return;
      const vw = video.videoWidth, vh = video.videoHeight;
      if (vw) {
        let code = null;
        if (native) { try { const r = await native.detect(video); code = r[0]?.rawValue || null; } catch (e) {} }
        if (!code) {
          // bande centrale (celle du cadre), en pleine résolution horizontale jusqu'à 1600 px
          const k = Math.min(1, 1600 / vw), bw = Math.round(vw * k), bh = Math.round(vh * 0.3 * k);
          cv.width = bw; cv.height = bh;
          ctx.drawImage(video, 0, vh * 0.35, vw, vh * 0.3, 0, 0, bw, bh);
          code = decodeImage(ctx.getImageData(0, 0, bw, bh), 0.9);
        }
        // deux lectures identiques de suite : pas de faux positif
        if (code && code === last) { close(); onCode(code); return; }
        last = code;
      }
      setTimeout(tick, 60);
    };
    tick();
  }
  return { encode, digitsOf, hexOf, svg, draw, bars, decodeLine, decodeImage, scan, modules };
})();
