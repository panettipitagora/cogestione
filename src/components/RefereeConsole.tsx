import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Gavel,
  GitBranch,
  ListChecks,
  Maximize2,
  Minus,
  Plus,
  PlusCircle,
  Radio,
  Trash2,
} from 'lucide-react';
import { DISCIPLINE } from '../data/schoolData';
import type {
  ConvocazioneTorneo,
  Disciplina,
  GaraOlimpiadi,
  GiornoEvento,
  MatchStatus,
  PartitaTorneo,
  SquadraTorneo,
  TabelloneTorneo,
  UserProfile,
} from '../types';
import { isBracketLinkedMatch } from '../utils/bracketUtils';
import {
  addVolleySet,
  adjustMatchScore,
  adjustVolleySetScore,
  applyAbsoluteScore,
  MAX_VOLLEY_SETS,
  normalizeVolleySets,
  removeLastVolleySet,
  selectVolleyActiveSet,
  setVolleySetAbsoluteScore,
  syncVolleyStatusChange,
} from '../utils/tournamentUtils';
import { OlimpiadiIndividualPanel } from './OlimpiadiIndividualPanel';
import { RefereeMatchCreator } from './RefereeMatchCreator';
import { RefereeScoreboardModal } from './RefereeScoreboardModal';
import { TournamentBracketView } from './TournamentBracketView';

