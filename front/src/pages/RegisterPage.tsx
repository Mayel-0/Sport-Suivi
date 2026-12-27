import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { PHRASE_LIMITES } from '../account/profil';
import { ApiError, apiPost, NetworkError, type Me } from '../api';
import { cachedMe, ouvrirSession, useMe } from '../auth';
import { useFinLancement } from '../lancement';
import { Alerte } from '../ui/Alerte';
import { Bas } from '../ui/Bas';
import type { TrameOptions } from '../ui/dessinTrame';
import { Icon } from '../ui/Icon';
import { useOnline } from '../workout/useOnline';
import { ChampMotDePasse, Marque } from './AuthParts';

// Même règle que le serveur (back/src/auth/password.ts).
const PASSWORD_MIN_LENGTH = 12;
/** Trame de la maquette inscription.html : plus courte que la connexion. */
const TRAME_INSCRIPTION: TrameOptions = { portee: () => 70, rMax: 6.6, grisJusqua: 1e4 };

interface Inscription {
  email: string;
  password: string;
  site: string;
}

// 403 vient aussi du contrôle d'origine : seul le plafond de comptes dit « complètes ».
const isFull = (err: Error | null) => err instanceof ApiError && err.status === 403 && /complètes/.test(err.message);
/** Refus qui bloquent le bouton jusqu'à la prochaine saisie : trop d'essais, inscriptions complètes. */
const isBlocking = (err: Error | null) => (err instanceof ApiError && err.status === 429) || isFull(err);
const isTaken = (err: Error | null) => err instanceof ApiError && err.status === 409;

/** « Trop de comptes…, réessaie dans une heure » → « dans une heure » (le serveur sait quelle limite joue). */
const retryDelay = (message: string) => message.match(/réessaie (.+)$/i)?.[1] ?? 'plus tard';

function ErrorText({ err }: { err: Error }) {
  if (isTaken(err)) {
    return (
      <>
        <strong>Cet email a déjà un compte.</strong> <Link to="/login">Se connecter</Link> avec cet email.
      </>
    );
  }
  if (err instanceof ApiError && err.status === 429) {
    return (
      <>
        <strong>Trop d’essais.</strong> Réessaie {retryDelay(err.message)}.
      </>
    );
  }
  if (isFull(err)) {
    return (
      <>
        <strong>Les inscriptions sont complètes.</strong> Les comptes existants marchent toujours.
      </>
    );
  }
  if (err instanceof ApiError && err.status === 400) return <>{err.message}.</>;
  if (err instanceof NetworkError) {
    return (
      <>
        <strong>Serveur injoignable.</strong> Vérifie ta connexion puis réessaie.
      </>
    );
  }
  return <>Inscription impossible pour le moment. Réessaie dans un instant.</>;
}

/** Règle du mot de passe, lue avant d'écrire : « 12 caractères au moins », puis le compte, puis une coche. */
function Regle({ id, length }: { id: string; length: number }) {
  const ok = length >= PASSWORD_MIN_LENGTH;
  return (
    <p className={ok ? 'regle regle--ok' : 'regle'} id={id} aria-live="polite">
      {ok && <Icon name="ok" />}
      {length > 0 && !ok ? (
        <>
          <b>
            {length}/{PASSWORD_MIN_LENGTH}
          </b>{' '}
          caractères, encore {PASSWORD_MIN_LENGTH - length}
        </>
      ) : (
        `${PASSWORD_MIN_LENGTH} caractères au moins`
      )}
    </p>
  );
}

