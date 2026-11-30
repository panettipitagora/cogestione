import { CLASSI_ISTITUTO, getSedeForClasse } from '../data/schoolData';
import type {
  BracketMatchNode,
  BracketSlot,
  ConvocazioneTorneo,
  Disciplina,
  FasciaClassi,
  SedeIstituto,
  SquadraTorneo,
  TabelloneTorneo,
} from '../types';

const DISCIPLINA_DOC_ID_MAP: Record<Disciplina, string> = {
  Calcio: 'calcio',
  Pallavolo: 'pallavolo',
  'Ping Pong': 'ping_pong',
  Scacchi: 'scacchi',
  Olimpiadi: 'olimpiadi',
};

export interface BracketDivisionPreset {
  id: string;
  titolo: string;
  sede: '' | SedeIstituto;
  fascia: FasciaClassi;
  shortLabel: string;
}

export const PALLAVOLO_BRACKET_PRESETS: BracketDivisionPreset[] = [
  {
    id: 'pallavolo_panetti_1_3',
    titolo: 'Panetti · Prime, Seconde e Terze',
    sede: 'Panetti',
    fascia: '1-3',
    shortLabel: 'Panetti · 1ª-2ª-3ª',
  },
  {
    id: 'pallavolo_panetti_4_5',
    titolo: 'Panetti · Quarte e Quinte',
    sede: 'Panetti',
    fascia: '4-5',
    shortLabel: 'Panetti · 4ª-5ª',
  },
  {
    id: 'pallavolo_pitagora_1_3',
    titolo: 'Pitagora · Prime, Seconde e Terze',
    sede: 'Pitagora',
    fascia: '1-3',
    shortLabel: 'Pitagora · 1ª-2ª-3ª',
  },
  {
    id: 'pallavolo_pitagora_4_5',
    titolo: 'Pitagora · Quarte e Quinte',
    sede: 'Pitagora',
    fascia: '4-5',
    shortLabel: 'Pitagora · 4ª-5ª',
  },
];

export function getBracketDocId(disciplina: Disciplina): string {
  return DISCIPLINA_DOC_ID_MAP[disciplina] ?? 'calcio';
}

export function sanitizeBracketId(rawId: string): string {
  const cleaned = rawId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);
  return cleaned || `tab_${Date.now()}`;
}

export function getTeamYearBand(classe: string): '1-3' | '4-5' {
  const yearDigit = Number.parseInt(classe.trim().charAt(0), 10);
  if (!Number.isNaN(yearDigit) && yearDigit >= 4) {
    return '4-5';
  }
  return '1-3';
}

export function getFasciaLabel(fascia?: FasciaClassi): string {
  if (fascia === '1-3') return 'Prime, Seconde e Terze';
  if (fascia === '4-5') return 'Quarte e Quinte';
  return 'Tutte le classi';
}

export function buildDefaultBracketTitle(
  _disciplina: Disciplina,
  sede?: '' | SedeIstituto,
  fascia?: FasciaClassi
): string {
  const parts: string[] = [];
  if (sede) parts.push(sede);
  if (fascia === '1-3') parts.push('Prime, Seconde e Terze');
  else if (fascia === '4-5') parts.push('Quarte e Quinte');
  return parts.length > 0 ? parts.join(' · ') : 'Tabellone Principale';
}

export function getBracketDisplayTitle(
  bracket: Pick<TabelloneTorneo, 'disciplina' | 'titolo' | 'sede' | 'fascia'>
): string {
  if (bracket.titolo && bracket.titolo.trim().length > 0) {
    return bracket.titolo.trim();
  }
  return buildDefaultBracketTitle(bracket.disciplina, bracket.sede, bracket.fascia);
}

export function buildBracketDocId(
  disciplina: Disciplina,
  options?: {
    sede?: '' | SedeIstituto;
    fascia?: FasciaClassi;
    titolo?: string;
    customId?: string;
  }
): string {
  if (options?.customId) {
    return sanitizeBracketId(options.customId);
  }
  const base = getBracketDocId(disciplina);
  const sede = options?.sede ?? '';
  const fascia = options?.fascia ?? '';
  if (!sede && !fascia && !options?.titolo?.trim()) {
    return base;
  }
  const suffixParts: string[] = [];
  if (sede) suffixParts.push(sede.toLowerCase());
  if (fascia) suffixParts.push(fascia.replace('-', '_'));
  const defaultTitle = buildDefaultBracketTitle(disciplina, sede, fascia);
  const customTitle = options?.titolo?.trim();
  if (
    customTitle &&
    customTitle.toLowerCase() !== defaultTitle.toLowerCase() &&
    customTitle.toLowerCase() !== 'tabellone principale'
  ) {
    const titleSlug = customTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48);
    if (titleSlug) {
      suffixParts.push(titleSlug);
    }
  }
  return suffixParts.length > 0
    ? sanitizeBracketId(`${base}_${suffixParts.join('_')}`)
    : base;
}

