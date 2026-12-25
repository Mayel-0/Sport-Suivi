import { useState } from 'react';
import { Alerte } from '../ui/Alerte';
import { flushBriefly, getRegistration, isIos, promptInstall, usePwa } from './etat';
import { useEtatHorsLigne } from './horsLigne';
import { browserDeps, reinstallApp, type ReinstallResult } from './reinstaller';

/** « 25 déc. 2026, 17 h 40 » */
const dateConstruction = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const ECHEC: Record<Exclude<ReinstallResult, 'ok'>, string> = {
  'hors-ligne': 'Pas de réseau : mise à jour impossible. L’app actuelle reste utilisable hors ligne.',
  'echec-telechargement': 'Téléchargement interrompu. Rien n’a été effacé : l’app actuelle reste utilisable. Réessaie avec un meilleur réseau.',
};

/** Installer : bouton sur Android, marche à suivre sur iPhone, rien si l'app est déjà installée. */
function Installer() {
  const { installed, installable } = usePwa();
  if (installed) return null;
  if (installable) {
    return (
      <button type="button" onClick={() => void promptInstall()}>
        Installer l’app
      </button>
    );
  }
  if (isIos()) {
    return <p className="ligne__note">Pour l’installer&nbsp;: touche Partager, puis «&nbsp;Sur l’écran d’accueil&nbsp;».</p>;
  }
  return null;
}

function EtatHorsLigne() {
  const { verification, manque, effacable } = useEtatHorsLigne();
  const texte = verification ? 'Vérification…' : manque.length ? 'Pas encore prêt' : 'Prêt hors ligne';
  return (
    <>
      <p className="ligne" role="status">
        Hors ligne <b>{texte}</b>
      </p>
      {!verification && manque.length > 0 && <p className="ligne__note">Il manque {manque.join(', ')}.</p>}
      {!verification && !manque.length && effacable && (
        <p className="ligne__note">Le navigateur peut effacer ces données s’il manque de place&nbsp;: installe l’app pour les garder.</p>
      )}
    </>
  );
}

/**
 * « Mettre à jour l'app » : vérifie le réseau, envoie la file, retélécharge, purge et recharge.
 * Ne touche jamais à la séance en cours, à la file d'envoi ni à la connexion.
 */
function MettreAJour() {
  const [enCours, setEnCours] = useState(false);
  const [echec, setEchec] = useState<Exclude<ReinstallResult, 'ok'> | null>(null);
  const lancer = async () => {
    setEchec(null);
    if (!navigator.onLine) return setEchec('hors-ligne');
    setEnCours(true);
    const resultat = await reinstallApp(browserDeps(getRegistration, () => flushBriefly())).catch((): ReinstallResult => 'echec-telechargement');
    if (resultat !== 'ok') {
      setEchec(resultat);
      setEnCours(false);
    }
  };
  return (
    <>
      <button type="button" onClick={() => void lancer()} disabled={enCours} aria-busy={enCours || undefined}>
        {enCours ? 'Mise à jour…' : 'Mettre à jour l’app'}
      </button>
      {echec && <Alerte bloc>{ECHEC[echec]}</Alerte>}
    </>
  );
}

/** Profil, bloc « Application » : installation, version, état hors ligne et mise à jour, toujours visibles. */
export function BlocApplication() {
  return (
    <section className="bloc lignes" aria-labelledby="profil-app">
      <h2 id="profil-app">Application</h2>
      <Installer />
      <p className="ligne">
        Version{' '}
        <b className="version">
          {__APP_COMMIT__} · {dateConstruction(__APP_BUILT_AT__)}
        </b>
      </p>
      <EtatHorsLigne />
      <MettreAJour />
    </section>
  );
}
