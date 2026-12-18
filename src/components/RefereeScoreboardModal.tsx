import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Edit3,
  Minus,
  Plus,
  Radio,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { MatchStatus, PartitaTorneo } from '../types';
import { isBracketLinkedMatch } from '../utils/bracketUtils';
import { MAX_VOLLEY_SETS, normalizeVolleySets } from '../utils/tournamentUtils';

interface RefereeScoreboardModalProps {
  match: PartitaTorneo;
  onClose: () => void;
  onScoreDelta: (match: PartitaTorneo, team: 'A' | 'B', delta: number) => void;
  onSetAbsoluteScore: (match: PartitaTorneo, team: 'A' | 'B', score: number) => void;
  onStatusChange: (match: PartitaTorneo, stato: MatchStatus) => void;
  onSelectVolleySet?: (match: PartitaTorneo, setNum: number) => void;
  onAddVolleySet?: (match: PartitaTorneo) => void;
  onRemoveLastVolleySet?: (match: PartitaTorneo) => void;
  onDeleteMatch?: (id: string) => Promise<void>;
}

export const RefereeScoreboardModal: React.FC<RefereeScoreboardModalProps> = ({
  match,
  onClose,
  onScoreDelta,
  onSetAbsoluteScore,
  onStatusChange,
  onSelectVolleySet,
  onAddVolleySet,
  onRemoveLastVolleySet,
  onDeleteMatch,
}) => {
  const isVolley = match.disciplina === 'Pallavolo';
  const volleyState = isVolley ? normalizeVolleySets(match) : null;
  const activeSetIdx = volleyState ? volleyState.setCorrente - 1 : 0;
  const activeSet = volleyState ? volleyState.sets[activeSetIdx] : null;

  const activeScoreA = activeSet ? activeSet.a : match.punteggioA;
  const activeScoreB = activeSet ? activeSet.b : match.punteggioB;

  const [editingScore, setEditingScore] = useState(false);
  const [draftA, setDraftA] = useState(String(activeScoreA));
  const [draftB, setDraftB] = useState(String(activeScoreB));
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setDraftA(String(activeScoreA));
    setDraftB(String(activeScoreB));
  }, [activeScoreA, activeScoreB, volleyState?.setCorrente]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isLive = match.stato === 'live';
  const isLinkedBracket = isBracketLinkedMatch(match);

  const handleSaveManualScores = (e: React.FormEvent) => {
    e.preventDefault();
    const numA = Number.parseInt(draftA, 10);
    const numB = Number.parseInt(draftB, 10);
    if (!Number.isNaN(numA)) {
      onSetAbsoluteScore(match, 'A', numA);
    }
    if (!Number.isNaN(numB)) {
      onSetAbsoluteScore(match, 'B', numB);
    }
    setEditingScore(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Segnapunti ${match.squadraA} contro ${match.squadraB}`}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-stretch sm:items-center justify-center sm:p-6"
    >
      <div className="bg-[#F8FAFC] w-full sm:max-w-2xl sm:rounded-3xl flex flex-col max-h-[100dvh] sm:max-h-[92dvh] overflow-y-auto shadow-2xl">
        {/* Top App Bar (iPhone & iPad friendly) */}
        <div className="bg-white border-b border-zinc-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 sticky top-0 z-10">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-3 -ml-2 rounded-xl text-sm font-display font-bold text-[#09090B] hover:bg-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Partite</span>
          </button>

          <div className="min-w-0 text-center">
            <p className="font-display font-extrabold text-sm text-[#09090B] truncate">
              {match.disciplina} · {match.fase}
            </p>
            <p className="font-mono text-[11px] text-zinc-500 truncate tabular-nums">
              G{match.giorno} {match.oraInizio} · {match.campo}
              {match.tabelloneTitolo ? ` · ${match.tabelloneTitolo}` : ''}
            </p>
          </div>

          {isLinkedBracket || !onDeleteMatch ? (
            <div className="w-[44px] shrink-0" aria-hidden="true" />
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete((prev) => !prev)}
              aria-label="Elimina incontro"
              className="min-h-[44px] min-w-[44px] rounded-xl text-zinc-500 hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Delete confirmation strip (only for standalone non-bracket matches) */}
        {!isLinkedBracket && onDeleteMatch && confirmDelete && (
          <div className="bg-red-50 border-b border-red-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-red-800">
              Eliminare definitivamente questo incontro?
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[40px] px-3 rounded-lg bg-white border border-red-200 text-xs font-bold text-zinc-700 cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteMatch(match.id);
                  onClose();
                }}
                className="min-h-[40px] px-3 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Conferma
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 p-4 sm:p-6 space-y-5 flex flex-col justify-between">
          {/* 3-State Segmented Match Switcher */}
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-zinc-200/80">
              {(['in_programma', 'live', 'conclusa'] as MatchStatus[]).map((st) => {
                const active = match.stato === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onStatusChange(match, st)}
                    className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-display font-extrabold tracking-wide uppercase flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? st === 'live'
                          ? 'bg-[#FF5500] text-white'
                          : 'bg-[#09090B] text-white'
                        : 'text-zinc-700 hover:bg-white/60'
                    }`}
                  >
                    {st === 'live' && active && (
                      <Radio className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {st === 'in_programma'
                        ? 'In Attesa'
                        : st === 'live'
                        ? 'LIVE'
                        : 'Conclusa'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Volleyball Set Bar (Flexible sets at referee discretion) */}
            {isVolley && volleyState && (
              <div className="bg-white border border-zinc-200 rounded-2xl p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-display font-extrabold uppercase tracking-wider text-zinc-600">
                    Gestione Set Pallavolo (a discrezione arbitro)
                  </span>
                  {volleyState.sets.length >= 2 && (
                    <span className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-[#09090B] text-white tabular-nums whitespace-nowrap shrink-0">
                      Set vinti: {match.punteggioA} - {match.punteggioB}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {volleyState.sets.map((s, idx) => {
                    const setNum = idx + 1;
                    const active = volleyState.setCorrente === setNum;
                    return (
                      <button
                        key={setNum}
                        type="button"
                        onClick={() => onSelectVolleySet?.(match, setNum)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-display font-extrabold tabular-nums transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FF5500] text-white'
                            : 'bg-[#F8FAFC] border border-zinc-200 text-[#09090B] hover:border-[#FF5500]'
                        }`}
                      >
                        Set {setNum} · {s.a}-{s.b}
                      </button>
                    );
                  })}

                  {volleyState.sets.length < MAX_VOLLEY_SETS && onAddVolleySet && (
                    <button
                      type="button"
                      onClick={() => onAddVolleySet(match)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border-2 border-dashed border-[#FF5500] text-[#FF5500] hover:bg-[#FFF7F2] text-xs sm:text-sm font-display font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Aggiungi Set {volleyState.sets.length + 1}</span>
                    </button>
                  )}

                  {volleyState.sets.length > 1 && onRemoveLastVolleySet && (
                    <button
                      type="button"
                      onClick={() => onRemoveLastVolleySet(match)}
                      aria-label="Rimuovi ultimo set"
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-zinc-200 text-zinc-600 hover:text-red-600 hover:border-red-200 text-xs font-display font-bold inline-flex items-center gap-1 cursor-pointer ml-auto"
                    >
                      <Minus className="w-3.5 h-3.5" />
                      <span>Rimuovi Set {volleyState.sets.length}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Giant Courtside Scoreboard */}
            <div className="bg-[#09090B] text-white rounded-3xl p-5 sm:p-7 space-y-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5 font-display font-bold uppercase tracking-wider text-[#FF7A00]">
                  {isVolley && volleyState
                    ? `Set ${volleyState.setCorrente} di ${volleyState.sets.length} · ${
                        isLive
                          ? 'In Diretta'
                          : match.stato === 'conclusa'
                          ? 'Conclusa'
                          : 'Pronta'
                      }`
                    : isLive
                    ? 'In Diretta Pubblica'
                    : match.stato === 'conclusa'
                    ? 'Risultato Finale'
                    : 'Pronta al Fischio'}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingScore((v) => !v)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{editingScore ? 'Chiudi numeri' : 'Imposta numeri'}</span>
                </button>
              </div>

              {/* Split Score Display */}
              <div className="grid grid-cols-2 gap-4 items-stretch">
                {/* Team A Column */}
                <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-center flex flex-col justify-between space-y-2">
                  <div>
                    <p className="font-mono text-xs font-bold text-[#FF7A00]">
                      {match.classeA}
                    </p>
                    <h3 className="font-display font-extrabold text-base sm:text-xl leading-tight break-words mt-0.5">
                      {match.squadraA}
                    </h3>
                  </div>
                  <p
                    data-testid="scoreboard-score-a"
                    className="font-mono text-6xl sm:text-7xl font-extrabold tabular-nums tracking-tight py-2"
                  >
                    {activeScoreA}
                  </p>
                </div>

                {/* Team B Column */}
                <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-center flex flex-col justify-between space-y-2">
                  <div>
                    <p className="font-mono text-xs font-bold text-[#FF7A00]">
                      {match.classeB}
                    </p>
                    <h3 className="font-display font-extrabold text-base sm:text-xl leading-tight break-words mt-0.5">
                      {match.squadraB}
                    </h3>
                  </div>
                  <p
                    data-testid="scoreboard-score-b"
                    className="font-mono text-6xl sm:text-7xl font-extrabold tabular-nums tracking-tight py-2"
                  >
                    {activeScoreB}
                  </p>
                </div>
              </div>

              {/* Manual Direct Score Editor (useful for Volleyball/Ping Pong fast jumps) */}
              {editingScore && (
                <form
                  onSubmit={handleSaveManualScores}
                  className="bg-white/10 rounded-2xl p-3.5 space-y-3"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="manual-score-a" className="block text-[11px] text-zinc-300 mb-1 truncate">
                        Punti {isVolley && volleyState ? `Set ${volleyState.setCorrente} ` : ''}{match.squadraA}
                      </label>
                      <input
                        id="manual-score-a"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={draftA}
                        onChange={(e) => setDraftA(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/20 text-white font-mono text-lg font-bold text-center tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="manual-score-b" className="block text-[11px] text-zinc-300 mb-1 truncate">
                        Punti {isVolley && volleyState ? `Set ${volleyState.setCorrente} ` : ''}{match.squadraB}
                      </label>
                      <input
                        id="manual-score-b"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={draftB}
                        onChange={(e) => setDraftB(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-white/20 text-white font-mono text-lg font-bold text-center tabular-nums"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full min-h-[44px] rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Applica Punteggio</span>
                  </button>
                </form>
              )}
            </div>

            {/* Giant Thumb-Zone Scoring Pads */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {/* Pad Team A */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onScoreDelta(match, 'A', 1)}
                  aria-label={`+1 punto ${match.squadraA}`}
                  className="w-full min-h-[88px] sm:min-h-[104px] rounded-2xl bg-[#FF5500] hover:bg-[#FF7A00] active:scale-[0.97] text-white flex flex-col items-center justify-center gap-1 transition-transform shadow-sm cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1 font-display font-extrabold text-2xl sm:text-3xl tabular-nums">
                    <Plus className="w-6 h-6 sm:w-7 sm:h-7" />
                    <span>1</span>
                  </span>
                  <span className="text-xs font-semibold text-white/90 max-w-[90%] truncate px-2">
                    {match.squadraA}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onScoreDelta(match, 'A', -1)}
                  disabled={activeScoreA <= 0}
                  aria-label={`-1 punto ${match.squadraA}`}
                  className="w-full min-h-[48px] rounded-xl border border-zinc-300 bg-white hover:bg-zinc-100 disabled:opacity-40 active:scale-[0.98] text-[#09090B] font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 transition-transform cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                  <span>Annulla 1</span>
                </button>
              </div>

              {/* Pad Team B */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onScoreDelta(match, 'B', 1)}
                  aria-label={`+1 punto ${match.squadraB}`}
                  className="w-full min-h-[88px] sm:min-h-[104px] rounded-2xl bg-[#FF5500] hover:bg-[#FF7A00] active:scale-[0.97] text-white flex flex-col items-center justify-center gap-1 transition-transform shadow-sm cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1 font-display font-extrabold text-2xl sm:text-3xl tabular-nums">
                    <Plus className="w-6 h-6 sm:w-7 sm:h-7" />
                    <span>1</span>
                  </span>
                  <span className="text-xs font-semibold text-white/90 max-w-[90%] truncate px-2">
                    {match.squadraB}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onScoreDelta(match, 'B', -1)}
                  disabled={activeScoreB <= 0}
                  aria-label={`-1 punto ${match.squadraB}`}
                  className="w-full min-h-[48px] rounded-xl border border-zinc-300 bg-white hover:bg-zinc-100 disabled:opacity-40 active:scale-[0.98] text-[#09090B] font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 transition-transform cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                  <span>Annulla 1</span>
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Thumb Action Row */}
          <div className="pt-2 pb-safe flex flex-col sm:flex-row gap-2.5">
            {(activeScoreA > 0 || activeScoreB > 0) && (
              <button
                type="button"
                onClick={() => {
                  onSetAbsoluteScore(match, 'A', 0);
                  onSetAbsoluteScore(match, 'B', 0);
                }}
                className="min-h-[48px] px-4 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-display font-bold text-zinc-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Azzera {isVolley && volleyState ? `Set ${volleyState.setCorrente}` : '0 - 0'}</span>
              </button>
            )}

            {match.stato === 'in_programma' ? (
              <button
                type="button"
                onClick={() => onStatusChange(match, 'live')}
                className="flex-1 min-h-[52px] px-5 rounded-2xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Radio className="w-4 h-4" />
                <span>Inizia Partita Ora (LIVE)</span>
              </button>
            ) : match.stato === 'live' ? (
              <button
                type="button"
                onClick={() => onStatusChange(match, 'conclusa')}
                className="flex-1 min-h-[52px] px-5 rounded-2xl bg-[#09090B] hover:bg-zinc-800 text-white font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4 text-[#FF7A00]" />
                <span>Termina Partita (Conclusa)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[52px] px-5 rounded-2xl bg-[#09090B] hover:bg-zinc-800 text-white font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Torna alle Partite</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
