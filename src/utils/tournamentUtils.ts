import { CLASSI_ISTITUTO, DISCIPLINE } from '../data/schoolData';
import type {
  ClausolaConvocazione,
  ConvocazioneTorneo,
  Disciplina,
  GiornoEvento,
  MatchStatus,
  PartitaTorneo,
  VolleySetScore,
} from '../types';

export interface ClassYearGroup {
  year: number;
  label: string;
  classes: string[];
}

export function groupClassesByYear(classes: string[] = CLASSI_ISTITUTO): ClassYearGroup[] {
  const labels: Record<number, string> = {
    1: '1° Anno',
    2: '2° Anno',
    3: '3° Anno',
    4: '4° Anno',
    5: '5° Anno',
  };

  const map = new Map<number, string[]>();
  for (const cls of classes) {
    const yearDigit = Number.parseInt(cls.charAt(0), 10);
    if (!Number.isNaN(yearDigit) && yearDigit >= 1 && yearDigit <= 5) {
      const list = map.get(yearDigit) ?? [];
      list.push(cls);
      map.set(yearDigit, list);
    }
  }

  return [1, 2, 3, 4, 5]
    .map((year) => ({
      year,
      label: labels[year],
      classes: map.get(year) ?? [],
    }))
    .filter((group) => group.classes.length > 0);
}

export const SPECIAL_CLAUSOLE_CONVOCAZIONE: Exclude<
  ClausolaConvocazione,
  '' | 'Torneo'
>[] = [
  'Rappresentante di Istituto',
  'CapoSdO',
  'SdO',
  'Gestore',
  'Arbitro',
];

export const CLAUSOLE_CONVOCAZIONE: ClausolaConvocazione[] = [
  'Torneo',
  'Rappresentante di Istituto',
  'Gestore',
  'Arbitro',
  'CapoSdO',
  'SdO',
];

export function normalizeCallupClausola(
  raw?: string | null
): ClausolaConvocazione {
  const clean = (raw ?? '').trim();
  if (
    clean === 'Rappresentante di Istituto' ||
    clean === 'Gestore' ||
    clean === 'Arbitro' ||
    clean === 'CapoSdO' ||
    clean === 'SdO' ||
    clean === 'Torneo'
  ) {
    return clean;
  }
  return '';
}

export function isSpecialCallupClausola(
  clausola?: string | null
): clausola is Exclude<ClausolaConvocazione, '' | 'Torneo'> {
  return (
    clausola === 'Rappresentante di Istituto' ||
    clausola === 'Gestore' ||
    clausola === 'Arbitro' ||
    clausola === 'CapoSdO' ||
    clausola === 'SdO'
  );
}

export interface CallupSectionGroup {
  key: string;
  title: string;
  kind: 'clausola' | 'torneo';
  clausola?: ClausolaConvocazione;
  disciplina?: Disciplina;
  squadraNome?: string;
  items: ConvocazioneTorneo[];
}

export function groupCallupsBySection(
  callups: ConvocazioneTorneo[]
): CallupSectionGroup[] {
  const groups = new Map<string, CallupSectionGroup>();

  for (const conv of callups) {
    const clausola = normalizeCallupClausola(conv.clausola);
    const isSpecial = isSpecialCallupClausola(clausola);
    const key = isSpecial
      ? `clausola::${clausola}`
      : `torneo::${conv.disciplina}::${conv.squadraNome.trim().toLowerCase()}`;
    const title = isSpecial
      ? clausola
      : `${conv.disciplina}${conv.squadraNome.trim() ? ` · ${conv.squadraNome.trim()}` : ''}`;

    const existing = groups.get(key);
    if (existing) {
      existing.items.push(conv);
    } else {
      groups.set(key, {
        key,
        title,
        kind: isSpecial ? 'clausola' : 'torneo',
        clausola: isSpecial ? clausola : undefined,
        disciplina: conv.disciplina,
        squadraNome: conv.squadraNome,
        items: [conv],
      });
    }
  }

  const specialOrder = new Map<string, number>(
    SPECIAL_CLAUSOLE_CONVOCAZIONE.map((c, idx) => [c, idx])
  );

  return Array.from(groups.values())
    .map((group) => ({
      ...group,
      items: [...group.items].sort(
        (a, b) =>
          parseTimeToMinutes(a.oraInizio) - parseTimeToMinutes(b.oraInizio) ||
          a.studenteNome.localeCompare(b.studenteNome, 'it')
      ),
    }))
    .sort((a, b) => {
      if (a.kind !== b.kind) {
        return a.kind === 'clausola' ? -1 : 1;
      }
      if (a.kind === 'clausola' && b.kind === 'clausola') {
        return (
          (specialOrder.get(a.title) ?? 99) -
          (specialOrder.get(b.title) ?? 99)
        );
      }
      const startA = parseTimeToMinutes(a.items[0]?.oraInizio ?? '');
      const startB = parseTimeToMinutes(b.items[0]?.oraInizio ?? '');
      if (startA !== startB) return startA - startB;
      return a.title.localeCompare(b.title, 'it');
    });
}

