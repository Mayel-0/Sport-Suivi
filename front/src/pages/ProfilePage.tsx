import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { apiPatch, apiPost, isUnauthorized, NetworkError, type Me, type Theme } from '../api';
import { DeleteAccount } from '../account/DeleteAccount';
import { ExportData, useExport } from '../account/ExportData';
import { REST_HOURS_DEFAULT, RestSetting } from '../account/RestSetting';
import { useWeights } from '../account/poids';
import { formatPoids, GOAL_OPTIONS, INTENSITY_OPTIONS, labelOf, LEVEL_OPTIONS, PHRASE_LIMITES } from '../account/profil';
import { forgetAccount, ME_KEY, useMe } from '../auth';
import { HealthStatus } from '../HealthStatus';
import { BlocApplication } from '../pwa/BlocApplication';
import { Alerte } from '../ui/Alerte';
import { flush } from '../workout/sync';
import { readState } from '../workout/store';
import { Page } from './Page';

const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: 'dark', label: 'Sombre' },
  { value: 'light', label: 'Clair' },
  { value: 'system', label: 'Téléphone' },
];

/** Thème enregistré dans le compte : il suit l'utilisateur d'un appareil à l'autre. */
function ThemeSetting({ current }: { current: Theme }) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (theme: Theme) => apiPatch<Me>('/me', { theme }),
    onSuccess: (me) => queryClient.setQueryData(ME_KEY, me),
  });
  const shown = save.isPending ? save.variables : current;

  return (
    <section className="bloc" aria-labelledby="profil-theme">
      <h2 id="profil-theme">Thème</h2>
      <div className="themes" role="radiogroup" aria-labelledby="profil-theme">
        {THEME_OPTIONS.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name="theme"
              value={option.value}
              checked={shown === option.value}
              disabled={save.isPending}
              onChange={() => save.mutate(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
      <p className="bloc__note">« Téléphone » suit le réglage du téléphone.</p>
      {save.error && (
        <Alerte bloc>
          {save.error instanceof NetworkError ? 'Pas de connexion réseau : thème non enregistré.' : 'Thème non enregistré. Réessaie.'}
        </Alerte>
      )}
    </section>
  );
}

/** Une ligne de « Toi » : la réponse, ou « À remplir ». */
function LigneToi({ to, label, value }: { to: string; label: string; value?: string }) {
  return (
    <Link to={to} className={value ? undefined : 'a-remplir'}>
      {label}{' '}
      {value ? <b>{value}</b> : <span>À remplir</span>}
    </Link>
  );
}

/** Réponses de /bienvenue (maquette profil.html v5) : chaque ligne rouvre le même écran, titre « Toi ». */
function Toi({ me }: { me: Me }) {
  const { data: weights } = useWeights();
  const last = weights?.[0];
  return (
    <section className="bloc lignes" aria-labelledby="profil-toi">
      <h2 id="profil-toi">Toi</h2>
      <LigneToi to="/profil/toi" label="Objectif" value={labelOf(GOAL_OPTIONS, me.goal)} />
      <LigneToi to="/profil/toi" label="Intensité" value={labelOf(INTENSITY_OPTIONS, me.intensity)} />
      <LigneToi to="/profil/toi" label="Niveau" value={labelOf(LEVEL_OPTIONS, me.level)} />
      <LigneToi to="/profil/toi" label="Taille" value={me.heightCm ? `${me.heightCm}\u00a0cm` : undefined} />
      <LigneToi to="/profil/poids" label="Poids" value={last && formatPoids(last.weightKg)} />
      <p className="bloc__note">{PHRASE_LIMITES}</p>
    </section>
  );
}

export function ProfilePage() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const exporter = useExport();

  // Séries pas encore envoyées au moment de la déconnexion : perdues si on confirme.
  const [unsent, setUnsent] = useState(0);

  const leave = async () => {
    await forgetAccount(); // plus aucune donnée du compte sur le téléphone
    queryClient.clear(); // ni en mémoire
    navigate('/login', { replace: true });
  };
  const logout = useMutation({
    mutationFn: async (force: boolean) => {
      await flush(); // dernière chance d'envoyer ce qui attend
      const pending = (await readState()).outbox.length;
      if (pending > 0 && !force) return pending;
      await apiPost<void>('/auth/logout');
      return 0;
    },
    onSuccess: (pending) => (pending > 0 ? setUnsent(pending) : leave()),
    // Session déjà expirée : rien à fermer côté serveur, on sort quand même.
    onError: (err) => isUnauthorized(err) && leave(),
  });

  return (
    <Page title="Profil" className="ecran-profil" entete={me && <p className="tete__sous">{me.email}</p>}>
      {me && <Toi me={me} />}
      {me && <ThemeSetting current={me.theme} />}

      <section className="bloc lignes" aria-labelledby="profil-seances">
        <h2 id="profil-seances">Séances</h2>
        {/* Compte en cache d'avant ce réglage : la valeur par défaut du serveur. */}
        {me && <RestSetting current={me.restHours ?? REST_HOURS_DEFAULT} />}
      </section>

      <BlocApplication />

      <section className="bloc lignes" aria-labelledby="profil-compte">
        <h2 id="profil-compte">Compte</h2>
        <ExportData run={exporter} />
        {unsent > 0 ? (
          <div className="confirmer" role="alert">
            <p>
              {unsent} modification{unsent > 1 ? 's' : ''} de séance pas encore envoyée{unsent > 1 ? 's' : ''} (pas de réseau ?). Te
              déconnecter maintenant les efface de ce téléphone.
            </p>
            <button className="btn btn--encre" type="button" onClick={() => logout.mutate(true)} disabled={logout.isPending}>
              Se déconnecter quand même
            </button>
            <button className="btn btn--neutre" type="button" onClick={() => setUnsent(0)}>
              Annuler
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => logout.mutate(false)} disabled={logout.isPending}>
            {logout.isPending ? 'Déconnexion…' : 'Se déconnecter'}
          </button>
        )}
        {logout.error && !isUnauthorized(logout.error) && (
          <Alerte bloc>
            {logout.error instanceof NetworkError
              ? 'Pas de connexion réseau : déconnexion impossible pour le moment.'
              : 'Déconnexion impossible pour le moment. Réessaie.'}
          </Alerte>
        )}
        <DeleteAccount onDeleted={leave} onExport={() => exporter.mutate()} />
      </section>

      <section className="credits" aria-labelledby="profil-credits">
        <h2 id="profil-credits">Modèle 3D</h2>
        <p>
          Corps 3D&nbsp;: <a href="https://github.com/kalibismail/hoik-muscle-model">hoik-muscle-model</a>, adapté de Z-Anatomy (Gauthier
          Kervyn) et de BodyParts3D (© The Database Center for Life Science). Zones regroupées par muscle, retouchées et compressées pour
          Sport-Suivi. Ce modèle et notre version sont sous licence{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr">CC BY-SA 4.0</a>.
        </p>
        <p>
          Corps 2D&nbsp;: tracés de <a href="https://www.npmjs.com/package/@movekit-dev/muscle-map">MoveKit muscle-map</a>, licence MIT.
        </p>
        <HealthStatus />
      </section>
    </Page>
  );
}
