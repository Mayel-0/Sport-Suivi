// Génère modeles/haltere.glb : haltère original, sans marque, tout en profils de révolution.
// Modifier les cotes ci-dessous puis relancer : node scripts/haltere.mjs
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { LatheGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const SORTIE = 'modeles/haltere.glb';
const SEGMENTS = 48;      // découpage autour de l'axe
const CHANFREIN = 0.002;  // m, adoucit les arêtes vives

// Cotes en mètres, le long de l'axe x (0 = milieu de la poignée).
const POIGNEE = { rayon: 0.0165, demiLongueur: 0.068, stries: 7, creux: 0.0012 };
const BAGUE = { rayon: 0.024, largeur: 0.012 };
const DISQUES = [ // du centre vers l'extérieur
  { rayon: 0.088, epaisseur: 0.024, lunette: 0.005 },
  { rayon: 0.074, epaisseur: 0.020, lunette: 0.004 },
  { rayon: 0.058, epaisseur: 0.016, lunette: 0.004 },
];
const EMBOUT = { rayon: 0.026, largeur: 0.016 };
const RAYON_AXE = 0.015; // rayon de l'alésage des disques

// Un profil (r, x) fermé devient une suite de bandes de révolution, chacune avec ses propres
// normales : les arêtes restent nettes, sans lissage qui « fond » les disques.
function revolution(profil) {
  const bandes = [];
  for (let i = 0; i < profil.length - 1; i++) {
    const [r0, x0] = profil[i];
    const [r1, x1] = profil[i + 1];
    if (r0 === 0 && r1 === 0) continue;
    bandes.push(new LatheGeometry([new Vector2(r0, x0), new Vector2(r1, x1)], SEGMENTS));
  }
  return mergeGeometries(bandes);
}

// Pièce cylindrique à arêtes chanfreinées, de x0 à x1.
function bloc(rayonInt, rayonExt, x0, x1) {
  const c = Math.min(CHANFREIN, (x1 - x0) / 4);
  return [
    [rayonInt, x0], [rayonExt - c, x0], [rayonExt, x0 + c],
    [rayonExt, x1 - c], [rayonExt - c, x1], [rayonInt, x1],
  ];
}

// Disque à lunette : bord extérieur plus épais que la toile, lisible même petit.
function disque(x0, { rayon, epaisseur, lunette }) {
  const x1 = x0 + epaisseur;
  const c = CHANFREIN;
  const toile = rayon - lunette * 2.2;
  return [
    [RAYON_AXE, x0 + lunette], [toile, x0 + lunette], [toile + lunette * 0.6, x0],
    [rayon - c, x0], [rayon, x0 + c], [rayon, x1 - c], [rayon - c, x1],
    [toile + lunette * 0.6, x1], [toile, x1 - lunette], [RAYON_AXE, x1 - lunette],
  ];
}

function poignee() {
  const { rayon, demiLongueur, stries, creux } = POIGNEE;
  const pas = (2 * demiLongueur) / (stries * 2 + 1);
  const profil = [[0, -demiLongueur]];
  for (let i = 0; i <= stries * 2; i++) {
    const r = i % 2 === 1 ? rayon - creux : rayon;
    profil.push([r, -demiLongueur + i * pas], [r, -demiLongueur + (i + 1) * pas]);
  }
  profil.push([0, demiLongueur]);
  return revolution(profil);
}

function cote(sens) {
  const acier = [];
  const rouge = [];
  let x = POIGNEE.demiLongueur;
  const miroir = (profil) => (sens > 0 ? profil : profil.map(([r, v]) => [r, -v]).reverse());
  acier.push(revolution(miroir(bloc(0, BAGUE.rayon, x, x + BAGUE.largeur))));
  x += BAGUE.largeur;
  for (const d of DISQUES) {
    rouge.push(revolution(miroir(disque(x, d))));
    x += d.epaisseur;
  }
  acier.push(revolution(miroir(bloc(RAYON_AXE, POIGNEE.rayon + 0.002, POIGNEE.demiLongueur, x))));
  acier.push(revolution(miroir(bloc(0, EMBOUT.rayon, x, x + EMBOUT.largeur))));
  return { acier, rouge };
}

function versDocument(doc, scene, nom, geo, couleur, rugosite) {
  geo.rotateZ(-Math.PI / 2); // l'axe du tour (y) devient l'axe de l'haltère (x)
  const buffer = doc.getRoot().listBuffers()[0];
  const acc = (type, tab) => doc.createAccessor().setType(type).setArray(tab).setBuffer(buffer);
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', acc('VEC3', geo.getAttribute('position').array))
    .setAttribute('NORMAL', acc('VEC3', geo.getAttribute('normal').array))
    .setIndices(acc('SCALAR', Uint32Array.from(geo.index.array)))
    .setMaterial(doc.createMaterial(nom).setBaseColorFactor(couleur).setRoughnessFactor(rugosite).setMetallicFactor(0));
  scene.addChild(doc.createNode(nom).setMesh(doc.createMesh(nom).addPrimitive(prim)));
}

async function main() {
  await MeshoptEncoder.ready;
  const gauche = cote(-1);
  const droite = cote(1);
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene('haltere');
  // Couleurs linéaires ; l'app les remplace par les jetons du thème.
  versDocument(doc, scene, 'acier', mergeGeometries([poignee(), ...gauche.acier, ...droite.acier]), [0.05, 0.05, 0.05, 1], 0.75);
  versDocument(doc, scene, 'disques', mergeGeometries([...gauche.rouge, ...droite.rouge]), [0.65, 0.016, 0.01, 1], 0.85);
  await doc.transform(weld(), quantize({ quantizePosition: 14, quantizeNormal: 8 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(SORTIE, doc);
}

main().catch((err) => { console.error(err); process.exit(1); });
