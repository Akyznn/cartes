// Scans et photos réelles des cartes (index.html et carte.html) :
// bascule visuel officiel / scan recto / verso, et visionneuse plein écran zoomable
const Scan = (() => {
  const style = document.createElement('style');
  style.textContent = `
.seg{display:flex;gap:4px;background:var(--card);border-radius:12px;padding:4px;align-self:center;width:min(340px,100%)}
.seg button{flex:1;height:36px;border:0;border-radius:9px;background:transparent;color:var(--ink);font:500 14px Inter,sans-serif;padding:0 8px;cursor:pointer}
.seg button[aria-pressed=true]{background:var(--ink);color:var(--bg)}
.scanv{align-self:center;width:min(300px,78%);aspect-ratio:63/88;padding:0;border:0;border-radius:4.6%/3.3%;overflow:hidden;background:var(--card);display:grid;place-items:center;cursor:zoom-in;box-shadow:0 30px 60px -20px rgba(0,0,0,.9);height:auto}
.scanv img{width:100%;height:100%;object-fit:contain;display:block}
#zoom{position:fixed;inset:0;z-index:30;background:rgba(0,0,0,.94);overflow:auto;touch-action:pinch-zoom pan-x pan-y;display:flex;align-items:center;justify-content:center}
#zoom img{max-width:100%;max-height:100vh;object-fit:contain;transition:max-width .2s}
#zoom.big{align-items:flex-start;justify-content:flex-start}#zoom.big img{max-width:none;max-height:none;width:220%}
#zoom .x{position:fixed;top:calc(env(safe-area-inset-top) + 12px);right:12px;width:44px;height:44px;border-radius:22px;border:0;background:rgba(255,255,255,.14);color:#fff;font-size:22px;padding:0;cursor:pointer}
#crop{position:fixed;inset:0;z-index:30;background:rgba(10,11,14,.96);overflow-y:auto}
#crop .cw{max-width:460px;margin:0 auto;padding:calc(env(safe-area-inset-top) + 20px) 16px calc(env(safe-area-inset-bottom) + 24px);display:flex;flex-direction:column;gap:12px}
#crop .cimg{display:grid;place-items:center;background:repeating-conic-gradient(#1b1e26 0 25%,#232733 0 50%) 0 0/18px 18px;border-radius:12px;padding:12px;min-height:200px}
#crop .cimg img{max-width:100%;max-height:58vh;display:block;box-shadow:0 10px 30px rgba(0,0,0,.6)}
#crop .cb{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#zoom p{position:fixed;bottom:calc(env(safe-area-inset-bottom) + 12px);left:0;right:0;text-align:center;color:#ccd;font:13px Inter,sans-serif;margin:0;pointer-events:none}`;
  document.head.appendChild(style);

  // Type d'image d'après ses premiers octets (les photos chiffrées ne gardent pas leur type)
  const mime = (b) => b[0] === 0xFF && b[1] === 0xD8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : 'image/webp';
  const url = (bytes) => URL.createObjectURL(new Blob([bytes], { type: mime(bytes) }));

  // Réduit une photo choisie sur le téléphone (2000 px max, JPEG) avant de la chiffrer
  async function prepare(file, max = 2000) {
    const src = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = src; await img.decode();
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9));
      return new Uint8Array(await blob.arrayBuffer());
    } finally { URL.revokeObjectURL(src); }
  }

  // ---------- Recadrage automatique d'un scan ----------
  const loadImg = async (file) => { const u = URL.createObjectURL(file); const img = new Image(); img.src = u; await img.decode(); img._url = u; return img; };
  // Trouve la carte sur le scan : fond estimé sur les bords, seuil d'Otsu, plus grande zone, puis
  // plus petit rectangle orienté qui l'entoure (enveloppe convexe + « pieds à coulisse tournants »)
  function detect(img) {
    const W = img.naturalWidth, H = img.naturalHeight, S = Math.min(1, 700 / Math.max(W, H));
    const w = Math.max(8, Math.round(W * S)), h = Math.max(8, Math.round(H * S));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, w, h);
    const px = cx.getImageData(0, 0, w, h).data;
    // couleur du fond = médiane des pixels du cadre extérieur
    const br = [], bg = [], bb = [];
    const take = (x, y) => { const i = (y * w + x) * 4; br.push(px[i]); bg.push(px[i + 1]); bb.push(px[i + 2]); };
    for (let x = 0; x < w; x++) for (const y of [0, 1, h - 2, h - 1]) take(x, y);
    for (let y = 0; y < h; y++) for (const x of [0, 1, w - 2, w - 1]) take(x, y);
    const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
    const R = med(br), G = med(bg), B = med(bb);
    // seuil = bruit du fond mesuré sur le cadre (98e centile) + marge : tout ce qui s'en écarte appartient à la carte
    const d = new Uint16Array(w * h), N = w * h;
    for (let i = 0; i < N; i++) d[i] = Math.abs(px[i * 4] - R) + Math.abs(px[i * 4 + 1] - G) + Math.abs(px[i * 4 + 2] - B);
    const edge = [];
    for (let x = 0; x < w; x++) edge.push(d[x], d[w + x], d[(h - 2) * w + x], d[(h - 1) * w + x]);
    for (let y = 0; y < h; y++) edge.push(d[y * w], d[y * w + 1], d[y * w + w - 2], d[y * w + w - 1]);
    edge.sort((p, q) => p - q);
    const t = Math.min(140, Math.max(24, edge[Math.floor(edge.length * 0.98)] + 22));
    // plus grande zone connexe au-dessus du seuil
    const lab = new Int32Array(N), q = new Int32Array(N); let bestId = 0, bestN = 0, id = 0;
    for (let s0 = 0; s0 < N; s0++) {
      if (d[s0] <= t || lab[s0]) continue;
      id++; let qh = 0, qt = 0; q[qt++] = s0; lab[s0] = id;
      while (qh < qt) { const p = q[qh++], x = p % w, y = (p / w) | 0;
        if (x > 0 && !lab[p - 1] && d[p - 1] > t) { lab[p - 1] = id; q[qt++] = p - 1; }
        if (x < w - 1 && !lab[p + 1] && d[p + 1] > t) { lab[p + 1] = id; q[qt++] = p + 1; }
        if (y > 0 && !lab[p - w] && d[p - w] > t) { lab[p - w] = id; q[qt++] = p - w; }
        if (y < h - 1 && !lab[p + w] && d[p + w] > t) { lab[p + w] = id; q[qt++] = p + w; } }
      if (qt > bestN) { bestN = qt; bestId = id; }
    }
    if (bestN < N * 0.08) return null;           // rien de la taille d'une carte
    // points du contour (extrêmes de chaque ligne et colonne), puis enveloppe convexe
    const pts = [];
    for (let y = 0; y < h; y++) { let a = -1, b = -1; for (let x = 0; x < w; x++) if (lab[y * w + x] === bestId) { if (a < 0) a = x; b = x; } if (a >= 0) pts.push([a, y + 0.5], [b + 1, y + 0.5]); }
    for (let x = 0; x < w; x++) { let a = -1, b = -1; for (let y = 0; y < h; y++) if (lab[y * w + x] === bestId) { if (a < 0) a = y; b = y; } if (a >= 0) pts.push([x + 0.5, a], [x + 0.5, b + 1]); }
    pts.sort((p, q2) => p[0] - q2[0] || p[1] - q2[1]);
    const cr = (o, a, b2) => (a[0] - o[0]) * (b2[1] - o[1]) - (a[1] - o[1]) * (b2[0] - o[0]);
    const lo = [], hi = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    const hull = lo.slice(0, -1).concat(hi.slice(0, -1));
    // rectangle d'aire minimale : un de ses côtés suit une arête de l'enveloppe
    let rb = null;
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i], b2 = hull[(i + 1) % hull.length], L = Math.hypot(b2[0] - a[0], b2[1] - a[1]); if (L < 1e-6) continue;
      const ux = (b2[0] - a[0]) / L, uy = (b2[1] - a[1]) / L;
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const p of hull) { const u = p[0] * ux + p[1] * uy, v = -p[0] * uy + p[1] * ux; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
      const area = (u1 - u0) * (v1 - v0);
      if (!rb || area < rb.area) rb = { area, ux, uy, u0, u1, v0, v1 };
    }
    let ang = Math.atan2(rb.uy, rb.ux), rw = rb.u1 - rb.u0, rh = rb.v1 - rb.v0;
    const um = (rb.u0 + rb.u1) / 2, vm = (rb.v0 + rb.v1) / 2;
    const cxm = um * rb.ux - vm * rb.uy, cym = um * rb.uy + vm * rb.ux;
    // angle ramené dans ]-45°, 45°]
    while (ang > Math.PI / 4) { ang -= Math.PI / 2; [rw, rh] = [rh, rw]; }
    while (ang <= -Math.PI / 4) { ang += Math.PI / 2; [rw, rh] = [rh, rw]; }
    const ratio = Math.min(rw, rh) / Math.max(rw, rh);
    const touches = rw * rh > w * h * 0.97;
    return { cx: cxm / S, cy: cym / S, w: rw / S, h: rh / S, ang, sure: !touches && ratio > 0.62 && ratio < 0.8 };
  }
  // Redresse et recadre : rot = quarts de tour supplémentaires choisis par l'utilisateur
  function render(img, r, rot = 0, max = 2000) {
    const base = r || { cx: img.naturalWidth / 2, cy: img.naturalHeight / 2, w: img.naturalWidth, h: img.naturalHeight, ang: 0 };
    const inset = r ? 0.004 : 0;                   // grignote un poil pour ne laisser aucun liseré de fond
    let w = base.w * (1 - 2 * inset), h = base.h * (1 - 2 * inset);
    let quarter = rot % 4; if (r && w > h) quarter = (quarter + 1) % 4; // carte en portrait par défaut
    const k = Math.min(1, max / Math.max(w, h));
    const swap = quarter % 2 === 1, cv = document.createElement('canvas');
    cv.width = Math.round((swap ? h : w) * k); cv.height = Math.round((swap ? w : h) * k);
    const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.translate(cv.width / 2, cv.height / 2); x.rotate(quarter * Math.PI / 2); x.scale(k, k); x.rotate(-base.ang); x.translate(-base.cx, -base.cy);
    x.drawImage(img, 0, 0);
    return cv;
  }
  const toBytes = async (cv) => new Uint8Array(await (await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.92))).arrayBuffer());
  // Aperçu avant envoi : recadrage auto / original, rotation ; renvoie les octets JPEG ou null (annulé)
  async function review(file) {
    const img = await loadImg(file);
    let r = null; try { r = detect(img); } catch (e) {}
    let useCrop = !!r, rot = 0;
    const z = document.createElement('div'); z.id = 'crop';
    z.innerHTML = '<div class="cw"><h3 style="margin:0">Aperçu du scan</h3><p class="mute cm" style="margin:0"></p><div class="cimg"><img alt="Aperçu"></div>' +
      '<div class="cb"><button type="button" data-a="mode"></button><button type="button" data-a="rot">↻ Pivoter</button></div>' +
      '<button type="button" class="pri" data-a="ok">Envoyer ce scan</button><button type="button" data-a="no">Annuler</button></div>';
    document.body.appendChild(z);
    const im = z.querySelector('img'); let url = '';
    const draw = () => {
      const cv = render(img, useCrop ? r : null, rot, 900);
      cv.toBlob((b) => { if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); im.src = url; }, 'image/jpeg', 0.85);
      z.querySelector('[data-a=mode]').textContent = useCrop ? 'Garder l’original' : 'Recadrage auto';
      z.querySelector('[data-a=mode]').disabled = !r;
      const dv = r ? Math.abs(r.ang * 180 / Math.PI) : 0, deg = dv.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
      z.querySelector('.cm').textContent = !r ? 'Carte non détectée (le fond touche la carte ou manque de contraste) : le scan sera envoyé tel quel.'
        : useCrop ? 'Carte détectée, recadrée bord à bord' + (dv >= 0.1 ? ' et redressée de ' + deg + '°' : '') + '.' + (r.sure ? '' : ' Vérifie le résultat : la forme trouvée ne ressemble pas tout à fait à une carte.')
        : 'Original, sans recadrage.';
    };
    draw();
    const res = await new Promise((done) => z.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'mode') { useCrop = !useCrop; rot = 0; draw(); }
      else if (a === 'rot') { rot = (rot + 1) % 4; draw(); }
      else done(a);
    }));
    let out = null;
    if (res === 'ok') out = await toBytes(render(img, useCrop ? r : null, rot, 2000));
    z.remove(); if (url) URL.revokeObjectURL(url); URL.revokeObjectURL(img._url);
    return out;
  }

  function zoom(u, alt) {
    const z = document.createElement('div'); z.id = 'zoom';
    z.innerHTML = '<img alt=""><button class="x" aria-label="Fermer">×</button><p>Touche l’image pour zoomer</p>';
    z.querySelector('img').src = u; z.querySelector('img').alt = alt || 'Scan';
    z.querySelector('img').addEventListener('click', () => z.classList.toggle('big'));
    const close = () => { z.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    z.querySelector('.x').addEventListener('click', close);
    document.addEventListener('keydown', esc);
    document.body.appendChild(z);
  }

  // Emplacements attendus : #vOff (visuel officiel), #vScan (vide), #scanSeg (vide)
  // load(side) → Promise<url> déchiffre à la demande ; sides = ['recto','verso'] présents
  function mount(sides, load, hasOfficial = true, one = 'Mon scan') {
    const seg = document.getElementById('scanSeg'), off = document.getElementById('vOff'), sc = document.getElementById('vScan');
    if (!seg || !sides.length) return;
    const opts = [...(hasOfficial ? [['off', 'Visuel officiel']] : []), ...sides.map((s) => [s, sides.length > 1 ? (s === 'recto' ? 'Scan recto' : 'Scan verso') : one])];
    seg.className = 'seg'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Affichage');
    seg.innerHTML = opts.map(([v, l], n) => '<button type="button" data-v="' + v + '" aria-pressed="' + (n === 0) + '">' + l + '</button>').join('');
    const pick = async (v) => {
      seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));
      if (off) off.classList.toggle('hide', v !== 'off');
      sc.classList.toggle('hide', v === 'off');
      if (v === 'off') return;
      sc.innerHTML = '<p class="mute" style="text-align:center">Déchiffrement du scan…</p>';
      try {
        const u = await load(v);
        if (seg.querySelector('[aria-pressed=true]')?.dataset.v !== v) return;
        sc.innerHTML = '<button type="button" class="scanv" aria-label="Agrandir le scan"><img alt="Scan ' + v + '"></button><p class="mute" style="margin:0;text-align:center">Touche le scan pour l’agrandir</p>';
        sc.querySelector('img').src = u;
        sc.querySelector('.scanv').addEventListener('click', () => zoom(u, 'Scan ' + v));
      } catch (e) { sc.innerHTML = '<p class="err" style="text-align:center">Scan illisible pour l’instant (réessaie dans une minute s’il vient d’être ajouté).</p>'; }
    };
    seg.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) pick(b.dataset.v); });
    if (!hasOfficial) pick(sides[0]);
  }
  return { mime, url, prepare, zoom, mount, review, detect, render, loadImg };
})();
