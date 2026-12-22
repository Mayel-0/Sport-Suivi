// Retouche de corps.glb (hoik-muscle-model, CC BY-SA 4.0) sans déformer les muscles :
//  1. une nappe neutre cachée sous la surface du tronc bouche les fentes (taille, aisselles, bas du dos) ;
//  2. les normales de la tête sont lissées pour effacer la couture du crâne.
// Entrée : source/corps-hoik.glb (sortie de generer-corps.mjs). Sortie : modeles/corps.glb.
// Usage : node scripts/reparer-corps.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dequantize, quantize, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const ENTREE = 'source/corps-hoik.glb';
const SORTIE = 'modeles/corps.glb';

// Nappe : grille cylindrique autour de l'axe du tronc (coordonnées du modèle, en m).
const TRONC_BAS = -0.04;      // m : bas du bassin, juste au-dessus de la fourche (les adducteurs se rejoignent vers −0,06)
const TRONC_HAUT = 0.5;       // m : haut des aisselles, sous les clavicules (côtés et dos)
const HAUT_AVANT = 0.44;      // m : devant, la nappe s'arrête sous le bord haut des pectoraux, sinon elle les traverse
const AVANT = Math.cos(Math.PI / 3); // secteurs à moins de 60° de l'axe avant
const STERNUM = Math.cos(Math.PI / 24);  // sauf le sillon du sternum (±7,5°), fermé jusqu'en haut
const BAS_COTES = -0.1;      // m : sur les flancs (±30° autour de l'axe latéral), la nappe descend sous la hanche
const COTES = Math.sin(Math.PI / 3);
const PAS_Y = 0.01;
const SECTEURS = 144;         // découpage autour de l'axe
const ELARGIR_Y = 2;          // cases voisines parcourues pour enjamber une fente (±)
const ELARGIR_A = 3;
const RETRAIT = 0.006;        // m : la nappe passe 6 mm sous la surface des muscles
const BRAS_X = 0.2;           // |x| au-delà : bras, ignorés pour mesurer le tronc
const CODES_BRAS = new Set(['biceps', 'triceps', 'forearms', 'shoulders', 'peau']);
const COULEUR_NAPPE = 0.74;   // entre l'occlusion des bords de fentes et le gris clair des muscles
const LISSAGE_TETE = 3;       // passes de mélange des couleurs de sommets autour de la couture du crâne

const SENS_MIN = 0.3;          // cosinus minimal entre deux normales fusionnées
const TETE_Y = 0.7;           // un maillage dont le centre est au-dessus est la tête

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

function pointsMonde(noeud) {
  const m = noeud.getWorldMatrix();
  const sortie = [];
  const e = [0, 0, 0];
  for (const p of noeud.getMesh().listPrimitives()) {
    const a = p.getAttribute('POSITION');
    for (let i = 0; i < a.getCount(); i++) {
      a.getElement(i, e);
      sortie.push([0, 1, 2].map((d) => m[d] * e[0] + m[4 + d] * e[1] + m[8 + d] * e[2] + m[12 + d]));
    }
  }
  return sortie;
}

// Rayon de la surface externe du tronc, par hauteur et par angle.
function rayons(doc) {
  const lignes = Math.round((TRONC_HAUT - BAS_COTES) / PAS_Y) + 1;
  const r = Array.from({ length: lignes }, () => new Float32Array(SECTEURS));
  for (const n of doc.getRoot().listNodes()) {
    if (!n.getMesh() || CODES_BRAS.has(n.getName())) continue;
    for (const [x, y, z] of pointsMonde(n)) {
      if (y < BAS_COTES || y > TRONC_HAUT || Math.abs(x) > BRAS_X) continue;
      const i = Math.round((y - BAS_COTES) / PAS_Y);
      const j = Math.floor(((Math.atan2(x, z) + Math.PI) / (2 * Math.PI)) * SECTEURS) % SECTEURS;
      r[i][j] = Math.max(r[i][j], Math.hypot(x, z));
    }
  }
  return r;
}