export function filterTeamsForBracket(
  teams: SquadraTorneo[],
  disciplina: Disciplina,
  filter?: { sede?: '' | SedeIstituto; fascia?: FasciaClassi }
): SquadraTorneo[] {
  return teams.filter((team) => {
    if (team.disciplina !== disciplina) return false;
    if (filter?.sede && getSedeForClasse(team.classe) !== filter.sede) return false;
    if (filter?.fascia && getTeamYearBand(team.classe) !== filter.fascia) return false;
    return true;
  });
}

function normalizeToken(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const CLASSES_BY_LENGTH_DESC = [...CLASSI_ISTITUTO].sort(
  (a, b) => normalizeToken(b).length - normalizeToken(a).length
);

/**
 * Detects an official school class from free-form text such as team name or notes.
 * Prioritizes longer triennio codes (e.g. "4 ITIA_A" / "4ITIAA") before biennio ("1G", "2B").
 */
export function detectClassFromText(rawText: string): string | null {
  const raw = rawText.trim();
  if (!raw) return null;

  // 1. Exact case-insensitive substring match sorted longest-first
  const upperRaw = raw.toUpperCase();
  for (const cls of CLASSES_BY_LENGTH_DESC) {
    const clsUpper = cls.toUpperCase();
    const escaped = clsUpper.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^A-Z0-9_])${escaped}([^A-Z0-9_]|$)`);
    if (regex.test(upperRaw)) {
      return cls;
    }
  }

  // 2. Compact alphanumeric match (e.g., "4ITIA A", "4ITIAA", "5ITCM", "1 G")
  const compactUpper = upperRaw.replace(/[\s_-]+/g, '');
  for (const cls of CLASSES_BY_LENGTH_DESC) {
    const compactCls = normalizeToken(cls);
    if (compactCls.length >= 4 && compactUpper.includes(compactCls)) {
      return cls;
    }
  }

  // 3. Biennio strict boundary check (e.g. "1G", "1 G", "2B")
  for (const cls of CLASSI_ISTITUTO) {
    if (cls.length <= 2) {
      const d = cls.charAt(0);
      const letter = cls.charAt(1);
      const biennioRegex = new RegExp(`(^|[^0-9A-Z])${d}\\s*${letter}($|[^0-9A-Z])`);
      if (biennioRegex.test(upperRaw)) {
        return cls;
      }
    }
  }

  return null;
}

/**
 * Parses a multi-line or comma-separated roster list into clean unique member names.
 */
export function parseTeamMembersInput(rawInput: string, capitano?: string): string[] {
  const captainKey = (capitano ?? '').trim().toLowerCase();
  const seen = new Set<string>();
  const result: string[] = [];

  const tokens = rawInput.split(/[\n,;]+/);
  for (const token of tokens) {
    const cleaned = token.replace(/\s+/g, ' ').trim();
    if (cleaned.length < 2) continue;
    const key = cleaned.toLowerCase();
    if (captainKey && key === captainKey) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned.slice(0, 120));
    if (result.length >= 25) break;
  }

  return result;
}

/**
 * Generates deterministic ConvocazioneTorneo entries for Capitano + every unique member
 * assigned automatically to the team's detected class.
 */
export function buildTeamCallups(
  team: SquadraTorneo,
  updatedBy: string
): Omit<ConvocazioneTorneo, 'createdAt' | 'updatedAt'>[] {
  const players: string[] = [];
  const seen = new Set<string>();

  const addPlayer = (name: string) => {
    const clean = name.trim();
    if (clean.length < 2) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    players.push(clean);
  };

  addPlayer(team.capitano);
  for (const m of team.membri) {
    addPlayer(m);
  }

  return players.map((studenteNome, index) => ({
    id: `conv_team_${team.id}_${index + 1}`,
    studenteNome,
    classe: team.classe,
    squadraNome: team.nomeSquadra,
    disciplina: team.disciplina,
    giorno: team.giornoDefault,
    oraInizio: team.oraInizioDefault,
    oraFine: team.oraFineDefault,
    campo: team.campoDefault,
    visibile: true,
    updatedBy,
  }));
}

export function getRoundLabel(roundIndex: number, totalRounds: number): string {
  const fromFinal = totalRounds - 1 - roundIndex;
  if (fromFinal <= 0) return 'Finale';
  if (fromFinal === 1) return 'Semifinale';
  if (fromFinal === 2) return 'Quarti di Finale';
  if (fromFinal === 3) return 'Ottavi di Finale';
  if (fromFinal === 4) return 'Sedicesimi di Finale';
  return `Turno ${roundIndex + 1}`;
}

export function computeBracketSize(teamCount: number): number {
  if (teamCount <= 2) return 2;
  if (teamCount <= 4) return 4;
  if (teamCount <= 8) return 8;
  if (teamCount <= 16) return 16;
  return 32;
}

function emptyTbdSlot(): BracketSlot {
  return { squadraNome: 'Da definire', classe: '' };
}

function byeSlot(): BracketSlot {
  return { squadraNome: 'BYE', classe: '', isBye: true };
}

function teamToSlot(team: SquadraTorneo): BracketSlot {
  return {
    teamId: team.id,
    squadraNome: team.nomeSquadra,
    classe: team.classe,
    isBye: false,
  };
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Propagates winners from earlier rounds into the next round slot cleanly.
 * Resets downstream auto-filled slots when a winner is cleared.
 */
export function propagateBracketWinners(
  rawNodes: BracketMatchNode[],
  totalRounds: number
): BracketMatchNode[] {
  const nodes: BracketMatchNode[] = rawNodes.map((n) => ({
    ...n,
    slotA: { ...n.slotA },
    slotB: { ...n.slotB },
  }));

  const findNode = (roundIndex: number, matchIndex: number) =>
    nodes.find((n) => n.roundIndex === roundIndex && n.matchIndex === matchIndex);

  for (let r = 0; r < totalRounds - 1; r += 1) {
    const roundNodes = nodes
      .filter((n) => n.roundIndex === r)
      .sort((a, b) => a.matchIndex - b.matchIndex);

    for (const node of roundNodes) {
      // Auto-resolve if one side is BYE and the other is a real team
      if (node.slotB.isBye && !node.slotA.isBye && node.slotA.squadraNome !== 'Da definire') {
        node.winnerSlot = 'A';
        node.stato = 'conclusa';
      } else if (node.slotA.isBye && !node.slotB.isBye && node.slotB.squadraNome !== 'Da definire') {
        node.winnerSlot = 'B';
        node.stato = 'conclusa';
      }

      const nextNode = findNode(r + 1, Math.floor(node.matchIndex / 2));
      if (!nextNode) continue;

      const targetSide = node.matchIndex % 2 === 0 ? 'slotA' : 'slotB';
      if (node.winnerSlot === 'A') {
        nextNode[targetSide] = { ...node.slotA };
      } else if (node.winnerSlot === 'B') {
        nextNode[targetSide] = { ...node.slotB };
      } else if (
        nextNode[targetSide].squadraNome === node.slotA.squadraNome ||
        nextNode[targetSide].squadraNome === node.slotB.squadraNome
      ) {
        // Clear downstream auto-propagated slot if winner was unset
        nextNode[targetSide] = emptyTbdSlot();
        const clearedSide = targetSide === 'slotA' ? 'A' : 'B';
        if (nextNode.winnerSlot === clearedSide) {
          nextNode.winnerSlot = '';
        }
      }
    }
  }

  return nodes;
}

/**
 * Generates a paired single-elimination bracket from the registered teams of a discipline/division.
 * Distributes teams across Round 0 pairs first so there is never a BYE-vs-BYE matchup,
 * and automatically advances teams paired with a BYE into Round 1.
 */
export function generateEliminationBracket(
  disciplina: Disciplina,
  teams: SquadraTorneo[],
  options?: {
    shuffle?: boolean;
    updatedBy?: string;
    id?: string;
    titolo?: string;
    sede?: '' | SedeIstituto;
    fascia?: FasciaClassi;
  }
): TabelloneTorneo {
  const orderedTeams = options?.shuffle ? shuffleArray(teams) : [...teams];
  const cappedTeams = orderedTeams.slice(0, 32);
  const totalTeams = cappedTeams.length;
  const bracketSize = computeBracketSize(totalTeams);
  const totalRounds = Math.log2(bracketSize);
  const matchesRound0 = bracketSize / 2;

  const nodes: BracketMatchNode[] = [];

  for (let r = 0; r < totalRounds; r += 1) {
    const matchesInRound = bracketSize / Math.pow(2, r + 1);
    const fase = getRoundLabel(r, totalRounds);

    for (let m = 0; m < matchesInRound; m += 1) {
      if (r === 0) {
        const teamA = cappedTeams[m] ?? null;
        const teamB = cappedTeams[matchesRound0 + m] ?? null;
        const slotA: BracketSlot = teamA ? teamToSlot(teamA) : emptyTbdSlot();
        const slotB: BracketSlot =
          totalTeams === 0
            ? emptyTbdSlot()
            : teamB
            ? teamToSlot(teamB)
            : byeSlot();

        const isAutoBye = Boolean(teamA && !teamB && totalTeams > 0);
        nodes.push({
          id: `r${r}_m${m}`,
          roundIndex: r,
          matchIndex: m,
          fase,
          slotA,
          slotB,
          punteggioA: 0,
          punteggioB: 0,
          winnerSlot: isAutoBye ? 'A' : '',
          stato: isAutoBye ? 'conclusa' : 'in_programma',
          giorno: teamA?.giornoDefault ?? 1,
          oraInizio: teamA?.oraInizioDefault ?? '10:00',
          campo: teamA?.campoDefault ?? 'Campo Centrale',
        });
      } else {
        nodes.push({
          id: `r${r}_m${m}`,
          roundIndex: r,
          matchIndex: m,
          fase,
          slotA: emptyTbdSlot(),
          slotB: emptyTbdSlot(),
          punteggioA: 0,
          punteggioB: 0,
          winnerSlot: '',
          stato: 'in_programma',
          giorno: Math.min(3, r + 1) as 1 | 2 | 3,
          oraInizio: '11:00',
          campo: 'Campo Centrale',
        });
      }
    }
  }

  const propagated = propagateBracketWinners(nodes, totalRounds);
  const sede = options?.sede ?? '';
  const fascia = options?.fascia ?? '';
  const titolo =
    options?.titolo?.trim() || buildDefaultBracketTitle(disciplina, sede, fascia);
  const id = buildBracketDocId(disciplina, {
    sede,
    fascia,
    titolo: options?.titolo,
    customId: options?.id,
  });

  return {
    id,
    disciplina,
    titolo: titolo.slice(0, 100),
    sede,
    fascia,
    totalTeams,
    bracketSize,
    nodes: propagated,
    visibile: true,
    updatedBy: options?.updatedBy ?? 'Staff Lista 1 EN-CORE',
  };
}

/**
 * Updates a single match node in the bracket (teams, scores, winner, status, schedule)
 * and immediately propagates winner changes downstream.
 */
export function updateBracketNode(
  bracket: TabelloneTorneo,
  nodeId: string,
  patch: Partial<BracketMatchNode>,
  updatedBy: string
): TabelloneTorneo {
  const totalRounds = Math.max(1, Math.log2(bracket.bracketSize));
  const nextNodes = bracket.nodes.map((node) => {
    if (node.id !== nodeId) return node;
    const merged: BracketMatchNode = {
      ...node,
      ...patch,
      slotA: patch.slotA ? { ...patch.slotA } : { ...node.slotA },
      slotB: patch.slotB ? { ...patch.slotB } : { ...node.slotB },
      punteggioA:
        patch.punteggioA !== undefined
          ? Math.max(0, Math.floor(patch.punteggioA))
          : node.punteggioA,
      punteggioB:
        patch.punteggioB !== undefined
          ? Math.max(0, Math.floor(patch.punteggioB))
          : node.punteggioB,
    };
    return merged;
  });

  return {
    ...bracket,
    nodes: propagateBracketWinners(nextNodes, totalRounds),
    updatedBy,
  };
}

/**
 * Removes a single match block from the bracket (Staff-only action).
 * Clears any downstream slot that had been auto-populated by the deleted block's winner,
 * and returns null if zero nodes remain (so the entire bracket document can be deleted).
 */
export function removeBracketNode(
  bracket: TabelloneTorneo,
  nodeId: string,
  updatedBy: string
): TabelloneTorneo | null {
  const target = bracket.nodes.find((n) => n.id === nodeId);
  if (!target) return bracket;

  const remaining = bracket.nodes
    .filter((n) => n.id !== nodeId)
    .map((n) => ({
      ...n,
      slotA: { ...n.slotA },
      slotB: { ...n.slotB },
    }));

  if (remaining.length === 0) {
    return null;
  }

  // Clear downstream slot if the removed node had advanced a winner
  if (target.winnerSlot === 'A' || target.winnerSlot === 'B') {
    const advancedSlot = target.winnerSlot === 'A' ? target.slotA : target.slotB;
    const nextNode = remaining.find(
      (n) =>
        n.roundIndex === target.roundIndex + 1 &&
        n.matchIndex === Math.floor(target.matchIndex / 2)
    );
    if (nextNode) {
      const targetSide = target.matchIndex % 2 === 0 ? 'slotA' : 'slotB';
      const clearedSide = targetSide === 'slotA' ? 'A' : 'B';
      if (nextNode[targetSide].squadraNome === advancedSlot.squadraNome) {
        nextNode[targetSide] = emptyTbdSlot();
        if (nextNode.winnerSlot === clearedSide) {
          nextNode.winnerSlot = '';
        }
      }
    }
  }

  const totalRounds = Math.max(1, Math.log2(bracket.bracketSize));
  return {
    ...bracket,
    nodes: propagateBracketWinners(remaining, totalRounds),
    updatedBy,
  };
}
