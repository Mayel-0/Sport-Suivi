// Tableau avant / après de la revue des muscles (docs/muscles.md), depuis le fichier source.
// Usage : npx tsx src/cli/muscles-doc.ts <exercises.json de free-exercise-db> > ../docs/muscles-tableau.md
import { readFileSync } from 'node:fs';
import { sourceFileSchema, toCatalogRow } from '../catalog/import.js';
import { MUSCLES_REVUS } from '../catalog/muscles-revus.js';
import { NAMES_FR } from '../catalog/names-fr.js';
import { MUSCLE_GROUPS, PORTIONS, SOURCE_MUSCLES } from '../catalog/reference.js';

const path = process.argv[2];
if (!path) throw new Error('Chemin du fichier exercises.json attendu.');
const source = sourceFileSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
const byId = new Map(source.map((e) => [e.id, e]));

const groupName = new Map<string, string>(MUSCLE_GROUPS.map((g) => [g.slug, g.name]));
const portionName = new Map<string, string>(PORTIONS.map((p) => [p.slug, p.name]));
// « Avant » = classement d'avant MAEL-475 : middle back → grand dorsal, cou → trapèzes.
const OLD: Record<string, string> = { ...SOURCE_MUSCLES, 'middle back': 'lats', neck: 'traps' };
const names = (slugs: readonly string[], dict: Map<string, string>) => slugs.map((s) => dict.get(s) ?? s).join(', ') || '—';
const old = (muscles: string[]) => [...new Set(muscles.flatMap((m) => (OLD[m] ? [OLD[m]] : [])))];

const lines = [
  '<!-- Généré par back/src/cli/muscles-doc.ts : ne pas éditer à la main. Méthode et sources : muscles.md -->',
  '',
  '| Exercice | Avant : principal / secondaires | Après : principal / secondaires | Faisceaux | Statut |',
  '|---|---|---|---|---|',
];
for (const [id, revue] of Object.entries(MUSCLES_REVUS)) {
  const src = byId.get(id);
  if (!src) throw new Error(`Exercice revu absent de la source : ${id}`);
  const row = toCatalogRow(src);
  const beforePrimary = old(src.primaryMuscles);
  const before = `${names(beforePrimary, groupName)} / ${names(old(src.secondaryMuscles).filter((m) => !beforePrimary.includes(m)), groupName)}`;
  const after = `${names(row.primary, groupName)} / ${names(row.secondary, groupName)}`;
  const portions = [names(row.portions, portionName), row.secondaryPortions.length ? `(${names(row.secondaryPortions, portionName)})` : '']
    .filter((t) => t && t !== '—')
    .join(' ');
  const status = revue.aVerifier ? `À vérifier : ${revue.aVerifier}` : before === after ? 'Vérifié, inchangé' : 'Corrigé';
  lines.push(`| ${NAMES_FR[id] ?? src.name} (\`${id}\`) | ${before} | ${after} | ${portions || '—'} | ${status} |`);
}
process.stdout.write(`${lines.join('\n')}\n`);
