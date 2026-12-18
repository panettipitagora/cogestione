import { CLASSI_ISTITUTO } from '../data/schoolData';
import type { AtletaOlimpiadi, GaraOlimpiadi, GiornoEvento } from '../types';
import { parseTimeToMinutes } from './tournamentUtils';

export const MAX_OLIMPIADI_EXERCISE_POINTS = 25;

export function clampExercisePoints(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_OLIMPIADI_EXERCISE_POINTS, Math.floor(value)));
}

export function sortAtletiClassifica(
  atleti: AtletaOlimpiadi[]
): AtletaOlimpiadi[] {
  return [...atleti].sort((a, b) => {
    if (b.punteggio !== a.punteggio) return b.punteggio - a.punteggio;
    const bonusDiff = (b.bonusTecnica ?? 0) - (a.bonusTecnica ?? 0);
    if (bonusDiff !== 0) return bonusDiff;
    return a.nome.localeCompare(b.nome, 'it');
  });
}

export function adjustAtletaPunti(
  atleti: AtletaOlimpiadi[],
  atletaId: string,
  delta: number
): AtletaOlimpiadi[] {
  return atleti.map((atleta) =>
    atleta.id === atletaId
      ? {
          ...atleta,
          punteggio: Math.max(0, Math.min(9999, Math.floor(atleta.punteggio + delta))),
        }
      : atleta
  );
}

export function setAtletaExerciseScore(
  atleti: AtletaOlimpiadi[],
  atletaId: string,
  rawBase: number,
  rawBonus: number
): AtletaOlimpiadi[] {
  const punteggioBase = clampExercisePoints(rawBase);
  const bonusTecnica = clampExercisePoints(rawBonus);
  const punteggio = punteggioBase + bonusTecnica;
  return atleti.map((atleta) =>
    atleta.id === atletaId
      ? {
          ...atleta,
          punteggioBase,
          bonusTecnica,
          punteggio,
        }
      : atleta
  );
}

export interface OlimpiadiOverallBreakdownItem {
  garaId: string;
  titolo: string;
  punti: number;
  base: number;
  bonus: number;
}

export interface OlimpiadiOverallEntry {
  key: string;
  nome: string;
  classe: string;
  totalePunti: number;
  totaleBase: number;
  totaleBonus: number;
  proveCompletate: number;
  dettagliProve: OlimpiadiOverallBreakdownItem[];
}

export function computeOlimpiadiOverallStandings(
  gare: GaraOlimpiadi[]
): OlimpiadiOverallEntry[] {
  const map = new Map<string, OlimpiadiOverallEntry>();

  for (const gara of gare) {
    if (gara.visibile === false) continue;
    for (const atleta of gara.atleti) {
      const cleanName = atleta.nome.trim();
      const cleanClass = atleta.classe.trim();
      if (!cleanName || !cleanClass) continue;

      const key = `${cleanName.toLowerCase()}__${cleanClass.toLowerCase()}`;
      const base =
        typeof atleta.punteggioBase === 'number'
          ? clampExercisePoints(atleta.punteggioBase)
          : Math.max(0, Math.min(MAX_OLIMPIADI_EXERCISE_POINTS, Math.floor(atleta.punteggio || 0)));
      const bonus =
        typeof atleta.bonusTecnica === 'number'
          ? clampExercisePoints(atleta.bonusTecnica)
          : 0;
      const punti =
        typeof atleta.punteggioBase === 'number' || typeof atleta.bonusTecnica === 'number'
          ? base + bonus
          : Math.max(0, Math.floor(atleta.punteggio || 0));

      const existing = map.get(key);
      const breakdown: OlimpiadiOverallBreakdownItem = {
        garaId: gara.id,
        titolo: gara.titolo,
        punti,
        base,
        bonus,
      };

      if (existing) {
        existing.totalePunti += punti;
        existing.totaleBase += base;
        existing.totaleBonus += bonus;
        if (punti > 0) existing.proveCompletate += 1;
        existing.dettagliProve.push(breakdown);
      } else {
        map.set(key, {
          key,
          nome: cleanName,
          classe: cleanClass,
          totalePunti: punti,
          totaleBase: base,
          totaleBonus: bonus,
          proveCompletate: punti > 0 ? 1 : 0,
          dettagliProve: [breakdown],
        });
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.totalePunti !== a.totalePunti) return b.totalePunti - a.totalePunti;
    if (b.totaleBonus !== a.totaleBonus) return b.totaleBonus - a.totaleBonus;
    if (b.proveCompletate !== a.proveCompletate) return b.proveCompletate - a.proveCompletate;
    return a.nome.localeCompare(b.nome, 'it');
  });
}

