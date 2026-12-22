// Construit modeles/corps.glb depuis le modèle masculin d'open-anatomy-3d (CC BY 4.0).
// Un maillage par groupe musculaire (gauche + droite fusionnés), nommé avec les slugs
// du catalogue de l'app (chest, lats, quads…).
// Usage : node scripts/corps.mjs   (depuis docs/design/3d)
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { weld, simplify, quantize, meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { composantes } from './composantes.mjs';

const SOURCE = 'node_modules/open-anatomy-3d/models/anatomy-male.glb';
const SORTIE = 'modeles/corps.glb';
const COTES = ['_l', '_r'];

// Les noms de maillages sont les 15 codes de back/src/catalog/reference.ts (branche feat/catalogue).
// Plusieurs pièces peuvent porter le même code : l'app colorie par nom.
// Pièce → maillages source et part de triangles gardée après simplification.
const PIECES = [
  { code: 'chest', source: ['chest_muscles'], ratio: 1 },
  { code: 'shoulders', source: ['deltoid', 'rotator_cuff'], ratio: 0.9 },
  { code: 'traps', source: ['trapezius'], ratio: 0.8 },
  { code: 'traps', source: ['neck_muscles'], ratio: 0.3 }, // le cou va dans les trapèzes (reference.ts)
  { code: 'lats', source: ['shoulder_muscles'], ratio: 0.5 }, // rhomboïdes, « middle back » → lats
  { code: 'lower_back', source: ['back_muscles'], ratio: 0.15 },
  { code: 'abs', source: ['abdominal_muscles'], ratio: 0.4, sansCote: true },
  { code: 'forearms', source: ['forearm_muscles'], ratio: 0.4 },
  { code: 'quads', source: ['quadriceps'], ratio: 1 },
  { code: 'hamstrings', source: ['hamstrings'], ratio: 1 },
  { code: 'adductors', source: ['adductors'], ratio: 0.9 },
  { code: 'calves', source: ['calf'], ratio: 0.7 },
  { code: 'silhouette', source: ['shin_muscles', 'foot_muscles'], ratio: 0.4 }, // neutre
];

// gluteal réunit grand fessier, moyen et petit fessiers et tenseur du fascia lata :
// ce qui est latéral et pas trop en arrière part dans les abducteurs.
const HANCHE = 'gluteal';
const RATIO_HANCHE = 0.9;
const ABDUCTEUR_X = 0.105; // m, distance à l'axe du corps
const ABDUCTEUR_Z = -0.05; // m, au-delà vers l'arrière : grand fessier

// upper_arm_muscles réunit biceps et triceps : on sépare ses composantes connexes
// selon leur position avant/arrière par rapport à l'humérus.
const BRAS = 'upper_arm_muscles';
const RATIO_BRAS = 1;
const ARRIERE_HUMERUS = -0.01; // m, décalage en z sous lequel une composante est postérieure (triceps)

// Le grand dorsal manque dans BodyParts3D : on le reconstruit avec la peau du dos,
// découpée selon un contour (x, y) en mètres, côté gauche, repris en miroir à droite.
const CONTOUR_DORSAL = [
  [0.012, 1.24], [0.012, 1.0], [0.04, 0.955], [0.09, 0.975], [0.125, 1.06],
  [0.15, 1.17], [0.172, 1.28], [0.148, 1.315], [0.10, 1.245], [0.055, 1.222],
];
const SUBDIVISIONS_DORSAL = 3; // découpe plus fine de la peau : bords du muscle moins crénelés
const ENFONCEMENT_DORSAL = 0.004; // m : la nappe passe juste sous la peau

// Forme simple du corps : tête, mains et pieds repris de la peau.
const RATIO_PEAU = 0.6;
const RATIO_DORSAL = 0.25;
const TETE_Y = 1.505;
const MAIN_X = 0.255;
const MAIN_Y = 0.9;
const PIED_Y = 0.075;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

function trianglesMonde(noeud) {
  const prim = noeud.getMesh().listPrimitives()[0];
  const m = noeud.getWorldMatrix();
  const pos = prim.getAttribute('POSITION');
  const idx = prim.getIndices();
  const nbSommets = pos.getCount();
  const sommets = new Float32Array(nbSommets * 3);
  const e = [0, 0, 0];
  for (let i = 0; i < nbSommets; i++) {
    pos.getElement(i, e);
    sommets[i * 3] = m[0] * e[0] + m[4] * e[1] + m[8] * e[2] + m[12];
    sommets[i * 3 + 1] = m[1] * e[0] + m[5] * e[1] + m[9] * e[2] + m[13];
    sommets[i * 3 + 2] = m[2] * e[0] + m[6] * e[1] + m[10] * e[2] + m[14];
  }
  const indices = Uint32Array.from({ length: idx.getCount() }, (_, i) => idx.getScalar(i));
  return { sommets, indices, prim, matrice: m };
}

function garderTriangles(geo, garder) {
  const out = [];
  for (let t = 0; t < geo.indices.length / 3; t++) {
    if (garder(t)) out.push(geo.indices[3 * t], geo.indices[3 * t + 1], geo.indices[3 * t + 2]);
  }
  return { sommets: geo.sommets, indices: Uint32Array.from(out) };
}

function fusionner(geos) {
  const total = geos.reduce((n, g) => n + g.sommets.length, 0);
  const sommets = new Float32Array(total);
  const indices = [];
  let decalage = 0;
  for (const g of geos) {
    sommets.set(g.sommets, decalage * 3);
    for (const i of g.indices) indices.push(i + decalage);
    decalage += g.sommets.length / 3;
  }
  return { sommets, indices: Uint32Array.from(indices) };
}

function centreTriangle(geo, t) {
  const c = [0, 0, 0];
  for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) c[d] += geo.sommets[geo.indices[3 * t + k] * 3 + d] / 3;
  return c;
}