// Fermeture morphologique (maximum puis minimum sur les cases voisines) : comble les creux plus
// étroits que la fenêtre, colle à la surface ailleurs. On retire ensuite RETRAIT.
function voisinage(r, garder) {
  return r.map((ligne, i) => ligne.map((_, j) => {
    let v = garder === Math.max ? 0 : Infinity;
    for (let di = -ELARGIR_Y; di <= ELARGIR_Y; di++) {
      const l = r[i + di];
      if (!l) continue;
      for (let dj = -ELARGIR_A; dj <= ELARGIR_A; dj++) v = garder(v, l[(j + dj + SECTEURS) % SECTEURS]);
    }
    return v;
  }));
}

function fermer(r) {
  return voisinage(voisinage(r, Math.max), Math.min).map((ligne) => ligne.map((v) => (v > RETRAIT ? v - RETRAIT : 0)));
}

// Étendue de la nappe pour une bande (y = bas de la bande, a = angle, 0 = devant).
function dansNappe(y, a) {
  const c = Math.cos(a);
  if (y < TRONC_BAS - 1e-6 && Math.abs(Math.sin(a)) < COTES) return false;  // sous le bassin : flancs seulement
  return y + PAS_Y <= HAUT_AVANT + 1e-6 || c <= AVANT || c >= STERNUM;
}

function nappe(doc, r) {
  const pos = [];
  const idx = [];
  r.forEach((ligne, i) => ligne.forEach((rayon, j) => {
    const a = ((j + 0.5) / SECTEURS) * 2 * Math.PI - Math.PI;
    pos.push(Math.sin(a) * rayon, BAS_COTES + i * PAS_Y, Math.cos(a) * rayon);
  }));
  const s = (i, j) => i * SECTEURS + (j % SECTEURS);
  for (let i = 0; i < r.length - 1; i++) {
    for (let j = 0; j < SECTEURS; j++) {
      // pas de triangle là où une case est vide (entre les jambes, sous les bras)
      if (!dansNappe(BAS_COTES + i * PAS_Y, ((j + 1) / SECTEURS) * 2 * Math.PI - Math.PI)) continue;
      if (![r[i][j], r[i][(j + 1) % SECTEURS], r[i + 1][j], r[i + 1][(j + 1) % SECTEURS]].every((v) => v > 0)) continue;
      idx.push(s(i, j), s(i + 1, j), s(i, j + 1), s(i, j + 1), s(i + 1, j), s(i + 1, j + 1));
    }
  }
  const normales = normalesDeGrille(pos, idx);
  const buffer = doc.getRoot().listBuffers()[0];
  const acc = (type, tab) => doc.createAccessor().setType(type).setArray(tab).setBuffer(buffer);
  const couleurs = new Float32Array((pos.length / 3) * 4).map((_, k) => (k % 4 === 3 ? 1 : COULEUR_NAPPE));
  const materiau = doc.getRoot().listMaterials()[0];
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', acc('VEC3', new Float32Array(pos)))
    .setAttribute('NORMAL', acc('VEC3', normales))
    .setAttribute('COLOR_0', acc('VEC4', couleurs))
    .setIndices(acc('SCALAR', new Uint32Array(idx)))
    .setMaterial(materiau);
  doc.getRoot().listScenes()[0].addChild(doc.createNode('nappe').setMesh(doc.createMesh('nappe').addPrimitive(prim)));
  return idx.length / 3;
}

// Normales lissées pondérées par l'aire, orientées vers l'extérieur du tronc.
function normalesDeGrille(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]].map((i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
    const u = b.map((v, d) => v - a[d]);
    const w = c.map((v, d) => v - a[d]);
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const i of [idx[t], idx[t + 1], idx[t + 2]]) for (let d = 0; d < 3; d++) n[i * 3 + d] += f[d];
  }
  for (let i = 0; i < n.length; i += 3) {
    const sens = n[i] * pos[i] + n[i + 2] * pos[i + 2] < 0 ? -1 : 1;
    const l = (Math.hypot(n[i], n[i + 1], n[i + 2]) || 1) * sens;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
}

