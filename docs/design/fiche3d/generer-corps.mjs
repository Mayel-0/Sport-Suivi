// Regroupe les 44 régions de hoik-muscle-model sur les codes muscles de l'app, puis compresse.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const d = await io.read('muscles.glb');
const M = { pec_major_lower:'chest', pec_major_upper:'chest', anterior_delt:'shoulders', lateral_delt:'shoulders', posterior_delt:'shoulders', rotator_cuff:'shoulders',
  biceps:'biceps', brachialis:'biceps', triceps_lateral:'triceps', triceps_long:'triceps', triceps_medial:'triceps', brachioradialis:'forearms', forearm_extensors:'forearms', forearm_flexors:'forearms',
  upper_traps:'traps', mid_traps:'traps', lower_traps:'traps', neck_extensors:'traps', upper_lats:'lats', lower_lats:'lats', teres_major:'lats', rhomboids:'lats', erector_spinae:'lower_back',
  rectus_abdominis:'abs', obliques:'abs', transverse_abdominis:'abs', glute_max:'glutes', glute_med:'abductors', rectus_femoris:'quads', vastus_group:'quads',
  lateral_hamstrings:'hamstrings', medial_hamstrings:'hamstrings', adductors:'adductors', gastrocnemius:'calves', soleus:'calves' };
const compte = {};
for (const n of d.getRoot().listNodes()) { if (!n.getMesh()) continue; const c = M[n.getName()] ?? (n.getName()==='context_skin' ? 'peau' : 'neutre'); compte[c]=(compte[c]??0)+1; n.setName(c); n.getMesh().setName(c); }
const mat = d.createMaterial('m'); for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setMaterial(mat);
await d.transform(dedup(), weld(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write('corps.glb', d); console.log(compte);