export function formatTeacherRollCall(conv: ConvocazioneTorneo): string {
  const ruolo = isSpecialCallupClausola(conv.clausola)
    ? conv.clausola
    : `torneo di ${conv.disciplina}`;
  return `${conv.studenteNome} — ${ruolo} (${conv.oraInizio}–${conv.oraFine})`;
}

export function formatStudentCallupSummary(conv: ConvocazioneTorneo): string {
  const ruolo = isSpecialCallupClausola(conv.clausola)
    ? conv.clausola
    : `torneo di ${conv.disciplina}`;
  return `${conv.studenteNome} (${conv.classe}) — ${ruolo} · ${conv.oraInizio}–${conv.oraFine} · ${conv.campo}`;
}

export function parseTimeToMinutes(hhmm: string): number {
  const match = /^([0-2]\d):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return -1;
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

export function getActivityLiveState(
  oraInizio: string,
  oraFine: string,
  nowHHMM?: string
): 'in_corso' | 'in_programma' | 'conclusa' {
  const start = parseTimeToMinutes(oraInizio);
  const end = parseTimeToMinutes(oraFine);
  if (start < 0 || end < 0) return 'in_programma';

  let currentMinutes: number;
  if (nowHHMM) {
    currentMinutes = parseTimeToMinutes(nowHHMM);
  } else {
    const now = new Date();
    currentMinutes = now.getHours() * 60 + now.getMinutes();
  }

  if (currentMinutes < start) return 'in_programma';
  if (currentMinutes <= end) return 'in_corso';
  return 'conclusa';
}

export function sortByStartTime<T extends { oraInizio: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => parseTimeToMinutes(a.oraInizio) - parseTimeToMinutes(b.oraInizio));
}

export function validateNonMixedMatchInput(input: {
  disciplina: string;
  giorno: GiornoEvento;
  fase: string;
  oraInizio: string;
  campo: string;
  squadraA: string;
  classeA: string;
  squadraB: string;
  classeB: string;
}): { valid: true } | { valid: false; error: string } {
  if (!DISCIPLINE.includes(input.disciplina as Disciplina)) {
    return { valid: false, error: 'Seleziona una disciplina valida.' };
  }
  if (![1, 2, 3].includes(input.giorno)) {
    return { valid: false, error: 'Seleziona un giorno valido (Giorno 1, 2 o 3).' };
  }
  if (!input.fase.trim()) {
    return { valid: false, error: 'Inserisci la fase del torneo (es. Ottavi di Finale, Quarti, Finale).' };
  }
  if (parseTimeToMinutes(input.oraInizio) < 0) {
    return { valid: false, error: 'Inserisci un orario valido nel formato HH:MM.' };
  }
  if (!input.campo.trim()) {
    return { valid: false, error: 'Specifica il campo o tavolo di gioco.' };
  }
  if (!input.squadraA.trim() || !input.squadraB.trim()) {
    return { valid: false, error: 'Inserisci il nome di entrambe le squadre o giocatori.' };
  }
  if (!CLASSI_ISTITUTO.includes(input.classeA) || !CLASSI_ISTITUTO.includes(input.classeB)) {
    return { valid: false, error: 'Seleziona obbligatoriamente la classe di appartenenza per entrambe le squadre (no squadre miste).' };
  }
  return { valid: true };
}

