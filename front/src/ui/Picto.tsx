import type { PictoId } from '../api';
import { Icon } from './Icon';
import { PICTOS } from './pictos-data';

/**
 * Pictogramme de machine (Léa, v5). Décoratif : le nom de la machine est lu à côté.
 * Sans picto (machine perso, exercice pas relu) : repli neutre, un haltère, jamais un dessin faux.
 */
export function Picto({ id }: { id?: PictoId | null }) {
  const dessin = id ? PICTOS[id] : undefined;
  if (!dessin) {
    return (
      <span className="picto picto--neutre" aria-hidden="true">
        <Icon name="haltere" />
      </span>
    );
  }
  return (
    <span className="picto" aria-hidden="true">
      {/* Dessin constant du code (pictos-data.ts), jamais une donnée reçue. */}
      <svg viewBox="0 0 48 48" focusable="false" dangerouslySetInnerHTML={{ __html: dessin }} />
    </span>
  );
}
