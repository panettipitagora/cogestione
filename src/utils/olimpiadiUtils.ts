import { CLASSI_ISTITUTO } from '../data/schoolData';
import type { AtletaOlimpiadi, GaraOlimpiadi, GiornoEvento } from '../types';
import { parseTimeToMinutes } from './tournamentUtils';

export function sortAtletiClassifica(
  atleti: AtletaOlimpiadi[]
): AtletaOlimpiadi[] {
  return [...atleti].sort((a, b) => {
    if (b.punteggio !== a.punteggio) return b.punteggio - a.punteggio;
    return a.nome.localeCompare(b.nome);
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
      error: 'Inserisci il nome della gara individuale (es. Corsa 100m, Salto in lungo).',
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
    .map((a, idx) => ({
      id: (a.id || `atl_${idx + 1}`).slice(0, 60),
      nome: a.nome.trim().slice(0, 120),
      classe: a.classe.trim().slice(0, 20),
      punteggio: Math.max(0, Math.min(9999, Math.floor(a.punteggio || 0))),
      misura: (a.misura ?? '').trim().slice(0, 40),
    }))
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