function normaleTriangle(geo, t) {
  const p = [0, 1, 2].map((k) => Array.from(geo.sommets.subarray(geo.indices[3 * t + k] * 3, geo.indices[3 * t + k] * 3 + 3)));
  const u = p[1].map((v, d) => v - p[0][d]);
  const w = p[2].map((v, d) => v - p[0][d]);
  return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
}

// Normales lissées pondérées par l'aire (gltf-transform ne génère que des normales plates).
function normalesLisses(pos, idx) {
  const nor = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const n = normaleTriangle({ sommets: pos, indices: idx }, t / 3);
    for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) nor[idx[t + k] * 3 + d] += n[d];
  }
  for (let i = 0; i < nor.length; i += 3) {
    const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1;
    nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l;
  }
  return nor;
}

function dansContour([x, y], contour) {
  let dedans = false;
  for (let i = 0, j = contour.length - 1; i < contour.length; j = i++) {
    const [xi, yi] = contour[i];
    const [xj, yj] = contour[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

function noeudSource(doc, nom) {
  const n = doc.getRoot().listNodes().find((x) => x.getName() === nom && x.getMesh());
  if (!n) throw new Error(`Maillage introuvable dans le modèle source : ${nom}`);
  return n;
}

function bras(doc, cote) {
  const noeud = noeudSource(doc, BRAS + cote);
  const geo = trianglesMonde(noeud);
  const zHumerus = noeudSource(doc, 'humerus' + cote).getWorldMatrix()[14];
  const biceps = new Set();
  for (const c of composantes(geo.prim, geo.matrice)) {
    if (c.centre[2] >= zHumerus + ARRIERE_HUMERUS) c.triangles.forEach((t) => biceps.add(t));
  }
  return {
    biceps: garderTriangles(geo, (t) => biceps.has(t)),
    triceps: garderTriangles(geo, (t) => !biceps.has(t)),
  };
}

function hanche(doc, cote) {
  const geo = trianglesMonde(noeudSource(doc, HANCHE + cote));
  const abducteurs = new Set();
  for (const c of composantes(geo.prim, geo.matrice)) {
    if (Math.abs(c.centre[0]) > ABDUCTEUR_X && c.centre[2] > ABDUCTEUR_Z) c.triangles.forEach((t) => abducteurs.add(t));
  }
  return {
    abductors: garderTriangles(geo, (t) => abducteurs.has(t)),
    glutes: garderTriangles(geo, (t) => !abducteurs.has(t)),
  };
}

function grandDorsal(peau) {
  const enfoncer = (g) => {
    const s = Float32Array.from(g.sommets);
    for (let i = 2; i < s.length; i += 3) s[i] += ENFONCEMENT_DORSAL;
    return { sommets: s, indices: g.indices };
  };
  const proche = garderTriangles(peau, (t) => {
    const [x, y, z] = centreTriangle(peau, t);
    return z < 0 && Math.abs(x) < 0.2 && y > 0.9 && y < 1.36;
  });
  let fine = proche;
  for (let i = 0; i < SUBDIVISIONS_DORSAL; i++) fine = subdiviser(fine);
  return enfoncer(garderTriangles(fine, (t) => {
    const [x, y] = centreTriangle(fine, t);
    return normaleTriangle(fine, t)[2] < 0 && dansContour([Math.abs(x), y], CONTOUR_DORSAL);
  }));
}

// Coupe chaque triangle en quatre (milieux des arêtes).
function subdiviser(geo) {
  const sommets = Array.from(geo.sommets);
  const milieux = new Map();
  const milieu = (a, b) => {
    const cle = a < b ? `${a},${b}` : `${b},${a}`;
    if (!milieux.has(cle)) {
      milieux.set(cle, sommets.length / 3);
      for (let d = 0; d < 3; d++) sommets.push((sommets[a * 3 + d] + sommets[b * 3 + d]) / 2);
    }
    return milieux.get(cle);
  };
  const indices = [];
  for (let t = 0; t < geo.indices.length; t += 3) {
    const [a, b, c] = geo.indices.subarray(t, t + 3);
    const ab = milieu(a, b); const bc = milieu(b, c); const ca = milieu(c, a);
    indices.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return { sommets: Float32Array.from(sommets), indices: Uint32Array.from(indices) };
}

function silhouette(peau) {
  return garderTriangles(peau, (t) => {
    const [x, y] = centreTriangle(peau, t);
    return y > TETE_Y || (Math.abs(x) > MAIN_X && y < MAIN_Y) || y < PIED_Y;
  });
}

function ajouterMaillage(sortie, scene, materiau, nom, geo) {
  const buffer = sortie.getRoot().listBuffers()[0];
  const pos = sortie.createAccessor().setType('VEC3').setArray(geo.sommets).setBuffer(buffer);
  const idx = sortie.createAccessor().setType('SCALAR').setArray(geo.indices).setBuffer(buffer);
  const prim = sortie.createPrimitive().setAttribute('POSITION', pos).setIndices(idx).setMaterial(materiau);
  scene.addChild(sortie.createNode(nom).setMesh(sortie.createMesh(nom).addPrimitive(prim)));
  return prim;
}

async function main() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const source = await io.read(SOURCE);
  const sortie = new Document();
  sortie.createBuffer();
  const scene = sortie.createScene('corps');
  const materiau = sortie.createMaterial('muscle').setBaseColorFactor([0.25, 0.23, 0.22, 1]).setRoughnessFactor(0.9).setMetallicFactor(0);
  const ratios = new Map();

  const ajouter = (nom, geo, ratio) => { ratios.set(ajouterMaillage(sortie, scene, materiau, nom, geo), ratio); };

  for (const p of PIECES) {
    const noms = p.source.flatMap((s) => (p.sansCote ? [s] : COTES.map((c) => s + c)));
    ajouter(p.code, fusionner(noms.map((n) => trianglesMonde(noeudSource(source, n)))), p.ratio);
  }
  const hancheG = hanche(source, '_l');
  const hancheD = hanche(source, '_r');
  ajouter('glutes', fusionner([hancheG.glutes, hancheD.glutes]), RATIO_HANCHE);
  ajouter('abductors', fusionner([hancheG.abductors, hancheD.abductors]), RATIO_HANCHE);
  const brasG = bras(source, '_l');
  const brasD = bras(source, '_r');
  ajouter('biceps', fusionner([brasG.biceps, brasD.biceps]), RATIO_BRAS);
  ajouter('triceps', fusionner([brasG.triceps, brasD.triceps]), RATIO_BRAS);

  const peau = trianglesMonde(noeudSource(source, 'skin'));
  ajouter('lats', grandDorsal(peau), RATIO_DORSAL);
  ajouter('silhouette', silhouette(peau), RATIO_PEAU);

  await sortie.transform(weld());
  for (const noeud of scene.listChildren()) {
    // simplify() agit sur tout le document : on simplifie chaque maillage dans un document à part.
    const prim = noeud.getMesh().listPrimitives()[0];
    const ratio = ratios.get(prim);
    const doc1 = new Document(); doc1.createBuffer();
    const s1 = doc1.createScene();
    const p1 = ajouterMaillage(doc1, s1, doc1.createMaterial(), 'x', {
      sommets: prim.getAttribute('POSITION').getArray(), indices: Uint32Array.from(prim.getIndices().getArray()),
    });
    await doc1.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.002, lockBorder: true }));
    prim.getAttribute('POSITION').setArray(p1.getAttribute('POSITION').getArray());
    prim.getIndices().setArray(Uint32Array.from(p1.getIndices().getArray()));
    const nor = normalesLisses(prim.getAttribute('POSITION').getArray(), prim.getIndices().getArray());
    prim.setAttribute('NORMAL', sortie.createAccessor().setType('VEC3').setArray(nor).setBuffer(sortie.getRoot().listBuffers()[0]));
  }
  await sortie.transform(
    dedup(),
    prune(),
    quantize({ quantizePosition: 14, quantizeNormal: 8 }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );
  sortie.createExtension(EXTMeshoptCompression).setRequired(true);
  await io.write(SORTIE, sortie);

  for (const n of scene.listChildren()) {
    const prim = n.getMesh().listPrimitives()[0];
    console.log(n.getName().padEnd(12), (prim.getIndices()?.getCount() ?? prim.getAttribute('POSITION').getCount()) / 3, 'triangles');
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
