import React, { useDeferredValue, useMemo, useState } from 'react';
import { Award, Calendar, Crown, MapPin, Search, Trophy } from 'lucide-react';
import { DISCIPLINE, GIORNI_EVENTO, getSedeForClasse } from '../data/schoolData';
import type {
  Disciplina,
  GaraOlimpiadi,
  GiornoEvento,
  PartitaTorneo,
  SedeIstituto,
} from '../types';
import {
  computeOlimpiadiOverallStandings,
  sortAtletiClassifica,
} from '../utils/olimpiadiUtils';

interface LiveScoreboardProps {
  partite: PartitaTorneo[];
  olimpiadiGare?: GaraOlimpiadi[];
  sedeFilter?: '' | SedeIstituto;
  defaultDay?: GiornoEvento;
  limMode?: boolean;
}

export const LiveScoreboard: React.FC<LiveScoreboardProps> = React.memo(({
  partite,
  olimpiadiGare = [],
  sedeFilter = '',
  defaultDay,
  limMode = false,
}) => {
  const [disciplinaFilter, setDisciplinaFilter] = useState<'Tutte' | Disciplina>('Tutte');
  const [giornoFilter, setGiornoFilter] = useState<'Tutti' | GiornoEvento>(
    defaultDay ?? 'Tutti'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);

  React.useEffect(() => {
    if (defaultDay) {
      setGiornoFilter(defaultDay);
    }
  }, [defaultDay]);

  const sedeScopedPartite = useMemo(() => {
    if (!sedeFilter) return partite;
    return partite.filter(
      (p) =>
        getSedeForClasse(p.classeA) === sedeFilter ||
        getSedeForClasse(p.classeB) === sedeFilter
    );
  }, [partite, sedeFilter]);

  const filteredPartite = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    const list = sedeScopedPartite.filter((p) => {
      if (disciplinaFilter !== 'Tutte' && p.disciplina !== disciplinaFilter) return false;
      if (giornoFilter !== 'Tutti' && p.giorno !== giornoFilter) return false;
      if (q) {
        const haystack = [
          p.squadraA,
          p.classeA,
          p.squadraB,
          p.classeB,
          p.disciplina,
          p.fase,
          p.campo,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const rank: Record<PartitaTorneo['stato'], number> = {
      live: 0,
      in_programma: 1,
      conclusa: 2,
    };

    return [...list].sort((a, b) => {
      if (rank[a.stato] !== rank[b.stato]) return rank[a.stato] - rank[b.stato];
      if (a.giorno !== b.giorno) return a.giorno - b.giorno;
      return a.oraInizio.localeCompare(b.oraInizio);
    });
  }, [sedeScopedPartite, disciplinaFilter, giornoFilter, deferredSearchQuery]);

  const filteredGareOlimpiadi = useMemo(() => {
    if (disciplinaFilter !== 'Tutte' && disciplinaFilter !== 'Olimpiadi') return [];
    const q = deferredSearchQuery.trim().toLowerCase();
    const list = olimpiadiGare.filter((g) => {
      if (giornoFilter !== 'Tutti' && g.giorno !== giornoFilter) return false;
      if (sedeFilter) {
        const hasSedeParticipant =
          g.atleti.length === 0 ||
          g.atleti.some((a) => getSedeForClasse(a.classe) === sedeFilter);
        if (!hasSedeParticipant) return false;
      }
      if (q) {
        const haystack = [
          g.titolo,
          g.campo,
          g.vincitoreNome,
          g.vincitoreClasse,
          ...g.atleti.flatMap((a) => [a.nome, a.classe, a.misura ?? '']),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const rank: Record<GaraOlimpiadi['stato'], number> = {
      live: 0,
      in_programma: 1,
      conclusa: 2,
    };

    return [...list].sort((a, b) => {
      if (rank[a.stato] !== rank[b.stato]) return rank[a.stato] - rank[b.stato];
      if (a.giorno !== b.giorno) return a.giorno - b.giorno;
      return a.oraInizio.localeCompare(b.oraInizio);
    });
  }, [olimpiadiGare, disciplinaFilter, giornoFilter, sedeFilter, deferredSearchQuery]);

  const liveCount = useMemo(
    () =>
      sedeScopedPartite.filter((p) => p.stato === 'live').length +
      olimpiadiGare.filter((g) => g.stato === 'live').length,
    [sedeScopedPartite, olimpiadiGare]
  );

  const totalVisibleItems = filteredPartite.length + filteredGareOlimpiadi.length;

  return (
    <section
      className={limMode ? 'flex-1 min-h-0 flex flex-col gap-3' : 'space-y-6'}
      aria-label="Risultati Real-Time Tornei"
    >
      {/* Filter & Search Toolbar */}
      <div
        className={`bg-white border border-zinc-200 rounded-xl shrink-0 ${
          limMode ? 'p-3.5 xl:px-5 xl:py-3.5 space-y-2.5' : 'p-4 sm:p-5 space-y-4'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setDisciplinaFilter('Tutte')}
              className={`rounded-lg font-display font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                limMode ? 'px-3.5 py-2 text-xs xl:text-sm' : 'px-3 py-1.5 text-xs transition-colors'
              } ${
                disciplinaFilter === 'Tutte'
                  ? 'bg-[#09090B] text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              Tutte
            </button>
            {DISCIPLINE.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDisciplinaFilter(d)}
                className={`rounded-lg font-display font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  limMode ? 'px-3.5 py-2 text-xs xl:text-sm' : 'px-3 py-1.5 text-xs transition-colors'
                } ${
                  disciplinaFilter === d
                    ? 'bg-[#FF5500] text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setGiornoFilter('Tutti')}
                className={`rounded-md font-semibold cursor-pointer ${
                  limMode ? 'px-3 py-1.5 text-xs xl:text-sm' : 'px-2.5 py-1 text-xs transition-colors'
                } ${
                  giornoFilter === 'Tutti'
                    ? 'bg-white text-[#09090B] shadow-xs'
                    : 'text-zinc-600 hover:text-[#09090B]'
                }`}
              >
                Tutti i giorni
              </button>
              {GIORNI_EVENTO.map((g) => (
                <button
                  key={g.value}
                  type="button"
                  onClick={() => setGiornoFilter(g.value)}
                  className={`rounded-md font-semibold cursor-pointer ${
                    limMode ? 'px-3 py-1.5 text-xs xl:text-sm' : 'px-2.5 py-1 text-xs transition-colors'
                  } ${
                    giornoFilter === g.value
                      ? 'bg-white text-[#09090B] shadow-xs'
                      : 'text-zinc-600 hover:text-[#09090B]'
                  }`}
                >
                  {g.shortLabel}
                </button>
              ))}
            </div>

            <div className="relative min-w-[235px]">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="scoreboard-search" className="sr-only">
                Cerca classe, squadra o giocatore
              </label>
              <input
                id="scoreboard-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca classe o squadra..."
                className={`w-full pl-9 pr-3 py-2 rounded-lg border border-zinc-200 bg-white text-[#09090B] placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF5500] ${
                  limMode ? 'text-sm xl:text-base' : 'text-xs sm:text-sm'
                }`}
              />
            </div>
          </div>
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-2 text-zinc-500 pt-2 border-t border-zinc-100 ${
            limMode ? 'text-xs xl:text-sm' : 'text-xs'
          }`}
        >
          <div className="flex items-center gap-2">
            <span>
              {totalVisibleItems}{' '}
              {totalVisibleItems === 1 ? 'evento visualizzato' : 'eventi visualizzati'}
            </span>
            {sedeFilter && (
              <span className="px-2 py-0.5 rounded bg-zinc-100 text-[#09090B] font-display font-bold text-[11px]">
                Sede {sedeFilter}
              </span>
            )}
          </div>
          <span className="font-mono tabular-nums font-semibold">
            {liveCount > 0 ? `${liveCount} in diretta ora` : 'Nessun match live in questo momento'}
          </span>
        </div>
      </div>

      {/* Matches & Olimpiadi Grid */}
      {totalVisibleItems === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center space-y-2">
          <Trophy className="w-8 h-8 text-zinc-300 mx-auto" />
          <p className={`font-display font-bold text-[#09090B] ${limMode ? 'text-lg xl:text-xl' : ''}`}>
            Nessuna partita o gara trovata con questi filtri
          </p>
          <p className={`text-zinc-500 ${limMode ? 'text-sm xl:text-base' : 'text-sm'}`}>
            Prova a cambiare disciplina, giorno oppure azzera la ricerca.
          </p>
        </div>
      ) : (
        <div
          className={
            limMode
              ? 'flex-1 min-h-0 lg:overflow-y-auto pr-1 space-y-5'
              : 'space-y-6'
          }
        >
          {filteredPartite.length > 0 && (
        <div
          className={
            limMode
              ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
              : 'grid grid-cols-1 md:grid-cols-2 gap-4'
          }
        >
          {filteredPartite.map((partita) => {
            const isLive = partita.stato === 'live';
            const isFinished = partita.stato === 'conclusa';

            return (
              <article
                key={partita.id}
                className={`rounded-xl border ${
                  limMode ? 'p-4 xl:p-5' : 'p-5 transition-colors'
                } ${
                  isLive
                    ? 'surface-active-orange border-[#FF5500]/50'
                    : 'bg-white border-zinc-200'
                }`}
              >
                {/* Card Top Meta Row */}
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-100">
                  <div className="flex items-center gap-2 text-xs text-zinc-600 min-w-0">
                    <span className="font-display font-bold text-[#09090B]">
                      {partita.disciplina}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{partita.fase}</span>
                    {partita.tabelloneTitolo && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-display font-bold text-[#FF5500] truncate">
                          {partita.tabelloneTitolo}
                        </span>
                      </>
                    )}
                  </div>

                  {isLive ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#FF5500] text-white text-[11px] font-display font-extrabold tracking-wider uppercase animate-pulse shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden="true" />
                      LIVE
                    </span>
                  ) : isFinished ? (
                    <span className="text-[11px] font-display font-bold uppercase tracking-wider text-zinc-500 shrink-0">
                      Conclusa
                    </span>
                  ) : (
                    <span className="text-[11px] font-display font-bold uppercase tracking-wider text-zinc-600 shrink-0">
                      In Programma
                    </span>
                  )}
                </div>

                {/* Scoreboard Duel */}
                <div
                  className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 ${
                    limMode ? 'py-4 xl:py-5' : 'py-5'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <p
                      className={`font-display font-extrabold text-[#09090B] leading-tight break-words ${
                        limMode ? 'text-base xl:text-lg' : 'text-sm sm:text-base'
                      }`}
                    >
                      {partita.squadraA}
                    </p>
                    <p
                      className={`font-mono font-semibold text-[#FF5500] ${
                        limMode ? 'text-xs xl:text-sm' : 'text-xs'
                      }`}
                    >
                      {partita.classeA}
                    </p>
                  </div>

                  <div className="flex flex-col items-center justify-center shrink-0 gap-1">
                    {partita.disciplina === 'Pallavolo' &&
                      partita.sets &&
                      partita.sets.length >= 2 && (
                        <span className="text-[10px] font-display font-extrabold uppercase tracking-wider text-zinc-500">
                          Set
                        </span>
                      )}
                    <div
                      className={`bg-[#09090B] text-white rounded-lg font-mono font-bold tabular-nums tracking-tight whitespace-nowrap ${
                        limMode ? 'px-3.5 py-2 text-xl xl:text-2xl' : 'px-3 py-2 text-lg sm:text-xl'
                      }`}
                    >
                      {partita.punteggioA} <span className="text-zinc-500">-</span> {partita.punteggioB}
                    </div>
                  </div>

                  <div className="min-w-0 text-right space-y-0.5">
                    <p
                      className={`font-display font-extrabold text-[#09090B] leading-tight break-words ${
                        limMode ? 'text-base xl:text-lg' : 'text-sm sm:text-base'
                      }`}
                    >
                      {partita.squadraB}
                    </p>
                    <p
                      className={`font-mono font-semibold text-[#FF5500] ${
                        limMode ? 'text-xs xl:text-sm' : 'text-xs'
                      }`}
                    >
                      {partita.classeB}
                    </p>
                  </div>
                </div>

                {partita.disciplina === 'Pallavolo' &&
                  partita.sets &&
                  partita.sets.length >= 2 && (
                    <div className="flex items-center justify-center flex-wrap gap-1.5 pb-3">
                      {partita.sets.map((s, idx) => {
                        const setNum = idx + 1;
                        const isActiveSet = isLive && (partita.setCorrente ?? 1) === setNum;
                        return (
                          <span
                            key={setNum}
                            className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold tabular-nums ${
                              isActiveSet
                                ? 'bg-[#FF5500] text-white'
                                : 'bg-[#F8FAFC] border border-zinc-200 text-zinc-700'
                            }`}
                          >
                            {setNum}° {s.a}-{s.b}
                          </span>
                        );
                      })}
                    </div>
                  )}

                {/* Bottom Schedule & Field */}
                <div
                  className={`pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2 text-zinc-500 ${
                    limMode ? 'text-xs xl:text-sm' : 'text-xs'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                      Giorno {partita.giorno} · {partita.oraInizio}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                      {partita.campo}
                    </span>
                  </div>
                  {partita.note && (
                    <span className="text-zinc-600 italic truncate max-w-full">
                      {partita.note}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
          )}

          {/* Olimpiadi Individual Races (A Persona — No Bracket) */}
          {filteredGareOlimpiadi.length > 0 && (() => {
            const overallStandings = computeOlimpiadiOverallStandings(filteredGareOlimpiadi);
            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#FF5500] shrink-0" />
                    <h3
                      className={`font-display font-extrabold text-[#09090B] ${
                        limMode ? 'text-base xl:text-lg' : 'text-sm sm:text-base'
                      }`}
                    >
                      Olimpiadi — Gare &amp; Vincitori Individuali (A Persona)
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-zinc-500 tabular-nums shrink-0 whitespace-nowrap">
                    {filteredGareOlimpiadi.length}{' '}
                    {filteredGareOlimpiadi.length === 1 ? 'gara' : 'gare'}
                  </span>
                </div>

                {overallStandings.length > 0 && (
                  <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-zinc-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Crown className="w-4 h-4 text-[#FF5500] shrink-0" />
                        <h4 className="font-display font-extrabold text-sm sm:text-base text-[#09090B]">
                          Classifica Generale Olimpiadi (Somma 5 Prove)
                        </h4>
                      </div>
                      <span className="font-mono text-[11px] text-zinc-500">
                        Base 0–25 + Bonus Tecnica
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                      {overallStandings.slice(0, 9).map((entry, idx) => (
                        <div
                          key={entry.key}
                          className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                            idx === 0 && entry.totalePunti > 0
                              ? 'bg-[#FFF7F2] border-[#FF5500]/50 font-bold'
                              : 'bg-[#F8FAFC] border-zinc-100'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-extrabold text-[#09090B] w-5 shrink-0">
                              {idx + 1}°
                            </span>
                            <div className="min-w-0">
                              <p className="font-display font-bold text-[#09090B] truncate">
                                {entry.nome}
                              </p>
                              <p className="font-mono text-[10px] text-zinc-500 truncate tabular-nums">
                                {entry.classe} · Base {entry.totaleBase} + Bonus {entry.totaleBonus}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono font-extrabold text-[#09090B] tabular-nums shrink-0">
                            {entry.totalePunti} pt
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              <div
                className={
                  limMode
                    ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
                    : 'grid grid-cols-1 md:grid-cols-2 gap-4'
                }
              >
                {filteredGareOlimpiadi.map((gara) => {
                  const isLive = gara.stato === 'live';
                  const isFinished = gara.stato === 'conclusa';
                  const ranked = sortAtletiClassifica(gara.atleti);

                  return (
                    <article
                      key={gara.id}
                      className={`rounded-xl border p-5 space-y-4 ${
                        isLive
                          ? 'surface-active-orange border-[#FF5500]/50'
                          : 'bg-white border-zinc-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-100">
                        <div className="min-w-0">
                          <p className="text-[11px] font-display font-bold uppercase tracking-wider text-[#FF5500]">
                            Olimpiadi · Individuale
                          </p>
                          <h4 className="font-display font-extrabold text-base text-[#09090B] truncate">
                            {gara.titolo}
                          </h4>
                        </div>
                        {isLive ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#FF5500] text-white text-[11px] font-display font-extrabold tracking-wider uppercase animate-pulse shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden="true" />
                            LIVE
                          </span>
                        ) : isFinished ? (
                          <span className="text-[11px] font-display font-bold uppercase tracking-wider text-zinc-500 shrink-0">
                            Conclusa
                          </span>
                        ) : (
                          <span className="text-[11px] font-display font-bold uppercase tracking-wider text-zinc-600 shrink-0">
                            In Programma
                          </span>
                        )}
                      </div>

                      {gara.vincitoreNome && (
                        <div className="rounded-xl bg-[#09090B] text-white px-4 py-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Crown className="w-4 h-4 text-[#FF7A00] shrink-0" />
                            <div className="min-w-0">
                              <p className="text-[10px] font-display font-bold uppercase tracking-wider text-[#FF7A00]">
                                Vincitore Individuale
                              </p>
                              <p className="font-display font-extrabold text-sm truncate">
                                {gara.vincitoreNome}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#FF5500] text-white shrink-0">
                            {gara.vincitoreClasse}
                          </span>
                        </div>
                      )}

                      {ranked.length > 0 && (
                        <div className="space-y-1.5">
                          {ranked.slice(0, 6).map((a, idx) => {
                            const isWinner = gara.vincitoreId === a.id;
                            return (
                              <div
                                key={a.id}
                                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs ${
                                  isWinner
                                    ? 'bg-[#FFF7F2] border border-[#FF5500]/40 font-bold'
                                    : 'bg-[#F8FAFC] border border-zinc-100'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-mono font-bold text-zinc-500 w-5 shrink-0">
                                    {idx + 1}°
                                  </span>
                                  <span className="font-display font-bold text-[#09090B] truncate">
                                    {a.nome}
                                  </span>
                                  <span className="font-mono text-[11px] text-[#FF5500] shrink-0">
                                    {a.classe}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 font-mono shrink-0 tabular-nums">
                                  {a.misura && (
                                    <span className="text-zinc-500">{a.misura}</span>
                                  )}
                                  {(typeof a.punteggioBase === 'number' ||
                                    typeof a.bonusTecnica === 'number') && (
                                    <span className="text-[10px] text-zinc-500 hidden sm:inline">
                                      ({a.punteggioBase ?? a.punteggio}+{a.bonusTecnica ?? 0})
                                    </span>
                                  )}
                                  <span className="font-extrabold text-[#09090B]">
                                    {a.punteggio} pt
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="pt-2 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                            Giorno {gara.giorno} · {gara.oraInizio}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                            {gara.campo}
                          </span>
                        </div>
                        {gara.note && (
                          <span className="text-zinc-600 italic truncate max-w-full">
                            {gara.note}
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
            );
          })()}
        </div>
      )}
    </section>
  );
});
