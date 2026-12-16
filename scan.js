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
  return { mime, url, prepare, zoom, mount };
})();
