// Copie de docs/design/3d/module/corps3d.js (Diane, branche design/3d). Ne pas modifier ici : refaire la copie.
// Corps 3D de la fiche machine, prêt pour l'app (base : corps3d-source.js validé par Maël).
// Sans décor : fond transparent, le fond et l'ombre sont dessinés par la page.
// Chargé à la demande par import() ; rien ne tourne à l'arrêt ; detruire() libère tout.
import {
  Box3, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, MeshStandardMaterial,
  PerspectiveCamera, PMREMGenerator, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const HAUTEUR = 1.78;        // m, taille du corps après mise à l'échelle
const SENS = 0.011;          // rad par pixel glissé
const AMORTI = 0.92;         // élan gardé à chaque image après le lâcher
const ELAN_MIN = 0.0008;     // rad/image : en dessous, arrêt
const SEUIL = 6;             // px avant de distinguer glisser / toucher
const LACHER_VIF = 60;       // ms : un lâcher plus tardif après le dernier mouvement ne lance pas d'élan
const CHAMP = 16;            // degrés, champ vertical de la caméra
const DUREE_TOUR = 600;      // ms, rotation vers un muscle
const DPR_MAX = 2.5;

/** Les 15 codes de back/src/catalog/reference.ts. */
export const CODES_MUSCLES = [
  'chest', 'shoulders', 'biceps', 'triceps', 'forearms', 'traps', 'lats', 'lower_back',
  'abs', 'glutes', 'quads', 'hamstrings', 'adductors', 'abductors', 'calves',
];

/**
 * Orientation de départ qui montre le mieux chaque muscle (rad, 0 = face, π = dos,
 * négatif = le corps tourne vers sa gauche et montre son côté droit). Vérifiées une à une
 * sur la planche des 15 muscles.
 */
export const ANGLE_PAR_MUSCLE = {
  chest: -0.3, shoulders: -0.75, biceps: -0.45, triceps: Math.PI - 0.5, forearms: -0.6,
  traps: Math.PI, lats: Math.PI - 0.35, lower_back: Math.PI, abs: -0.2, glutes: Math.PI - 0.3,
  quads: -0.3, hamstrings: Math.PI, adductors: -0.35, abductors: -2.3, calves: Math.PI - 0.3,
};

// Muscles cachés sous d'autres : quand on les montre, ce qui les couvre devient translucide.
// Les lombaires sont sous l'aponévrose du grand dorsal (et sous la nappe qui bouche les fentes).
const VOILES = { lower_back: ['lats', 'nappe'] };
const OPACITE_VOILE = 0.22;

const codeDe = (objet) => objet.name.replace(/_\d+$/, ''); // GLTFLoader renomme les doublons (lats_1…)

/** true si le navigateur peut afficher la 3D ; sinon, garder le corps 2D. */
export function webglDisponible() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') ?? c.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

/**
 * @typedef {{ neutre: string, principal: string, secondaire: string }} Couleurs
 * @typedef {{
 *   peindre(couleurs: Couleurs, principal: string[], secondaires: string[]): void,
 *   tourner(angle: number, anime?: boolean): void,
 *   orienterVers(code: string, anime?: boolean): void,
 *   detruire(): void,
 * }} Corps3D
 */

/**
 * Monte le corps dans `boite` (élément positionné, taille fixée par la page).
 * @param {HTMLElement} boite
 * @param {string | ArrayBuffer} source URL du .glb (chargé à la demande) ou son contenu
 * @param {{ calme?: boolean, auToucher?: (code: string | null) => void, signal?: AbortSignal }} [options]
 *   calme : prefers-reduced-motion, ni élan ni rotation animée.
 * @returns {Promise<Corps3D>}
 */
export async function monterCorps(boite, source, { calme = false, auToucher = () => {}, signal } = {}) {
  const octets = typeof source === 'string' ? await chargerOctets(source, signal) : source;
  const modele = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(octets, '')).scene;
  if (signal?.aborted) { libererObjet(modele); throw new DOMException('Annulé', 'AbortError'); }

  const rendu = new WebGLRenderer({ antialias: true, alpha: true });
  rendu.setPixelRatio(Math.min(devicePixelRatio, DPR_MAX));
  const scene = new Scene();
  const pmrem = new PMREMGenerator(rendu);
  const piece = new RoomEnvironment();
  scene.environment = pmrem.fromScene(piece, 0.04).texture;
  scene.environmentIntensity = 0.38;
  scene.add(new HemisphereLight('#ffffff', '#8a817b', 0.35));
  const cle = new DirectionalLight('#ffffff', 2.1);
  cle.position.set(1.6, 3, 3);
  const bord = new DirectionalLight('#ffffff', 1.1);
  bord.position.set(-2.5, 1.5, -2);
  scene.add(cle, bord);

  // Pieds au sol, centré, mis à HAUTEUR.
  const b = new Box3().setFromObject(modele);
  const taille = b.getSize(new Vector3());
  const centre = b.getCenter(new Vector3());
  const k = HAUTEUR / taille.y;
  modele.scale.multiplyScalar(k);
  modele.position.set(modele.position.x * k - centre.x * k, modele.position.y * k - b.min.y * k, modele.position.z * k - centre.z * k);
  const pivot = new Group();
  pivot.add(modele);
  scene.add(pivot);

  const materiaux = new Map();
  const cibles = [];
  modele.traverse((o) => {
    if (!o.isMesh) return;
    const code = codeDe(o);
    if (!materiaux.has(code)) {
      materiaux.set(code, new MeshStandardMaterial({ roughness: 0.62, metalness: 0, vertexColors: true, side: DoubleSide, transparent: code === 'peau' }));
    }
    o.material = materiaux.get(code);
    cibles.push(o);
  });

  const camera = new PerspectiveCamera(CHAMP, 1, 0.1, 40);
  let visible = true;
  let image = 0;
  let elan = 0;
  let tour = null;
  let geste = null;
  let detruit = false;

  const demander = () => { if (!image && visible && !detruit) image = requestAnimationFrame(dessiner); };
  function dessiner() {
    image = 0;
    if (tour) {
      const p = Math.min(1, (performance.now() - tour.debut) / DUREE_TOUR);
      pivot.rotation.y = tour.de + (tour.vers - tour.de) * (1 - (1 - p) ** 3);
      if (p === 1) tour = null;
    } else if (!geste && Math.abs(elan) > ELAN_MIN) {
      pivot.rotation.y += elan;   // l'élan ne s'applique qu'après le lâcher
      elan *= AMORTI;
    } else {
      elan = 0;
    }
    rendu.render(scene, camera);
    if (tour || elan) demander();
  }

  // ── Gestes : glisser horizontal = tourner ; toucher court = choisir un muscle ──
  const toile = rendu.domElement;
  // taille CSS fixée ici : setSize(…, false) ne touche qu'au tampon de dessin
  Object.assign(toile.style, { width: '100%', height: '100%', display: 'block', touchAction: 'pan-y' }); // pan-y : le défilement vertical reste à la page
  const toucher = (e) => {
    const r = toile.getBoundingClientRect();
    const rayon = new Raycaster();
    rayon.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    const touche = rayon.intersectObjects(cibles)[0];
    const code = touche ? codeDe(touche.object) : null;
    auToucher(CODES_MUSCLES.includes(code) ? code : null);
  };
  const surAppui = (e) => {
    geste = { x: e.clientX, x0: e.clientX, y0: e.clientY, id: e.pointerId, actif: false, v: 0, t: 0 };
    tour = null;
    elan = 0;
  };
  const surMouvement = (e) => {
    if (!geste || e.pointerId !== geste.id) return;
    const dx = e.clientX - geste.x;
    if (!geste.actif) {
      if (Math.abs(dx) < SEUIL || Math.abs(dx) < Math.abs(e.clientY - geste.y0)) return;
      geste.actif = true;
      toile.setPointerCapture(e.pointerId);
    }
    pivot.rotation.y += dx * SENS;
    geste.v = dx * SENS;
    geste.t = e.timeStamp;
    geste.x = e.clientX;
    demander();
  };
  const surLacher = (e) => {
    if (!geste || e.pointerId !== geste.id) return;
    if (geste.actif) {
      if (!calme && e.timeStamp - geste.t < LACHER_VIF) elan = geste.v;
    } else if (Math.hypot(e.clientX - geste.x0, e.clientY - geste.y0) < SEUIL) {
      toucher(e);
    }
    geste = null;
    demander();
  };
  const surAnnulation = () => { geste = null; };
  toile.addEventListener('pointerdown', surAppui);
  toile.addEventListener('pointermove', surMouvement);
  toile.addEventListener('pointerup', surLacher);
  toile.addEventListener('pointercancel', surAnnulation);

  // ── Taille et visibilité ──
  const surTaille = new ResizeObserver(() => {
    const { width: w, height: h } = boite.getBoundingClientRect();
    if (!w || !h) return;
    rendu.setSize(w, h, false);
    camera.aspect = w / h;
    const recul = Math.max(HAUTEUR * 1.03, (0.86 / w) * h) / 2 / Math.tan((CHAMP * Math.PI) / 360);
    camera.position.set(0, HAUTEUR / 2 + 0.25, recul);
    camera.lookAt(0, HAUTEUR / 2, 0);
    camera.updateProjectionMatrix();
    demander();
  });
  surTaille.observe(boite);
  const surEcran = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) demander();
    else if (image) { cancelAnimationFrame(image); image = 0; }
  });
  surEcran.observe(boite);
  boite.append(toile);

  const tourner = (angle, anime = !calme) => {
    const r = pivot.rotation.y;
    const tourComplet = Math.PI * 2;
    elan = 0;
    if (anime) tour = { debut: performance.now(), de: r, vers: r + ((((angle - r + Math.PI) % tourComplet) + tourComplet) % tourComplet) - Math.PI };
    else { tour = null; pivot.rotation.y = angle; }
    demander();
  };

  return {
    peindre({ neutre, principal, secondaire }, principaux, secondaires) {
      const voiles = new Set([...principaux, ...secondaires].flatMap((c) => VOILES[c] ?? []));
      for (const [code, m] of materiaux) {
        m.color = new Color(principaux.includes(code) ? principal : secondaires.includes(code) ? secondaire : neutre);
        const voile = voiles.has(code) && !principaux.includes(code);
        m.transparent = voile || code === 'peau';
        m.opacity = voile ? OPACITE_VOILE : 1;
        m.depthWrite = !voile;
        m.needsUpdate = true;
      }
      demander();
    },
    tourner,
    orienterVers: (code, anime) => tourner(ANGLE_PAR_MUSCLE[code] ?? 0, anime),
    detruire() {
      if (detruit) return;
      detruit = true;
      if (image) cancelAnimationFrame(image);
      surTaille.disconnect();
      surEcran.disconnect();
      toile.removeEventListener('pointerdown', surAppui);
      toile.removeEventListener('pointermove', surMouvement);
      toile.removeEventListener('pointerup', surLacher);
      toile.removeEventListener('pointercancel', surAnnulation);
      libererObjet(modele);
      materiaux.forEach((m) => m.dispose());
      scene.environment.dispose();
      piece.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
      pmrem.dispose();
      rendu.dispose();
      rendu.forceContextLoss(); // rend le contexte WebGL tout de suite (limite par page sur mobile)
      toile.remove();
    },
  };
}

async function chargerOctets(url, signal) {
  const reponse = await fetch(url, { signal });
  if (!reponse.ok) throw new Error(`Corps 3D introuvable (${reponse.status}) : ${url}`);
  return reponse.arrayBuffer();
}

function libererObjet(racine) {
  racine.traverse((o) => {
    o.geometry?.dispose();
    const m = o.material;
    (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => x.dispose());
  });
}
