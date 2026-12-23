import { useEffect, useRef, useState } from 'react';
// Importé par Vite : le nom du fichier change avec son contenu, le cache du téléphone suit les mises à jour.
import MODELE from '../corps3d/corps.glb?url';
import type { Corps3D } from '../corps3d/corps3d';
import { Corps2D, VUE_PAR_MUSCLE } from './Corps2D';


/** Même test que webglDisponible() de Diane, sans charger three.js pour le faire. */
function webgl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') ?? c.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

/** Fondu croisé 2D → 3D (handoff v4.1 : 250 ms), plus une marge avant de retirer le 2D. */
const FONDU_3D_MS = 300;

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const couleurs = () => ({ neutre: css('--m-neutre'), principal: css('--m-principal'), secondaire: css('--m-secondaire') });

interface CorpsFicheProps {
  principal: string[];
  secondaires: string[];
  /** Muscle choisi : le corps 3D se tourne vers lui, le 2D montre la bonne vue. */
  choisi: string | null;
  /** Muscle touché sur le corps 3D (null : rien). */
  onToucher: (code: string | null) => void;
  /** 3D montée (true) ou corps 2D (false), pour le texte d'aide. */
  onMode: (troisD: boolean) => void;
  description: string;
  /** Exercice pas encore arrivé : corps 2D neutre, la 3D attend les vrais muscles. */
  enAttente?: boolean;
}

/**
 * Corps de la fiche machine. Le 3D (three.js + modèle) n'est chargé qu'ici, à la demande ;
 * sans WebGL, hors ligne sans cache ou en cas d'échec, le corps 2D reste affiché.
 */
export function CorpsFiche({ principal, secondaires, choisi, onToucher, onMode, description, enAttente = false }: CorpsFicheProps) {
  const boite = useRef<HTMLDivElement>(null);
  const corps = useRef<Corps3D | null>(null);
  const [troisD, setTroisD] = useState(false);
  const rappels = useRef({ onToucher, onMode });
  useEffect(() => {
    rappels.current = { onToucher, onMode };
  });
  const cle = `${principal.join()}|${secondaires.join()}`;
  // Le 2D reste sous la 3D le temps du fondu croisé, puis il est retiré.
  const [fonduFini, setFonduFini] = useState<string | null>(null);
  useEffect(() => {
    if (!troisD) return;
    const minuteur = setTimeout(() => setFonduFini(cle), FONDU_3D_MS);
    return () => clearTimeout(minuteur);
  }, [troisD, cle]);

  useEffect(() => {
    const el = boite.current;
    if (!el || enAttente || !webgl()) return;
    const arret = new AbortController();
    let theme: MutationObserver | undefined;
    (async () => {
      try {
        const { monterCorps } = await import('../corps3d/corps3d.js');
        const monte = await monterCorps(el, MODELE, {
          calme: matchMedia('(prefers-reduced-motion: reduce)').matches,
          auToucher: (code) => rappels.current.onToucher(code),
          signal: arret.signal,
        });
        if (arret.signal.aborted) return monte.detruire();
        corps.current = monte;
        const peindre = () => monte.peindre(couleurs(), principal, secondaires);
        peindre();
        monte.orienterVers(principal[0] ?? 'chest', false);
        theme = new MutationObserver(peindre);
        theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
        setTroisD(true);
        rappels.current.onMode(true);
      } catch {
        // Hors ligne sans cache, modèle introuvable, WebGL perdu : le corps 2D reste.
      }
    })();
    return () => {
      arret.abort();
      theme?.disconnect();
      corps.current?.detruire();
      corps.current = null;
      setTroisD(false);
    };
    // principal et secondaires sont résumés par `cle`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, enAttente]);

  useEffect(() => {
    if (choisi) corps.current?.orienterVers(choisi);
  }, [choisi]);

  const vue = VUE_PAR_MUSCLE[choisi ?? principal[0]] ?? 'face';
  return (
    <div className="corps3d" ref={boite} role="img" aria-label={description} data-mode={troisD ? '3d' : '2d'}>
      {!(troisD && fonduFini === cle) && <Corps2D principal={principal} secondaires={secondaires} vues={[vue]} />}
    </div>
  );
}