export function resolveOlimpiadiWinner(
  atleti: AtletaOlimpiadi[],
  atletaId: string
): { vincitoreId: string; vincitoreNome: string; vincitoreClasse: string } {
  if (!atletaId) {
    return { vincitoreId: '', vincitoreNome: '', vincitoreClasse: '' };
  }
  const found = atleti.find((a) => a.id === atletaId);
  if (!found) {
    return { vincitoreId: '', vincitoreNome: '', vincitoreClasse: '' };
  }
  return {
    vincitoreId: found.id.slice(0, 80),
    vincitoreNome: found.nome.trim().slice(0, 120),
    vincitoreClasse: found.classe.trim().slice(0, 20),
  };
}

export function getAutoLeaderWinner(
  atleti: AtletaOlimpiadi[]
): { vincitoreId: string; vincitoreNome: string; vincitoreClasse: string } | null {
  if (atleti.length === 0) return null;
  const sorted = sortAtletiClassifica(atleti);
  const first = sorted[0];
  if (first.punteggio <= 0) return null;
  if (sorted.length > 1 && sorted[1].punteggio === first.punteggio) {
    return null;
  }
  return resolveOlimpiadiWinner(atleti, first.id);
}

export function validateGaraOlimpiadiInput(input: {
  titolo: string;
  giorno: GiornoEvento;
  oraInizio: string;
  campo: string;
}): { valid: true } | { valid: false; error: string } {
  if (input.titolo.trim().length < 2) {
    return {
      valid: false,
      error: 'Inserisci il nome della gara individuale (es. Surgent Test, Plank).',
    };
  }
  if (![1, 2, 3].includes(input.giorno)) {
    return {
      valid: false,
      error: 'Seleziona un giorno valido (Giorno 1, 2 o 3).',
    };
  }
  if (parseTimeToMinutes(input.oraInizio) < 0) {
    return {
      valid: false,
      error: 'Inserisci un orario valido nel formato HH:MM.',
    };
  }
  if (!input.campo.trim()) {
    return {
      valid: false,
      error: 'Specifica il campo o pista della gara.',
    };
  }
  return { valid: true };
}

export function validateAtletaOlimpiadiInput(
  nome: string,
  classe: string
): { valid: true } | { valid: false; error: string } {
  if (nome.trim().length < 2) {
    return {
      valid: false,
      error: 'Inserisci nome e cognome dell’atleta.',
    };
  }
  if (!CLASSI_ISTITUTO.includes(classe)) {
    return {
      valid: false,
      error: 'Seleziona la classe ufficiale dello studente partecipante.',
    };
  }
  return { valid: true };
}

export function sanitizeGaraOlimpiadiPayload(
  gara: Omit<GaraOlimpiadi, 'createdAt' | 'updatedAt'>
): Omit<GaraOlimpiadi, 'createdAt' | 'updatedAt'> {
  const safeAtleti: AtletaOlimpiadi[] = gara.atleti
    .slice(0, 25)
    .map((a, idx) => {
      const hasBreakdown =
        typeof a.punteggioBase === 'number' || typeof a.bonusTecnica === 'number';
      const punteggioBase = hasBreakdown ? clampExercisePoints(a.punteggioBase ?? 0) : undefined;
      const bonusTecnica = hasBreakdown ? clampExercisePoints(a.bonusTecnica ?? 0) : undefined;
      const punteggio = hasBreakdown
        ? (punteggioBase ?? 0) + (bonusTecnica ?? 0)
        : Math.max(0, Math.min(9999, Math.floor(a.punteggio || 0)));

      return {
        id: (a.id || `atl_${idx + 1}`).slice(0, 60),
        nome: a.nome.trim().slice(0, 120),
        classe: a.classe.trim().slice(0, 20),
        punteggio,
        ...(hasBreakdown ? { punteggioBase, bonusTecnica } : {}),
        misura: (a.misura ?? '').trim().slice(0, 40),
      };
    })
    .filter((a) => a.nome.length >= 2 && a.classe.length >= 2);

  return {
    ...gara,
    titolo: gara.titolo.trim().slice(0, 100),
    campo: gara.campo.trim().slice(0, 100),
    atleti: safeAtleti,
    vincitoreId: (gara.vincitoreId ?? '').trim().slice(0, 80),
    vincitoreNome: gara.vincitoreNome.trim().slice(0, 120),
    vincitoreClasse: gara.vincitoreClasse.trim().slice(0, 20),
    note: (gara.note ?? '').trim().slice(0, 300),
    updatedBy: gara.updatedBy.trim().slice(0, 160),
  };
}