/** Inscription ouverte (maquette inscription.html). Le compte créé est connecté et arrive sur l'accueil. */
export function RegisterPage() {
  const errorId = useId();
  const formId = useId();
  const regleId = useId();
  const password = useRef<HTMLInputElement>(null);
  const [length, setLength] = useState(0);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const me = useMe();
  // Comme la connexion : sans compte gardé, le formulaire n'attend pas le serveur.
  const [sansCompte] = useState(() => !cachedMe());
  useFinLancement(sansCompte || !me.isPending);
  const online = useOnline();
  // Compte tout juste créé : direction /bienvenue, pas l'accueil où mène un compte déjà connecté.
  const [created, setCreated] = useState(false);

  const register = useMutation({
    mutationFn: (body: Inscription) => apiPost<Me>('/auth/register', body),
    onSuccess: async (user) => {
      setCreated(true);
      await ouvrirSession(queryClient, user);
      navigate('/bienvenue', { replace: true }); // seule entrée de /bienvenue : un compte existant n'y est jamais arrêté
    },
  });

  if (me.data && !me.error && !created) return <Navigate to="/" replace />;

  // Bloqué seulement si le téléphone se sait hors ligne. Une coupure passagère en ligne (NetworkError)
  // est dite, et le bouton reste actif : on peut renvoyer dès que le réseau revient.
  const offline = !online;
  const full = isFull(register.error);
  const blocked = offline || isBlocking(register.error);
  const sending = register.isPending;
  const alert = register.error && !offline;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (blocked || sending) return;
    // Trop court : rien n'est envoyé, la règle sous le champ dit combien il en manque.
    if (length < PASSWORD_MIN_LENGTH) return password.current?.focus();
    const form = new FormData(event.currentTarget);
    register.mutate({ email: String(form.get('email')), password: String(form.get('password')), site: String(form.get('site') ?? '') });
  };
  // Une nouvelle saisie efface le refus précédent et réactive le bouton.
  const edited = () => {
    if (register.error && !full) register.reset();
  };

  return (
    <div className="ecran-connexion ecran-inscription">
      <Marque reglage={TRAME_INSCRIPTION}>
        Créer un{' '}
        <br />
        compte
      </Marque>

      {alert && (
        <div className="connexion__alerte">
          <Alerte bloc id={errorId}>
            <ErrorText err={register.error} />
          </Alerte>
        </div>
      )}
      {offline && (
        <p className="info" role="status">
          <Icon name="hors" />
          Hors connexion. L’inscription demande le réseau.
        </p>
      )}
      <form id={formId} onSubmit={onSubmit} className="connexion__form" noValidate>
        <div className="champ">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            required
            readOnly={sending || full}
            onChange={edited}
            aria-invalid={isTaken(register.error) || undefined}
            aria-describedby={isTaken(register.error) ? errorId : undefined}
          />
        </div>
        <ChampMotDePasse
          inputRef={password}
          autoComplete="new-password"
          describedBy={regleId}
          invalid={false}
          readOnly={sending || full}
          onChange={(e) => {
            setLength(e.target.value.length);
            edited();
          }}
        >
          <Regle id={regleId} length={length} />
        </ChampMotDePasse>
        {/* Champ piège : invisible et hors du clavier. Un robot le remplit, le serveur refuse. */}
        <div className="visuellement-cache" aria-hidden="true">
          <label htmlFor="site">Site web (laisser vide)</label>
          <input id="site" name="site" type="text" tabIndex={-1} autoComplete="off" />
        </div>
        <p className="note">
          Enregistré&nbsp;: ton email, tes séances, tes réglages et, si tu les donnes, ton objectif, ton niveau, ta taille et tes pesées.
          Tu peux tout exporter ou supprimer depuis ton profil.
        </p>
        <p className="note">{PHRASE_LIMITES}</p>
      </form>

      <Bas
        nav={false}
        lien={
          <>
            Déjà un compte&nbsp;?<Link to="/login">Se connecter</Link>
          </>
        }
        action={
          <button className="btn btn--action" type="submit" form={formId} aria-disabled={blocked || undefined} aria-busy={sending || undefined}>
            {sending ? (
              <>
                Création du compte
                <span className="envoi" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </>
            ) : (
              'Créer mon compte'
            )}
          </button>
        }
      />
    </div>
  );
}