export function substituteStudentInCallups(
  callups: ConvocazioneTorneo[],
  callupId: string,
  newStudentName: string,
  updatedBy: string
): ConvocazioneTorneo[] {
  const trimmed = newStudentName.trim();
  if (trimmed.length < 2) return callups;
  return callups.map((item) =>
    item.id === callupId
      ? {
          ...item,
          studenteNome: trimmed,
          updatedBy,
          updatedAt: new Date().toISOString(),
        }
      : item
  );
}

export function adjustMatchScore(
  match: PartitaTorneo,
  team: 'A' | 'B',
  delta: number
): PartitaTorneo {
  const nextA = team === 'A' ? Math.max(0, match.punteggioA + delta) : match.punteggioA;
  const nextB = team === 'B' ? Math.max(0, match.punteggioB + delta) : match.punteggioB;
  return {
    ...match,
    punteggioA: nextA,
    punteggioB: nextB,
    updatedAt: new Date().toISOString(),
  };
}

export function applyAbsoluteScore(
  match: PartitaTorneo,
  team: 'A' | 'B',
  rawScore: number
): PartitaTorneo {
  const cleanScore = Number.isFinite(rawScore) ? Math.max(0, Math.floor(rawScore)) : 0;
  return {
    ...match,
    punteggioA: team === 'A' ? cleanScore : match.punteggioA,
    punteggioB: team === 'B' ? cleanScore : match.punteggioB,
    updatedAt: new Date().toISOString(),
  };
}

export const MAX_VOLLEY_SETS = 15;

function clampVolleyPoint(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(99, Math.floor(value))) : 0;
}

export function normalizeVolleySets(
  match: Pick<PartitaTorneo, 'punteggioA' | 'punteggioB' | 'sets' | 'setCorrente'>
): { sets: VolleySetScore[]; setCorrente: number } {
  const rawSets =
    Array.isArray(match.sets) && match.sets.length > 0
      ? match.sets.slice(0, MAX_VOLLEY_SETS).map((s) => ({
          a: clampVolleyPoint(s.a),
          b: clampVolleyPoint(s.b),
        }))
      : [
          {
            a: clampVolleyPoint(match.punteggioA),
            b: clampVolleyPoint(match.punteggioB),
          },
        ];

  const rawCur = Number.isFinite(match.setCorrente) ? Math.floor(match.setCorrente as number) : 1;
  const clampedCur = Math.max(1, Math.min(rawSets.length, rawCur));

  return {
    sets: rawSets,
    setCorrente: clampedCur,
  };
}

export function computeVolleyOverallScore(
  sets: VolleySetScore[],
  stato: MatchStatus
): { punteggioA: number; punteggioB: number } {
  if (sets.length <= 1) {
    return {
      punteggioA: clampVolleyPoint(sets[0]?.a ?? 0),
      punteggioB: clampVolleyPoint(sets[0]?.b ?? 0),
    };
  }

  let setsWonA = 0;
  let setsWonB = 0;
  sets.forEach((setScore, index) => {
    const isCompletedSet = index < sets.length - 1 || stato === 'conclusa';
    if (!isCompletedSet) return;
    if (setScore.a > setScore.b) setsWonA += 1;
    else if (setScore.b > setScore.a) setsWonB += 1;
  });

  return { punteggioA: setsWonA, punteggioB: setsWonB };
}

export function adjustVolleySetScore(
  match: PartitaTorneo,
  team: 'A' | 'B',
  delta: number
): PartitaTorneo {
  const { sets, setCorrente } = normalizeVolleySets(match);
  const idx = setCorrente - 1;
  const nextSets = sets.map((s, i) => {
    if (i !== idx) return s;
    return {
      a: team === 'A' ? clampVolleyPoint(s.a + delta) : s.a,
      b: team === 'B' ? clampVolleyPoint(s.b + delta) : s.b,
    };
  });
  const overall = computeVolleyOverallScore(nextSets, match.stato);
  return {
    ...match,
    sets: nextSets,
    setCorrente,
    punteggioA: overall.punteggioA,
    punteggioB: overall.punteggioB,
    updatedAt: new Date().toISOString(),
  };
}

