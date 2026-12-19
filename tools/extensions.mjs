// Génère data/sets/*.json (listes publiques des extensions EB, EV et Méga-Évolution) depuis la base TCGdex
// Usage : node --experimental-strip-types --import ./tools/extensions-register.mjs tools/extensions.mjs /chemin/vers/cards-database
import { readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
const DB = process.argv[2], OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'sets');
const SERIES = [['me', 'Mega Evolution'], ['sv', 'Scarlet & Violet'], ['swsh', 'Sword & Shield']];
const PC = { '30th': '30C', '30th-c': '', swshp: 'SWSHP', svp: 'SVP', mep: 'MEP' }; // codes PokéCardex particuliers ('' : numérotation différente, pas de scan)
mkdirSync(OUT, { recursive: true });
const imp = async (p) => (await import(pathToFileURL(p).href)).default;
const index = [];
for (const [sid, folder] of SERIES) {
  const serie = await imp(join(DB, 'data', folder + '.ts'));
  const sets = [];
  for (const f of readdirSync(join(DB, 'data', folder)).filter((x) => x.endsWith('.ts'))) {
    const set = await imp(join(DB, 'data', folder, f));
    const dir = join(DB, 'data', folder, f.slice(0, -3));
    if (!set.name?.fr || /energ/i.test(set.name.en || '') || !existsSync(dir)) continue;
    const promo = /p$/.test(set.id);
    const code = (set.id in PC ? PC[set.id] : set.abbreviations?.official || '').split(':')[0];
    const cards = [];
    for (const cf of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const c = await imp(join(dir, cf));
      const name = c.name?.fr || (promo ? null : c.name?.en);
      if (!name) continue;
      const lid = cf.slice(0, -3);
      let vs = c.variants;
      const list = Array.isArray(vs) ? vs : Object.entries(vs || { normal: true }).filter(([, on]) => on).map(([type]) => ({ type }));
      const base = list.filter((v) => v.type !== 'reverse' && !v.foil && !v.stamp?.length);
      const rev = list.some((v) => v.type === 'reverse' && !v.foil && !v.stamp?.length);
      const tp = (base[0] || list[0])?.thirdParty || c.thirdParty || {};
      const o = { l: lid, n: name };
      if (c.rarity) o.r = c.rarity;
      if (rev) o.rv = 1;
      if (!base.length && rev) o.ro = 1; // n'existe qu'en reverse
      if (tp.cardmarket) o.cm = tp.cardmarket;
      if (tp.tcgplayer) o.tp = tp.tcgplayer;
      cards.push(o);
    }
    if (!cards.length) continue;
    cards.sort((a, b) => a.l.localeCompare(b.l, 'en', { numeric: true }));
    const meta = { id: set.id, name: set.name.fr, serie: sid, code, release: set.releaseDate || '', official: set.cardCount?.official || null, total: cards.length };
    writeFileSync(join(OUT, set.id + '.json'), JSON.stringify({ ...meta, cards }));
    sets.push(meta);
  }
  sets.sort((a, b) => b.release.localeCompare(a.release) || a.id.localeCompare(b.id));
  index.push({ id: sid, name: serie.name.fr, sets });
}
writeFileSync(join(OUT, 'index.json'), JSON.stringify({ updated: new Date().toISOString().slice(0, 10), series: index }));
console.log(index.map((s) => s.name + ' : ' + s.sets.length + ' extensions').join('\n'));
