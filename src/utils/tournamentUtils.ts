import {
  CLASSI_ISTITUTO,
  DISCIPLINE,
  SEDI_CONVOCAZIONE_EXTRA,
} from '../data/schoolData';
import type {
  AmbitoConvocazione,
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

export function isExtraCallupVenue(ambito?: string | null): boolean {
  if (!ambito) return false;
  return (SEDI_CONVOCAZIONE_EXTRA as readonly string[]).includes(ambito.trim());
}

export function formatCallupTimeLabel(
  conv: Pick<ConvocazioneTorneo, 'oraInizio' | 'oraFine' | 'tuttoIlGiorno'>
): string {
  if (conv.tuttoIlGiorno) return 'Tutto il giorno';
  return `${conv.oraInizio}–${conv.oraFine}`;
}

export function getCallupLiveState(
  conv: Pick<ConvocazioneTorneo, 'oraInizio' | 'oraFine' | 'tuttoIlGiorno'>,
  nowHHMM?: string
): 'in_corso' | 'in_programma' | 'conclusa' {
  if (conv.tuttoIlGiorno) return 'in_corso';
  return getActivityLiveState(conv.oraInizio, conv.oraFine, nowHHMM);
}

export interface CallupSectionGroup {
  key: string;
  title: string;
  kind: 'clausola' | 'torneo';
  isVenue?: boolean;
  clausola?: ClausolaConvocazione;
  disciplina?: AmbitoConvocazione;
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
    const isVenue = !isSpecial && isExtraCallupVenue(conv.disciplina);
    const cleanSquadra = conv.squadraNome.trim();
    const sameAsAmbito =
      cleanSquadra.toLowerCase() === conv.disciplina.trim().toLowerCase();
    const key = isSpecial
      ? `clausola::${clausola}`
      : `torneo::${conv.disciplina}::${cleanSquadra.toLowerCase()}`;
    const title = isSpecial
      ? clausola
      : `${conv.disciplina}${cleanSquadra && !sameAsAmbito ? ` · ${cleanSquadra}` : ''}`;

    const existing = groups.get(key);
    if (existing) {
      existing.items.push(conv);
    } else {
      groups.set(key, {
        key,
        title,
        kind: isSpecial ? 'clausola' : 'torneo',
        isVenue,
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
      items: [...group.items].sort((a, b) => {
        if (Boolean(a.tuttoIlGiorno) !== Boolean(b.tuttoIlGiorno)) {
          return a.tuttoIlGiorno ? -1 : 1;
        }
        return (
          parseTimeToMinutes(a.oraInizio) - parseTimeToMinutes(b.oraInizio) ||
          a.studenteNome.localeCompare(b.studenteNome, 'it')
        );
      }),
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
      const allDayA = Boolean(a.items[0]?.tuttoIlGiorno);
      const allDayB = Boolean(b.items[0]?.tuttoIlGiorno);
      if (allDayA !== allDayB) return allDayA ? -1 : 1;
      const startA = parseTimeToMinutes(a.items[0]?.oraInizio ?? '');
      const startB = parseTimeToMinutes(b.items[0]?.oraInizio ?? '');
      if (startA !== startB) return startA - startB;
      return a.title.localeCompare(b.title, 'it');
    });
}

function formatCallupRolePhrase(conv: ConvocazioneTorneo): string {
  if (isSpecialCallupClausola(conv.clausola)) {
    return conv.clausola;
  }
  if (isExtraCallupVenue(conv.disciplina)) {
    return conv.disciplina;
  }
  return `torneo di ${conv.disciplina}`;
}

export function formatTeacherRollCall(conv: ConvocazioneTorneo): string {
  return `${conv.studenteNome} — ${formatCallupRolePhrase(conv)} (${formatCallupTimeLabel(conv)})`;
}

export function formatStudentCallupSummary(conv: ConvocazioneTorneo): string {
  return `${conv.studenteNome} (${conv.classe}) — ${formatCallupRolePhrase(conv)} · ${formatCallupTimeLabel(conv)} · ${conv.campo}`;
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

export interface ActivityColorPreset {
  hex: string;
  label: string;
  defaultTipo?: string;
  cardClass: string;
  badgeClass: string;
  swatchClass: string;
}

export const ACTIVITY_COLOR_PRESETS: ActivityColorPreset[] = [
  {
    hex: '#FBCFE8',
    label: 'Rosa Chiaro · Attività',
    defaultTipo: 'Attività',
    cardClass: 'cal-cell-pink',
    badgeClass: 'cal-badge-pink',
    swatchClass: 'cal-swatch-pink',
  },
  {
    hex: '#F9A8D4',
    label: 'Magenta · Educazione Civica',
    defaultTipo: 'Educazione Civica',
    cardClass: 'cal-cell-magenta',
    badgeClass: 'cal-badge-magenta',
    swatchClass: 'cal-swatch-magenta',
  },
  {
    hex: '#BAE6FD',
    label: 'Azzurro · Cineforum',
    defaultTipo: 'Cineforum',
    cardClass: 'cal-cell-blue',
    badgeClass: 'cal-badge-blue',
    swatchClass: 'cal-swatch-blue',
  },
  {
    hex: '#FED7AA',
    label: 'Arancio · FSL / incontri',
    defaultTipo: 'FSL / incontri',
    cardClass: 'cal-cell-orange',
    badgeClass: 'cal-badge-orange',
    swatchClass: 'cal-swatch-orange',
  },
  {
    hex: '#BBF7D0',
    label: 'Verde · Orientamenti / Aule Tematiche',
    defaultTipo: 'Orientamenti interni',
    cardClass: 'cal-cell-green',
    badgeClass: 'cal-badge-green',
    swatchClass: 'cal-swatch-green',
  },
  {
    hex: '#E2E8F0',
    label: 'Grigio · Ed. Fisica / Religione / Lezione',
    defaultTipo: 'Educazione Fisica',
    cardClass: 'cal-cell-slate',
    badgeClass: 'cal-badge-slate',
    swatchClass: 'cal-swatch-slate',
  },
  {
    hex: '#FECACA',
    label: 'Rosso · Simulazioni Invalsi',
    defaultTipo: 'Simulazioni Invalsi',
    cardClass: 'cal-cell-red',
    badgeClass: 'cal-badge-red',
    swatchClass: 'cal-swatch-red',
  },
  {
    hex: '#FEF08A',
    label: 'Giallo · Assemblea d’Istituto',
    defaultTipo: "Assemblea d'Istituto",
    cardClass: 'cal-cell-yellow',
    badgeClass: 'cal-badge-yellow',
    swatchClass: 'cal-swatch-yellow',
  },
  {
    hex: '#F3E8FF',
    label: 'Viola',
    cardClass: 'cal-cell-purple',
    badgeClass: 'cal-badge-purple',
    swatchClass: 'cal-swatch-purple',
  },
  {
    hex: '#CCFBF1',
    label: 'Ottanio',
    cardClass: 'cal-cell-teal',
    badgeClass: 'cal-badge-teal',
    swatchClass: 'cal-swatch-teal',
  },
];

const LEGACY_HEX_MAP: Array<[string, ActivityColorPreset]> = [
  [
    '#FEF3C7',
    {
      hex: '#FEF3C7',
      label: 'Ambra',
      defaultTipo: 'Attività',
      cardClass: 'cal-cell-amber',
      badgeClass: 'cal-badge-amber',
      swatchClass: 'cal-swatch-amber',
    },
  ],
  [
    '#DBEAFE',
    {
      hex: '#DBEAFE',
      label: 'Azzurro · Cineforum',
      defaultTipo: 'Cineforum',
      cardClass: 'cal-cell-blue',
      badgeClass: 'cal-badge-blue',
      swatchClass: 'cal-swatch-blue',
    },
  ],
  [
    '#DCFCE7',
    {
      hex: '#DCFCE7',
      label: 'Verde · FSL',
      defaultTipo: 'FSL / incontri',
      cardClass: 'cal-cell-green',
      badgeClass: 'cal-badge-green',
      swatchClass: 'cal-swatch-green',
    },
  ],
  [
    '#FFE4E6',
    {
      hex: '#FFE4E6',
      label: 'Rosa · Educazione Civica',
      defaultTipo: 'Educazione Civica',
      cardClass: 'cal-cell-rose',
      badgeClass: 'cal-badge-rose',
      swatchClass: 'cal-swatch-rose',
    },
  ],
  [
    '#FFEDD5',
    {
      hex: '#FFEDD5',
      label: 'Arancio · Educazione Fisica',
      defaultTipo: 'Educazione Fisica',
      cardClass: 'cal-cell-orange',
      badgeClass: 'cal-badge-orange',
      swatchClass: 'cal-swatch-orange',
    },
  ],
  [
    '#E0E7FF',
    {
      hex: '#E0E7FF',
      label: 'Indaco',
      cardClass: 'cal-cell-indigo',
      badgeClass: 'cal-badge-indigo',
      swatchClass: 'cal-swatch-indigo',
    },
  ],
  [
    '#ECFCCB',
    {
      hex: '#ECFCCB',
      label: 'Lime',
      cardClass: 'cal-cell-lime',
      badgeClass: 'cal-badge-lime',
      swatchClass: 'cal-swatch-lime',
    },
  ],
  [
    '#F1F5F9',
    {
      hex: '#F1F5F9',
      label: 'Grigio Chiaro',
      cardClass: 'cal-cell-slate',
      badgeClass: 'cal-badge-slate',
      swatchClass: 'cal-swatch-slate',
    },
  ],
];

const COLOR_PRESET_BY_HEX = new Map<string, ActivityColorPreset>([
  ...LEGACY_HEX_MAP,
  ...ACTIVITY_COLOR_PRESETS.map((p): [string, ActivityColorPreset] => [p.hex.toUpperCase(), p]),
]);

export function isValidHexColor(value?: string | null): boolean {
  if (!value) return false;
  return /^#[0-9A-Fa-f]{6}$/.test(value.trim());
}

export function normalizeHexColor(value?: string | null): string {
  const clean = (value ?? '').trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(clean) ? clean : '';
}

export function getActivityColorMeta(
  tipoAttivita?: string,
  colore?: string
): ActivityColorPreset {
  const normalizedHex = normalizeHexColor(colore);
  if (normalizedHex) {
    const exact = COLOR_PRESET_BY_HEX.get(normalizedHex);
    if (exact) return exact;
  }

  const t = (tipoAttivita ?? '').trim().toLowerCase();
  if (t.includes('invalsi') || t.includes('simulazion')) {
    return ACTIVITY_COLOR_PRESETS[6]; // #FECACA
  }
  if (t.includes('assemblea')) {
    return ACTIVITY_COLOR_PRESETS[7]; // #FEF08A
  }
  if (t.includes('cineforum') || t.includes('film') || t.includes('proiezion') || t.includes('documentar')) {
    return ACTIVITY_COLOR_PRESETS[2]; // #BAE6FD
  }
  if (t.includes('fsl') || t.includes('incontr') || t.includes('seminar') || t.includes('convegn') || t.includes('legalit')) {
    return ACTIVITY_COLOR_PRESETS[3]; // #FED7AA
  }
  if (t.includes('orientament') || t.includes('tematic')) {
    return ACTIVITY_COLOR_PRESETS[4]; // #BBF7D0
  }
  if (t.includes('civic')) {
    return ACTIVITY_COLOR_PRESETS[1]; // #F9A8D4
  }
  if (t.includes('fisic') || t.includes('religion') || t.includes('regolare') || t.includes('sport') || t.includes('torne')) {
    return ACTIVITY_COLOR_PRESETS[5]; // #E2E8F0
  }
  if (t.includes('attivit') || t.includes('laborator') || t.includes('workshop') || t.includes('dibattit') || t.includes('kahoot')) {
    return ACTIVITY_COLOR_PRESETS[0]; // #FBCFE8
  }
  if (t.includes('premiazion')) {
    return ACTIVITY_COLOR_PRESETS[9]; // #CCFBF1
  }
  if (t.includes('cultural')) {
    return ACTIVITY_COLOR_PRESETS[8]; // #F3E8FF
  }
  return ACTIVITY_COLOR_PRESETS[5]; // #E2E8F0 default slate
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
