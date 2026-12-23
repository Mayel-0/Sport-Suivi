import { useMutation } from '@tanstack/react-query';
import { apiGet, loadErrorText } from '../api';
import { Alerte } from '../ui/Alerte';
import { Icon } from '../ui/Icon';

/** Télécharge le JSON renvoyé par l'API (même contenu que le serveur, rien d'ajouté). */
function download(data: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Export de toutes les données du compte (RGPD). En ligne seulement : il vient du serveur. */
export function useExport() {
  return useMutation({
    mutationFn: () => apiGet<{ exportedAt: string }>('/me/export'),
    onSuccess: (data) => download(data, `sport-suivi-${data.exportedAt.slice(0, 10)}.json`),
  });
}

export function ExportData({ run }: { run: ReturnType<typeof useExport> }) {
  return (
    <>
      <button type="button" onClick={() => run.mutate()} disabled={run.isPending}>
        {run.isPending ? 'Préparation de l’export…' : 'Exporter mes données'}
        <Icon name="suite" />
      </button>
      {run.isSuccess && (
        <p className="ligne__note" role="status">
          Export téléchargé (fichier JSON).
        </p>
      )}
      {run.error && <Alerte bloc>Export impossible. {loadErrorText(run.error)}</Alerte>}
    </>
  );
}
