// Permet d'importer les fichiers .ts de la base TCGdex sans extension
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export async function resolve(spec, ctx, next) {
  // types seulement : module vide qui fournit les noms importés
  if (/(^|\/)interfaces$/.test(spec)) return { url: 'data:text/javascript,export const Card=0,Set=0,Serie=0', shortCircuit: true };
  if ((spec.startsWith('.') || spec.startsWith('/')) && !/\.(ts|js|mjs)$/.test(spec)) {
    const u = new URL(spec + '.ts', ctx.parentURL);
    if (existsSync(fileURLToPath(u))) return next(u.href, ctx);
  }
  return next(spec, ctx);
}
