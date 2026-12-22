// Éléments 3D de Sport-Suivi : haltère et corps avec muscles.
// Chargé à part (import dynamique), jamais sur l'écran de saisie d'une série.
// Rendu à la demande : aucune image n'est calculée quand rien ne bouge ou hors écran.
import {
  AmbientLight, Box3, Color, DirectionalLight, Group, MeshLambertMaterial,
  PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const DPR_MAX = 2;
const DUREE_CONNEXION = 3200; // ms, un tour lent
const DUREE_PR = 1100;        // ms
const DUREE_FACE_DOS = 450;   // ms
const SENSIBILITE_DOIGT = 0.012; // rad par pixel

const lisse = (t) => 1 - Math.pow(1 - t, 3);
const aller = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Lit les jetons de couleur du thème (variables CSS --c-3d-*).
export function couleursDuTheme(el = document.documentElement) {
  const css = getComputedStyle(el);
  const lire = (nom) => css.getPropertyValue(nom).trim();
  return {
    neutre: lire('--c-3d-neutre'),
    principal: lire('--c-3d-principal'),
    secondaire: lire('--c-3d-secondaire'),
    acier: lire('--c-3d-acier'),
    disque: lire('--c-3d-disque'),
  };
}

// Socle commun : moteur, caméra, lumière mate, boucle à la demande, pause hors écran.
function creerVue(conteneur, { fov, position, cible }) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, DPR_MAX));
  const scene = new Scene();
  const camera = new PerspectiveCamera(fov, 1, 0.05, 20);
  camera.position.copy(position);
  camera.lookAt(cible);
  scene.add(new AmbientLight('#ffffff', 1.6));
  const lumiere = new DirectionalLight('#ffffff', 1.5);
  lumiere.position.set(1.5, 3, 4);
  scene.add(lumiere);

  const animations = new Set();
  let visible = true;
  let image = 0;

  function dessiner() {
    image = 0;
    const t = performance.now();
    for (const a of animations) {
      const p = Math.min(1, (t - a.debut) / a.duree);
      a.etape(p);
      if (p === 1) animations.delete(a);
    }
    renderer.render(scene, camera);
    if (animations.size && visible) image = requestAnimationFrame(dessiner);
  }
  const demander = () => { if (!image && visible) image = requestAnimationFrame(dessiner); };
  const animer = (duree, etape) => new Promise((fin) => {
    animations.add({ debut: performance.now(), duree, etape: (p) => { etape(p); if (p === 1) fin(); } });
    demander();
  });

  function retailler() {
    const { width, height } = conteneur.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    demander();
  }
  const surTaille = new ResizeObserver(retailler);
  surTaille.observe(conteneur);
  const surEcran = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) {
      // Une animation interrompue hors écran reprend là où le temps l'a menée.
      demander();
    } else if (image) {
      cancelAnimationFrame(image);
      image = 0;
    }
  });
  surEcran.observe(conteneur);

  conteneur.append(renderer.domElement);
  retailler();

  return {
    scene, camera, renderer, animer, demander,
    detruire() {
      surTaille.disconnect();
      surEcran.disconnect();
      if (image) cancelAnimationFrame(image);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

async function chargerModele(url) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (await loader.loadAsync(url)).scene;
}

function remplacerMateriaux(racine, couleurDe) {
  racine.traverse((o) => {
    if (!o.isMesh) return;
    o.material = new MeshLambertMaterial({ color: new Color(couleurDe(o)) });
  });
}

export async function monterHaltere(conteneur, url, couleurs) {
  const modele = await chargerModele(url);
  const vue = creerVue(conteneur, { fov: 30, position: new Vector3(0, 0.16, 0.62), cible: new Vector3(0, 0, 0) });
  const pivot = new Group();
  pivot.add(modele);
  pivot.rotation.set(0.15, -0.55, 0.12);
  vue.scene.add(pivot);
  const base = pivot.rotation.clone();

  const appliquer = (c) => {
    remplacerMateriaux(modele, (o) => (o.name === 'disques' ? c.disque : c.acier));
    vue.demander();
  };
  appliquer(couleurs);

  return {
    theme: appliquer,
    // Rotation lente à la connexion : un tour, puis arrêt.
    connexion: () => vue.animer(DUREE_CONNEXION, (p) => { pivot.rotation.y = base.y + lisse(p) * Math.PI * 2; }),
    // PR battu : l'haltère monte, bascule et revient, comme une répétition réussie.
    prBattu: () => vue.animer(DUREE_PR, (p) => {
      const monte = Math.sin(Math.PI * Math.min(1, p * 1.25));
      pivot.position.y = 0.035 * monte;
      pivot.rotation.z = base.z + 0.22 * monte;
      pivot.rotation.y = base.y + aller(p) * Math.PI;
      if (p === 1) pivot.rotation.y = base.y + Math.PI;
    }).then(() => { base.y = pivot.rotation.y % (Math.PI * 2); }),
    detruire: vue.detruire,
  };
}

// principal / secondaires : noms de maillages du GLB (slugs free-exercise-db : chest, lats…).
export async function monterCorps(conteneur, url, couleurs) {
  const modele = await chargerModele(url);
  const boite = new Box3().setFromObject(modele);
  const centre = boite.getCenter(new Vector3());
  modele.position.set(-centre.x, -centre.y, -centre.z);
  const pivot = new Group();
  pivot.add(modele);
  const vue = creerVue(conteneur, { fov: 24, position: new Vector3(0, 0.03, 4.1), cible: new Vector3(0, 0, 0) });
  vue.scene.add(pivot);

  let palette = couleurs;
  let selection = { principal: [], secondaires: [] };
  const appliquer = () => {
    remplacerMateriaux(modele, (o) => {
      if (selection.principal.includes(o.name)) return palette.principal;
      if (selection.secondaires.includes(o.name)) return palette.secondaire;
      return palette.neutre;
    });
    vue.demander();
  };

  const tourner = (angle) => {
    const depart = pivot.rotation.y;
    // chemin le plus court vers l'angle demandé
    const ecart = ((angle - depart + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    return vue.animer(DUREE_FACE_DOS, (p) => { pivot.rotation.y = depart + ecart * aller(p); });
  };

  // Rotation au doigt, horizontale seulement : le défilement vertical de la page reste libre.
  const toile = vue.renderer.domElement;
  let doigt = null;
  toile.addEventListener('pointerdown', (e) => { doigt = e.clientX; toile.setPointerCapture(e.pointerId); });
  toile.addEventListener('pointermove', (e) => {
    if (doigt === null) return;
    pivot.rotation.y += (e.clientX - doigt) * SENSIBILITE_DOIGT;
    doigt = e.clientX;
    vue.demander();
  });
  const lacher = () => { doigt = null; };
  toile.addEventListener('pointerup', lacher);
  toile.addEventListener('pointercancel', lacher);

  appliquer();
  return {
    theme: (c) => { palette = c; appliquer(); },
    afficher: (principal, secondaires = []) => { selection = { principal, secondaires }; appliquer(); },
    face: () => tourner(0),
    dos: () => tourner(Math.PI),
    // pour les captures : place le corps sans animation
    placer: (angle) => { pivot.rotation.y = angle; vue.demander(); },
    detruire: vue.detruire,
  };
}
