import type { LimBroadcast } from '../types';

export const DEFAULT_LIM_BROADCAST: LimBroadcast = {
  id: 'corrente',
  targetScope: 'all',
  targetClasses: [],
  suonoNonce: 0,
  urgenzaAttiva: false,
  urgenzaTitolo: '',
  urgenzaTesto: '',
  visibile: true,
  updatedBy: 'diliso.danilo@panettipitagora.edu.it',
};

export interface LimBroadcastMatchInput {
  broadcast: LimBroadcast | null | undefined;
  isLabMode: boolean;
  limClass: string | null;
}

/**
 * Pure helper determining whether a super-admin LIM chime / emergency broadcast
 * targets the current LIM display (/staff/<classe> or /staff/laboratorio).
 */
export function doesLimBroadcastMatch({
  broadcast,
  isLabMode,
  limClass,
}: LimBroadcastMatchInput): boolean {
  if (!broadcast || !broadcast.visibile) return false;

  switch (broadcast.targetScope) {
    case 'all':
      return true;
    case 'laboratori':
      return Boolean(isLabMode);
    case 'classi':
      return !isLabMode;
    case 'specific_classes':
      if (isLabMode || !limClass) return false;
      return broadcast.targetClasses.includes(limClass);
    default:
      return false;
  }
}

export function formatLimBroadcastTargetLabel(broadcast: LimBroadcast): string {
  switch (broadcast.targetScope) {
    case 'all':
      return 'Tutte le Aule (/staff) e Laboratori';
    case 'classi':
      return 'Tutte le Aule (/staff)';
    case 'laboratori':
      return 'Solo Laboratori (/staff/laboratorio)';
    case 'specific_classes':
      return broadcast.targetClasses.length > 0
        ? `Classi: ${broadcast.targetClasses.join(', ')}`
        : 'Nessuna classe selezionata';
    default:
      return 'Tutte le Aule';
  }
}
