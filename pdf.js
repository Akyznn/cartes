// Mini-générateur de PDF (A4, Helvetica) pour les planches d'étiquettes : formes vectorielles nettes et dimensions exactes
const Pdf = (() => {
  const MM = 72 / 25.4;
  // Helvetica standard : texte en WinAnsi (latin-1 + quelques signes typographiques)
  const WIN = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‹': 0x8B, 'Œ': 0x8C, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99, '›': 0x9B, 'œ': 0x9C, 'Ÿ': 0x9F };
  const ansi = (t) => [...String(t)].map((c) => { const k = c.charCodeAt(0); if (WIN[c]) return String.fromCharCode(WIN[c]); if (k < 256 && !(k >= 0x80 && k < 0xA0)) return c; const n = c.normalize('NFD')[0]; return n.charCodeAt(0) < 128 ? n : '?'; }).join('');
  const esc = (t) => ansi(t).replace(/[\\()]/g, (c) => '\\' + c);
  const f = (v) => (Math.round(v * 100) / 100).toString();
  // Mesure de texte (Arial a les mêmes chasses que Helvetica)
  const mctx = document.createElement('canvas').getContext('2d');
  const width = (t, size, bold) => { mctx.font = (bold ? 'bold ' : '') + size + 'px Helvetica, Arial, sans-serif'; return mctx.measureText(t).width; };
  // Coupe un texte en lignes (max lignes, ellipse si besoin)
  function wrap(t, size, bold, maxW, maxLines) {
    const words = String(t || '').split(/\s+/).filter(Boolean), lines = []; let cur = '';
    for (const w of words) {
      const tryL = cur ? cur + ' ' + w : w;
      if (width(tryL, size, bold) <= maxW) cur = tryL;
      else { if (cur) lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] += '…'; }
    return lines.map((l) => { while (width(l, size, bold) > maxW && l.length > 2) l = l.slice(0, -2) + '…'; return l; });
  }
  // Une page = une suite d'ordres de dessin, en mm depuis le coin haut-gauche
  // Une page = une suite d'ordres de dessin, en mm depuis le coin haut-gauche (A4 par défaut)
  function page(wmm = 210, hmm = 297) {
    const ops = [], PH = hmm * MM;
    const Y = (y) => PH - y * MM;
    return {
      ops, w: wmm * MM, h: PH,
      dash(x1, y1, x2, y2, gray = 0.55, lw = 0.3) { ops.push(f(gray) + ' G ' + f(lw) + ' w [2 2] 0 d ' + f(x1 * MM) + ' ' + f(Y(y1)) + ' m ' + f(x2 * MM) + ' ' + f(Y(y2)) + ' l S [] 0 d'); },
      rect(x, y, w, h, gray = 0) { ops.push(f(gray) + ' g ' + f(x * MM) + ' ' + f(Y(y + h)) + ' ' + f(w * MM) + ' ' + f(h * MM) + ' re f'); },
      stroke(x, y, w, h, gray = 0.8, lw = 0.2) { ops.push(f(gray) + ' G ' + f(lw) + ' w ' + f(x * MM) + ' ' + f(Y(y + h)) + ' ' + f(w * MM) + ' ' + f(h * MM) + ' re S'); },
      text(t, x, y, size, bold, gray = 0) { ops.push(f(gray) + ' g BT /' + (bold ? 'F2' : 'F1') + ' ' + f(size) + ' Tf ' + f(x * MM) + ' ' + f(Y(y)) + ' Td (' + esc(t) + ') Tj ET'); },
      // QR : modules sombres fusionnés par lignes
      qr(q, x, y, s) {
        const c = s / q.size; let p = '0 g';
        for (let r = 0; r < q.size; r++) {
          for (let k = 0; k < q.size; k++) {
            if (!q.dark(r, k)) continue;
            let e = k; while (e + 1 < q.size && q.dark(r, e + 1)) e++;
            p += ' ' + f((x + k * c) * MM) + ' ' + f(Y(y + (r + 1) * c)) + ' ' + f((e - k + 1) * c * MM + 0.05) + ' ' + f(c * MM + 0.05) + ' re';
            k = e;
          }
        }
        ops.push(p + ' f');
      },
    };
  }
  function make(pages) {
    const objs = [];
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    const kids = [];
    pages.forEach((pg, n) => {
      const po = 5 + n * 2, co = po + 1, stream = pg.ops.join('\n');
      objs[po] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f(pg.w) + ' ' + f(pg.h) + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + co + ' 0 R >>';
      objs[co] = '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream';
      kids.push(po + ' 0 R');
    });
    objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pages.length + ' >>';
    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const offs = [];
    for (let i = 1; i < objs.length; i++) { offs[i] = out.length; out += i + ' 0 obj\n' + objs[i] + '\nendobj\n'; }
    const xref = out.length;
    out += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n' + offs.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    const bytes = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
    return new Blob([bytes], { type: 'application/pdf' });
  }
  const textWidth = (t, size, bold) => width(t, size, bold);   // en points
  return { page, make, wrap, MM, textWidth };
})();
