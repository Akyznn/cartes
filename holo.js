// Visualiseur holo partagé (index.html et carte.html) : couches empilées
// (carte, reflet arc-en-ciel, paillettes, éclat) pilotées par le doigt ou le gyroscope
const Holo = (() => {
  const style = document.createElement('style');
  style.textContent = "/* Visualiseur holo : couches empilées (carte, reflet arc-en-ciel, paillettes, éclat) pilotées par le doigt ou le gyroscope */\n.hc{--rx:0deg;--ry:0deg;--mx:50%;--my:50%;--bgx:50%;--bgy:50%;--o:0;width:min(300px,78%);align-self:center;aspect-ratio:63/88;perspective:900px;touch-action:none;margin-top:6px}\n.hc-in{position:relative;width:100%;height:100%;border-radius:4.6%/3.3%;overflow:hidden;transform:rotateX(var(--rx)) rotateY(var(--ry));transform-style:preserve-3d;box-shadow:0 30px 60px -20px rgba(0,0,0,.9),0 0 30px rgba(245,197,66,calc(var(--o)*.25));will-change:transform}\n.hc-in img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}\n.hc-shine,.hc-spark,.hc-glare{position:absolute;inset:0;pointer-events:none}\n.hc-shine{background-image:repeating-linear-gradient(110deg,hsl(0 100% 72%) 0%,hsl(55 100% 70%) 4%,hsl(120 100% 70%) 8%,hsl(185 100% 70%) 12%,hsl(250 100% 75%) 16%,hsl(310 100% 72%) 20%,hsl(360 100% 72%) 24%),repeating-linear-gradient(-45deg,#0e152e 0%,hsl(180 10% 60%) 3.8%,hsl(180 29% 66%) 4.5%,hsl(180 10% 60%) 5.2%,#0e152e 10%,#0e152e 12%);background-size:300% 300%,220% 220%;background-position:var(--bgx) var(--bgy),var(--bgx) var(--bgy);background-blend-mode:hue;mix-blend-mode:color-dodge;filter:brightness(.75) contrast(1.35) saturate(1.5);opacity:calc(var(--o)*.95)}\n.hc-spark,.hc-spark2{mix-blend-mode:color-dodge;filter:brightness(1.3) hue-rotate(calc(var(--ry)*10))}\n.hc-spark{background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n' x='0' y='0'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='2' numOctaves='2' seed='4' stitchTiles='stitch' result='t'/%3E%3CfeColorMatrix in='t' type='luminanceToAlpha' result='l'/%3E%3CfeComponentTransfer in='l' result='a'%3E%3CfeFuncA type='discrete' tableValues='0 0 0 .5 1'/%3E%3C/feComponentTransfer%3E%3CfeFlood flood-color='white'/%3E%3CfeComposite in2='a' operator='in'/%3E%3C/filter%3E%3Crect width='100%' height='100%' filter='url(%23n)'/%3E%3C/svg%3E\") 0 0/64px 64px;-webkit-mask-image:radial-gradient(circle at var(--mx) var(--my),#000 0%,rgba(0,0,0,.45) 22%,transparent 55%);mask-image:radial-gradient(circle at var(--mx) var(--my),#000 0%,rgba(0,0,0,.45) 22%,transparent 55%);opacity:calc(.2 + var(--o)*.9)}\n.hc-spark2{position:absolute;inset:0;pointer-events:none;background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n' x='0' y='0'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='2' numOctaves='2' seed='11' stitchTiles='stitch' result='t'/%3E%3CfeColorMatrix in='t' type='luminanceToAlpha' result='l'/%3E%3CfeComponentTransfer in='l' result='a'%3E%3CfeFuncA type='discrete' tableValues='0 0 0 .5 1'/%3E%3C/feComponentTransfer%3E%3CfeFlood flood-color='white'/%3E%3CfeComposite in2='a' operator='in'/%3E%3C/filter%3E%3Crect width='100%' height='100%' filter='url(%23n)'/%3E%3C/svg%3E\") 0 0/72px 72px;-webkit-mask-image:repeating-linear-gradient(115deg,transparent 0%,transparent 5%,#000 8%,transparent 11%);mask-image:repeating-linear-gradient(115deg,transparent 0%,transparent 5%,#000 8%,transparent 11%);-webkit-mask-size:300% 300%;mask-size:300% 300%;-webkit-mask-position:var(--bgx) var(--bgy);mask-position:var(--bgx) var(--bgy);opacity:calc(var(--o)*.85)}\n.hc-glare{background:radial-gradient(farthest-corner circle at var(--mx) var(--my),rgba(255,255,255,.75) 8%,rgba(255,255,255,.35) 25%,rgba(0,0,0,.45) 90%);mix-blend-mode:overlay;opacity:calc(.25 + var(--o)*.6)}\n/* Holo classique : seulement la fenêtre de l'illustration */\n/* Holo classique : fenêtre de l'illustration, bords fondus */\n.hc.art .hc-shine,.hc.art .hc-spark2{-webkit-mask-image:linear-gradient(to bottom,transparent 8%,#000 14%,#000 46%,transparent 52%);mask-image:linear-gradient(to bottom,transparent 8%,#000 14%,#000 46%,transparent 52%)}\n.hc.art .hc-spark{display:none}\n/* Carte commune : juste l'éclat */\n.hc.plain .hc-shine,.hc.plain .hc-spark,.hc.plain .hc-spark2{display:none}";
  document.head.appendChild(style);

  function holoStyle(rarity) {
    const r = String(rarity || '').toLowerCase();
    if (/illustration|spéciale|ultra|secrète|secret|hyper|gold|double|méga|full|chromatique|brillant|galerie|vstar|vmax|gx/.test(r)) return 'full';
    if (/commune|common|promo/.test(r)) return 'plain';
    if (/holo/.test(r) || r === 'rare') return 'art';
    return 'full';
  }
  // Classe CSS selon la rareté ; galeries (GG, TG…) et secrètes (numéro au-delà du set) : illustration pleine carte
  function cls(rarity, localId, official) {
    const lid = String(localId || '');
    const fullArt = /^[A-Z]{2}\d/.test(lid) || (official && Number(lid) > official);
    const st = fullArt ? 'full' : holoStyle(rarity);
    return 'hc' + (st === 'full' ? '' : ' ' + st);
  }
  // Carte + bouton gyroscope + aide ; imgHtml = la balise <img> de la carte
  const markup = (imgHtml, klass) =>
    '<div class="' + klass + '" id="hc"><div class="hc-in">' + imgHtml + '<div class="hc-shine"></div><div class="hc-spark"></div><div class="hc-spark2"></div><div class="hc-glare"></div></div></div>' +
    '<div style="display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:-4px"><button id="hcGyro" class="pri hide" type="button">Bouger avec le téléphone</button><p class="mute" id="hcHint" style="margin:0;text-align:center"></p></div>';

  // Cible (doigt ou gyroscope) et position actuelle, lissée à chaque image
  const H = { tx: 0, ty: 0, cx: 0, cy: 0, raf: 0, gyro: false, base: null, lastInput: 0, el: null };
  const $ = (s) => document.querySelector(s);
  const showBtn = (on) => { const b = $('#hcGyro'); if (b) b.classList.toggle('hide', !on); };
  const hint = (t) => { const h = $('#hcHint'); if (h) h.textContent = t; };
  // visible = dans la page et pas dans un panneau masqué
  const visible = () => H.el && H.el.isConnected && H.el.offsetParent !== null;

  function attach() {
    const hc = $('#hc');
    if (!hc) return;
    H.el = hc;
    hc.addEventListener('pointermove', pointer);
    hc.addEventListener('pointerdown', pointer);
    const needsAsk = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
    const hasGyro = 'ondeviceorientation' in window && matchMedia('(pointer: coarse)').matches;
    if (hasGyro && !needsAsk) startGyro();
    showBtn(hasGyro && needsAsk && !H.gyro);
    const b = $('#hcGyro'); if (b) b.addEventListener('click', askGyro);
    hint(H.gyro ? 'Incline ton téléphone pour faire briller la carte' : 'Glisse le doigt sur la carte pour la faire bouger');
    H.base = null; H.tx = H.ty = H.cx = H.cy = 0;
    cancelAnimationFrame(H.raf); H.raf = requestAnimationFrame(tick);
  }
  function stop() { cancelAnimationFrame(H.raf); H.raf = 0; }
  function tick() {
    if (!H.el || !H.el.isConnected) { H.raf = 0; return; }
    // retour doux au centre quand on ne touche plus la carte
    if (!H.gyro && Date.now() - H.lastInput > 1200) { H.tx *= 0.92; H.ty *= 0.92; }
    H.cx += (H.tx - H.cx) * 0.12; H.cy += (H.ty - H.cy) * 0.12;
    const x = H.cx, y = H.cy, s = H.el.style; // -1..1
    s.setProperty('--ry', (x * 18).toFixed(2) + 'deg');
    s.setProperty('--rx', (-y * 18).toFixed(2) + 'deg');
    s.setProperty('--mx', (50 + x * 50).toFixed(1) + '%');
    s.setProperty('--my', (50 + y * 50).toFixed(1) + '%');
    s.setProperty('--bgx', (50 + x * 40).toFixed(1) + '%');
    s.setProperty('--bgy', (50 + y * 40).toFixed(1) + '%');
    s.setProperty('--o', Math.min(1, 0.15 + Math.hypot(x, y)).toFixed(3));
    H.raf = requestAnimationFrame(tick);
  }
  function pointer(e) {
    if (H.gyro) return;
    const r = H.el.getBoundingClientRect();
    H.tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    H.ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    H.lastInput = Date.now();
  }
  function onOrient(e) {
    if (e.beta == null || !visible()) return;
    // la position de départ du téléphone sert de « carte à plat »
    if (!H.base) H.base = { b: e.beta, g: e.gamma };
    const portrait = !screen.orientation || screen.orientation.type.startsWith('portrait');
    let dx = (e.gamma - H.base.g) / 25, dy = (e.beta - H.base.b) / 25;
    if (!portrait) [dx, dy] = [dy, -dx];
    H.tx = Math.max(-1, Math.min(1, dx));
    H.ty = Math.max(-1, Math.min(1, dy));
  }
  function startGyro() {
    if (H.gyro) return;
    H.gyro = true; H.base = null;
    window.addEventListener('deviceorientation', onOrient);
    showBtn(false); hint('Incline ton téléphone pour faire briller la carte');
  }
  async function askGyro() {
    try {
      const r = await DeviceOrientationEvent.requestPermission();
      if (r === 'granted') startGyro();
      else hint('Gyroscope refusé : tu peux toujours bouger la carte au doigt');
    } catch (e) { hint('Gyroscope indisponible : bouge la carte au doigt'); }
  }
  return { cls, markup, attach, stop };
})();
