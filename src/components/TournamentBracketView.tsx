import React, { useEffect, useMemo, useState } from 'react';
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
  filterTeamsForBracket,
  generateEliminationBracket,
  getBracketDisplayTitle,
  getRoundLabel,
  PALLAVOLO_BRACKET_PRESETS,
  removeBracketNode,
  updateBracketNode,
} from '../utils/bracketUtils';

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

const PRESET_ORDER = new Map(PALLAVOLO_BRACKET_PRESETS.map((p, idx) => [p.id, idx]));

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
    return [...list].sort((a, b) => {
      const orderA = PRESET_ORDER.get(a.id) ?? 99;
      const orderB = PRESET_ORDER.get(b.id) ?? 99;
      if (orderA !== orderB) return orderA - orderB;
      return getBracketDisplayTitle(a).localeCompare(getBracketDisplayTitle(b));
    });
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
  const [draftWinner, setDraftWinner] = useState<'' | 'A' | 'B'>('');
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

  const rounds = useMemo(() => {
    if (!activeBracket) return [];
    const totalRounds = Math.max(1, Math.log2(activeBracket.bracketSize));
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

  const finalWinnerSlot = useMemo(() => {
    if (!rounds.length) return null;
    const finalRound = rounds[rounds.length - 1];
    const finalNode = finalRound?.[0];
    if (!finalNode) return null;
    if (finalNode.winnerSlot === 'A') return finalNode.slotA;
    if (finalNode.winnerSlot === 'B') return finalNode.slotB;
    return null;
  }, [rounds]);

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

  const matchesInRound0 = activeBracket ? Math.max(1, activeBracket.bracketSize / 2) : 4;
  const pyramidMinHeight = limMode
    ? Math.max(220, matchesInRound0 * 116)
    : Math.max(240, matchesInRound0 * 144);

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
          limMode ? 'p-3.5 xl:px-5 xl:py-3 space-y-2.5' : 'p-4 sm:p-5 space-y-3'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div>
            <h2
              className={`font-display font-extrabold text-[#09090B] flex items-center gap-2 ${
                limMode ? 'text-lg xl:text-xl' : 'text-base sm:text-lg'
              }`}
            >
              <GitBranch className="w-4 h-4 text-[#FF5500] shrink-0" />
              <span>Tabellone Eliminazione Diretta</span>
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {canEditCurrent
                ? allowStaffDelete
                  ? 'Tocca un blocco per modificare accoppiamento e punteggio, oppure usa l’icona cestino per eliminare blocchi o tabelloni.'
                  : 'Tocca un qualsiasi blocco incontro per modificare gli accoppiamenti post-sorteggio, il punteggio o il vincitore.'
                : 'Piramide ad eliminazione diretta aggiornata in tempo reale dai campi e dallo Staff.'}
            </p>
          </div>

          {activeBracket && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="text-xs font-mono text-zinc-600 tabular-nums">
                {activeBracket.totalTeams} squadre · Tabellone a {activeBracket.bracketSize}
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
              ? 'flex-1 min-h-0 flex flex-col p-4 xl:p-5 gap-2.5'
              : 'p-4 sm:p-5 space-y-3'
          }`}
        >
          {activeBracket && (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-100 shrink-0">
              <p
                className={`font-display font-extrabold text-[#09090B] ${
                  limMode ? 'text-base xl:text-lg' : 'text-sm'
                }`}
              >
                {selectedDisciplina} · {getBracketDisplayTitle(activeBracket)}
              </p>
              <span
                className={`font-mono text-zinc-500 tabular-nums ${
                  limMode ? 'text-xs xl:text-sm' : 'text-[11px]'
                }`}
              >
                {activeBracket.nodes.length} blocchi attivi
              </span>
            </div>
          )}

          <div
            className={
              limMode
                ? 'flex-1 min-h-0 overflow-auto pb-1 -mx-1 px-1'
                : 'overflow-x-auto pb-2 -mx-1 px-1'
            }
          >
            <div
              className="inline-flex items-stretch min-w-max"
              style={{ minHeight: `${pyramidMinHeight}px` }}
            >
              {rounds.map((roundNodes, roundIndex) => {
                const isFirstRound = roundIndex === 0;
                const isLastRound = roundIndex === rounds.length - 1;
                const roundTitle = roundNodes[0]?.fase ?? `Turno ${roundIndex + 1}`;

                return (
                  <div
                    key={roundTitle + roundIndex}
                    className={`flex flex-col shrink-0 ${
                      limMode ? 'w-[270px] xl:w-[300px]' : 'w-[264px] sm:w-[280px]'
                    }`}
                  >
                    {/* Round Column Title */}
                    <div className="pb-3 pr-6 pl-2">
                      <p className="text-xs font-display font-extrabold uppercase tracking-wider text-[#09090B]">
                        {roundTitle}
                      </p>
                      <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
                        {roundNodes.length}{' '}
                        {roundNodes.length === 1 ? 'incontro' : 'incontri'}
                      </p>
                    </div>

                    {/* Vertically Centered Pyramid Match Cells */}
                    <div className="flex-1 flex flex-col">
                      {roundNodes.map((node) => {
                        const isEven = node.matchIndex % 2 === 0;
                        const isLive = node.stato === 'live';
                        const isDone = node.stato === 'conclusa';
                        const hasHighlight =
                          Boolean(highlightClasse) &&
                          (node.slotA.classe === highlightClasse ||
                            node.slotB.classe === highlightClasse);

                        return (
                          <div
                            key={node.id}
                            className="flex-1 relative flex items-center py-2"
                          >
                            {/* Incoming connector from previous round */}
                            {!isFirstRound && (
                              <div
                                aria-hidden="true"
                                className="w-3 border-t-2 border-zinc-300 shrink-0"
                              />
                            )}

                            {/* Match Block Card (no nested buttons: Staff delete action sits cleanly in card header) */}
                            <div
                              className={`flex-1 min-w-0 rounded-xl border transition-colors overflow-hidden ${
                                isLive
                                  ? 'surface-active-orange border-[#FF5500]'
                                  : hasHighlight
                                  ? 'bg-[#FFF7F2] border-[#FF5500]/50'
                                  : 'bg-[#F8FAFC] border-zinc-200'
                              } ${canEditCurrent ? 'hover:border-[#FF5500]' : ''}`}
                            >
                              {/* Top Metadata Bar */}
                              <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1.5 border-b border-zinc-200/80 text-[10px] font-mono text-zinc-500">
                                <span className="truncate tabular-nums">
                                  G{node.giorno ?? 1} · {node.oraInizio ?? '--:--'} ·{' '}
                                  {node.campo ?? 'Campo'}
                                </span>
                                <div className="inline-flex items-center gap-1.5 shrink-0">
                                  <span className="font-display font-extrabold uppercase">
                                    {isLive ? (
                                      <span className="text-[#FF5500]">LIVE</span>
                                    ) : isDone ? (
                                      <span className="text-zinc-500">Fine</span>
                                    ) : (
                                      <span className="text-zinc-500">Prog</span>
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
                                        aria-label={`Elimina blocco ${node.fase} ${node.id}`}
                                        title="Elimina blocco (solo Staff)"
                                        className="p-1 rounded text-zinc-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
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
                                className={`w-full text-left px-3 pb-2.5 pt-1.5 ${
                                  canEditCurrent ? 'cursor-pointer' : 'cursor-default'
                                }`}
                              >
                                {/* Slot A */}
                                <div
                                  className={`flex items-center justify-between gap-2 py-1 ${
                                    node.winnerSlot === 'A'
                                      ? 'text-[#09090B] font-extrabold'
                                      : node.winnerSlot === 'B' || node.slotA.isBye
                                      ? 'text-zinc-400'
                                      : 'text-[#09090B]'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <p
                                      className={`font-display leading-tight truncate ${
                                        limMode ? 'text-sm xl:text-[15px]' : 'text-xs'
                                      }`}
                                    >
                                      {slotDisplayName(node.slotA)}
                                    </p>
                                    {node.slotA.classe && (
                                      <p
                                        className={`font-mono text-[#FF5500] truncate ${
                                          limMode ? 'text-[11px] xl:text-xs' : 'text-[10px]'
                                        }`}
                                      >
                                        {node.slotA.classe}
                                      </p>
                                    )}
                                  </div>
                                  <span
                                    className={`font-mono font-extrabold tabular-nums px-2 py-0.5 rounded ${
                                      limMode ? 'text-sm xl:text-base' : 'text-xs'
                                    } ${
                                      node.winnerSlot === 'A'
                                        ? 'bg-[#FF5500] text-white'
                                        : 'bg-white border border-zinc-200 text-[#09090B]'
                                    }`}
                                  >
                                    {node.slotA.isBye ? '—' : node.punteggioA}
                                  </span>
                                </div>

                                <div className="border-t border-zinc-200/70 my-0.5" />

                                {/* Slot B */}
                                <div
                                  className={`flex items-center justify-between gap-2 py-1 ${
                                    node.winnerSlot === 'B'
                                      ? 'text-[#09090B] font-extrabold'
                                      : node.winnerSlot === 'A' || node.slotB.isBye
                                      ? 'text-zinc-400'
                                      : 'text-[#09090B]'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <p
                                      className={`font-display leading-tight truncate ${
                                        limMode ? 'text-sm xl:text-[15px]' : 'text-xs'
                                      }`}
                                    >
                                      {slotDisplayName(node.slotB)}
                                    </p>
                                    {node.slotB.classe && (
                                      <p
                                        className={`font-mono text-[#FF5500] truncate ${
                                          limMode ? 'text-[11px] xl:text-xs' : 'text-[10px]'
                                        }`}
                                      >
                                        {node.slotB.classe}
                                      </p>
                                    )}
                                  </div>
                                  <span
                                    className={`font-mono font-extrabold tabular-nums px-2 py-0.5 rounded ${
                                      limMode ? 'text-sm xl:text-base' : 'text-xs'
                                    } ${
                                      node.winnerSlot === 'B'
                                        ? 'bg-[#FF5500] text-white'
                                        : 'bg-white border border-zinc-200 text-[#09090B]'
                                    }`}
                                  >
                                    {node.slotB.isBye ? '—' : node.punteggioB}
                                  </span>
                                </div>

                                {canEditCurrent && (
                                  <div className="mt-1 pt-1 border-t border-zinc-200/60 flex items-center justify-end gap-1 text-[10px] font-display font-bold text-zinc-500">
                                    <Pencil className="w-2.5 h-2.5 text-[#FF5500]" />
                                    <span>Modifica blocco</span>
                                  </div>
                                )}
                              </button>
                            </div>

                            {/* Outgoing Pyramid Connector Arms */}
                            {!isLastRound && (
                              <div
                                aria-hidden="true"
                                className="w-4 self-stretch relative shrink-0"
                              >
                                <div className="absolute left-0 right-0 top-1/2 border-t-2 border-zinc-300" />
                                <div
                                  className={`absolute right-0 w-0 border-r-2 border-zinc-300 ${
                                    isEven ? 'top-1/2 bottom-0' : 'top-0 bottom-1/2'
                                  }`}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Champion Apex Column */}
              <div className="flex flex-col w-[195px] shrink-0 pl-2">
                <div className="pb-3">
                  <p className="text-xs font-display font-extrabold uppercase tracking-wider text-[#FF5500]">
                    Campione
                  </p>
                  <p className="text-[11px] font-mono text-zinc-500 truncate">
                    {activeBracket
                      ? getBracketDisplayTitle(activeBracket)
                      : selectedDisciplina}
                  </p>
                </div>
                <div className="flex-1 flex items-center">
                  <div className="w-3 border-t-2 border-zinc-300 shrink-0" aria-hidden="true" />
                  <div
                    className={`flex-1 rounded-xl border p-4 text-center space-y-1.5 ${
                      finalWinnerSlot
                        ? 'bg-[#09090B] border-[#09090B] text-white'
                        : 'bg-[#F8FAFC] border-dashed border-zinc-300 text-zinc-500'
                    }`}
                  >
                    <Award
                      className={`w-6 h-6 mx-auto ${
                        finalWinnerSlot ? 'text-[#FF5500]' : 'text-zinc-400'
                      }`}
                    />
                    <p className="font-display text-xs font-extrabold leading-tight break-words">
                      {finalWinnerSlot
                        ? finalWinnerSlot.squadraNome
                        : 'In attesa Finale'}
                    </p>
                    {finalWinnerSlot?.classe && (
                      <p className="font-mono text-[11px] text-[#FF7A00]">
                        {finalWinnerSlot.classe}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-zinc-500">
            Scorri orizzontalmente per seguire la piramide fino alla Finale.
          </p>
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
                    Vincitore (Avanza automaticamente al blocco successivo)
                  </span>
                  <div className="grid grid-cols-3 gap-2">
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
                      Avanza {draftSlotA.squadraNome || 'A'}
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
                      Avanza {draftSlotB.squadraNome || 'B'}
                    </button>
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
