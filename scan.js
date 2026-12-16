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
#crop{position:fixed;inset:0;z-index:30;background:#0b0c10;overflow-y:auto}
#crop .cw{max-width:460px;margin:0 auto;padding:calc(env(safe-area-inset-top) + 20px) 16px calc(env(safe-area-inset-bottom) + 24px);display:flex;flex-direction:column;gap:12px}
#crop .cimg{display:grid;place-items:center;background:repeating-conic-gradient(#1b1e26 0 25%,#232733 0 50%) 0 0/18px 18px;border-radius:12px;padding:12px;min-height:200px}
#crop .cimg img{max-width:100%;max-height:58vh;display:block;box-shadow:0 10px 30px rgba(0,0,0,.6)}
#crop .cb{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.cent{display:flex;flex-direction:column;gap:10px;background:var(--card);border-radius:14px;padding:14px}
.crow{display:grid;grid-template-columns:52px 1fr 1fr;gap:8px 12px;align-items:center;font-size:14px}
.crow span{display:flex;flex-direction:column;gap:4px;color:var(--mute);font-size:12px}.crow em{font-style:normal;color:var(--ink);font-size:15px;font-weight:600}
.crow small{grid-column:1/-1;font-size:12px}
.cbar{position:relative;height:6px;border-radius:3px;background:linear-gradient(90deg,#7ee0a1 0 10%,#e8c45a 10% 30%,#ff9b8a 30%);overflow:visible}
.cbar i{position:absolute;top:-3px;width:3px;height:12px;border-radius:2px;background:var(--ink);transform:translateX(-1px)}
.cgr{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.cgr div{display:flex;flex-direction:column;gap:2px;background:#232733;border-radius:10px;padding:10px}
.cgr b{font-family:'Space Grotesk',sans-serif;font-size:19px;color:var(--acc)}.cgr small{font-size:11.5px}.cgr span{font-size:12px}
#cadj{position:fixed;inset:0;z-index:30;background:#0b0c10;overflow-y:auto}
#cadj .cw{max-width:460px;margin:0 auto;padding:calc(env(safe-area-inset-top) + 20px) 16px calc(env(safe-area-inset-bottom) + 24px);display:flex;flex-direction:column;gap:12px}
#cadj .ctop{text-align:center;font-size:16px}
#cadj .cbox{position:relative;align-self:center;width:min(100%,380px);touch-action:none;user-select:none;-webkit-user-select:none}
#cadj .cbox img{width:100%;display:block;pointer-events:none}
#cadj .ln{position:absolute;background:transparent}
#cadj .ln::after{content:'';position:absolute;background:#F5C542;box-shadow:0 0 0 1px rgba(0,0,0,.6)}
#cadj .ln[data-s=g],#cadj .ln[data-s=d]{top:0;bottom:0;width:28px;cursor:ew-resize}#cadj .ln[data-s=g]{margin-left:-14px}#cadj .ln[data-s=d]{margin-right:-14px}
#cadj .ln[data-s=g]::after,#cadj .ln[data-s=d]::after{left:13px;top:0;bottom:0;width:2px}
#cadj .ln[data-s=h],#cadj .ln[data-s=b]{left:0;right:0;height:28px;cursor:ns-resize}#cadj .ln[data-s=h]{margin-top:-14px}#cadj .ln[data-s=b]{margin-bottom:-14px}
#cadj .ln[data-s=h]::after,#cadj .ln[data-s=b]::after{top:13px;left:0;right:0;height:2px}
#cadj .ln.on::after{background:#7ee0a1}
#cadj .cnudge{display:grid;grid-template-columns:64px 1fr 64px;gap:8px;align-items:center;text-align:center}
#cadj .cnudge button{font-size:22px}
#cadj .cb{display:grid;grid-template-columns:1fr 1fr;gap:8px}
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
    // masque nettoyé par ouverture (érosion puis dilatation, rayon 2 px) : efface les traînées fines
    // d'un fond texturé (tissu, bois) collées au bord de la carte, sans toucher à la carte elle-même
    let mk = new Uint8Array(N); for (let i = 0; i < N; i++) mk[i] = d[i] > t ? 1 : 0;
    const pass = (src, horiz, keep) => {   // keep=1 : érosion (tous voisins à 1), keep=0 : dilatation (un voisin à 1)
      const out = new Uint8Array(N), r = 2;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let v = keep;
        for (let k = -r; k <= r && v === keep; k++) {
          const xx = horiz ? x + k : x, yy = horiz ? y : y + k;
          const s2 = xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : src[yy * w + xx];
          if (keep ? !s2 : s2) v = 1 - keep;
        }
        out[y * w + x] = v;
      }
      return out;
    };
    mk = pass(pass(pass(pass(mk, true, 1), false, 1), true, 0), false, 0);
    for (let i = 0; i < N; i++) if (!mk[i]) d[i] = 0;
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
    if (res === 'ok') out = { bytes: await toBytes(render(img, useCrop ? r : null, rot, 2000)), cropped: useCrop && !!r };
    z.remove(); if (url) URL.revokeObjectURL(url); URL.revokeObjectURL(img._url);
    return out;
  }

  // ---------- Centrage ----------
  // Mesure les 4 bordures d'une carte recadrée bord à bord : on part de chaque bord vers l'intérieur
  // et on cherche où la couleur quitte celle de la bordure, sur des dizaines de lignes (médiane = robuste).
  // inset : part grignotée de chaque côté au recadrage (0,4 %), rajoutée pour ne pas fausser les ratios.
  // Renvoie les largeurs en fraction de la largeur (g, d) ou de la hauteur (h, b) de la carte.
  function measure(img, inset = 0) {
    const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height, k = Math.min(1, 1000 / Math.max(W0, H0));
    const W = Math.round(W0 * k), H = Math.round(H0 * k), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, W, H);
    const px = cx.getImageData(0, 0, W, H).data;
    const res = {}, conf = {};
    for (const side of ['g', 'd', 'h', 'b']) {
      const horiz = side === 'g' || side === 'd', D = horiz ? W : H, A = horiz ? H : W;
      const at = (p, a) => { const x = horiz ? (side === 'g' ? p : W - 1 - p) : a, y = horiz ? a : (side === 'h' ? p : H - 1 - p); return (y * W + x) * 4; };
      const lines = []; for (let n = 0; n < 61; n++) lines.push(Math.round(A * (0.2 + 0.6 * n / 60)));
      // couleur de la bordure : médiane d'une bande à 1,2–2,4 % du bord
      const cr = [], cg = [], cb = [];
      for (const a of lines) for (let p = Math.round(D * 0.012); p <= Math.round(D * 0.024); p++) { const i = at(p, a); cr.push(px[i]); cg.push(px[i + 1]); cb.push(px[i + 2]); }
      const med = (v) => v.sort((x, y) => x - y)[v.length >> 1];
      const R = med([...cr]), G = med([...cg]), B = med([...cb]);
      const dist = (i) => Math.abs(px[i] - R) + Math.abs(px[i + 1] - G) + Math.abs(px[i + 2] - B);
      const noise = med(cr.map((_, j) => Math.abs(cr[j] - R) + Math.abs(cg[j] - G) + Math.abs(cb[j] - B)));
      const T = Math.max(36, noise * 4 + 12);
      const found = [];
      for (const a of lines) {
        let run = 0;
        for (let p = Math.round(D * 0.012); p < Math.round(D * 0.22); p++) {
          if (dist(at(p, a)) > T) { if (++run === 3) { found.push(p - 2); break; } } else run = 0;
        }
      }
      if (found.length < lines.length * 0.4) { res[side] = null; conf[side] = 0; continue; }
      found.sort((x, y) => x - y);
      const m = found[found.length >> 1], mad = med(found.map((f) => Math.abs(f - m)));
      res[side] = (m / D) * (1 - 2 * inset) + inset;
      conf[side] = Math.max(0, Math.min(1, (found.length / lines.length) * (1 - mad / Math.max(2, m * 0.25))));
    }
    if (Object.values(res).some((v) => v == null)) return null;
    return { ...res, sure: Math.min(...Object.values(conf)) > 0.5 };
  }
  // Ratio « côté le plus large / côté le plus étroit », en % du plus large (ex. 55 pour 55/45)
  const pct = (a, b) => (Math.max(a, b) / (a + b)) * 100;
  const ratios = (m) => m && { lr: pct(m.g, m.d), tb: pct(m.h, m.b) };
  // Barèmes de centrage (axe le plus décentré ; bgs95 = l'autre axe doit être à 50/50)
  // Sources : PSA (10 officiel, 9 et 8 approximatifs), Beckett grading scale, CGC Cards grading scale
  const SCALES = [
    { name: 'PSA', steps: [['10', 55, 75], ['9', 60, 90], ['8', 65, 90], ['7', 70, 90], ['6', 80, 90], ['5', 85, 90]] },
    { name: 'BGS', note: 'sous-note centrage', steps: [['10', 51, 60, 51], ['9.5', 55, 60, 51], ['9', 55, 70], ['8.5', 60, 80], ['8', 65, 90], ['7.5', 70, 95], ['7', 75, 95]] },
    { name: 'CGC', steps: [['Pristine 10', 51, 51], ['Gem Mint 10', 55, 75], ['Mint 9', 60, 90], ['NM/Mint 8', 65, 90]] },
  ];
  // Meilleure note atteignable au centrage ; « limite » si on est à moins de 1 point d'un seuil
  function grades(front, back) {
    const f = ratios(front), b = ratios(back);
    if (!f) return [];
    const fw = Math.max(f.lr, f.tb), fb = Math.min(f.lr, f.tb), bw = b ? Math.max(b.lr, b.tb) : null;
    return SCALES.map((sc) => {
      const ok = (st) => fw <= st[1] && (bw == null || bw <= st[2]) && (st[3] == null || fb <= st[3]);
      const i = sc.steps.findIndex(ok);
      if (i < 0) return { name: sc.name, note: sc.note, grade: 'sous ' + sc.steps[sc.steps.length - 1][0], close: false };
      const st = sc.steps[i], margin = Math.min(st[1] - fw, bw == null ? 99 : st[2] - bw, st[3] == null ? 99 : st[3] - fb);
      const prev = sc.steps[i - 1];
      const near = prev && Math.min(fw - prev[1] > 0 ? fw - prev[1] : 99, bw != null && bw - prev[2] > 0 ? bw - prev[2] : 99, prev[3] != null && fb - prev[3] > 0 ? fb - prev[3] : 99);
      return { name: sc.name, note: sc.note, grade: st[0], close: margin < 1, near: near != null && near < 1 ? prev[0] : null };
    });
  }
  const fmt = (v) => Math.round(v) + '/' + (100 - Math.round(v));
  // Bloc HTML du centrage (recto obligatoire, verso facultatif)
  function centeringHTML(front, back) {
    const f = ratios(front), b = ratios(back), g = grades(front, back);
    const bar = (v) => '<span class="cbar"><i style="left:' + (v - 50) * 2 + '%"></i></span>';
    const row = (lab, r, m) => r ? '<div class="crow"><b>' + lab + '</b><span>G/D <em>' + fmt(r.lr) + '</em>' + bar(r.lr) + '</span><span>H/B <em>' + fmt(r.tb) + '</em>' + bar(r.tb) + '</span>' + (m && !m.sure ? '<small class="down">mesure incertaine</small>' : '') + '</div>' : '';
    return '<div class="cent">' + row('Recto', f, front) + (b ? row('Verso', b, back) : '<p class="mute" style="margin:0;font-size:13px">Verso non scanné : estimation sur le recto seul.</p>') +
      '<div class="cgr">' + g.map((x) => '<div><span class="mute">' + x.name + (x.note ? ' <small>(' + x.note + ')</small>' : '') + '</span><b>' + x.grade + '</b>' +
        (x.close ? '<small class="down">à la limite</small>' : x.near ? '<small class="mute">' + x.near + ' à moins de 1 pt</small>' : '') + '</div>').join('') + '</div>' +
      '<p class="mute" style="margin:0;font-size:12.5px">Meilleure note possible <b>pour le centrage seulement</b> : coins, tranches et surface comptent aussi. Mesure sur ta photo, précise à environ ±1 point.</p></div>';
  }
  // Écran d'ajustement : 4 lignes à placer sur l'intérieur des bordures (glisser, ou sélectionner puis − / +)
  function adjust(url, m0, auto, onSave) {
    let m = { ...m0 }, sel = 'g';
    const z = document.createElement('div'); z.id = 'cadj';
    z.innerHTML = '<div class="cw"><h3 style="margin:0">Mesure du centrage</h3><p class="mute" style="margin:0;font-size:13px">Place chaque ligne jaune sur le bord intérieur de la bordure. Glisse-la, ou touche-la puis affine avec − / +.</p>' +
      '<div class="ctop"></div><div class="cbox"><img alt="Scan"><div class="ln" data-s="g"></div><div class="ln" data-s="d"></div><div class="ln" data-s="h"></div><div class="ln" data-s="b"></div></div>' +
      '<div class="cnudge"><button type="button" data-n="-1">−</button><span class="cs"></span><button type="button" data-n="1">+</button></div>' +
      '<div class="cb"><button type="button" data-a="auto">Mesure auto</button><button type="button" data-a="close">Fermer</button></div>' + (onSave ? '<button type="button" class="pri" data-a="save">Enregistrer ces mesures</button>' : '') + '</div>';
    document.body.appendChild(z);
    const box = z.querySelector('.cbox'), img = z.querySelector('img'); img.src = url;
    const NAMES = { g: 'gauche', d: 'droite', h: 'haut', b: 'bas' };
    const draw = () => {
      for (const ln of z.querySelectorAll('.ln')) {
        const s2 = ln.dataset.s, v = m[s2] * 100;
        ln.style.cssText = s2 === 'g' ? 'left:' + v + '%' : s2 === 'd' ? 'right:' + v + '%' : s2 === 'h' ? 'top:' + v + '%' : 'bottom:' + v + '%';
        ln.classList.toggle('on', s2 === sel);
      }
      const r = ratios(m);
      z.querySelector('.ctop').innerHTML = 'Gauche/droite <b>' + fmt(r.lr) + '</b> · Haut/bas <b>' + fmt(r.tb) + '</b>';
      z.querySelector('.cs').textContent = 'Ligne ' + NAMES[sel];
    };
    let drag = null;
    box.addEventListener('pointerdown', (e) => {
      const ln = e.target.closest('.ln'); if (!ln) return;
      sel = ln.dataset.s; drag = sel; box.setPointerCapture(e.pointerId); draw();
    });
    box.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const r = box.getBoundingClientRect();
      const v = drag === 'g' ? (e.clientX - r.left) / r.width : drag === 'd' ? (r.right - e.clientX) / r.width : drag === 'h' ? (e.clientY - r.top) / r.height : (r.bottom - e.clientY) / r.height;
      m[drag] = Math.max(0.002, Math.min(0.3, v)); draw();
    });
    box.addEventListener('pointerup', () => { drag = null; });
    draw(); img.decode().then(draw, draw);
    return new Promise((done) => z.addEventListener('click', async (e) => {
      const n = e.target.closest('[data-n]'); if (n) { const span = (sel === 'g' || sel === 'd') ? img.naturalWidth : img.naturalHeight; m[sel] = Math.max(0.002, m[sel] + Number(n.dataset.n) * Math.max(1, span / 1000) / span); draw(); return; }
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'auto' && auto) { m = { ...auto }; draw(); return; }
      if (a === 'save') { const b2 = e.target; b2.disabled = true; b2.textContent = 'Enregistrement…'; try { await onSave({ g: m.g, d: m.d, h: m.h, b: m.b, manual: true }); } catch (x) { b2.disabled = false; b2.textContent = 'Échec, réessayer'; return; } }
      z.remove(); done(a === 'save' ? m : null);
    }));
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
  return { mime, url, prepare, zoom, mount, review, detect, render, loadImg, warp, measure, ratios, grades, centeringHTML, adjust };
})();
