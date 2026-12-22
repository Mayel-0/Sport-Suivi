// ESSAI : presse pectorale assise, originale et sans marque, en volumes simples.
// Génère modeles/presse-pectorale.glb (deux matières : bâti, coussins). Usage : node scripts/presse.mjs
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { CylinderGeometry, Matrix4, Euler, Vector3, Quaternion } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const SORTIE = 'modeles/presse-pectorale.glb';
const TUBE = 0.06;   // m, section des montants
const ARRONDI = 0.012;

const placer = (geo, [x, y, z], [rx, ry, rz] = [0, 0, 0]) =>
  geo.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(1, 1, 1)));
const boite = (l, h, p, pos, rot) => placer(new RoundedBoxGeometry(l, h, p, 3, ARRONDI), pos, rot);
const barre = (r, l, pos, rot) => placer(new CylinderGeometry(r, r, l, 20), pos, rot);

function bati() {
  const p = [];
  // socle en H
  p.push(boite(1.1, TUBE, TUBE, [0, TUBE / 2, -0.35]), boite(1.1, TUBE, TUBE, [0, TUBE / 2, 0.45]));
  p.push(boite(TUBE, TUBE, 0.86, [0, TUBE / 2, 0.05]));
  // colonne arrière et chapeau
  p.push(boite(TUBE, 1.55, TUBE, [-0.3, 0.8, -0.35]), boite(TUBE, 1.55, TUBE, [0.3, 0.8, -0.35]));
  p.push(boite(0.66, TUBE, 0.3, [0, 1.6, -0.25]));
  // colonne du siège
  p.push(boite(TUBE, 0.42, TUBE, [0, 0.27, 0.12]));
  // bras pivotants : partent du chapeau, descendent vers l'avant, poignées verticales
  for (const s of [-1, 1]) {
    p.push(boite(0.05, 0.05, 0.62, [s * 0.3, 1.43, -0.02], [-0.5, 0, 0]));
    p.push(barre(0.017, 0.26, [s * 0.3, 1.15, 0.27]));
  }
  // pile de charges, derrière, guidée par deux tiges
  p.push(barre(0.01, 1.3, [-0.12, 0.75, -0.5]), barre(0.01, 1.3, [0.12, 0.75, -0.5]));
  return mergeGeometries(p.map((g) => g.toNonIndexed()));
}

function coussins() {
  const p = [];
  p.push(boite(0.42, 0.08, 0.4, [0, 0.52, 0.18]));               // assise
  p.push(boite(0.42, 0.62, 0.08, [0, 0.95, -0.06], [-0.12, 0, 0])); // dossier
  for (let i = 0; i < 9; i++) p.push(boite(0.3, 0.045, 0.12, [0, 0.12 + i * 0.05, -0.5])); // plaques
  return mergeGeometries(p.map((g) => g.toNonIndexed()));
}

function versDocument(doc, scene, nom, geo, couleur) {
  const buffer = doc.getRoot().listBuffers()[0];
  const acc = (type, tab) => doc.createAccessor().setType(type).setArray(tab).setBuffer(buffer);
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', acc('VEC3', geo.getAttribute('position').array))
    .setAttribute('NORMAL', acc('VEC3', geo.getAttribute('normal').array))
    .setMaterial(doc.createMaterial(nom).setBaseColorFactor(couleur).setRoughnessFactor(0.8).setMetallicFactor(0));
  scene.addChild(doc.createNode(nom).setMesh(doc.createMesh(nom).addPrimitive(prim)));
}

async function main() {
  await MeshoptEncoder.ready;
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene('presse');
  versDocument(doc, scene, 'bati', bati(), [0.06, 0.06, 0.06, 1]);
  versDocument(doc, scene, 'coussins', coussins(), [0.65, 0.016, 0.01, 1]);
  await doc.transform(weld(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(SORTIE, doc);
}

main().catch((err) => { console.error(err); process.exit(1); });
