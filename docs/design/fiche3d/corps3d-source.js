// Corps 3D de la fiche machine, sans décor : le fond et l'ombre sont dessinés par la page.
import { Box3, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const HAUTEUR = 1.78, SENS = 0.011, AMORTI = 0.92, SEUIL = 6, CHAMP = 16;
const code = (o) => o.name.replace(/_\d+$/, '');

export async function monterCorps(boite, octets, { calme = false, auToucher = () => {} } = {}) {
  const modele = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(octets, '')).scene;
  const rendu = new WebGLRenderer({ antialias: true, alpha: true });
  rendu.setPixelRatio(Math.min(devicePixelRatio, 2.5));
  const scene = new Scene();
  const env = new PMREMGenerator(rendu);
  scene.environment = env.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.38;
  scene.add(new HemisphereLight('#ffffff', '#8a817b', 0.35));
  const cle = new DirectionalLight('#ffffff', 2.1); cle.position.set(1.6, 3, 3); scene.add(cle);
  const bord = new DirectionalLight('#ffffff', 1.1); bord.position.set(-2.5, 1.5, -2); scene.add(bord);

  const b = new Box3().setFromObject(modele), t = b.getSize(new Vector3()), c = b.getCenter(new Vector3());
  const k = HAUTEUR / t.y;
  modele.scale.multiplyScalar(k); modele.position.set(modele.position.x * k - c.x * k, modele.position.y * k - b.min.y * k, modele.position.z * k - c.z * k);
  const pivot = new Group(); pivot.add(modele); scene.add(pivot);

  const mats = new Map(), cibles = [];
  modele.traverse((o) => {
    if (!o.isMesh) return;
    const n = code(o);
    if (!mats.has(n)) mats.set(n, new MeshStandardMaterial({ roughness: 0.62, metalness: 0, vertexColors: true, side: DoubleSide, transparent: n === 'peau' }));
    o.material = mats.get(n); cibles.push(o);
  });

  const camera = new PerspectiveCamera(CHAMP, 1, 0.1, 40);
  let visible = true, image = 0, elan = 0, tour = null;
  const dessiner = () => {
    image = 0;
    if (tour) { const p = Math.min(1, (performance.now() - tour.t) / 600), e = 1 - (1 - p) ** 3; pivot.rotation.y = tour.a + (tour.b - tour.a) * e; if (p === 1) tour = null; }
    else if (!geste && Math.abs(elan) > 0.0008) { pivot.rotation.y += elan; elan *= AMORTI; }
    else elan = 0;
    rendu.render(scene, camera);
    if (tour || elan) demander();
  };
  const demander = () => { if (!image && visible) image = requestAnimationFrame(dessiner); };

  const toile = rendu.domElement; toile.style.touchAction = 'pan-y';
  let geste = null;
  toile.addEventListener('pointerdown', (e) => { geste = { x: e.clientX, x0: e.clientX, y0: e.clientY, id: e.pointerId, actif: false, v: 0, t: 0 }; tour = null; elan = 0; });
  toile.addEventListener('pointermove', (e) => {
    if (!geste || e.pointerId !== geste.id) return;
    const dx = e.clientX - geste.x;
    if (!geste.actif) { if (Math.abs(dx) < SEUIL || Math.abs(dx) < Math.abs(e.clientY - geste.y0)) return; geste.actif = true; toile.setPointerCapture(e.pointerId); }
    pivot.rotation.y += dx * SENS; geste.v = dx * SENS; geste.t = e.timeStamp; geste.x = e.clientX; demander();
  });
  toile.addEventListener('pointerup', (e) => {
    if (!geste) return;
    if (geste.actif) { if (!calme && e.timeStamp - geste.t < 60) elan = geste.v; }
    else if (Math.hypot(e.clientX - geste.x0, e.clientY - geste.y0) < SEUIL) {
      const r = toile.getBoundingClientRect(), s = new Raycaster();
      s.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      const h = s.intersectObjects(cibles)[0]; auToucher(h ? code(h.object) : null);
    }
    geste = null; demander();
  });
  toile.addEventListener('pointercancel', () => { geste = null; });

  new ResizeObserver(() => {
    const { width: w, height: h } = boite.getBoundingClientRect(); if (!w || !h) return;
    rendu.setSize(w, h, false); camera.aspect = w / h;
    const d = Math.max(HAUTEUR * 1.03, (0.86 / w) * h) / 2 / Math.tan((CHAMP * Math.PI) / 360);
    camera.position.set(0, HAUTEUR / 2 + 0.25, d); camera.lookAt(0, HAUTEUR / 2, 0); camera.updateProjectionMatrix(); demander();
  }).observe(boite);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) demander(); }).observe(boite);
  boite.append(toile);

  return {
    peindre({ neutre, principal, secondaire }, p, s) { for (const [n, m] of mats) m.color = new Color(p.includes(n) ? principal : s.includes(n) ? secondaire : neutre); demander(); },
    tourner(a, anime = !calme) { const z = Math.PI * 2, r = pivot.rotation.y; elan = 0; if (!anime) pivot.rotation.y = a; else tour = { t: performance.now(), a: r, b: r + ((((a - r + Math.PI) % z) + z) % z) - Math.PI }; demander(); },
  };
}