interface RefereeConsoleProps {
  user: UserProfile;
  isExternalReferee?: boolean;
  partite: PartitaTorneo[];
  convocazioni?: ConvocazioneTorneo[];
  squadre?: SquadraTorneo[];
  tabelloni?: TabelloneTorneo[];
  olimpiadiGare?: GaraOlimpiadi[];
  defaultDay?: GiornoEvento;
  onSavePartita: (
    partita: Omit<PartitaTorneo, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeletePartita: (id: string) => Promise<void>;
  onSaveTabellone?: (
    bracket: Omit<TabelloneTorneo, 'createdAt' | 'updatedAt'>,
    options?: { isStructureReset?: boolean }
  ) => Promise<void>;
  onSaveGaraOlimpiadi?: (
    gara: Omit<GaraOlimpiadi, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteGaraOlimpiadi?: (id: string) => Promise<void>;
}

type StatusFilter = 'tutte' | MatchStatus;

export const RefereeConsole: React.FC<RefereeConsoleProps> = ({
  user,
  isExternalReferee = false,
  partite,
  convocazioni = [],
  squadre = [],
  tabelloni = [],
  olimpiadiGare = [],
  defaultDay = 1,
  onSavePartita,
  onDeletePartita,
  onSaveTabellone,
  onSaveGaraOlimpiadi,
  onDeleteGaraOlimpiadi,
}) => {
  const assignedDisciplines = useMemo<Disciplina[]>(
    () => (user.isStaff || isExternalReferee ? [...DISCIPLINE] : user.arbitroTornei),
    [user.isStaff, isExternalReferee, user.arbitroTornei]
  );
  const bracketDisciplines = useMemo<Disciplina[]>(
    () => assignedDisciplines.filter((d) => d !== 'Olimpiadi'),
    [assignedDisciplines]
  );
  const hasOlimpiadi = assignedDisciplines.includes('Olimpiadi');
  const [section, setSection] = useState<'partite' | 'tabellone' | 'nuova'>('partite');
  const [filterDisciplina, setFilterDisciplina] = useState<'Tutte' | Disciplina>('Tutte');
  const [filterStatus, setFilterStatus] = useState<StatusFilter>('tutte');
  const [activeScoreboardId, setActiveScoreboardId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Optimistic match patches so rapid +1 taps on iPhone/iPad never drop or wait on network latency
  const [optimisticMap, setOptimisticMap] = useState<Record<string, PartitaTorneo>>({});
  const optimisticRef = useRef<Record<string, PartitaTorneo>>({});

  useEffect(() => {
    optimisticRef.current = optimisticMap;
  }, [optimisticMap]);

  // Prune optimistic entries once parent state catches up
  useEffect(() => {
    setOptimisticMap((prev) => {
      let changed = false;
      const next: Record<string, PartitaTorneo> = {};
      for (const [id, opt] of Object.entries(prev)) {
        const real = partite.find((p) => p.id === id);
        if (
          real &&
          (real.punteggioA !== opt.punteggioA ||
            real.punteggioB !== opt.punteggioB ||
            real.stato !== opt.stato ||
            (real.setCorrente ?? 1) !== (opt.setCorrente ?? 1) ||
            JSON.stringify(real.sets ?? []) !== JSON.stringify(opt.sets ?? []))
        ) {
          next[id] = opt;
        } else if (real) {
          changed = true;
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [partite]);

  const effectiveMatches = useMemo(() => {
    return partite.map((p) => optimisticMap[p.id] ?? p);
  }, [partite, optimisticMap]);

  const disciplineMatches = useMemo(() => {
    return effectiveMatches
      .filter((p) => {
        if (!assignedDisciplines.includes(p.disciplina)) return false;
        if (filterDisciplina !== 'Tutte' && p.disciplina !== filterDisciplina) return false;
        return true;
      })
      .sort((a, b) => {
        const rank = (s: MatchStatus) => (s === 'live' ? 0 : s === 'in_programma' ? 1 : 2);
        if (rank(a.stato) !== rank(b.stato)) return rank(a.stato) - rank(b.stato);
        if (a.giorno !== b.giorno) return a.giorno - b.giorno;
        return a.oraInizio.localeCompare(b.oraInizio);
      });
  }, [effectiveMatches, assignedDisciplines, filterDisciplina]);

  const showOlimpiadiSection =
    hasOlimpiadi && (filterDisciplina === 'Tutte' || filterDisciplina === 'Olimpiadi');

  const scopedOlimpiadiGare = useMemo(() => {
    if (!hasOlimpiadi) return [];
    if (filterDisciplina !== 'Tutte' && filterDisciplina !== 'Olimpiadi') return [];
    if (filterStatus === 'tutte') return olimpiadiGare;
    return olimpiadiGare.filter((g) => g.stato === filterStatus);
  }, [hasOlimpiadi, filterDisciplina, filterStatus, olimpiadiGare]);

  const statusCounts = useMemo(() => {
    let live = 0;
    let attesa = 0;
    let concluse = 0;
    for (const m of disciplineMatches) {
      if (m.stato === 'live') live += 1;
      else if (m.stato === 'in_programma') attesa += 1;
      else concluse += 1;
    }
    if (showOlimpiadiSection) {
      for (const g of olimpiadiGare) {
        if (g.stato === 'live') live += 1;
        else if (g.stato === 'in_programma') attesa += 1;
        else concluse += 1;
      }
    }
    const total = disciplineMatches.length + (showOlimpiadiSection ? olimpiadiGare.length : 0);
    return {
      tutte: total,
      live,
      in_programma: attesa,
      conclusa: concluse,
    };
  }, [disciplineMatches, showOlimpiadiSection, olimpiadiGare]);

  const visibleMatches = useMemo(() => {
    if (filterStatus === 'tutte') return disciplineMatches;
    return disciplineMatches.filter((m) => m.stato === filterStatus);
  }, [disciplineMatches, filterStatus]);

  const activeScoreboardMatch = useMemo(
    () =>
      activeScoreboardId
        ? effectiveMatches.find((m) => m.id === activeScoreboardId) ?? null
        : null,
    [effectiveMatches, activeScoreboardId]
  );

  const commitOptimisticMatch = (updated: PartitaTorneo) => {
    const nextRef = { ...optimisticRef.current, [updated.id]: updated };
    optimisticRef.current = nextRef;
    setOptimisticMap(nextRef);
    void onSavePartita(
      {
        ...updated,
        updatedBy: user.email,
      },
      false
    );
  };

  const handleScoreDelta = (match: PartitaTorneo, team: 'A' | 'B', delta: number) => {
    const latest = optimisticRef.current[match.id] ?? match;
    const updated =
      latest.disciplina === 'Pallavolo'
        ? adjustVolleySetScore(latest, team, delta)
        : adjustMatchScore(latest, team, delta);
    commitOptimisticMatch(updated);
  };

  const handleSetAbsoluteScore = (
    match: PartitaTorneo,
    team: 'A' | 'B',
    score: number
  ) => {
    const latest = optimisticRef.current[match.id] ?? match;
    const updated =
      latest.disciplina === 'Pallavolo'
        ? setVolleySetAbsoluteScore(latest, team, score)
        : applyAbsoluteScore(latest, team, score);
    commitOptimisticMatch(updated);
  };

  const handleStatusChange = (match: PartitaTorneo, stato: MatchStatus) => {
    const latest = optimisticRef.current[match.id] ?? match;
    commitOptimisticMatch(syncVolleyStatusChange(latest, stato));
  };

  const handleSelectVolleySet = (match: PartitaTorneo, setNum: number) => {
    const latest = optimisticRef.current[match.id] ?? match;
    commitOptimisticMatch(selectVolleyActiveSet(latest, setNum));
  };

  const handleAddVolleySet = (match: PartitaTorneo) => {
    const latest = optimisticRef.current[match.id] ?? match;
    commitOptimisticMatch(addVolleySet(latest));
  };

  const handleRemoveLastVolleySet = (match: PartitaTorneo) => {
    const latest = optimisticRef.current[match.id] ?? match;
    commitOptimisticMatch(removeLastVolleySet(latest));
  };

  const handleCreateMatch = async (
    partita: Omit<PartitaTorneo, 'createdAt' | 'updatedAt'>,
    openScoreboardImmediately: boolean
  ) => {
    await onSavePartita(partita, true);
    setFilterDisciplina('Tutte');
    setFilterStatus('tutte');
    setSection('partite');
    if (openScoreboardImmediately) {
      setActiveScoreboardId(partita.id);
    }
  };

  const handleCreateOlimpiadiRace = async (
    gara: Omit<GaraOlimpiadi, 'createdAt' | 'updatedAt'>
  ) => {
    if (!onSaveGaraOlimpiadi) return;
    await onSaveGaraOlimpiadi(gara, true);
    setFilterDisciplina('Tutte');
    setFilterStatus('tutte');
    setSection('partite');
  };

  return (
    <div className="space-y-5">
      {/* Touch-First Referee Hero Header */}
      <section className="hero-encore-gradient rounded-2xl p-5 sm:p-7 text-white">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-display font-bold uppercase tracking-widest text-[#FF7A00]">
              <Gavel className="w-4 h-4 shrink-0" />
              <span>
                {isExternalReferee
                  ? 'Accesso Arbitro Esterno (/staff/arbitri)'
                  : 'Console Arbitro · iPhone & iPad Live'}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              {assignedDisciplines.join(' · ')}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-300 max-w-xl">
              Tocca un incontro per aprire il segnapunti gigante a tutto schermo, oppure aggiorna i punti direttamente dalle card.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span className="font-mono text-xs text-zinc-300">
              Arbitro: {user.displayName}
            </span>
          </div>
        </div>
      </section>

      {/* Primary Top Mode Switcher (Partite vs Tabellone vs + Nuova Partita) */}
      <div
        className={`grid ${
          bracketDisciplines.length > 0 ? 'grid-cols-3' : 'grid-cols-2'
        } gap-2 sm:gap-3`}
      >
        <button
          type="button"
          onClick={() => setSection('partite')}
          className={`min-h-[50px] px-2.5 sm:px-4 py-2.5 rounded-2xl font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            section === 'partite'
              ? 'bg-[#09090B] text-white'
              : 'bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50'
          }`}
        >
          <ListChecks className="w-4 h-4 text-[#FF5500] shrink-0" />
          <span>
            Partite ({disciplineMatches.length + (hasOlimpiadi ? olimpiadiGare.length : 0)})
          </span>
        </button>

        {bracketDisciplines.length > 0 && (
          <button
            type="button"
            onClick={() => setSection('tabellone')}
            className={`min-h-[50px] px-2.5 sm:px-4 py-2.5 rounded-2xl font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap cursor-pointer ${
              section === 'tabellone'
                ? 'bg-[#09090B] text-white'
                : 'bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50'
            }`}
          >
            <GitBranch className="w-4 h-4 text-[#FF5500] shrink-0" />
            <span>Tabellone</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setSection('nuova')}
          className={`min-h-[50px] px-2.5 sm:px-4 py-2.5 rounded-2xl font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            section === 'nuova'
              ? 'bg-[#FF5500] text-white'
              : 'bg-[#FF5500]/10 border border-[#FF5500]/30 text-[#FF5500] hover:bg-[#FF5500] hover:text-white'
          }`}
        >
          <PlusCircle className="w-4 h-4 shrink-0" />
          <span>+ Nuova</span>
        </button>
      </div>

      {section === 'nuova' ? (
        <RefereeMatchCreator
          assignedDisciplines={assignedDisciplines}
          defaultDay={defaultDay}
          partite={effectiveMatches}
          convocazioni={convocazioni}
          squadre={squadre}
          userEmail={user.email}
          onCreateMatch={handleCreateMatch}
          onCreateGaraOlimpiadi={onSaveGaraOlimpiadi ? handleCreateOlimpiadiRace : undefined}
          onCancel={() => setSection('partite')}
        />
      ) : section === 'tabellone' && bracketDisciplines.length > 0 ? (
        <TournamentBracketView
          tabelloni={tabelloni}
          squadre={squadre}
          canEditForDiscipline={(d) => bracketDisciplines.includes(d)}
          canDeleteBlocks={user.isStaff}
          userEmail={user.email}
          onSaveTabellone={onSaveTabellone}
          initialDisciplina={bracketDisciplines[0]}
          allowedDisciplines={bracketDisciplines}
        />
      ) : (
        <section className="space-y-4">
          {/* Touch Filter Bar: Status + Disciplines */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filtra stato partite"
              className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-zinc-200/75 sm:inline-flex"
            >
              {(
                [
                  { id: 'tutte', label: 'Tutte', count: statusCounts.tutte },
                  { id: 'live', label: 'LIVE', count: statusCounts.live },
                  { id: 'in_programma', label: 'Attesa', count: statusCounts.in_programma },
                  { id: 'conclusa', label: 'Fine', count: statusCounts.conclusa },
                ] as const
              ).map((tab) => {
                const active = filterStatus === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilterStatus(tab.id)}
                    className={`min-h-[42px] px-2.5 sm:px-3.5 py-1.5 rounded-xl text-xs font-display font-extrabold transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                      active
                        ? tab.id === 'live'
                          ? 'bg-[#FF5500] text-white'
                          : 'bg-[#09090B] text-white'
                        : 'text-zinc-700 hover:bg-white/70'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>

            {assignedDisciplines.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setFilterDisciplina('Tutte')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-display font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    filterDisciplina === 'Tutte'
                      ? 'bg-[#09090B] text-white'
                      : 'bg-white border border-zinc-200 text-zinc-700'
                  }`}
                >
                  Tutte le discipline
                </button>
                {assignedDisciplines.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setFilterDisciplina(d)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-display font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      filterDisciplina === d
                        ? 'bg-[#FF5500] text-white'
                        : 'bg-white border border-zinc-200 text-zinc-700'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}
          </div>

          {visibleMatches.length === 0 && scopedOlimpiadiGare.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-8 text-center space-y-3">
              <p className="font-display font-bold text-base text-[#09090B]">
                Nessuna partita trovata in questo filtro
              </p>
              <p className="text-sm text-zinc-500">
                Cambia filtro qui sopra oppure crea subito un nuovo incontro per {assignedDisciplines.join(', ')}.
              </p>
              <button
                type="button"
                onClick={() => setSection('nuova')}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#FF5500] text-white font-display font-bold text-sm cursor-pointer"
              >
                + Nuova Partita
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {visibleMatches.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleMatches.map((match) => {
                    const isLive = match.stato === 'live';
                    const isLinkedBracket = isBracketLinkedMatch(match);
                    const isVolley = match.disciplina === 'Pallavolo';
                    const volleyState = isVolley ? normalizeVolleySets(match) : null;
                    const activeSetScore = volleyState
                      ? volleyState.sets[volleyState.setCorrente - 1]
                      : null;
                    const displayScoreA = activeSetScore ? activeSetScore.a : match.punteggioA;
                    const displayScoreB = activeSetScore ? activeSetScore.b : match.punteggioB;

                    return (
                      <article
                        key={match.id}
                        className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
                          isLive
                            ? 'surface-active-orange border-[#FF5500]'
                            : 'bg-white border-zinc-200'
                        }`}
                      >
                        {/* Clean Typographic Meta Row */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-display font-extrabold text-[#09090B]">
                              {match.disciplina}
                              <span className="text-zinc-400 mx-1.5" aria-hidden="true">·</span>
                              <span className="text-zinc-600 font-semibold">{match.fase}</span>
                            </p>
                            <p className="text-xs font-mono text-zinc-500 mt-0.5 tabular-nums">
                              Giorno {match.giorno} · {match.oraInizio} · {match.campo}
                            </p>
                            {match.tabelloneTitolo && (
                              <p className="text-[11px] font-display font-bold text-[#FF5500] truncate mt-0.5">
                                {match.tabelloneTitolo}
                              </p>
                            )}
                          </div>

                      <button
                        type="button"
                        onClick={() => setActiveScoreboardId(match.id)}
                        className="min-h-[40px] px-3 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-display font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5 text-[#FF7A00]" />
                        <span>Segnapunti</span>
                      </button>
                    </div>

                    {/* 3-State Segmented Match Selector */}
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-zinc-100">
                      {(['in_programma', 'live', 'conclusa'] as MatchStatus[]).map((st) => {
                        const active = match.stato === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleStatusChange(match, st)}
                            className={`min-h-[44px] rounded-lg text-xs font-display font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                              active
                                ? st === 'live'
                                  ? 'bg-[#FF5500] text-white'
                                  : 'bg-[#09090B] text-white'
                                : 'text-zinc-600 hover:text-[#09090B]'
                            }`}
                          >
                            {st === 'live' && active && <Radio className="w-3.5 h-3.5 shrink-0" />}
                            <span>
                              {st === 'in_programma'
                                ? 'Attesa'
                                : st === 'live'
                                ? 'LIVE'
                                : 'Conclusa'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Volleyball Multi-Set Switcher (Flexible at Referee Discretion) */}
                    {isVolley && volleyState && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] border border-zinc-200 rounded-xl px-2.5 py-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {volleyState.sets.map((s, idx) => {
                            const setNum = idx + 1;
                            const isActiveSet = volleyState.setCorrente === setNum;
                            return (
                              <button
                                key={setNum}
                                type="button"
                                onClick={() => handleSelectVolleySet(match, setNum)}
                                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-display font-bold tabular-nums transition-colors cursor-pointer ${
                                  isActiveSet
                                    ? 'bg-[#FF5500] text-white'
                                    : 'bg-white border border-zinc-200 text-zinc-700 hover:border-[#FF5500]'
                                }`}
                              >
                                Set {setNum} ({s.a}-{s.b})
                              </button>
                            );
                          })}
                          {volleyState.sets.length < MAX_VOLLEY_SETS && (
                            <button
                              type="button"
                              onClick={() => handleAddVolleySet(match)}
                              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-dashed border-[#FF5500] text-[#FF5500] hover:bg-[#FFF7F2] text-xs font-display font-extrabold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Set {volleyState.sets.length + 1}</span>
                            </button>
                          )}
                        </div>
                        {volleyState.sets.length >= 2 && (
                          <span className="font-mono text-[11px] font-extrabold text-[#09090B] tabular-nums">
                            Set vinti: {match.punteggioA}-{match.punteggioB}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Graphical Interactive Scoreboard Display */}
                    <button
                      type="button"
                      onClick={() => setActiveScoreboardId(match.id)}
                      aria-label={`Apri segnapunti gigante ${match.squadraA} vs ${match.squadraB}`}
                      className="w-full text-left bg-[#09090B] hover:bg-zinc-900 text-white rounded-2xl p-4 sm:p-5 transition-colors cursor-pointer"
                    >
                      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <p className="font-mono text-[11px] font-bold text-[#FF7A00]">
                            {match.classeA}
                          </p>
                          <p className="font-display font-extrabold text-sm sm:text-base leading-snug">
                            {match.squadraA}
                          </p>
                        </div>

                        <div className="flex flex-col items-center justify-center shrink-0">
                          {isVolley && volleyState && (
                            <span className="text-[10px] font-display font-bold uppercase tracking-wider text-[#FF7A00] mb-0.5">
                              Set {volleyState.setCorrente}/{volleyState.sets.length}
                            </span>
                          )}
                          <div className="font-mono text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight whitespace-nowrap">
                            <span>{displayScoreA}</span>
                            <span className="text-zinc-500 mx-1.5">-</span>
                            <span>{displayScoreB}</span>
                          </div>
                        </div>

                        <div className="text-right space-y-0.5 min-w-0">
                          <p className="font-mono text-[11px] font-bold text-[#FF7A00]">
                            {match.classeB}
                          </p>
                          <p className="font-display font-extrabold text-sm sm:text-base leading-snug">
                            {match.squadraB}
                          </p>
                        </div>
                      </div>
                    </button>

                    {/* Large Inline Thumb Scoring Pads */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-[#F8FAFC] border border-zinc-200 rounded-2xl p-2.5 space-y-2">
                        <p className="text-[11px] font-display font-bold text-zinc-600 truncate px-0.5">
                          {match.squadraA}
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleScoreDelta(match, 'A', -1)}
                            disabled={displayScoreA <= 0}
                            aria-label={`Diminuisci punteggio ${match.squadraA}`}
                            className="w-12 sm:w-14 min-h-[54px] rounded-xl border border-zinc-300 bg-white hover:bg-zinc-100 disabled:opacity-40 active:scale-95 flex items-center justify-center text-[#09090B] transition-transform cursor-pointer shrink-0"
                          >
                            <Minus className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleScoreDelta(match, 'A', 1)}
                            aria-label={`Aumenta punteggio ${match.squadraA}`}
                            className="flex-1 min-h-[54px] rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] active:scale-95 text-white font-display font-extrabold text-lg tabular-nums flex items-center justify-center gap-1 transition-transform cursor-pointer"
                          >
                            <Plus className="w-5 h-5" />
                            <span>1</span>
                          </button>
                        </div>
                      </div>

                      <div className="bg-[#F8FAFC] border border-zinc-200 rounded-2xl p-2.5 space-y-2">
                        <p className="text-[11px] font-display font-bold text-zinc-600 truncate px-0.5 text-right">
                          {match.squadraB}
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleScoreDelta(match, 'B', -1)}
                            disabled={displayScoreB <= 0}
                            aria-label={`Diminuisci punteggio ${match.squadraB}`}
                            className="w-12 sm:w-14 min-h-[54px] rounded-xl border border-zinc-300 bg-white hover:bg-zinc-100 disabled:opacity-40 active:scale-95 flex items-center justify-center text-[#09090B] transition-transform cursor-pointer shrink-0"
                          >
                            <Minus className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleScoreDelta(match, 'B', 1)}
                            aria-label={`Aumenta punteggio ${match.squadraB}`}
                            className="flex-1 min-h-[54px] rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] active:scale-95 text-white font-display font-extrabold text-lg tabular-nums flex items-center justify-center gap-1 transition-transform cursor-pointer"
                          >
                            <Plus className="w-5 h-5" />
                            <span>1</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Card Footer */}
                    <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                      <span className="text-zinc-500">
                        {isLive
                          ? 'LIVE pubblica attiva'
                          : match.stato === 'conclusa'
                          ? 'Incontro terminato'
                          : 'Tocca il tabellone per ingrandire'}
                      </span>

                      {isLinkedBracket ? (
                        <span className="min-h-[40px] px-2 inline-flex items-center text-[11px] font-display font-semibold text-zinc-500">
                          Dal Tabellone · Eliminazione Staff
                        </span>
                      ) : isExternalReferee ? (
                        <span className="min-h-[40px] px-2 inline-flex items-center text-[11px] font-display font-semibold text-zinc-500">
                          Sola Gestione Arbitro · /staff/arbitri
                        </span>
                      ) : confirmDeleteId === match.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[40px] px-2.5 text-zinc-600 font-semibold cursor-pointer"
                          >
                            Annulla
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeletePartita(match.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[40px] px-2.5 text-red-600 font-bold hover:underline cursor-pointer"
                          >
                            Conferma
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(match.id)}
                          className="min-h-[40px] px-2.5 inline-flex items-center gap-1 text-zinc-500 hover:text-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Elimina</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
              )}

              {showOlimpiadiSection && onSaveGaraOlimpiadi && (
                <OlimpiadiIndividualPanel
                  gare={scopedOlimpiadiGare}
                  userEmail={user.email}
                  canEditStructure={user.isStaff}
                  canScore
                  defaultDay={defaultDay}
                  onSaveGara={onSaveGaraOlimpiadi}
                  onDeleteGara={isExternalReferee ? undefined : onDeleteGaraOlimpiadi}
                />
              )}
            </div>
          )}
        </section>
      )}

      {/* Full-Screen / iPad Giant Courtside Scoreboard Dialog */}
      {activeScoreboardMatch && (
        <RefereeScoreboardModal
          match={activeScoreboardMatch}
          onClose={() => setActiveScoreboardId(null)}
          onScoreDelta={handleScoreDelta}
          onSetAbsoluteScore={handleSetAbsoluteScore}
          onStatusChange={handleStatusChange}
          onSelectVolleySet={handleSelectVolleySet}
          onAddVolleySet={handleAddVolleySet}
          onRemoveLastVolleySet={handleRemoveLastVolleySet}
          onDeleteMatch={isExternalReferee ? undefined : onDeletePartita}
        />
      )}
    </div>
  );
};
