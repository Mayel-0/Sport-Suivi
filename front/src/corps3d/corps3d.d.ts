// Types du module de Diane (docs/design/3d/module/corps3d.js, copié tel quel).
export interface Couleurs {
  neutre: string;
  principal: string;
  secondaire: string;
}
export interface Corps3D {
  peindre(couleurs: Couleurs, principal: string[], secondaires: string[]): void;
  tourner(angle: number, anime?: boolean): void;
  orienterVers(code: string, anime?: boolean): void;
  detruire(): void;
}
export const CODES_MUSCLES: string[];
export const ANGLE_PAR_MUSCLE: Record<string, number>;
export function webglDisponible(): boolean;
export function monterCorps(
  boite: HTMLElement,
  source: string | ArrayBuffer,
  options?: { calme?: boolean; auToucher?: (code: string | null) => void; signal?: AbortSignal },
): Promise<Corps3D>;