// Couleurs de sommets (occlusion précalculée) : mêmes valeurs des deux côtés de la couture,
// puis quelques passes de moyenne avec les voisins pour effacer la marche.
function melangerCouleurs(prim) {
  const pos = prim.getAttribute('POSITION');
  const col = prim.getAttribute('COLOR_0');
  const idx = prim.getIndices().getArray();
  const nb = pos.getCount();
  const canon = new Int32Array(nb);
  const parCle = new Map();
  const e = [0, 0, 0];
  for (let i = 0; i < nb; i++) {
    pos.getElement(i, e);
    const cle = e.map((v) => v.toFixed(5)).join(',');
    if (!parCle.has(cle)) parCle.set(cle, i);
    canon[i] = parCle.get(cle);
  }
  const voisins = Array.from({ length: nb }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = canon[idx[t + k]];
      voisins[a].add(canon[idx[t + ((k + 1) % 3)]]);
      voisins[a].add(canon[idx[t + ((k + 2) % 3)]]);
    }
  }
  let c = Array.from({ length: nb }, (_, i) => col.getElement(i, [0, 0, 0, 0])[0]);
  const somme = new Float64Array(nb);
  const compte = new Int32Array(nb);
  for (let i = 0; i < nb; i++) { somme[canon[i]] += c[i]; compte[canon[i]]++; }
  c = c.map((_, i) => somme[canon[i]] / compte[canon[i]]);
  const couture = new Set([...Array(nb).keys()].filter((i) => compte[canon[i]] > 1).map((i) => canon[i]));
  for (let passe = 0; passe < LISSAGE_TETE; passe++) {
    const suivant = [...c];
    for (const i of couture) {
      const v = [...voisins[i]];
      suivant[i] = (c[i] + v.reduce((s, j) => s + c[j], 0)) / (v.length + 1);
    }
    c = suivant;
    for (const i of [...couture]) voisins[i].forEach((j) => couture.add(j)); // la zone s'élargit d'un rang par passe
  }
  for (let i = 0; i < nb; i++) {
    const v = c[canon[i]];
    col.setElement(i, [v, v, v, col.getElement(i, [0, 0, 0, 0])[3]]);
  }
}

// Normales moyennées entre sommets à la même position : la couture devient invisible.
function lisserNormales(prim) {
  const pos = prim.getAttribute('POSITION');
  const nor = prim.getAttribute('NORMAL');
  const groupes = new Map();
  const e = [0, 0, 0];
  for (let i = 0; i < pos.getCount(); i++) {
    pos.getElement(i, e);
    const cle = e.map((v) => v.toFixed(5)).join(',');
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle).push(i);
  }
  // Seules les normales de même sens sont moyennées : les deux bords d'une couture
  // peuvent avoir des normales opposées (faces retournées), qui s'annuleraient.
  let fusions = 0;
  const n = [0, 0, 0];
  for (const membres of groupes.values()) {
    if (membres.length < 2) continue;
    const ref = nor.getElement(membres[0], [0, 0, 0]);
    const somme = [0, 0, 0];
    const memeSens = membres.filter((i) => { nor.getElement(i, n); return n[0] * ref[0] + n[1] * ref[1] + n[2] * ref[2] > SENS_MIN; });
    if (memeSens.length < 2) continue;
    for (const i of memeSens) { nor.getElement(i, n); for (let d = 0; d < 3; d++) somme[d] += n[d]; }
    const l = Math.hypot(...somme) || 1;
    for (const i of memeSens) nor.setElement(i, somme.map((v) => v / l));
    fusions++;
  }
  return fusions;
}

async function main() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const doc = await io.read(ENTREE);
  await doc.transform(dequantize());
  if (!doc.getRoot().listBuffers().length) doc.createBuffer();

  const tete = doc.getRoot().listNodes().find((n) => n.getName() === 'neutre' && n.getMesh() && n.getWorldMatrix()[13] > TETE_Y);
  if (!tete) throw new Error('Tête introuvable dans le modèle source');
  const coutures = tete.getMesh().listPrimitives().reduce((n, p) => n + lisserNormales(p), 0);
  tete.getMesh().listPrimitives().forEach(melangerCouleurs);

  const triangles = nappe(doc, fermer(rayons(doc)));

  await doc.transform(prune({ keepAttributes: true }), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  await io.write(SORTIE, doc);
  console.log(`tête : ${coutures} sommets de couture lissés ; nappe : ${triangles} triangles`);
}

main().catch((err) => { console.error(err); process.exit(1); });
