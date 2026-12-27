import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { apiPatch, apiPost, NetworkError, type BodyWeight, type Goal, type Intensity, type Level, type Me, type ProfileAnswers } from '../api';
import { rememberWeights, sortWeights, today, WEIGHTS_KEY } from '../account/poids';
import {
  fourchetteDe,
  GOAL_OPTIONS,
  HEIGHT_CM,
  INTENSITY_OPTIONS,
  LEVEL_OPTIONS,
  lireNombre,
  WEIGHT_KG,
} from '../account/profil';
import { ME_KEY, useMe } from '../auth';
import { Alerte } from '../ui/Alerte';
import { Etape } from '../ui/Etape';
import { Segments } from '../ui/Segments';
import { Page } from './Page';

interface BienvenueProps {
  /** bienvenue : juste après l'inscription ; toi : ouvert depuis le profil. */
  mode: 'bienvenue' | 'toi';
}

interface Saisie {
  goal: Goal | null;
  intensity: Intensity | null;
  level: Level | null;
  taille: string;
  poids: string;
}

type Erreurs = Partial<Record<'taille' | 'poids', string>>;

/** Vérifie taille et poids avant l'envoi ; le serveur revérifie les mêmes bornes. */
function verifier(saisie: Saisie): { answers: ProfileAnswers; poids: number | null; erreurs: Erreurs } {
  const taille = lireNombre(saisie.taille);
  const poids = lireNombre(saisie.poids);
  const erreurs: Erreurs = {};
  if (taille !== null && !(Number.isInteger(taille) && taille >= HEIGHT_CM.min && taille <= HEIGHT_CM.max)) {
    erreurs.taille = `Taille en cm, entre ${HEIGHT_CM.min} et ${HEIGHT_CM.max}.`;
  }
  if (poids !== null && !(poids >= WEIGHT_KG.min && poids <= WEIGHT_KG.max)) {
    erreurs.poids = `Poids en kg, entre ${WEIGHT_KG.min} et ${WEIGHT_KG.max}.`;
  }
  return { answers: { goal: saisie.goal, intensity: saisie.intensity, level: saisie.level, heightCm: taille }, poids, erreurs };
}

const echec = (err: unknown) =>
  err instanceof NetworkError
    ? 'Pas de connexion réseau : rien n’est perdu, tes réponses restent là. Réessaie quand le réseau revient.'
    : 'Pas enregistré : le serveur ne répond pas. Tes réponses restent là, réessaie.';

/**
 * /bienvenue (une fois, après l'inscription) : une question par écran, répondre passe à la suivante.
 * « Toi » (depuis le profil) : les mêmes réponses sur un seul écran, pour en corriger une.
 * Tout est facultatif : toucher à nouveau un choix le retire. Le poids saisi ajoute une pesée du jour.
 */
