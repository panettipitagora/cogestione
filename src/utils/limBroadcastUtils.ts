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

export function normalizeLimBroadcast(raw: unknown): LimBroadcast {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_LIM_BROADCAST };
  }
  const obj = raw as Record<string, unknown>;
  const targetScope =
    obj.targetScope === 'classi' ||
    obj.targetScope === 'laboratori' ||
    obj.targetScope === 'specific_classes' ||
    obj.targetScope === 'all'
      ? obj.targetScope
      : 'all';
  const targetClasses = Array.isArray(obj.targetClasses)
    ? Array.from(
        new Set(
          obj.targetClasses
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .map((item) => item.trim().slice(0, 24))
        )
      ).slice(0, 47)
    : [];
  return {
    id: 'corrente',
    targetScope,
    targetClasses,
    suonoNonce:
      typeof obj.suonoNonce === 'number' && Number.isFinite(obj.suonoNonce)
        ? Math.max(0, Math.floor(obj.suonoNonce))
        : 0,
    urgenzaAttiva: Boolean(obj.urgenzaAttiva),
    urgenzaTitolo:
      typeof obj.urgenzaTitolo === 'string' ? obj.urgenzaTitolo.trim().slice(0, 120) : '',
    urgenzaTesto:
      typeof obj.urgenzaTesto === 'string' ? obj.urgenzaTesto.trim().slice(0, 400) : '',
    visibile: obj.visibile !== false,
    updatedBy:
      typeof obj.updatedBy === 'string' && obj.updatedBy.trim()
        ? obj.updatedBy.trim().slice(0, 120)
        : DEFAULT_LIM_BROADCAST.updatedBy,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
  };
}

