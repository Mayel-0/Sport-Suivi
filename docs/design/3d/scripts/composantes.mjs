// Découpe un maillage en composantes connexes (triangles reliés par des sommets à la même position).
// Sert à isoler des muscles réunis dans un même maillage d'open-anatomy-3d.
const PRECISION = 5;

export function composantes(prim, matrice) {
  const pos = prim.getAttribute('POSITION');
  const idx = prim.getIndices();
  const nbSommets = pos.getCount();
  const monde = new Float32Array(nbSommets * 3);
  const canon = new Int32Array(nbSommets);
  const parPosition = new Map();
  const e = [0, 0, 0];
  const m = matrice;
  for (let i = 0; i < nbSommets; i++) {
    pos.getElement(i, e);
    const x = m[0] * e[0] + m[4] * e[1] + m[8] * e[2] + m[12];
    const y = m[1] * e[0] + m[5] * e[1] + m[9] * e[2] + m[13];
    const z = m[2] * e[0] + m[6] * e[1] + m[10] * e[2] + m[14];
    monde.set([x, y, z], i * 3);
    const cle = `${x.toFixed(PRECISION)},${y.toFixed(PRECISION)},${z.toFixed(PRECISION)}`;
    if (!parPosition.has(cle)) parPosition.set(cle, i);
    canon[i] = parPosition.get(cle);
  }
  const parent = Int32Array.from({ length: nbSommets }, (_, i) => i);
  const racine = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const nbTri = idx.getCount() / 3;
  for (let t = 0; t < nbTri; t++) {
    const a = racine(canon[idx.getScalar(3 * t)]);
    parent[racine(canon[idx.getScalar(3 * t + 1)])] = a;
    parent[racine(canon[idx.getScalar(3 * t + 2)])] = a;
  }
  const groupes = new Map();
  for (let t = 0; t < nbTri; t++) {
    const r = racine(canon[idx.getScalar(3 * t)]);
    if (!groupes.has(r)) groupes.set(r, { triangles: [], centre: [0, 0, 0] });
    const g = groupes.get(r);
    g.triangles.push(t);
    for (let k = 0; k < 3; k++) {
      const v = idx.getScalar(3 * t + k);
      for (let d = 0; d < 3; d++) g.centre[d] += monde[v * 3 + d] / 3;
    }
  }
  return [...groupes.values()]
    .map((g) => ({ triangles: g.triangles, centre: g.centre.map((c) => c / g.triangles.length) }))
    .sort((a, b) => b.triangles.length - a.triangles.length);
}

// Nouveau primitive qui ne garde que les triangles donnés (sommets partagés, nettoyés ensuite par prune/weld).
export function sousPrimitive(doc, prim, triangles) {
  const idx = prim.getIndices();
  const tab = new Uint32Array(triangles.length * 3);
  triangles.forEach((t, i) => { for (let k = 0; k < 3; k++) tab[i * 3 + k] = idx.getScalar(3 * t + k); });
  const acc = doc.createAccessor().setType('SCALAR').setArray(tab).setBuffer(idx.getBuffer());
  return prim.clone().setIndices(acc);
}
