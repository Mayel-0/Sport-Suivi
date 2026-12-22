// Scène « personnage » de la fiche machine : grand corps 3D sur un sol, lumière et ombre douces.
// Chargé à la demande (import dynamique). Rendu à la demande : rien n'est calculé à l'arrêt
// ni hors écran. Maillages nommés avec les 15 codes de back/src/catalog/reference.ts.
import {
  CanvasTexture, CircleGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, Scene,
  ShadowMaterial, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const DPR_MAX = 2;
const TAILLE_OMBRE = 1024;
const SENSIBILITE = 0.011;      // rad par pixel glissé
const AMORTI = 0.9;             // élan conservé à chaque image après le lâcher
const ELAN_MIN = 0.0008;        // rad/image : en dessous, on s'arrête
const SEUIL_GLISSE = 6;         // px horizontaux avant de prendre la main sur le geste
const DUREE_TOUR = 550;         // ms, bascule face/dos
const HAUTEUR_REGARD = 0.84;    // m, point visé sur le corps
const CAMERA = new Vector3(0, 1.25, 4.4);

// Orientation de départ : le corps présente son muscle principal (0 = face, π = dos).
export const ANGLE_PAR_MUSCLE = {
  chest: 0, shoulders: 0.55, biceps: 0.35, triceps: Math.PI - 0.45, forearms: 0.35,
  traps: Math.PI, lats: Math.PI - 0.35, lower_back: Math.PI, abs: 0, glutes: Math.PI,
  quads: 0, hamstrings: Math.PI, adductors: 0.25, abductors: -1.2, calves: Math.PI,
};

const aller = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const angleProche = (depart, cible) => {
  const tour = Math.PI * 2;
  return depart + ((((cible - depart + Math.PI) % tour) + tour) % tour) - Math.PI;
};

/** Couleurs lues dans les variables CSS du thème (jetons de Léa). */
export function couleursDuTheme(el = document.documentElement) {
  const css = getComputedStyle(el);
  const lire = (nom) => css.getPropertyValue(nom).trim();
  return {
    neutre: lire('--c-3d-neutre'),
    principal: lire('--c-3d-principal'),
    secondaire: lire('--c-3d-secondaire'),
    sol: lire('--c-3d-sol'),
    ombre: lire('--c-3d-ombre'),
  };
}

// Disque de sol en dégradé : net au centre, fondu dans le fond vers les bords (profondeur sans décor).
function textureSol() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const d = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  d.addColorStop(0, 'rgba(255,255,255,1)');
  d.addColorStop(0.55, 'rgba(255,255,255,.75)');
  d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d;
  g.fillRect(0, 0, 256, 256);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function creerDecor(scene) {
  scene.add(new HemisphereLight('#ffffff', '#5a5450', 1.5));
  const cle = new DirectionalLight('#ffffff', 2.2);
  cle.position.set(0.7, 4, 2.6);
  cle.castShadow = true;
  cle.shadow.mapSize.set(TAILLE_OMBRE, TAILLE_OMBRE);
  cle.shadow.radius = 6;
  cle.shadow.bias = -0.0005;
  Object.assign(cle.shadow.camera, { left: -0.7, right: 0.7, top: 2, bottom: -0.2, near: 0.5, far: 6 });
  scene.add(cle);
  const contre = new DirectionalLight('#ffffff', 0.7); // détache la silhouette du fond, sans halo
  contre.position.set(-1.5, 2, -2.5);
  scene.add(contre);

  const sol = new Mesh(new CircleGeometry(1.25, 64), new MeshBasicMaterial({ map: textureSol(), transparent: true, depthWrite: false }));
  sol.rotation.x = -Math.PI / 2;
  const ombre = new Mesh(new CircleGeometry(1.25, 64), new ShadowMaterial({ opacity: 0.35 }));
  ombre.rotation.x = -Math.PI / 2;
  ombre.position.y = 0.001;
  ombre.receiveShadow = true;
  scene.add(sol, ombre);
  return { sol, ombre };
}

/**
 * Monte la scène dans `conteneur`.
 * @returns {Promise<{ afficher(principal: string[], secondaires: string[]): void, face(): Promise<void>, dos(): Promise<void>, orienter(angle: number, animer?: boolean): Promise<void>, theme(c: object): void, detruire(): void }>}
 */
export async function monterCorps(conteneur, url, couleurs, { mouvementReduit = false } = {}) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const modele = gltf.scene;

  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, DPR_MAX));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // ombre recalculée seulement quand le corps tourne

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.copy(CAMERA);
  camera.lookAt(0, HAUTEUR_REGARD, 0);
  const decor = creerDecor(scene);

  const pivot = new Group();
  pivot.add(modele);
  scene.add(pivot);
  const materiaux = new Map();
  modele.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    // GLTFLoader rend les noms uniques (lats, lats_1…) : on revient au code du muscle.
    const code = o.name.replace(/_\d+$/, '');
    if (!materiaux.has(code)) materiaux.set(code, new MeshStandardMaterial({ roughness: 0.82, metalness: 0 }));
    o.material = materiaux.get(code);
  });

  let palette = couleurs;
  let selection = { principal: [], secondaires: [] };
  const peindre = () => {
    for (const [nom, m] of materiaux) {
      const role = selection.principal.includes(nom) ? 'principal' : selection.secondaires.includes(nom) ? 'secondaire' : 'neutre';
      m.color = new Color(palette[role]);
    }
    decor.sol.material.color = new Color(palette.sol);
    decor.ombre.material.color = new Color(palette.ombre);
  };

  // ── Boucle à la demande ──
  let visible = true;
  let image = 0;
  let elan = 0;
  let tween = null;
  const dessiner = () => {
    image = 0;
    if (tween) {
      const p = Math.min(1, (performance.now() - tween.debut) / tween.duree);
      pivot.rotation.y = tween.de + (tween.vers - tween.de) * aller(p);
      if (p === 1) { tween.fin(); tween = null; }
    } else if (Math.abs(elan) > ELAN_MIN) {
      pivot.rotation.y += elan;
      elan *= AMORTI;
    } else {
      elan = 0;
    }
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    if ((tween || elan) && visible) image = requestAnimationFrame(dessiner);
  };
  const demander = () => { if (!image && visible) image = requestAnimationFrame(dessiner); };

  const orienter = (angle, animer = !mouvementReduit) => new Promise((fin) => {
    elan = 0;
    if (!animer) { pivot.rotation.y = angle; demander(); fin(); return; }
    tween = { debut: performance.now(), duree: DUREE_TOUR, de: pivot.rotation.y, vers: angleProche(pivot.rotation.y, angle), fin };
    demander();
  });

  // ── Rotation au doigt ──
  // touch-action: pan-y laisse le défilement vertical au navigateur ; on ne prend la main
  // qu'une fois le geste franchement horizontal.
  const toile = renderer.domElement;
  toile.style.touchAction = 'pan-y';
  let geste = null;
  toile.addEventListener('pointerdown', (e) => {
    geste = { x: e.clientX, y: e.clientY, actif: false, id: e.pointerId };
    tween = null;
    elan = 0;
  });
  toile.addEventListener('pointermove', (e) => {
    if (!geste || e.pointerId !== geste.id) return;
    const dx = e.clientX - geste.x;
    if (!geste.actif) {
      if (Math.abs(dx) < SEUIL_GLISSE || Math.abs(dx) < Math.abs(e.clientY - geste.y)) return;
      geste.actif = true;
      toile.setPointerCapture(e.pointerId);
    }
    const pas = dx * SENSIBILITE;
    pivot.rotation.y += pas;
    elan = mouvementReduit ? 0 : pas;
    geste.x = e.clientX;
    demander();
  });
  const lacher = () => { geste = null; demander(); };
  toile.addEventListener('pointerup', lacher);
  toile.addEventListener('pointercancel', () => { geste = null; elan = 0; });

  // ── Taille et visibilité ──
  const retailler = () => {
    const { width, height } = conteneur.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    demander();
  };
  const surTaille = new ResizeObserver(retailler);
  surTaille.observe(conteneur);
  const surEcran = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) demander();
    else if (image) { cancelAnimationFrame(image); image = 0; }
  });
  surEcran.observe(conteneur);

  conteneur.append(toile);
  peindre();
  retailler();

  return {
    afficher(principal, secondaires = []) {
      selection = { principal, secondaires };
      peindre();
      demander();
    },
    face: () => orienter(0),
    dos: () => orienter(Math.PI),
    orienter,
    theme(c) { palette = c; peindre(); demander(); },
    detruire() {
      surTaille.disconnect();
      surEcran.disconnect();
      if (image) cancelAnimationFrame(image);
      renderer.dispose();
      toile.remove();
    },
  };
}
