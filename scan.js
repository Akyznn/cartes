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
    const lab = new Int32Array(N), q = new Int32Array(N); let bestId = 0, bestN = 0, bestBox = 0, id = 0;
    for (let s0 = 0; s0 < N; s0++) {
      if (d[s0] <= t || lab[s0]) continue;
      id++; let qh = 0, qt = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; q[qt++] = s0; lab[s0] = id;
      while (qh < qt) { const p = q[qh++], x = p % w, y = (p / w) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && !lab[p - 1] && d[p - 1] > t) { lab[p - 1] = id; q[qt++] = p - 1; }
        if (x < w - 1 && !lab[p + 1] && d[p + 1] > t) { lab[p + 1] = id; q[qt++] = p + 1; }
        if (y > 0 && !lab[p - w] && d[p - w] > t) { lab[p - w] = id; q[qt++] = p - w; }
        if (y < h - 1 && !lab[p + w] && d[p + w] > t) { lab[p + w] = id; q[qt++] = p + w; } }
      // zone retenue = la plus encombrante (le fin bord d'une carte claire l'emporte sur son illustration pleine)
      const box = qt < 20 ? 0 : (x1 - x0 + 1) * (y1 - y0 + 1);
      if (box > bestBox) { bestBox = box; bestN = qt; bestId = id; }
    }
    if (!bestId) return null;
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
    // surface contenue dans le contour (l'intérieur clair d'une carte peut se confondre avec le fond)
    let ha = 0; for (let i = 0; i < hull.length; i++) { const p = hull[i], n2 = hull[(i + 1) % hull.length]; ha += p[0] * n2[1] - n2[0] * p[1]; }
    if (Math.abs(ha) / 2 < N * 0.06) return null;   // rien de la taille d'une carte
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
    const quad = fitQuad(pts, cxm, cym, rw, rh, ang);
    return { cx: cxm / S, cy: cym / S, w: rw / S, h: rh / S, ang, sure: !touches && ratio > 0.55 && ratio < 0.85,
      quad: quad && quad.map(([x, y]) => [x / S, y / S]), persp: quad ? quadSkew(quad, rw, rh) : 0 };
  }
  // Photo prise de biais : la carte apparaît en trapèze. On répartit les points du contour entre les 4 côtés
  // du rectangle trouvé, on ajuste une droite par côté (en ignorant les coins arrondis), et les intersections
  // donnent les 4 vrais coins (haut-gauche, haut-droit, bas-droit, bas-gauche)
  function fitQuad(pts, cx, cy, rw, rh, ang) {
    const ux = Math.cos(ang), uy = Math.sin(ang), vx = -uy, vy = ux, tol = 0.07 * Math.min(rw, rh);
    const sides = [[], [], [], []]; // haut, droite, bas, gauche
    for (const [px, py] of pts) {
      const dx = px - cx, dy = py - cy, pu = dx * ux + dy * uy, pv = dx * vx + dy * vy;
      const ds = [Math.abs(pv + rh / 2), Math.abs(pu - rw / 2), Math.abs(pv - rh / 2), Math.abs(pu + rw / 2)];
      const k = ds.indexOf(Math.min(...ds));
      if (ds[k] > tol) continue;
      const along = k % 2 === 0 ? Math.abs(pu) / (rw / 2) : Math.abs(pv) / (rh / 2);
      if (along > 0.84) continue;                  // loin des coins arrondis
      sides[k].push([px, py]);
    }
    const fit = (P) => {
      let use = P;
      for (let it = 0; it < 3; it++) {
        if (use.length < 6) return null;
        let mx = 0, my = 0; for (const p of use) { mx += p[0]; my += p[1]; } mx /= use.length; my /= use.length;
        let a = 0, b = 0, c = 0; for (const p of use) { const x = p[0] - mx, y = p[1] - my; a += x * x; b += x * y; c += y * y; }
        const th = 0.5 * Math.atan2(2 * b, a - c), dx = Math.cos(th), dy = Math.sin(th);
        const res = use.map((p) => Math.abs((p[0] - mx) * dy - (p[1] - my) * dx));
        const med = [...res].sort((p, q) => p - q)[res.length >> 1];
        const keep = use.filter((p, i) => res[i] <= 2.5 * med + 0.75);
        if (it === 2 || keep.length === use.length) return { mx, my, dx, dy };
        use = keep;
      }
    };
    const L = sides.map(fit);
    if (L.some((l) => !l)) return null;
    const meet = (a, b) => {
      const det = a.dx * b.dy - a.dy * b.dx; if (Math.abs(det) < 1e-6) return null;
      const t = ((b.mx - a.mx) * b.dy - (b.my - a.my) * b.dx) / det;
      return [a.mx + t * a.dx, a.my + t * a.dy];
    };
    const q = [meet(L[0], L[3]), meet(L[0], L[1]), meet(L[2], L[1]), meet(L[2], L[3])];
    if (q.some((p) => !p)) return null;
    // garde-fou : chaque coin doit rester près du coin correspondant du rectangle
    const rc = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + a * rw / 2 * ux + b * rh / 2 * vx, cy + a * rw / 2 * uy + b * rh / 2 * vy]);
    const diag = Math.hypot(rw, rh);
    if (q.some((p, i) => Math.hypot(p[0] - rc[i][0], p[1] - rc[i][1]) > 0.12 * diag)) return null;
    return q;
  }
  // Écart entre le trapèze et un rectangle : rapport des côtés opposés (0 = parfaitement de face)
  function quadSkew(q, rw, rh) {
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const top = d(q[0], q[1]), bot = d(q[3], q[2]), le = d(q[0], q[3]), ri = d(q[1], q[2]);
    return Math.max(Math.abs(top - bot) / Math.max(top, bot), Math.abs(le - ri) / Math.max(le, ri));
  }
  // Homographie du carré unité vers un quadrilatère (coins dans l'ordre HG, HD, BD, BG)
  function homography(q) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
    const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
    return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
  }
  // Pixels sources gardés pour la redresse (réduits si l'image dépasse la limite des canvas iOS)
  function sourcePixels(img) {
    if (img._px) return img._px;
    const W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, 4096 / Math.max(W, H), Math.sqrt(16e6 / (W * H)));
    const cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, cv.width, cv.height);
    img._px = { k, w: cv.width, h: cv.height, d: x.getImageData(0, 0, cv.width, cv.height).data };
    return img._px;
  }
  // Remet la carte à plat : chaque pixel de sortie va chercher sa couleur dans le trapèze (interpolation bilinéaire)
  function warp(img, quad, sure, max) {
    const src = sourcePixels(img), q = quad.map(([x, y]) => [x * src.k, y * src.k]);
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let qw = (d(q[0], q[1]) + d(q[3], q[2])) / 2, qh = (d(q[0], q[3]) + d(q[1], q[2])) / 2;
    let Q = q;
    if (qw > qh) { Q = [q[3], q[0], q[1], q[2]]; [qw, qh] = [qh, qw]; }   // carte en portrait
    if (sure) qw = qh * 63 / 88;                                           // format réel d'une carte
    const k = Math.min(1, max / qh), W = Math.max(8, Math.round(qw * k)), H = Math.max(8, Math.round(qh * k));
    const [a, b, c, dd, e, f, g, h] = homography(Q), ins = 0.004;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'), out = ctx.createImageData(W, H), o = out.data, s = src.d, sw = src.w, sh = src.h;
    for (let y = 0; y < H; y++) {
      const v = ins + (y + 0.5) / H * (1 - 2 * ins);
      for (let x = 0; x < W; x++) {
        const u = ins + (x + 0.5) / W * (1 - 2 * ins), z = g * u + h * v + 1;
        let X = (a * u + b * v + c) / z - 0.5, Y = (dd * u + e * v + f) / z - 0.5;
        if (X < 0) X = 0; if (Y < 0) Y = 0; if (X > sw - 1.001) X = sw - 1.001; if (Y > sh - 1.001) Y = sh - 1.001;
        const x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0, i = (y0 * sw + x0) * 4, j = i + sw * 4, p = (y * W + x) * 4;
        for (let ch = 0; ch < 3; ch++) {
          const t = s[i + ch] + (s[i + 4 + ch] - s[i + ch]) * fx, bt = s[j + ch] + (s[j + 4 + ch] - s[j + ch]) * fx;
          o[p + ch] = t + (bt - t) * fy;
        }
        o[p + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
    return cv;
  }
  const turn = (cv, quarter) => {
    if (!quarter) return cv;
    const r = document.createElement('canvas'), sw = quarter % 2 === 1;
    r.width = sw ? cv.height : cv.width; r.height = sw ? cv.width : cv.height;
    const x = r.getContext('2d'); x.translate(r.width / 2, r.height / 2); x.rotate(quarter * Math.PI / 2); x.drawImage(cv, -cv.width / 2, -cv.height / 2);
    return r;
  };
  // Redresse et recadre : rot = quarts de tour supplémentaires choisis par l'utilisateur
  function render(img, r, rot = 0, max = 2000) {
    if (r && r.quad) { try { return turn(warp(img, r.quad, r.sure, max), rot % 4); } catch (e) {} }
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
        : useCrop ? 'Carte détectée, recadrée bord à bord' + (dv >= 0.1 ? ', redressée de ' + deg + '°' : '') + (r.persp > 0.01 ? ', perspective corrigée' : '') + '.' + (r.sure ? '' : ' Vérifie le résultat : la forme trouvée ne ressemble pas tout à fait à une carte.')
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
  return { mime, url, prepare, zoom, mount, review, detect, render, loadImg, warp };
})();