export function setVolleySetAbsoluteScore(
  match: PartitaTorneo,
  team: 'A' | 'B',
  rawScore: number
): PartitaTorneo {
  const { sets, setCorrente } = normalizeVolleySets(match);
  const idx = setCorrente - 1;
  const cleanScore = clampVolleyPoint(rawScore);
  const nextSets = sets.map((s, i) => {
    if (i !== idx) return s;
    return {
      a: team === 'A' ? cleanScore : s.a,
      b: team === 'B' ? cleanScore : s.b,
    };
  });
  const overall = computeVolleyOverallScore(nextSets, match.stato);
  return {
    ...match,
    sets: nextSets,
    setCorrente,
    punteggioA: overall.punteggioA,
    punteggioB: overall.punteggioB,
    updatedAt: new Date().toISOString(),
  };
}

export function addVolleySet(match: PartitaTorneo): PartitaTorneo {
  const { sets } = normalizeVolleySets(match);
  if (sets.length >= MAX_VOLLEY_SETS) {
    const overall = computeVolleyOverallScore(sets, match.stato);
    return {
      ...match,
      sets,
      setCorrente: MAX_VOLLEY_SETS,
      punteggioA: overall.punteggioA,
      punteggioB: overall.punteggioB,
      updatedAt: new Date().toISOString(),
    };
  }
  const nextSets: VolleySetScore[] = [...sets, { a: 0, b: 0 }];
  const nextCur = nextSets.length;
  const overall = computeVolleyOverallScore(nextSets, match.stato);
  return {
    ...match,
    sets: nextSets,
    setCorrente: nextCur,
    punteggioA: overall.punteggioA,
    punteggioB: overall.punteggioB,
    updatedAt: new Date().toISOString(),
  };
}

export function removeLastVolleySet(match: PartitaTorneo): PartitaTorneo {
  const { sets, setCorrente } = normalizeVolleySets(match);
  if (sets.length <= 1) {
    const overall = computeVolleyOverallScore(sets, match.stato);
    return {
      ...match,
      sets,
      setCorrente: 1,
      punteggioA: overall.punteggioA,
      punteggioB: overall.punteggioB,
      updatedAt: new Date().toISOString(),
    };
  }
  const nextSets = sets.slice(0, sets.length - 1);
  const nextCur = Math.min(setCorrente, nextSets.length);
  const overall = computeVolleyOverallScore(nextSets, match.stato);
  return {
    ...match,
    sets: nextSets,
    setCorrente: nextCur,
    punteggioA: overall.punteggioA,
    punteggioB: overall.punteggioB,
    updatedAt: new Date().toISOString(),
  };
}

export function selectVolleyActiveSet(
  match: PartitaTorneo,
  targetSetNumber: number
): PartitaTorneo {
  const { sets } = normalizeVolleySets(match);
  const nextCur = Math.max(1, Math.min(sets.length, Math.floor(targetSetNumber)));
  return {
    ...match,
    sets,
    setCorrente: nextCur,
    updatedAt: new Date().toISOString(),
  };
}

export function syncVolleyStatusChange(
  match: PartitaTorneo,
  nextStatus: MatchStatus
): PartitaTorneo {
  if (match.disciplina !== 'Pallavolo') {
    return {
      ...match,
      stato: nextStatus,
      updatedAt: new Date().toISOString(),
    };
  }
  const { sets, setCorrente } = normalizeVolleySets(match);
  const overall = computeVolleyOverallScore(sets, nextStatus);
  return {
    ...match,
    stato: nextStatus,
    sets,
    setCorrente,
    punteggioA: overall.punteggioA,
    punteggioB: overall.punteggioB,
    updatedAt: new Date().toISOString(),
  };
}

const DEFAULT_FIELDS_BY_DISCIPLINE: Record<Disciplina, string[]> = {
  Calcio: ['Campo A', 'Campo B', 'Cortile Centrale'],
  Pallavolo: ['Palestra Centrale', 'Campo Pallavolo 2', 'Palestra Pitagora'],
  'Ping Pong': ['Tavolo 1 - Atrio', 'Tavolo 2 - Atrio', 'Tavolo 3 - Atrio'],
  Scacchi: ['Sala Scacchi 1', 'Sala Scacchi 2', 'Biblioteca'],
  Olimpiadi: ['Pista Esterna', 'Palestra Centrale', 'Cortile Centrale'],
};

