import React, {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeftRight,
  Award,
  Calendar,
  GitBranch,
  MapPin,
  Minus,
  Pencil,
  Plus,
  Radio,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { BRACKET_DISCIPLINES, CLASSI_ISTITUTO, GIORNI_EVENTO } from '../data/schoolData';
import type {
  BracketMatchNode,
  BracketSlot,
  Disciplina,
  GiornoEvento,
  MatchStatus,
  SquadraTorneo,
  TabelloneTorneo,
} from '../types';
import {
  addBracketNode,
  computeRoundRobinStandings,
  filterTeamsForBracket,
  generateEliminationBracket,
  getBracketDisplayTitle,
  getRoundLabel,
  removeBracketNode,
  sortBracketsOfficial,
  updateBracketNode,
} from '../utils/bracketUtils';
import {
  buildRoundedElbowPath,
  computeBracketLayout,
} from '../utils/bracketLayout';

interface TournamentBracketViewProps {
  tabelloni: TabelloneTorneo[];
  squadre: SquadraTorneo[];
  canEditForDiscipline?: (disciplina: Disciplina) => boolean;
  canResetBracket?: boolean;
  /** Strictly true ONLY for Staff views — never enabled for Referees or regular users. */
  canDeleteBlocks?: boolean;
  userEmail?: string;
  onSaveTabellone?: (
    bracket: Omit<TabelloneTorneo, 'createdAt' | 'updatedAt'>,
    options?: { isStructureReset?: boolean }
  ) => Promise<void>;
  /** Strictly Staff-only whole-bracket deletion handler. */
  onDeleteTabellone?: (bracketId: string) => Promise<void>;
  initialDisciplina?: Disciplina;
  allowedDisciplines?: Disciplina[];
  controlledBracketId?: string | null;
  onSelectBracketId?: (bracketId: string) => void;
  highlightClasse?: string | null;
  limMode?: boolean;
}

function slotDisplayName(slot: BracketSlot): string {
  if (slot.isBye) return 'BYE (Passa turno)';
  return slot.squadraNome || 'Da definire';
}

export const TournamentBracketView: React.FC<TournamentBracketViewProps> = React.memo(({
  tabelloni,
  squadre,
  canEditForDiscipline,
  canResetBracket = false,
  canDeleteBlocks = false,
  userEmail = 'Staff Lista 1 EN-CORE',
  onSaveTabellone,
  onDeleteTabellone,
  initialDisciplina,
  allowedDisciplines,
  controlledBracketId,
  onSelectBracketId,
  highlightClasse,
  limMode = false,
}) => {
  const availableDisciplines = useMemo<Disciplina[]>(() => {
    const filtered = (
      allowedDisciplines && allowedDisciplines.length > 0
        ? allowedDisciplines
        : BRACKET_DISCIPLINES
    ).filter((d) => d !== 'Olimpiadi');
    return filtered;
  }, [allowedDisciplines]);

  const [selectedDisciplina, setSelectedDisciplina] = useState<Disciplina>(() => {
    if (initialDisciplina && availableDisciplines.includes(initialDisciplina)) {
      return initialDisciplina;
    }
    const withExisting = availableDisciplines.find((d) =>
      tabelloni.some((t) => t.disciplina === d)
    );
    return withExisting ?? availableDisciplines[0] ?? 'Calcio';
  });

  useEffect(() => {
    if (
      initialDisciplina &&
      availableDisciplines.includes(initialDisciplina) &&
      allowedDisciplines?.length === 1
    ) {
      setSelectedDisciplina(initialDisciplina);
    }
  }, [initialDisciplina, allowedDisciplines, availableDisciplines]);

  const disciplineBrackets = useMemo(() => {
    const list = tabelloni.filter((t) => t.disciplina === selectedDisciplina);
    return sortBracketsOfficial(list);
  }, [tabelloni, selectedDisciplina]);

  const [internalBracketId, setInternalBracketId] = useState<string | null>(null);

  useEffect(() => {
    if (controlledBracketId !== undefined && controlledBracketId !== null) {
      setInternalBracketId(controlledBracketId);
    }
  }, [controlledBracketId]);

  const activeBracket = useMemo(() => {
    if (disciplineBrackets.length === 0) return null;
    const targetId = controlledBracketId ?? internalBracketId;
    if (targetId) {
      const matched = disciplineBrackets.find((b) => b.id === targetId);
      if (matched) return matched;
    }
    if (highlightClasse) {
      const withMyClass = disciplineBrackets.find((b) =>
        b.nodes.some(
          (n) =>
            n.slotA.classe === highlightClasse || n.slotB.classe === highlightClasse
        )
      );
      if (withMyClass) return withMyClass;
    }
    return disciplineBrackets[0] ?? null;
  }, [disciplineBrackets, controlledBracketId, internalBracketId, highlightClasse]);

  const [zoomLevel, setZoomLevel] = useState<'75' | '100' | '115'>('100');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const roundRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const nodeCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const slotARefs = useRef<Record<string, HTMLDivElement | null>>({});
  const slotBRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const championCardRef = useRef<HTMLDivElement | null>(null);

  const [connectors, setConnectors] = useState<
    Array<{
      id: string;
      d: string;
      x2: number;
      y2: number;
      isWinningPath: boolean;
      isLivePath: boolean;
    }>
  >([]);
  const [svgBounds, setSvgBounds] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [confirmDeleteNodeId, setConfirmDeleteNodeId] = useState<string | null>(null);
  const [confirmDeleteBracketId, setConfirmDeleteBracketId] = useState<string | null>(null);
  const [draftSlotA, setDraftSlotA] = useState<BracketSlot>({
    squadraNome: 'Da definire',
    classe: '',
  });
  const [draftSlotB, setDraftSlotB] = useState<BracketSlot>({
    squadraNome: 'Da definire',
    classe: '',
  });
  const [draftScoreA, setDraftScoreA] = useState<number>(0);
  const [draftScoreB, setDraftScoreB] = useState<number>(0);
  const [draftStatus, setDraftStatus] = useState<MatchStatus>('in_programma');
  const [draftWinner, setDraftWinner] = useState<'' | 'A' | 'B' | 'DRAW'>('');
  const [draftGiorno, setDraftGiorno] = useState<GiornoEvento>(1);
  const [draftOra, setDraftOra] = useState<string>('10:00');
  const [draftCampo, setDraftCampo] = useState<string>('Campo Centrale');
  const [saving, setSaving] = useState(false);

  // Staff-only "+ Aggiungi Blocco" modal state
  const [showAddBlockModal, setShowAddBlockModal] = useState(false);
  const [newBlockRoundIndex, setNewBlockRoundIndex] = useState<number>(0);
  const [newBlockSlotA, setNewBlockSlotA] = useState<BracketSlot>({
    squadraNome: 'Da definire',
    classe: '',
  });
  const [newBlockSlotB, setNewBlockSlotB] = useState<BracketSlot>({
    squadraNome: 'Da definire',
    classe: '',
  });
  const [newBlockGiorno, setNewBlockGiorno] = useState<GiornoEvento>(1);
  const [newBlockOra, setNewBlockOra] = useState<string>('10:00');
  const [newBlockCampo, setNewBlockCampo] = useState<string>('Campo Centrale');
  const [newBlockFase, setNewBlockFase] = useState<string>('');

  const disciplineTeams = useMemo(
    () => squadre.filter((s) => s.disciplina === selectedDisciplina),
    [squadre, selectedDisciplina]
  );

  const matchingBracketTeams = useMemo(() => {
    if (!activeBracket || (!activeBracket.sede && !activeBracket.fascia)) {
      return disciplineTeams;
    }
    return filterTeamsForBracket(squadre, selectedDisciplina, {
      sede: activeBracket.sede,
      fascia: activeBracket.fascia,
    });
  }, [activeBracket, disciplineTeams, squadre, selectedDisciplina]);

  const otherDisciplineTeams = useMemo(() => {
    const matchingIds = new Set(matchingBracketTeams.map((t) => t.id));
    return disciplineTeams.filter((t) => !matchingIds.has(t.id));
  }, [disciplineTeams, matchingBracketTeams]);

  const canEditCurrent = Boolean(
    onSaveTabellone && canEditForDiscipline?.(selectedDisciplina)
  );
  const allowStaffDelete = Boolean(canDeleteBlocks && onSaveTabellone);

  const isGirone = activeBracket?.formato === 'girone';

  const rounds = useMemo(() => {
    if (!activeBracket) return [];
    const totalRounds =
      activeBracket.formato === 'girone'
        ? 1
        : Math.max(1, Math.log2(activeBracket.bracketSize));
    const grouped: BracketMatchNode[][] = [];
    for (let r = 0; r < totalRounds; r += 1) {
      const roundNodes = activeBracket.nodes
        .filter((n) => n.roundIndex === r)
        .sort((a, b) => a.matchIndex - b.matchIndex);
      if (roundNodes.length > 0) {
        grouped.push(roundNodes);
      }
    }
    return grouped;
  }, [activeBracket]);

  const roundRobinStandings = useMemo(() => {
    if (!activeBracket || activeBracket.formato !== 'girone') return null;
    return computeRoundRobinStandings(activeBracket);
  }, [activeBracket]);

  const bracketLayout = useMemo(() => {
    if (!activeBracket || isGirone) return null;
    return computeBracketLayout(activeBracket);
  }, [activeBracket, isGirone]);

  const measureConnectors = useCallback(() => {
    const canvasEl = canvasRef.current;
    if (!canvasEl || !bracketLayout || isGirone) {
      setConnectors([]);
      return;
    }

    const canvasRect = canvasEl.getBoundingClientRect();
    const width = Math.ceil(canvasEl.scrollWidth);
    const height = Math.ceil(canvasEl.scrollHeight);

    let detectedGutter = 44;
    for (const edge of bracketLayout.edges) {
      if (edge.targetId === '__CHAMPION__' || edge.targetRound - edge.sourceRound === 1) {
        const srcEl = nodeCardRefs.current[edge.sourceId];
        const dstEl =
          edge.targetId === '__CHAMPION__'
            ? championCardRef.current
            : nodeCardRefs.current[edge.targetId];
        if (srcEl && dstEl) {
          const gap = dstEl.getBoundingClientRect().left - srcEl.getBoundingClientRect().right;
          if (gap > 8) {
            detectedGutter = gap;
            break;
          }
        }
      }
    }

    const nextConnectors: Array<{
      id: string;
      d: string;
      x2: number;
      y2: number;
      isWinningPath: boolean;
      isLivePath: boolean;
    }> = [];

    for (const edge of bracketLayout.edges) {
      const srcCard = nodeCardRefs.current[edge.sourceId];
      const dstCard =
        edge.targetId === '__CHAMPION__'
          ? championCardRef.current
          : nodeCardRefs.current[edge.targetId];

      if (!srcCard || !dstCard) continue;

      const srcRect = srcCard.getBoundingClientRect();
      const dstCardRect = dstCard.getBoundingClientRect();

      let dstTargetRect = dstCardRect;
      if (edge.targetId !== '__CHAMPION__') {
        const slotEl =
          edge.targetSlot === 'slotA'
            ? slotARefs.current[edge.targetId]
            : edge.targetSlot === 'slotB'
            ? slotBRefs.current[edge.targetId]
            : null;
        if (slotEl) {
          dstTargetRect = slotEl.getBoundingClientRect();
        }
      }

      const x1 = srcRect.right - canvasRect.left;
      const y1 = srcRect.top + srcRect.height / 2 - canvasRect.top;
      const x2 = dstCardRect.left - canvasRect.left;
      const y2 = dstTargetRect.top + dstTargetRect.height / 2 - canvasRect.top;

      if (x2 <= x1 + 4) continue;

      const isAdjacent =
        edge.targetId === '__CHAMPION__' || edge.targetRound - edge.sourceRound <= 1;
      const xElbow = isAdjacent
        ? x1 + (x2 - x1) / 2
        : Math.max(x1 + 14, x2 - Math.min(26, detectedGutter * 0.52));

      nextConnectors.push({
        id: edge.id,
        d: buildRoundedElbowPath(x1, y1, xElbow, x2, y2, 8),
        x2,
        y2,
        isWinningPath: edge.isWinningPath,
        isLivePath: edge.isLivePath,
      });
    }

    setSvgBounds({ width, height });
    setConnectors(nextConnectors);
  }, [bracketLayout, isGirone]);

  useLayoutEffect(() => {
    measureConnectors();
    let rafId = 0;
    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => measureConnectors());
    };

    const observer =
      typeof ResizeObserver !== 'undefined' && canvasRef.current
        ? new ResizeObserver(schedule)
        : null;
    if (observer && canvasRef.current) {
      observer.observe(canvasRef.current);
    }
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(schedule).catch(() => undefined);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [measureConnectors, zoomLevel, limMode, canEditCurrent, allowStaffDelete, activeBracket]);

  const finalWinnerSlot = useMemo(() => {
    if (!rounds.length) return null;
    const finalRound = rounds[rounds.length - 1];
    const finalNode = finalRound?.[0];
    if (!finalNode) return null;
    if (finalNode.winnerSlot === 'A') return finalNode.slotA;
    if (finalNode.winnerSlot === 'B') return finalNode.slotB;
    return null;
  }, [rounds]);

  const normalizedSearch = deferredSearch.trim().toLowerCase();
  const matchingNodeIds = useMemo(() => {
    const ids = new Set<string>();
    if (!activeBracket || !normalizedSearch) return ids;
    for (const node of activeBracket.nodes) {
      const hay = `${node.slotA.squadraNome} ${node.slotA.classe} ${node.slotB.squadraNome} ${node.slotB.classe} ${node.campo ?? ''}`.toLowerCase();
      if (hay.includes(normalizedSearch)) {
        ids.add(node.id);
      }
    }
    return ids;
  }, [activeBracket, normalizedSearch]);

  const scrollToRound = (roundIndex: number) => {
    roundRefs.current[roundIndex]?.scrollIntoView({
      behavior: 'smooth',
      inline: 'start',
      block: 'nearest',
    });
  };

  const handleSelectSubBracket = (bracketId: string) => {
    setInternalBracketId(bracketId);
    setConfirmDeleteNodeId(null);
    setConfirmDeleteBracketId(null);
    onSelectBracketId?.(bracketId);
  };

  const openEditor = (node: BracketMatchNode) => {
    if (!canEditCurrent) return;
    setEditingNodeId(node.id);
    setConfirmDeleteNodeId(null);
    setDraftSlotA({ ...node.slotA });
    setDraftSlotB({ ...node.slotB });
    setDraftScoreA(node.punteggioA);
    setDraftScoreB(node.punteggioB);
    setDraftStatus(node.stato);
    setDraftWinner(node.winnerSlot ?? '');
    setDraftGiorno(node.giorno ?? 1);
    setDraftOra(node.oraInizio ?? '10:00');
    setDraftCampo(node.campo ?? 'Campo Centrale');
  };

  const applyPresetToSlot = (side: 'A' | 'B', value: string) => {
    let nextSlot: BracketSlot;
    if (value === '__BYE__') {
      nextSlot = { squadraNome: 'BYE', classe: '', isBye: true };
    } else if (value === '__TBD__' || !value) {
      nextSlot = { squadraNome: 'Da definire', classe: '', isBye: false };
    } else {
      const team = disciplineTeams.find((t) => t.id === value);
      if (!team) return;
      nextSlot = {
        teamId: team.id,
        squadraNome: team.nomeSquadra,
        classe: team.classe,
        isBye: false,
      };
    }

    if (side === 'A') {
      setDraftSlotA(nextSlot);
    } else {
      setDraftSlotB(nextSlot);
    }
  };

  const applyPresetToNewSlot = (side: 'A' | 'B', value: string) => {
    let nextSlot: BracketSlot;
    if (value === '__BYE__') {
      nextSlot = { squadraNome: 'BYE', classe: '', isBye: true };
    } else if (value === '__TBD__' || !value) {
      nextSlot = { squadraNome: 'Da definire', classe: '', isBye: false };
    } else {
      const team = disciplineTeams.find((t) => t.id === value);
      if (!team) return;
      nextSlot = {
        teamId: team.id,
        squadraNome: team.nomeSquadra,
        classe: team.classe,
        isBye: false,
      };
    }

    if (side === 'A') {
      setNewBlockSlotA(nextSlot);
    } else {
      setNewBlockSlotB(nextSlot);
    }
  };

  const openAddBlockModal = () => {
    if (!allowStaffDelete || !activeBracket) return;
    setNewBlockRoundIndex(0);
    setNewBlockSlotA({ squadraNome: 'Da definire', classe: '' });
    setNewBlockSlotB({ squadraNome: 'Da definire', classe: '' });
    setNewBlockGiorno(1);
    setNewBlockOra('10:00');
    setNewBlockCampo('Campo Centrale');
    setNewBlockFase('');
    setShowAddBlockModal(true);
  };

  const handleConfirmAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowStaffDelete || !activeBracket || !onSaveTabellone) return;
    if (activeBracket.nodes.length >= 63) return;
    setSaving(true);
    try {
      const updated = addBracketNode(
        activeBracket,
        {
          roundIndex: newBlockRoundIndex,
          slotA: newBlockSlotA,
          slotB: newBlockSlotB,
          giorno: newBlockGiorno,
          oraInizio: newBlockOra,
          campo: newBlockCampo.trim() || 'Campo Centrale',
          fase: newBlockFase.trim() || undefined,
        },
        userEmail
      );
      await onSaveTabellone(updated, { isStructureReset: true });
      setShowAddBlockModal(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSwapSlots = () => {
    setDraftSlotA(draftSlotB);
    setDraftSlotB(draftSlotA);
    setDraftScoreA(draftScoreB);
    setDraftScoreB(draftScoreA);
    if (draftWinner === 'A') setDraftWinner('B');
    else if (draftWinner === 'B') setDraftWinner('A');
  };

  const handleSaveNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBracket || !editingNodeId || !onSaveTabellone) return;
    setSaving(true);
    try {
      const updatedBracket = updateBracketNode(
        activeBracket,
        editingNodeId,
        {
          slotA: draftSlotA,
          slotB: draftSlotB,
          punteggioA: draftScoreA,
          punteggioB: draftScoreB,
          stato: draftStatus,
          winnerSlot: draftWinner,
          giorno: draftGiorno,
          oraInizio: draftOra,
          campo: draftCampo.trim() || 'Campo Centrale',
        },
        userEmail
      );
      await onSaveTabellone(updatedBracket);
      setEditingNodeId(null);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNode = async (nodeId: string) => {
    if (!allowStaffDelete || !activeBracket || !onSaveTabellone) return;
    setSaving(true);
    try {
      const nextBracket = removeBracketNode(activeBracket, nodeId, userEmail);
      if (nextBracket === null) {
        if (onDeleteTabellone) {
          await onDeleteTabellone(activeBracket.id);
        }
      } else {
        await onSaveTabellone(nextBracket, { isStructureReset: true });
      }
      setConfirmDeleteNodeId(null);
      if (editingNodeId === nodeId) {
        setEditingNodeId(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWholeBracket = async (bracketId: string) => {
    if (!allowStaffDelete || !onDeleteTabellone) return;
    setSaving(true);
    try {
      await onDeleteTabellone(bracketId);
      setConfirmDeleteBracketId(null);
      if (internalBracketId === bracketId) {
        setInternalBracketId(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleQuickCreateBracket = async (shuffle: boolean) => {
    if (!onSaveTabellone) return;
    setSaving(true);
    try {
      const generated = generateEliminationBracket(
        selectedDisciplina,
        disciplineTeams,
        { shuffle, updatedBy: userEmail }
      );
      await onSaveTabellone(generated, { isStructureReset: true });
      setInternalBracketId(generated.id);
    } finally {
      setSaving(false);
    }
  };

  const subRowSizeClass =
    zoomLevel === '75'
      ? 'auto-rows-[36px]'
      : zoomLevel === '115'
      ? 'auto-rows-[42px]'
      : limMode
      ? 'auto-rows-[36px]'
      : 'auto-rows-[38px]';

  const roundColumnWidthClass =
    zoomLevel === '75'
      ? 'w-[214px]'
      : zoomLevel === '115'
      ? 'w-[296px] sm:w-[312px]'
      : limMode
      ? 'w-[244px] lg:w-[262px]'
      : 'w-[248px] sm:w-[266px]';

  if (availableDisciplines.length === 0) {
    return (
      <section className="bg-white border border-zinc-200 rounded-xl p-8 text-center space-y-2">
        <Award className="w-8 h-8 text-[#FF5500] mx-auto" />
        <p className="font-display font-extrabold text-base text-[#09090B]">
          Nessun tabellone a squadre previsto per Olimpiadi
        </p>
        <p className="text-xs sm:text-sm text-zinc-500 max-w-md mx-auto">
          Le Olimpiadi si disputano con gare individuali (&ldquo;a persona&rdquo;) e vincitore singolo: consulta la scheda Partite o Risultati Live.
        </p>
      </section>
    );
  }

  return (
    <section
      className={limMode ? 'flex-1 min-h-0 flex flex-col gap-3' : 'space-y-4'}
      aria-label="Tabellone a Eliminazione Diretta"
    >
      {/* Discipline Selector Toolbar */}
      <div
        className={`bg-white border border-zinc-200 rounded-xl shrink-0 ${
          limMode ? 'p-3.5 lg:px-5 lg:py-3 space-y-2.5' : 'p-4 sm:p-5 space-y-3'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div>
            <h2
              className={`font-display font-extrabold text-[#09090B] flex items-center gap-2 ${
                limMode ? 'text-lg lg:text-xl' : 'text-base sm:text-lg'
              }`}
            >
              <GitBranch className="w-4 h-4 text-[#FF5500] shrink-0" />
              <span>
                {isGirone
                  ? 'Girone all’Italiana & Classifica Ufficiale'
                  : 'Tabellone Eliminazione Diretta'}
              </span>
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {canEditCurrent
                ? allowStaffDelete
                  ? 'Tocca un blocco per modificare accoppiamento e punteggio, oppure usa l’icona cestino per eliminare blocchi o tabelloni.'
                  : 'Tocca un qualsiasi blocco incontro per modificare gli accoppiamenti post-sorteggio, il punteggio o il vincitore.'
                : isGirone
                ? 'Classifica e calendario girone aggiornati in tempo reale dai campi e dallo Staff.'
                : 'Piramide ad eliminazione diretta aggiornata in tempo reale dai campi e dallo Staff.'}
            </p>
          </div>

          {activeBracket && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="text-xs font-mono text-zinc-600 tabular-nums">
                {isGirone
                  ? `${activeBracket.totalTeams} partecipanti · Girone Unico`
                  : `${activeBracket.totalTeams} squadre · Tabellone a ${activeBracket.bracketSize}`}
              </span>
              {allowStaffDelete && (
                <button
                  type="button"
                  disabled={saving || activeBracket.nodes.length >= 63}
                  onClick={openAddBlockModal}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#FF5500] hover:bg-[#FF7A00] disabled:opacity-45 text-white text-xs font-display font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Aggiungi Blocco</span>
                </button>
              )}
              {allowStaffDelete && onDeleteTabellone && (
                confirmDeleteBracketId === activeBracket.id ? (
                  <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDeleteWholeBracket(activeBracket.id)}
                      className="text-xs font-display font-bold text-red-700 hover:underline cursor-pointer"
                    >
                      Conferma elimina
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteBracketId(null)}
                      className="text-xs font-semibold text-zinc-600 cursor-pointer"
                    >
                      Annulla
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteBracketId(activeBracket.id)}
                    aria-label={`Elimina tabellone ${getBracketDisplayTitle(activeBracket)}`}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-display font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Elimina Tabellone</span>
                  </button>
                )
              )}
            </div>
          )}
        </div>

        {/* Discipline Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {availableDisciplines.map((d) => {
            const active = selectedDisciplina === d;
            const matchingBrackets = tabelloni.filter((t) => t.disciplina === d);
            const hasLive = matchingBrackets.some((b) =>
              b.nodes.some((n) => n.stato === 'live')
            );
            const teamsCount = squadre.filter((s) => s.disciplina === d).length;
            return (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setSelectedDisciplina(d);
                  setInternalBracketId(null);
                  setConfirmDeleteNodeId(null);
                  setConfirmDeleteBracketId(null);
                }}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-display font-bold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2 cursor-pointer ${
                  active
                    ? 'bg-[#09090B] text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                <span>{d}</span>
                {hasLive ? (
                  <span className="font-mono text-[10px] font-extrabold text-[#FF5500]">
                    LIVE
                  </span>
                ) : matchingBrackets.length > 1 ? (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-[#FF7A00]' : 'text-zinc-500'
                    }`}
                  >
                    {matchingBrackets.length} tab.
                  </span>
                ) : teamsCount > 0 ? (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-zinc-300' : 'text-zinc-500'
                    }`}
                  >
                    {teamsCount} sq
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Multi-Bracket Division Selector (e.g. Pallavolo Panetti/Pitagora 1ª-3ª vs 4ª-5ª or Custom Brackets) */}
        {disciplineBrackets.length > 0 &&
          (disciplineBrackets.length > 1 ||
            Boolean(activeBracket?.sede) ||
            Boolean(activeBracket?.fascia) ||
            Boolean(activeBracket?.titolo)) && (
            <div className="pt-2 border-t border-zinc-100 space-y-1.5">
              <p className="text-[11px] font-display font-bold uppercase tracking-wider text-zinc-500">
                {selectedDisciplina === 'Pallavolo'
                  ? 'Seleziona Tabellone per Sede & Classi'
                  : 'Tabelloni Disponibili'}
              </p>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {disciplineBrackets.map((b) => {
                  const isActive = activeBracket?.id === b.id;
                  const bLive = b.nodes.some((n) => n.stato === 'live');
                  const title = getBracketDisplayTitle(b);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleSelectSubBracket(b.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-display font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#FF5500] border-[#FF5500] text-white'
                          : 'bg-[#F8FAFC] border-zinc-200 text-[#09090B] hover:border-[#FF5500]'
                      }`}
                    >
                      <span>{title}</span>
                      {bLive ? (
                        <span
                          className={`font-mono text-[10px] font-extrabold ${
                            isActive ? 'text-white' : 'text-[#FF5500]'
                          }`}
                        >
                          LIVE
                        </span>
                      ) : (
                        <span
                          className={`font-mono text-[10px] tabular-nums ${
                            isActive ? 'text-white/85' : 'text-zinc-500'
                          }`}
                        >
                          {b.nodes.length} bl.
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
      </div>

      {/* Bracket Pyramid Canvas */}
      {!activeBracket ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center space-y-3">
          <Trophy className="w-8 h-8 text-zinc-300 mx-auto" />
          <div className="space-y-1">
            <p className="font-display font-bold text-base text-[#09090B]">
              Tabellone {selectedDisciplina} non ancora generato
            </p>
            <p className="text-xs sm:text-sm text-zinc-500 max-w-md mx-auto">
              {disciplineTeams.length > 0
                ? `Ci sono ${disciplineTeams.length} squadre registrate per ${selectedDisciplina}.`
                : `Lo Staff non ha ancora pubblicato il sorteggio a eliminazione diretta per ${selectedDisciplina}.`}
            </p>
          </div>
          {canResetBracket && onSaveTabellone && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                disabled={saving || disciplineTeams.length === 0}
                onClick={() => handleQuickCreateBracket(true)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] disabled:opacity-40 text-white font-display font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Genera Tabellone da {disciplineTeams.length} Squadre</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div
          className={`bg-white border border-zinc-200 rounded-xl ${
            limMode
              ? 'flex-1 min-h-0 flex flex-col p-4 lg:p-5 gap-2.5'
              : 'p-4 sm:p-5 space-y-3'
          }`}
        >
          {/* Active Bracket Readability Toolbar: Title, Search Highlight, Zoom, Round Quick-Jump */}
          <div className="space-y-2.5 pb-2.5 border-b border-zinc-100 shrink-0">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <p
                  className={`font-display font-extrabold text-[#09090B] truncate ${
                    limMode ? 'text-base lg:text-lg' : 'text-sm sm:text-base'
                  }`}
                >
                  {selectedDisciplina} · {getBracketDisplayTitle(activeBracket)}
                </p>
                <span
                  className={`font-mono text-zinc-500 tabular-nums shrink-0 ${
                    limMode ? 'text-xs lg:text-sm' : 'text-[11px]'
                  }`}
                >
                  {activeBracket.nodes.length} {isGirone ? 'partite' : 'blocchi'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="relative min-w-[200px] sm:min-w-[240px] flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <label htmlFor="bracket-team-search" className="sr-only">
                    Cerca squadra o classe nel tabellone
                  </label>
                  <input
                    id="bracket-team-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Evidenzia squadra o classe..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-zinc-200 bg-[#F8FAFC] text-xs font-medium text-[#09090B] placeholder:text-zinc-400 focus:outline-none focus:border-[#FF5500]"
                  />
                </div>
                {normalizedSearch && (
                  <span className="font-mono text-[11px] font-bold text-[#FF5500] tabular-nums">
                    {matchingNodeIds.size} {matchingNodeIds.size === 1 ? 'trovato' : 'trovati'}
                  </span>
                )}
                {!isGirone && (
                  <div
                    role="group"
                    aria-label="Zoom tabellone"
                    className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100 border border-zinc-200"
                  >
                    {(['75', '100', '115'] as const).map((level) => (
                      <button
                        key={level}
                        type="button"
                        aria-pressed={zoomLevel === level}
                        onClick={() => setZoomLevel(level)}
                        className={`px-2 py-1 rounded-md font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                          zoomLevel === level
                            ? 'bg-[#09090B] text-white'
                            : 'text-zinc-600 hover:text-[#09090B]'
                        }`}
                      >
                        {level}%
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {!isGirone && rounds.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" aria-label="Salta al turno">
                <span className="text-[10px] font-display font-bold uppercase tracking-wider text-zinc-400 mr-1 shrink-0">
                  Turni:
                </span>
                {rounds.map((roundNodes, idx) => {
                  const label = roundNodes[0]?.fase ?? `Turno ${idx + 1}`;
                  const isFinal = idx === rounds.length - 1;
                  return (
                    <button
                      key={`${label}-${idx}`}
                      type="button"
                      onClick={() => scrollToRound(idx)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-display font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isFinal
                          ? 'border-[#09090B] bg-[#09090B] text-white hover:bg-[#FF5500] hover:border-[#FF5500]'
                          : 'border-zinc-200 bg-[#F8FAFC] text-zinc-700 hover:border-[#FF5500] hover:text-[#09090B]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {isGirone && roundRobinStandings ? (
            <div
              className={`grid grid-cols-1 lg:grid-cols-12 gap-4 items-start ${
                limMode ? 'flex-1 min-h-0 overflow-y-auto pr-1' : ''
              }`}
            >
              {/* Left: Classifica Girone + Legenda Punteggio */}
              <div className="lg:col-span-5 space-y-3">
                <div className="rounded-xl border border-zinc-200 overflow-hidden bg-white">
                  <div className="bg-[#09090B] text-white px-4 py-2.5 flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-extrabold uppercase tracking-wider">
                      Classifica Girone
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#FF7A00]">
                      {roundRobinStandings.rows.length}{' '}
                      {roundRobinStandings.mode === 'scacchi' ? 'giocatori' : 'squadre'}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-zinc-50 border-b border-zinc-200 text-[10px] font-display font-extrabold uppercase tracking-wider text-zinc-500">
                          <th className="py-2 pl-3 pr-2">
                            {roundRobinStandings.mode === 'scacchi' ? 'Giocatore' : 'Squadre'}
                          </th>
                          <th className="py-2 px-1.5 text-center">PG</th>
                          <th className="py-2 px-1.5 text-center">PV</th>
                          <th className="py-2 px-1.5 text-center">PP</th>
                          {roundRobinStandings.mode === 'pallavolo' ? (
                            <>
                              <th className="py-2 px-1.5 text-center">SV</th>
                              <th className="py-2 px-1.5 text-center">SP</th>
                            </>
                          ) : (
                            <th className="py-2 px-1.5 text-center">PN</th>
                          )}
                          <th className="py-2 pl-1.5 pr-3 text-right text-[#09090B]">Punti</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {roundRobinStandings.rows.map((row, idx) => {
                          const isHighlighted =
                            (Boolean(highlightClasse) && row.classe === highlightClasse) ||
                            (Boolean(normalizedSearch) &&
                              `${row.squadraNome} ${row.classe}`.toLowerCase().includes(normalizedSearch));
                          return (
                            <tr
                              key={row.key}
                              className={
                                isHighlighted
                                  ? 'bg-[#FFF7F2]'
                                  : idx === 0 && row.punti > 0
                                  ? 'bg-amber-50/40'
                                  : 'bg-white'
                              }
                            >
                              <td className="py-2 pl-3 pr-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-mono text-[11px] font-bold text-zinc-400 w-4 shrink-0">
                                    {idx + 1}.
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-display font-bold text-xs text-[#09090B] truncate">
                                      {row.squadraNome}
                                    </p>
                                    {row.classe && (
                                      <p className="font-mono text-[10px] font-semibold text-[#FF5500]">
                                        {row.classe}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-2 px-1.5 text-center font-mono text-xs tabular-nums text-zinc-700">
                                {row.pg}
                              </td>
                              <td className="py-2 px-1.5 text-center font-mono text-xs tabular-nums font-bold text-emerald-700">
                                {row.pv}
                              </td>
                              <td className="py-2 px-1.5 text-center font-mono text-xs tabular-nums text-zinc-600">
                                {row.pp}
                              </td>
                              {roundRobinStandings.mode === 'pallavolo' ? (
                                <>
                                  <td className="py-2 px-1.5 text-center font-mono text-xs tabular-nums text-zinc-700">
                                    {row.sv}
                                  </td>
                                  <td className="py-2 px-1.5 text-center font-mono text-xs tabular-nums text-zinc-700">
                                    {row.sp}
                                  </td>
                                </>
                              ) : (
                                <td className="py-2 px-1.5 text-center font-mono text-xs tabular-nums text-zinc-700">
                                  {row.pn}
                                </td>
                              )}
                              <td className="py-2 pl-1.5 pr-3 text-right font-mono text-sm font-extrabold tabular-nums text-[#09090B]">
                                {row.punti}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Legenda Punteggio */}
                <div className="rounded-xl border border-zinc-200 bg-[#F8FAFC] p-3.5 space-y-1.5">
                  <p className="font-display text-[11px] font-extrabold uppercase tracking-wider text-[#09090B]">
                    Legenda Punteggio ({roundRobinStandings.mode === 'pallavolo' ? 'Pallavolo' : 'Scacchi'})
                  </p>
                  {roundRobinStandings.mode === 'pallavolo' ? (
                    <ul className="grid grid-cols-2 gap-1 text-xs font-medium text-zinc-700">
                      <li><strong className="font-mono text-[#FF5500]">3 punti</strong> = vittoria 2-0</li>
                      <li><strong className="font-mono text-[#FF5500]">2 punti</strong> = vittoria 2-1</li>
                      <li><strong className="font-mono text-zinc-700">1 punto</strong> = sconfitta 1-2</li>
                      <li><strong className="font-mono text-zinc-500">0 punti</strong> = sconfitta 0-2</li>
                    </ul>
                  ) : (
                    <ul className="grid grid-cols-3 gap-1 text-xs font-medium text-zinc-700">
                      <li><strong className="font-mono text-[#FF5500]">2 punti</strong> = vinta</li>
                      <li><strong className="font-mono text-zinc-700">1 punto</strong> = pareggiata</li>
                      <li><strong className="font-mono text-zinc-500">0 punti</strong> = persa</li>
                    </ul>
                  )}
                </div>
              </div>

              {/* Right: Partite del Girone Grid */}
              <div className="lg:col-span-7 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-xs font-extrabold uppercase tracking-wider text-zinc-600">
                    Calendario Partite del Girone ({activeBracket.nodes.length})
                  </p>
                  {canEditCurrent && (
                    <span className="text-[11px] font-semibold text-[#FF5500]">
                      Tocca una partita per aggiornare risultato
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activeBracket.nodes.map((node) => {
                    const isLive = node.stato === 'live';
                    const isDone = node.stato === 'conclusa';
                    const isDraw = node.winnerSlot === 'DRAW';
                    const hasHighlight =
                      Boolean(highlightClasse) &&
                      (node.slotA.classe === highlightClasse ||
                        node.slotB.classe === highlightClasse);
                    const isSearchMatch = matchingNodeIds.has(node.id);
                    const isDimmedBySearch = Boolean(normalizedSearch) && !isSearchMatch;

                    return (
                      <div
                        key={node.id}
                        className={`rounded-xl border transition-all overflow-hidden ${
                          isLive
                            ? 'bg-[#FFF7F2] border-[#FF5500] ring-1 ring-[#FF5500]/30'
                            : isSearchMatch
                            ? 'bg-[#FFF7F2] border-[#FF5500] ring-2 ring-[#FF5500]/35'
                            : hasHighlight
                            ? 'bg-[#FFF7F2]/80 border-[#FF5500]/60'
                            : 'bg-white border-zinc-200'
                        } ${isDimmedBySearch ? 'opacity-40' : 'opacity-100'} ${
                          canEditCurrent ? 'hover:border-[#FF5500] hover:shadow-sm' : ''
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between gap-2 px-3 py-1.5 border-b text-[10px] font-mono ${
                            isLive
                              ? 'bg-[#FF5500]/10 border-[#FF5500]/25 text-[#09090B]'
                              : 'bg-zinc-50 border-zinc-200/75 text-zinc-500'
                          }`}
                        >
                          <span className="truncate font-semibold">
                            {node.fase} · G{node.giorno ?? 1} {node.oraInizio ?? '--:--'}
                          </span>
                          <div className="inline-flex items-center gap-1.5 shrink-0">
                            <span className="font-display font-extrabold uppercase">
                              {isLive ? (
                                <span className="text-[#FF5500]">LIVE</span>
                              ) : isDone ? (
                                <span className="text-zinc-700">
                                  {isDraw ? 'Pareggio' : 'Conclusa'}
                                </span>
                              ) : (
                                <span className="text-zinc-400">Prog</span>
                              )}
                            </span>
                            {allowStaffDelete && (
                              confirmDeleteNodeId === node.id ? (
                                <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded px-1.5 py-0.5">
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleDeleteNode(node.id)}
                                    className="text-[10px] font-display font-bold text-red-700 hover:underline cursor-pointer"
                                  >
                                    Elimina
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteNodeId(null)}
                                    className="text-[10px] font-semibold text-zinc-500 cursor-pointer"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteNodeId(node.id)}
                                  aria-label={`Elimina partita ${node.id}`}
                                  className="p-1 rounded text-zinc-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openEditor(node)}
                          disabled={!canEditCurrent}
                          className={`w-full text-left px-3 py-2 space-y-1 ${
                            canEditCurrent ? 'cursor-pointer' : 'cursor-default'
                          }`}
                        >
                          <div
                            className={`flex items-center justify-between gap-2 ${
                              node.winnerSlot === 'A'
                                ? 'font-extrabold text-[#09090B]'
                                : node.winnerSlot === 'B'
                                ? 'text-zinc-400 font-semibold'
                                : 'font-bold text-[#09090B]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-display text-xs sm:text-sm truncate">
                                {slotDisplayName(node.slotA)}
                              </p>
                              {node.slotA.classe && (
                                <p className="font-mono text-[10px] text-[#FF5500]">
                                  {node.slotA.classe}
                                </p>
                              )}
                            </div>
                            <span
                              className={`min-w-[28px] text-center font-mono text-xs font-extrabold tabular-nums px-2 py-0.5 rounded-md ${
                                node.winnerSlot === 'A'
                                  ? 'bg-[#FF5500] text-white'
                                  : isDraw
                                  ? 'bg-zinc-900 text-white'
                                  : 'bg-[#F8FAFC] border border-zinc-200 text-[#09090B]'
                              }`}
                            >
                              {node.punteggioA}
                            </span>
                          </div>

                          <div className="border-t border-zinc-100" />

                          <div
                            className={`flex items-center justify-between gap-2 ${
                              node.winnerSlot === 'B'
                                ? 'font-extrabold text-[#09090B]'
                                : node.winnerSlot === 'A'
                                ? 'text-zinc-400 font-semibold'
                                : 'font-bold text-[#09090B]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-display text-xs sm:text-sm truncate">
                                {slotDisplayName(node.slotB)}
                              </p>
                              {node.slotB.classe && (
                                <p className="font-mono text-[10px] text-[#FF5500]">
                                  {node.slotB.classe}
                                </p>
                              )}
                            </div>
                            <span
                              className={`min-w-[28px] text-center font-mono text-xs font-extrabold tabular-nums px-2 py-0.5 rounded-md ${
                                node.winnerSlot === 'B'
                                  ? 'bg-[#FF5500] text-white'
                                  : isDraw
                                  ? 'bg-zinc-900 text-white'
                                  : 'bg-[#F8FAFC] border border-zinc-200 text-[#09090B]'
                              }`}
                            >
                              {node.punteggioB}
                            </span>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div
                className={`rounded-xl border border-zinc-200/90 bg-[#F8FAFC] p-3.5 sm:p-5 ${
                  limMode ? 'flex-1 min-h-0 overflow-auto' : 'overflow-x-auto'
                }`}
              >
                <div className="inline-block min-w-max">
                  {/* Distinct Round Column Headers Row */}
                  <div className="flex items-center gap-10 sm:gap-12 pb-3.5">
                    {rounds.map((roundNodes, roundIndex) => {
                      const isLastRound = roundIndex === rounds.length - 1;
                      const roundTitle = roundNodes[0]?.fase ?? `Turno ${roundIndex + 1}`;
                      return (
                        <div
                          key={`hdr-${roundTitle}-${roundIndex}`}
                          ref={(el) => {
                            roundRefs.current[roundIndex] = el;
                          }}
                          className={`shrink-0 scroll-ml-3 ${roundColumnWidthClass}`}
                        >
                          <div
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border ${
                              isLastRound
                                ? 'bg-[#09090B] border-[#09090B] text-white'
                                : 'bg-white border-zinc-200 text-[#09090B]'
                            }`}
                          >
                            <span className="text-[11px] font-display font-extrabold uppercase tracking-wider">
                              {roundTitle}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold tabular-nums ${
                                isLastRound ? 'text-[#FF7A00]' : 'text-zinc-500'
                              }`}
                            >
                              {roundNodes.length}
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    <div className="w-[212px] shrink-0">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF5500] text-white">
                        <Trophy className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-[11px] font-display font-extrabold uppercase tracking-wider">
                          Campione
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Tree-Aligned Bracket Grid + Orthogonal SVG Connector Overlay */}
                  <div
                    ref={canvasRef}
                    className="relative inline-flex items-stretch gap-10 sm:gap-12 min-w-max"
                  >
                    {svgBounds.width > 0 && svgBounds.height > 0 && (
                      <svg
                        aria-hidden="true"
                        width={svgBounds.width}
                        height={svgBounds.height}
                        viewBox={`0 0 ${svgBounds.width} ${svgBounds.height}`}
                        className="pointer-events-none absolute inset-0 z-0 overflow-visible"
                      >
                        {connectors.map((c) => {
                          const strokeColor = c.isWinningPath
                            ? '#FF5500'
                            : c.isLivePath
                            ? '#FB923C'
                            : '#94A3B8';
                          const strokeWidth = c.isWinningPath ? 2.6 : c.isLivePath ? 2.4 : 2;
                          return (
                            <g key={c.id}>
                              <path
                                d={c.d}
                                fill="none"
                                stroke={strokeColor}
                                strokeWidth={strokeWidth}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <circle
                                cx={c.x2}
                                cy={c.y2}
                                r={c.isWinningPath ? 3.2 : 2.6}
                                fill={strokeColor}
                              />
                            </g>
                          );
                        })}
                      </svg>
                    )}

                    {rounds.map((roundNodes, roundIndex) => {
                      const roundNumber = bracketLayout?.roundIndices[roundIndex] ?? roundIndex;
                      const orderedNodes =
                        bracketLayout?.nodesByRound[roundNumber] ?? roundNodes;
                      const useGrid = Boolean(bracketLayout?.canUseGrid);

                      return (
                        <div
                          key={`col-${roundNumber}-${roundIndex}`}
                          className={`shrink-0 ${roundColumnWidthClass} ${
                            useGrid
                              ? `grid grid-cols-1 ${subRowSizeClass}`
                              : 'flex flex-col justify-around gap-4'
                          }`}
                        >
                          {orderedNodes.map((node) => {
                            const isLive = node.stato === 'live';
                            const isDone = node.stato === 'conclusa';
                            const hasHighlight =
                              Boolean(highlightClasse) &&
                              (node.slotA.classe === highlightClasse ||
                                node.slotB.classe === highlightClasse);
                            const isSearchMatch = matchingNodeIds.has(node.id);
                            const isDimmedBySearch =
                              Boolean(normalizedSearch) && !isSearchMatch;

                            const slotTextSize =
                              zoomLevel === '75'
                                ? 'text-[11px]'
                                : zoomLevel === '115'
                                ? 'text-sm sm:text-base'
                                : limMode
                                ? 'text-[13px] lg:text-sm'
                                : 'text-[13px] sm:text-sm';

                            const gridPlacementClass = useGrid
                              ? `${
                                  bracketLayout?.rowStartClassById[node.id] ?? 'row-start-1'
                                } row-span-4 flex items-center`
                              : 'flex items-center';

                            return (
                              <div key={node.id} className={gridPlacementClass}>
                                <div
                                  ref={(el) => {
                                    nodeCardRefs.current[node.id] = el;
                                  }}
                                  className={`relative z-10 w-full rounded-xl border transition-all overflow-hidden shadow-[0_1px_3px_rgba(9,9,11,0.07)] ${
                                    isLive
                                      ? 'bg-[#FFF7F2] border-[#FF5500] ring-1 ring-[#FF5500]/30'
                                      : isSearchMatch
                                      ? 'bg-[#FFF7F2] border-[#FF5500] ring-2 ring-[#FF5500]/35'
                                      : hasHighlight
                                      ? 'bg-[#FFF5EE] border-[#FF5500]/65'
                                      : 'bg-white border-zinc-200/95'
                                  } ${isDimmedBySearch ? 'opacity-40' : 'opacity-100'} ${
                                    canEditCurrent ? 'hover:border-[#FF5500] hover:shadow-sm' : ''
                                  }`}
                                >
                                  {/* Top Metadata Bar */}
                                  <div
                                    className={`flex items-center justify-between gap-2 px-2.5 py-1 border-b text-[10px] font-mono ${
                                      isLive
                                        ? 'bg-[#FFEFE6] border-[#FF5500]/25 text-[#09090B]'
                                        : 'bg-zinc-50 border-zinc-200/80 text-zinc-500'
                                    }`}
                                  >
                                    <span className="truncate tabular-nums font-medium">
                                      G{node.giorno ?? 1} · {node.oraInizio ?? '--:--'} ·{' '}
                                      {node.campo ?? 'Campo'}
                                    </span>
                                    <div className="inline-flex items-center gap-1.5 shrink-0">
                                      <span className="font-display font-extrabold uppercase tracking-wide">
                                        {isLive ? (
                                          <span className="inline-flex items-center gap-1 text-[#FF5500]">
                                            <span className="w-1.5 h-1.5 rounded-full bg-[#FF5500] animate-pulse" />
                                            LIVE
                                          </span>
                                        ) : isDone ? (
                                          <span className="text-zinc-600">
                                            {node.winnerSlot === 'DRAW' ? 'Pari' : 'Fine'}
                                          </span>
                                        ) : (
                                          <span className="text-zinc-400">Prog</span>
                                        )}
                                      </span>
                                      {canEditCurrent && (
                                        <Pencil
                                          aria-hidden="true"
                                          className="w-2.5 h-2.5 text-[#FF5500]"
                                        />
                                      )}
                                      {allowStaffDelete && (
                                        confirmDeleteNodeId === node.id ? (
                                          <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded px-1.5 py-0.5">
                                            <button
                                              type="button"
                                              disabled={saving}
                                              onClick={() => handleDeleteNode(node.id)}
                                              className="text-[10px] font-display font-bold text-red-700 hover:underline cursor-pointer"
                                            >
                                              Elimina
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteNodeId(null)}
                                              className="text-[10px] font-semibold text-zinc-500 cursor-pointer"
                                            >
                                              No
                                            </button>
                                          </div>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteNodeId(node.id)}
                                            aria-label={`Elimina blocco ${node.fase} ${node.id}`}
                                            title="Elimina blocco (solo Staff)"
                                            className="p-0.5 rounded text-zinc-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        )
                                      )}
                                    </div>
                                  </div>

                                  {/* Matchup Body Button */}
                                  <button
                                    type="button"
                                    onClick={() => openEditor(node)}
                                    disabled={!canEditCurrent}
                                    className={`w-full text-left px-2.5 py-1.5 space-y-0.5 ${
                                      canEditCurrent ? 'cursor-pointer' : 'cursor-default'
                                    }`}
                                  >
                                    {/* Slot A */}
                                    <div
                                      ref={(el) => {
                                        slotARefs.current[node.id] = el;
                                      }}
                                      className={`flex items-center justify-between gap-2 px-1.5 py-1 -mx-1.5 rounded-lg ${
                                        node.winnerSlot === 'A'
                                          ? 'bg-[#FFF7F2] text-[#09090B] font-extrabold'
                                          : node.slotA.isBye
                                          ? 'text-zinc-400 italic opacity-55'
                                          : node.winnerSlot === 'B'
                                          ? 'text-zinc-400 font-semibold'
                                          : 'text-[#09090B] font-bold'
                                      }`}
                                    >
                                      <div className="min-w-0 flex-1">
                                        <p className={`font-display leading-tight truncate ${slotTextSize}`}>
                                          {slotDisplayName(node.slotA)}
                                        </p>
                                        {node.slotA.classe && (
                                          <p
                                            className={`font-mono font-semibold text-[#FF5500] leading-tight truncate ${
                                              limMode ? 'text-[11px]' : 'text-[10px]'
                                            }`}
                                          >
                                            {node.slotA.classe}
                                          </p>
                                        )}
                                      </div>
                                      <span
                                        className={`min-w-[28px] text-center font-mono font-extrabold tabular-nums px-1.5 py-0.5 rounded-md ${
                                          limMode ? 'text-xs lg:text-sm' : 'text-xs'
                                        } ${
                                          node.winnerSlot === 'A'
                                            ? 'bg-[#FF5500] text-white'
                                            : 'bg-[#F8FAFC] border border-zinc-200 text-[#09090B]'
                                        }`}
                                      >
                                        {node.slotA.isBye ? '—' : node.punteggioA}
                                      </span>
                                    </div>

                                    <div className="border-t border-zinc-100" />

                                    {/* Slot B */}
                                    <div
                                      ref={(el) => {
                                        slotBRefs.current[node.id] = el;
                                      }}
                                      className={`flex items-center justify-between gap-2 px-1.5 py-1 -mx-1.5 rounded-lg ${
                                        node.winnerSlot === 'B'
                                          ? 'bg-[#FFF7F2] text-[#09090B] font-extrabold'
                                          : node.slotB.isBye
                                          ? 'text-zinc-400 italic opacity-55'
                                          : node.winnerSlot === 'A'
                                          ? 'text-zinc-400 font-semibold'
                                          : 'text-[#09090B] font-bold'
                                      }`}
                                    >
                                      <div className="min-w-0 flex-1">
                                        <p className={`font-display leading-tight truncate ${slotTextSize}`}>
                                          {slotDisplayName(node.slotB)}
                                        </p>
                                        {node.slotB.classe && (
                                          <p
                                            className={`font-mono font-semibold text-[#FF5500] leading-tight truncate ${
                                              limMode ? 'text-[11px]' : 'text-[10px]'
                                            }`}
                                          >
                                            {node.slotB.classe}
                                          </p>
                                        )}
                                      </div>
                                      <span
                                        className={`min-w-[28px] text-center font-mono font-extrabold tabular-nums px-1.5 py-0.5 rounded-md ${
                                          limMode ? 'text-xs lg:text-sm' : 'text-xs'
                                        } ${
                                          node.winnerSlot === 'B'
                                            ? 'bg-[#FF5500] text-white'
                                            : 'bg-[#F8FAFC] border border-zinc-200 text-[#09090B]'
                                        }`}
                                      >
                                        {node.slotB.isBye ? '—' : node.punteggioB}
                                      </span>
                                    </div>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}

                    {/* Champion Apex Column */}
                    <div
                      className={`w-[212px] shrink-0 ${
                        bracketLayout?.canUseGrid
                          ? `grid grid-cols-1 ${subRowSizeClass}`
                          : 'flex flex-col justify-center'
                      }`}
                    >
                      <div
                        className={
                          bracketLayout?.canUseGrid
                            ? `${
                                bracketLayout.championRowStartClass
                              } row-span-4 flex items-center`
                            : 'flex items-center'
                        }
                      >
                        <div
                          ref={championCardRef}
                          className={`relative z-10 w-full rounded-xl border-2 px-4 py-3.5 text-center space-y-1.5 shadow-[0_2px_8px_rgba(9,9,11,0.06)] ${
                            finalWinnerSlot
                              ? 'bg-[#09090B] border-[#FF5500] text-white'
                              : 'bg-white border-dashed border-zinc-300 text-zinc-500'
                          }`}
                        >
                          <Award
                            className={`w-6 h-6 mx-auto ${
                              finalWinnerSlot ? 'text-[#FF5500]' : 'text-zinc-300'
                            }`}
                          />
                          <p className="font-display text-sm font-extrabold leading-tight line-clamp-2">
                            {finalWinnerSlot
                              ? finalWinnerSlot.squadraNome
                              : 'In attesa Finale'}
                          </p>
                          {finalWinnerSlot?.classe ? (
                            <p className="inline-block px-2 py-0.5 rounded bg-white/10 font-mono text-xs font-bold text-[#FF7A00]">
                              {finalWinnerSlot.classe}
                            </p>
                          ) : (
                            <p className="text-[11px] font-mono text-zinc-400 truncate">
                              {getBracketDisplayTitle(activeBracket)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 shrink-0">
                <span>
                  Usa lo zoom o i pulsanti turno per spostarti velocemente lungo la piramide fino alla Finale.
                </span>
                <span className="inline-flex items-center gap-3 font-mono text-[10px]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-[#94A3B8] inline-block rounded" />
                    In attesa
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#FF5500] font-bold">
                    <span className="w-4 h-0.5 bg-[#FF5500] inline-block rounded" />
                    Vincitore avanzato
                  </span>
                </span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Interactive Draw & Score Editor Modal (Staff & Assigned Referees) */}
      {editingNodeId && activeBracket && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bracket-node-editor-title"
        >
          <div className="bg-white border border-zinc-200 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="bg-[#09090B] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div>
                <p className="text-[11px] font-display font-bold uppercase tracking-wider text-[#FF7A00]">
                  {selectedDisciplina} · {getBracketDisplayTitle(activeBracket)}
                </p>
                <h3
                  id="bracket-node-editor-title"
                  className="font-display text-lg font-extrabold"
                >
                  {activeBracket.nodes.find((n) => n.id === editingNodeId)?.fase ??
                    'Incontro'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingNodeId(null)}
                aria-label="Chiudi editor blocco"
                className="min-h-[40px] min-w-[40px] rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveNode}
              className="p-5 overflow-y-auto space-y-5"
            >
              {/* Post-draw pairing editor */}
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-display font-bold uppercase tracking-wider text-zinc-600">
                  Accoppiamento Squadre (Post-Sorteggio)
                </p>
                <button
                  type="button"
                  onClick={handleSwapSlots}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 bg-[#F8FAFC] hover:border-[#FF5500] text-xs font-display font-bold text-[#09090B] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#FF5500]" />
                  <span>Inverti A ↔ B</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Slot A Editor */}
                <div className="bg-[#F8FAFC] border border-zinc-200 rounded-xl p-3.5 space-y-2.5">
                  <label
                    htmlFor="slot-a-preset"
                    className="block text-xs font-display font-extrabold text-[#09090B]"
                  >
                    Squadra A (Sopra)
                  </label>
                  <select
                    id="slot-a-preset"
                    value={
                      draftSlotA.isBye
                        ? '__BYE__'
                        : draftSlotA.teamId ?? ''
                    }
                    onChange={(e) => applyPresetToSlot('A', e.target.value)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-[#09090B]"
                  >
                    <option value="">Scegli squadra registrata...</option>
                    {matchingBracketTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nomeSquadra} ({t.classe})
                      </option>
                    ))}
                    {otherDisciplineTeams.length > 0 && (
                      <optgroup label="Altre squadre della disciplina">
                        {otherDisciplineTeams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nomeSquadra} ({t.classe})
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="__BYE__">BYE (Passa il turno)</option>
                    <option value="__TBD__">Da definire</option>
                  </select>

                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      aria-label="Nome Squadra A"
                      value={draftSlotA.squadraNome}
                      onChange={(e) =>
                        setDraftSlotA({
                          ...draftSlotA,
                          teamId: undefined,
                          isBye: e.target.value.trim().toUpperCase() === 'BYE',
                          squadraNome: e.target.value,
                        })
                      }
                      placeholder="Nome squadra"
                      className="col-span-2 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold"
                    />
                    <select
                      aria-label="Classe Squadra A"
                      value={draftSlotA.classe}
                      onChange={(e) =>
                        setDraftSlotA({ ...draftSlotA, classe: e.target.value })
                      }
                      className="min-h-[40px] px-2 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-mono"
                    >
                      <option value="">Classe</option>
                      {CLASSI_ISTITUTO.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Slot B Editor */}
                <div className="bg-[#F8FAFC] border border-zinc-200 rounded-xl p-3.5 space-y-2.5">
                  <label
                    htmlFor="slot-b-preset"
                    className="block text-xs font-display font-extrabold text-[#09090B]"
                  >
                    Squadra B (Sotto)
                  </label>
                  <select
                    id="slot-b-preset"
                    value={
                      draftSlotB.isBye
                        ? '__BYE__'
                        : draftSlotB.teamId ?? ''
                    }
                    onChange={(e) => applyPresetToSlot('B', e.target.value)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-[#09090B]"
                  >
                    <option value="">Scegli squadra registrata...</option>
                    {matchingBracketTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nomeSquadra} ({t.classe})
                      </option>
                    ))}
                    {otherDisciplineTeams.length > 0 && (
                      <optgroup label="Altre squadre della disciplina">
                        {otherDisciplineTeams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nomeSquadra} ({t.classe})
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="__BYE__">BYE (Passa il turno)</option>
                    <option value="__TBD__">Da definire</option>
                  </select>

                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      aria-label="Nome Squadra B"
                      value={draftSlotB.squadraNome}
                      onChange={(e) =>
                        setDraftSlotB({
                          ...draftSlotB,
                          teamId: undefined,
                          isBye: e.target.value.trim().toUpperCase() === 'BYE',
                          squadraNome: e.target.value,
                        })
                      }
                      placeholder="Nome squadra"
                      className="col-span-2 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold"
                    />
                    <select
                      aria-label="Classe Squadra B"
                      value={draftSlotB.classe}
                      onChange={(e) =>
                        setDraftSlotB({ ...draftSlotB, classe: e.target.value })
                      }
                      className="min-h-[40px] px-2 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-mono"
                    >
                      <option value="">Classe</option>
                      {CLASSI_ISTITUTO.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Scores & Match Status */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#09090B] text-white rounded-xl p-3 space-y-2">
                  <p className="text-[11px] font-display font-bold truncate text-zinc-300">
                    Punti {draftSlotA.squadraNome || 'A'}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setDraftScoreA((s) => Math.max(0, s - 1))}
                      aria-label="Diminuisci punti A"
                      className="w-11 h-11 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="font-mono text-2xl font-extrabold tabular-nums">
                      {draftScoreA}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftScoreA((s) => s + 1)}
                      aria-label="Aumenta punti A"
                      className="w-11 h-11 rounded-lg bg-[#FF5500] hover:bg-[#FF7A00] flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="bg-[#09090B] text-white rounded-xl p-3 space-y-2">
                  <p className="text-[11px] font-display font-bold truncate text-zinc-300">
                    Punti {draftSlotB.squadraNome || 'B'}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setDraftScoreB((s) => Math.max(0, s - 1))}
                      aria-label="Diminuisci punti B"
                      className="w-11 h-11 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="font-mono text-2xl font-extrabold tabular-nums">
                      {draftScoreB}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftScoreB((s) => s + 1)}
                      aria-label="Aumenta punti B"
                      className="w-11 h-11 rounded-lg bg-[#FF5500] hover:bg-[#FF7A00] flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Match Status & Winner Advancement */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <span className="block text-xs font-display font-bold uppercase tracking-wider text-zinc-600">
                    Stato Incontro
                  </span>
                  <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-zinc-100">
                    {(['in_programma', 'live', 'conclusa'] as MatchStatus[]).map(
                      (st) => {
                        const active = draftStatus === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setDraftStatus(st)}
                            className={`min-h-[42px] rounded-lg text-xs font-display font-extrabold uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                              active
                                ? st === 'live'
                                  ? 'bg-[#FF5500] text-white'
                                  : 'bg-[#09090B] text-white'
                                : 'text-zinc-600 hover:text-[#09090B]'
                            }`}
                          >
                            {st === 'live' && active && (
                              <Radio className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {st === 'in_programma'
                                ? 'In Programma'
                                : st === 'live'
                                ? 'LIVE'
                                : 'Conclusa'}
                            </span>
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-display font-bold uppercase tracking-wider text-zinc-600">
                    {isGirone
                      ? 'Esito Incontro (Aggiorna Classifica)'
                      : 'Vincitore (Avanza automaticamente al blocco successivo)'}
                  </span>
                  <div
                    className={`grid gap-2 ${
                      selectedDisciplina === 'Scacchi' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setDraftWinner('')}
                      className={`min-h-[44px] px-2 py-2 rounded-xl border text-xs font-display font-bold cursor-pointer ${
                        draftWinner === ''
                          ? 'bg-[#09090B] border-[#09090B] text-white'
                          : 'bg-white border-zinc-200 text-zinc-700'
                      }`}
                    >
                      Da decidere
                    </button>
                    <button
                      type="button"
                      disabled={draftSlotA.isBye}
                      onClick={() => {
                        setDraftWinner('A');
                        setDraftStatus('conclusa');
                      }}
                      className={`min-h-[44px] px-2 py-2 rounded-xl border text-xs font-display font-bold truncate disabled:opacity-40 cursor-pointer ${
                        draftWinner === 'A'
                          ? 'bg-[#FF5500] border-[#FF5500] text-white'
                          : 'bg-white border-zinc-200 text-[#09090B]'
                      }`}
                    >
                      {isGirone ? `Vince ${draftSlotA.squadraNome || 'A'}` : `Avanza ${draftSlotA.squadraNome || 'A'}`}
                    </button>
                    <button
                      type="button"
                      disabled={draftSlotB.isBye}
                      onClick={() => {
                        setDraftWinner('B');
                        setDraftStatus('conclusa');
                      }}
                      className={`min-h-[44px] px-2 py-2 rounded-xl border text-xs font-display font-bold truncate disabled:opacity-40 cursor-pointer ${
                        draftWinner === 'B'
                          ? 'bg-[#FF5500] border-[#FF5500] text-white'
                          : 'bg-white border-zinc-200 text-[#09090B]'
                      }`}
                    >
                      {isGirone ? `Vince ${draftSlotB.squadraNome || 'B'}` : `Avanza ${draftSlotB.squadraNome || 'B'}`}
                    </button>
                    {selectedDisciplina === 'Scacchi' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftWinner('DRAW');
                          setDraftStatus('conclusa');
                        }}
                        className={`min-h-[44px] px-2 py-2 rounded-xl border text-xs font-display font-bold cursor-pointer ${
                          draftWinner === 'DRAW'
                            ? 'bg-[#09090B] border-[#FF5500] text-[#FF7A00]'
                            : 'bg-white border-zinc-200 text-zinc-700'
                        }`}
                      >
                        Pareggio
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Schedule Info */}
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="node-giorno"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-700 mb-1"
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#FF5500]" />
                    <span>Giorno</span>
                  </label>
                  <select
                    id="node-giorno"
                    value={draftGiorno}
                    onChange={(e) =>
                      setDraftGiorno(Number(e.target.value) as GiornoEvento)
                    }
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs font-semibold"
                  >
                    {GIORNI_EVENTO.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="node-ora"
                    className="block text-xs font-semibold text-zinc-700 mb-1"
                  >
                    Orario
                  </label>
                  <input
                    id="node-ora"
                    type="time"
                    value={draftOra}
                    onChange={(e) => setDraftOra(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs font-mono"
                  />
                </div>

                <div>
                  <label
                    htmlFor="node-campo"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-700 mb-1"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#FF5500]" />
                    <span>Campo</span>
                  </label>
                  <input
                    id="node-campo"
                    type="text"
                    value={draftCampo}
                    onChange={(e) => setDraftCampo(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100">
                <div>
                  {allowStaffDelete && (
                    confirmDeleteNodeId === editingNodeId ? (
                      <div className="inline-flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleDeleteNode(editingNodeId)}
                          className="text-xs font-display font-bold text-red-700 hover:underline cursor-pointer"
                        >
                          Conferma Elimina Blocco
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteNodeId(null)}
                          className="text-xs font-semibold text-zinc-600 cursor-pointer"
                        >
                          Annulla
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteNodeId(editingNodeId)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Elimina Blocco</span>
                      </button>
                    )
                  )}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setEditingNodeId(null)}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold text-zinc-700 cursor-pointer"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] disabled:opacity-50 text-white font-display font-bold text-xs sm:text-sm cursor-pointer"
                  >
                    {saving ? 'Salvataggio...' : 'Salva Blocco in Tempo Reale'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Staff-Only Add Block Modal */}
      {showAddBlockModal && activeBracket && allowStaffDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bracket-add-block-title"
        >
          <div className="bg-white border border-zinc-200 rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="bg-[#09090B] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div>
                <p className="text-[11px] font-display font-bold uppercase tracking-wider text-[#FF7A00]">
                  {selectedDisciplina} · {getBracketDisplayTitle(activeBracket)}
                </p>
                <h3 id="bracket-add-block-title" className="font-display text-lg font-extrabold">
                  Aggiungi Nuovo Blocco al Tabellone
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddBlockModal(false)}
                aria-label="Chiudi aggiungi blocco"
                className="min-h-[40px] min-w-[40px] rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAddBlock} className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-block-round" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Turno / Colonna Tabellone
                  </label>
                  <select
                    id="new-block-round"
                    value={newBlockRoundIndex}
                    onChange={(e) => setNewBlockRoundIndex(Number(e.target.value))}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs font-semibold"
                  >
                    {Array.from(
                      { length: Math.max(1, Math.log2(activeBracket.bracketSize || 2)) },
                      (_, r) => {
                        const totalR = Math.max(1, Math.log2(activeBracket.bracketSize || 2));
                        return (
                          <option key={r} value={r}>
                            {getRoundLabel(r, totalR)}
                          </option>
                        );
                      }
                    )}
                  </select>
                </div>

                <div>
                  <label htmlFor="new-block-fase" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Etichetta Fase (opzionale)
                  </label>
                  <input
                    id="new-block-fase"
                    type="text"
                    value={newBlockFase}
                    onChange={(e) => setNewBlockFase(e.target.value)}
                    placeholder="Auto dal turno selezionato"
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* New Block Slot A */}
                <div className="bg-[#F8FAFC] border border-zinc-200 rounded-xl p-3 space-y-2">
                  <label htmlFor="new-slot-a" className="block text-xs font-display font-extrabold text-[#09090B]">
                    Squadra A
                  </label>
                  <select
                    id="new-slot-a"
                    value={newBlockSlotA.isBye ? '__BYE__' : newBlockSlotA.teamId ?? ''}
                    onChange={(e) => applyPresetToNewSlot('A', e.target.value)}
                    className="w-full min-h-[38px] px-2 py-1 rounded-lg border border-zinc-300 bg-white text-xs font-semibold"
                  >
                    <option value="">Scegli squadra registrata...</option>
                    {matchingBracketTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nomeSquadra} ({t.classe})
                      </option>
                    ))}
                    <option value="__BYE__">BYE (Passa il turno)</option>
                    <option value="__TBD__">Da definire</option>
                  </select>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      aria-label="Nome Nuova Squadra A"
                      value={newBlockSlotA.squadraNome}
                      onChange={(e) =>
                        setNewBlockSlotA({
                          ...newBlockSlotA,
                          teamId: undefined,
                          isBye: e.target.value.trim().toUpperCase() === 'BYE',
                          squadraNome: e.target.value,
                        })
                      }
                      className="col-span-2 min-h-[38px] px-2 py-1 rounded-lg border border-zinc-300 bg-white text-xs"
                    />
                    <select
                      aria-label="Classe Nuova Squadra A"
                      value={newBlockSlotA.classe}
                      onChange={(e) =>
                        setNewBlockSlotA({ ...newBlockSlotA, classe: e.target.value })
                      }
                      className="min-h-[38px] px-1.5 py-1 rounded-lg border border-zinc-300 bg-white text-xs font-mono"
                    >
                      <option value="">Cl.</option>
                      {CLASSI_ISTITUTO.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* New Block Slot B */}
                <div className="bg-[#F8FAFC] border border-zinc-200 rounded-xl p-3 space-y-2">
                  <label htmlFor="new-slot-b" className="block text-xs font-display font-extrabold text-[#09090B]">
                    Squadra B
                  </label>
                  <select
                    id="new-slot-b"
                    value={newBlockSlotB.isBye ? '__BYE__' : newBlockSlotB.teamId ?? ''}
                    onChange={(e) => applyPresetToNewSlot('B', e.target.value)}
                    className="w-full min-h-[38px] px-2 py-1 rounded-lg border border-zinc-300 bg-white text-xs font-semibold"
                  >
                    <option value="">Scegli squadra registrata...</option>
                    {matchingBracketTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nomeSquadra} ({t.classe})
                      </option>
                    ))}
                    <option value="__BYE__">BYE (Passa il turno)</option>
                    <option value="__TBD__">Da definire</option>
                  </select>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      aria-label="Nome Nuova Squadra B"
                      value={newBlockSlotB.squadraNome}
                      onChange={(e) =>
                        setNewBlockSlotB({
                          ...newBlockSlotB,
                          teamId: undefined,
                          isBye: e.target.value.trim().toUpperCase() === 'BYE',
                          squadraNome: e.target.value,
                        })
                      }
                      className="col-span-2 min-h-[38px] px-2 py-1 rounded-lg border border-zinc-300 bg-white text-xs"
                    />
                    <select
                      aria-label="Classe Nuova Squadra B"
                      value={newBlockSlotB.classe}
                      onChange={(e) =>
                        setNewBlockSlotB({ ...newBlockSlotB, classe: e.target.value })
                      }
                      className="min-h-[38px] px-1.5 py-1 rounded-lg border border-zinc-300 bg-white text-xs font-mono"
                    >
                      <option value="">Cl.</option>
                      {CLASSI_ISTITUTO.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="new-block-giorno" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Giorno
                  </label>
                  <select
                    id="new-block-giorno"
                    value={newBlockGiorno}
                    onChange={(e) => setNewBlockGiorno(Number(e.target.value) as GiornoEvento)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs font-semibold"
                  >
                    {GIORNI_EVENTO.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="new-block-ora" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Orario
                  </label>
                  <input
                    id="new-block-ora"
                    type="time"
                    value={newBlockOra}
                    onChange={(e) => setNewBlockOra(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="new-block-campo" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Campo
                  </label>
                  <input
                    id="new-block-campo"
                    type="text"
                    value={newBlockCampo}
                    onChange={(e) => setNewBlockCampo(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setShowAddBlockModal(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold text-zinc-700 cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] disabled:opacity-50 text-white font-display font-bold text-xs sm:text-sm cursor-pointer"
                >
                  {saving ? 'Aggiunta...' : 'Aggiungi Blocco al Tabellone'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
});