export function BienvenuePage({ mode }: BienvenueProps) {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // Chaque question a son entrée d'historique : le retour du téléphone revient à la question d'avant,
  // les réponses restent (même écran). En sortant, on rembobine d'abord : le retour depuis l'accueil
  // ne rouvre pas le questionnaire.
  const location = useLocation();
  const pas = (location.state as { pas?: number } | null)?.pas ?? 0;
  const [sortir, setSortir] = useState(false);
  const ids = { objectif: useId(), intensite: useId(), niveau: useId(), mesures: useId(), taille: useId(), poids: useId(), erreur: useId() };
  const [saisie, setSaisie] = useState<Saisie>(() => ({
    goal: me?.goal ?? null,
    intensity: me?.intensity ?? null,
    level: me?.level ?? null,
    taille: me?.heightCm ? String(me.heightCm) : '',
    poids: '',
  }));
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const sortie = mode === 'toi' ? '/profil' : '/';

  const save = useMutation({
    mutationFn: async ({ answers, poids }: { answers: ProfileAnswers; poids: number | null }) => {
      const updated = await apiPatch<Me>('/me', answers);
      queryClient.setQueryData(ME_KEY, updated);
      if (poids === null) return;
      const added = await apiPost<BodyWeight>('/me/weights', { weightKg: poids, measuredOn: today() });
      queryClient.setQueryData<BodyWeight[]>(WEIGHTS_KEY, (items = []) => rememberWeights(sortWeights([added, ...items])));
    },
    onSuccess: () => (mode === 'bienvenue' ? quitter() : navigate(sortie)),
  });

  const change = (patch: Partial<Saisie>) => {
    setSaisie((s) => ({ ...s, ...patch }));
    if (save.error) save.reset();
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    const checked = verifier(saisie);
    setErreurs(checked.erreurs);
    if (Object.keys(checked.erreurs).length > 0) return;
    save.mutate(checked);
  };
  const { bas, haut } = fourchetteDe(saisie);
  const formId = useId();
  useEffect(() => {
    if (sortir && pas === 0) navigate(sortie, { replace: true });
  }, [sortir, pas, navigate, sortie]);
  function quitter() {
    if (pas === 0) return navigate(sortie, { replace: true });
    setSortir(true);
    void navigate(-pas);
  }

  const mesures = (
    <>
      <div className="mesures" role="group" aria-labelledby={ids.mesures}>
        <div className="champ unite">
          <label htmlFor={ids.taille}>Taille</label>
          <input
            id={ids.taille}
            inputMode="numeric"
            autoComplete="off"
            placeholder="—"
            value={saisie.taille}
            onChange={(e) => change({ taille: e.target.value })}
            aria-invalid={!!erreurs.taille || undefined}
            aria-describedby={erreurs.taille ? `${ids.taille}-err` : undefined}
          />
          <span aria-hidden="true">cm</span>
        </div>
        <div className="champ unite">
          <label htmlFor={ids.poids}>{mode === 'toi' ? 'Poids du jour' : 'Poids'}</label>
          <input
            id={ids.poids}
            inputMode="decimal"
            autoComplete="off"
            placeholder="—"
            value={saisie.poids}
            onChange={(e) => change({ poids: e.target.value })}
            aria-invalid={!!erreurs.poids || undefined}
            aria-describedby={erreurs.poids ? `${ids.poids}-err` : undefined}
          />
          <span aria-hidden="true">kg</span>
        </div>
      </div>
      {erreurs.taille && (
        <Alerte bloc id={`${ids.taille}-err`}>
          {erreurs.taille}
        </Alerte>
      )}
      {erreurs.poids && (
        <Alerte bloc id={`${ids.poids}-err`}>
          {erreurs.poids}
        </Alerte>
      )}
    </>
  );

  if (mode === 'bienvenue') {
    const suite = () => navigate(location.pathname, { state: { pas: pas + 1 } });
    const commun = {
      etape: pas + 1,
      total: 4,
      className: 'ecran-bienvenue',
      onRetour: () => (pas ? navigate(-1) : quitter()),
      retour: pas ? 'Revenir' : 'Passer les questions',
    };
    const passer = (
      <button className="btn btn--neutre" type="button" onClick={suite}>
        Passer
      </button>
    );
    if (pas === 0) {
      return (
        <Etape key={0} titre="Ton objectif&nbsp;?" {...commun} action={passer}>
          <GrandsChoix nom="Ton objectif" options={GOAL_OPTIONS} value={saisie.goal} onChoix={(goal) => (change({ goal }), suite())} />
        </Etape>
      );
    }
    if (pas === 1) {
      return (
        <Etape key={1} titre="Quelle intensité&nbsp;?" {...commun} action={passer}>
          <GrandsChoix
            nom="Intensité"
            options={INTENSITY_OPTIONS.map((o) => ({ ...o, detail: `${o.machines} machines par séance` }))}
            value={saisie.intensity}
            onChoix={(intensity) => (change({ intensity }), suite())}
          />
        </Etape>
      );
    }
    if (pas === 2) {
      return (
        <Etape key={2} titre="Ton niveau&nbsp;?" {...commun} action={passer}>
          <GrandsChoix
            nom="Ton niveau"
            options={LEVEL_OPTIONS.map((o) => ({ ...o, detail: o.situe.charAt(0).toUpperCase() + o.situe.slice(1) }))}
            value={saisie.level}
            onChoix={(level) => (change({ level }), suite())}
          />
        </Etape>
      );
    }
    const vide = !saisie.goal && !saisie.intensity && !saisie.level && !saisie.taille.trim() && !saisie.poids.trim();
    return (
      <Etape
        key={3}
        titre="Taille et poids&nbsp;?"
        {...commun}
        action={
          <button className="btn btn--action" type="submit" form={formId} aria-busy={save.isPending || undefined}>
            {save.isPending ? 'Enregistrement…' : 'Terminer'}
          </button>
        }
      >
        <form
          id={formId}
          noValidate
          onSubmit={(e) => {
            if (!vide) return onSubmit(e);
            e.preventDefault();
            quitter(); // rien répondu : rien à envoyer
          }}
        >
          {save.error && (
            <Alerte bloc id={ids.erreur}>
              {echec(save.error)}
            </Alerte>
          )}
          <p className="visuellement-cache" id={ids.mesures}>
            Taille et poids
          </p>
          {mesures}
          <p className="note">Facultatif. Pour ton suivi seulement, à changer ou effacer dans ton profil.</p>
        </form>
      </Etape>
    );
  }

  return (
    <Page
      title="Toi"
      className="ecran-bienvenue"
      nav={false}
      entete={<p className="tete__sous">Tout est facultatif.</p>}
      action={
        <div className="bienvenue__boutons">
          <button className="btn btn--neutre" type="button" onClick={() => navigate(sortie)}>
            Annuler
          </button>
          <button className="btn btn--action" type="submit" form={formId} aria-busy={save.isPending || undefined}>
            {save.isPending ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      }
    >
      <form id={formId} className="bienvenue" onSubmit={onSubmit} noValidate>
        {save.error && (
          <Alerte bloc id={ids.erreur}>
            {echec(save.error)}
          </Alerte>
        )}
        <fieldset>
          <legend id={ids.objectif}>Ton objectif</legend>
          <Segments
            className="objectifs"
            options={GOAL_OPTIONS}
            value={saisie.goal}
            onChange={(goal) => change({ goal })}
            onClear={() => change({ goal: null })}
            labelledBy={ids.objectif}
          />
          <p className="note">
            Règle les répétitions visées en séance&nbsp;: {bas} à {haut}.
          </p>
        </fieldset>

        <fieldset>
          <legend id={ids.intensite}>Intensité</legend>
          <Segments
            options={INTENSITY_OPTIONS}
            value={saisie.intensity}
            onChange={(intensity) => change({ intensity })}
            onClear={() => change({ intensity: null })}
            labelledBy={ids.intensite}
          />
          <p className="note">Règle le nombre de machines proposé&nbsp;: 3,&nbsp;4&nbsp;ou&nbsp;5.</p>
        </fieldset>

        <fieldset>
          <legend id={ids.niveau}>Ton niveau</legend>
          <Segments
            options={LEVEL_OPTIONS}
            value={saisie.level}
            onChange={(level) => change({ level })}
            onClear={() => change({ level: null })}
            labelledBy={ids.niveau}
          />
          <ul className="niveaux">
            {LEVEL_OPTIONS.map((o) => (
              <li key={o.value}>
                <b>{o.label}</b>&nbsp;: {o.situe}
              </li>
            ))}
          </ul>
          <p className="note">Débutant&nbsp;: la séance ne te pousse pas vers ton PR.</p>
        </fieldset>

        <div>
          <p className="q" id={ids.mesures}>
            Taille et poids
          </p>
          {mesures}
          <p className="note">
            Pour ton suivi seulement&nbsp;: l’app n’en calcule rien (ni IMC, ni calories). Le poids s’ajoute à ta courbe, datée du jour.
            Tu peux tout changer ou effacer dans ton profil.
          </p>
        </div>
      </form>
    </Page>
  );
}

interface GrandsChoixProps<T extends string> {
  nom: string;
  options: readonly { value: T; label: string; detail?: string }[];
  value: T | null;
  onChoix: (value: T) => void;
}

/** Réponses en gros boutons : toucher répond et passe à la question suivante. */
function GrandsChoix<T extends string>({ nom, options, value, onChoix }: GrandsChoixProps<T>) {
  return (
    <div className="grands-choix" role="group" aria-label={nom}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChoix(o.value)}>
          <b>{o.label}</b>
          {o.detail && ' '}
          {o.detail && <small>{o.detail}</small>}
        </button>
      ))}
    </div>
  );
}