export function getFieldPresetsForDiscipline(
  disciplina: Disciplina,
  existingMatches: PartitaTorneo[] = []
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushUnique = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(trimmed);
  };

  for (const preset of DEFAULT_FIELDS_BY_DISCIPLINE[disciplina] ?? []) {
    pushUnique(preset);
  }
  for (const m of existingMatches) {
    if (m.disciplina === disciplina) {
      pushUnique(m.campo);
    }
  }
  return result;
}

export interface SuggestedTeamOption {
  squadraNome: string;
  classe: string;
}

export function extractSuggestedTeams(
  disciplina: Disciplina,
  partite: PartitaTorneo[],
  convocazioni: ConvocazioneTorneo[] = [],
  squadre: { disciplina: Disciplina; nomeSquadra: string; classe: string }[] = []
): SuggestedTeamOption[] {
  const map = new Map<string, SuggestedTeamOption>();

  const register = (squadraNome: string, classe: string) => {
    const name = squadraNome.trim();
    const cls = classe.trim();
    if (!name || !CLASSI_ISTITUTO.includes(cls)) return;
    const key = `${name.toLowerCase()}__${cls}`;
    if (!map.has(key)) {
      map.set(key, { squadraNome: name, classe: cls });
    }
  };

  for (const s of squadre) {
    if (s.disciplina === disciplina) {
      register(s.nomeSquadra, s.classe);
    }
  }

  for (const c of convocazioni) {
    if (c.disciplina === disciplina) {
      register(c.squadraNome, c.classe);
    }
  }

  for (const p of partite) {
    if (p.disciplina === disciplina) {
      register(p.squadraA, p.classeA);
      register(p.squadraB, p.classeB);
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.classe.localeCompare(b.classe) || a.squadraNome.localeCompare(b.squadraNome)
  );
}

/**
 * Palette pastello molto chiara e discreta per distinguere visivamente i tipi di attività
 * senza appesantire l'interfaccia editoriale.
 */
export const ACTIVITY_PASTEL_PALETTE = [
  'bg-sky-50/40',
  'bg-amber-50/40',
  'bg-emerald-50/40',
  'bg-violet-50/40',
  'bg-rose-50/40',
  'bg-teal-50/40',
  'bg-indigo-50/40',
  'bg-orange-50/35',
] as const;

export const ACTIVITY_TYPE_PASTEL_MAP: Record<string, string> = {
  assemblea: 'bg-orange-50/35',
  laboratorio: 'bg-sky-50/40',
  workshop: 'bg-sky-50/40',
  conferenza: 'bg-violet-50/40',
  talk: 'bg-violet-50/40',
  cineforum: 'bg-rose-50/40',
  proiezione: 'bg-rose-50/40',
  sportiva: 'bg-emerald-50/40',
  torneo: 'bg-emerald-50/40',
  orientamento: 'bg-amber-50/40',
  culturale: 'bg-indigo-50/40',
  premiazione: 'bg-teal-50/40',
};

export function getActivityPastelClass(tipoAttivita?: string): string {
  const normalized = (tipoAttivita ?? '').trim().toLowerCase();
  if (!normalized) return '';
  if (ACTIVITY_TYPE_PASTEL_MAP[normalized]) {
    return ACTIVITY_TYPE_PASTEL_MAP[normalized];
  }
  for (const [key, cls] of Object.entries(ACTIVITY_TYPE_PASTEL_MAP)) {
    if (normalized.includes(key)) {
      return cls;
    }
  }
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return ACTIVITY_PASTEL_PALETTE[hash % ACTIVITY_PASTEL_PALETTE.length];
}

function normalizeSearchToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesTeacherSearch(
  teacher: { rawName: string; displayName: string; aliases: string[] },
  query: string
): boolean {
  const q = normalizeSearchToken(query);
  if (!q) return true;
  const qCompact = q.replace(/\s+/g, '');
  const haystack = normalizeSearchToken(
    `${teacher.rawName} ${teacher.displayName} ${teacher.aliases.join(' ')}`
  );
  const haystackCompact = haystack.replace(/\s+/g, '');
  return haystack.includes(q) || haystackCompact.includes(qCompact);
}
