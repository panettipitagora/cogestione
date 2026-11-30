import React, { useMemo, useState } from 'react';
import { Award, Calendar, Crown, MapPin, Search, Trophy } from 'lucide-react';
import { DISCIPLINE, GIORNI_EVENTO, getSedeForClasse } from '../data/schoolData';
import type {
  Disciplina,
  GaraOlimpiadi,
  GiornoEvento,
  PartitaTorneo,
  SedeIstituto,
} from '../types';
import { sortAtletiClassifica } from '../utils/olimpiadiUtils';

interface LiveScoreboardProps {
  partite: PartitaTorneo[];
  olimpiadiGare?: GaraOlimpiadi[];
  sedeFilter?: '' | SedeIstituto;
  defaultDay?: GiornoEvento;
}

export const LiveScoreboard: React.FC<LiveScoreboardProps> = ({
  partite,
  olimpiadiGare = [],
  sedeFilter = '',
  defaultDay,
}) => {
  const [disciplinaFilter, setDisciplinaFilter] = useState<'Tutte' | Disciplina>('Tutte');
  const [giornoFilter, setGiornoFilter] = useState<'Tutti' | GiornoEvento>(
    defaultDay ?? 'Tutti'
  );
  const [searchQuery, setSearchQuery] = useState('');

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
    const q = searchQuery.trim().toLowerCase();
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
  }, [sedeScopedPartite, disciplinaFilter, giornoFilter, searchQuery]);

  const filteredGareOlimpiadi = useMemo(() => {
    if (disciplinaFilter !== 'Tutte' && disciplinaFilter !== 'Olimpiadi') return [];
    const q = searchQuery.trim().toLowerCase();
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
  }, [olimpiadiGare, disciplinaFilter, giornoFilter, sedeFilter, searchQuery]);

  const liveCount = useMemo(
    () =>
      sedeScopedPartite.filter((p) => p.stato === 'live').length +
      olimpiadiGare.filter((g) => g.stato === 'live').length,
    [sedeScopedPartite, olimpiadiGare]
  );

  const totalVisibleItems = filteredPartite.length + filteredGareOlimpiadi.length;

  return (
    <section className="space-y-6" aria-label="Risultati Real-Time Tornei">
      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setDisciplinaFilter('Tutte')}
              className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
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
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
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
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs sm:text-sm text-[#09090B] placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF5500]"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 pt-2 border-t border-zinc-100">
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
          <span className="font-mono tabular-nums">
            {liveCount > 0 ? `${liveCount} in diretta ora` : 'Nessun match live in questo momento'}
          </span>
        </div>
      </div>

      {/* Matches & Olimpiadi Grid */}
      {totalVisibleItems === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center space-y-2">
          <Trophy className="w-8 h-8 text-zinc-300 mx-auto" />
          <p className="font-display font-bold text-[#09090B]">
            Nessuna partita o gara trovata con questi filtri
          </p>
          <p className="text-sm text-zinc-500">
            Prova a cambiare disciplina, giorno oppure azzera la ricerca.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredPartite.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPartite.map((partita) => {
            const isLive = partita.stato === 'live';
            const isFinished = partita.stato === 'conclusa';

            return (
              <article
                key={partita.id}
                className={`rounded-xl border p-5 transition-colors ${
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
                <div className="py-5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-display font-extrabold text-sm sm:text-base text-[#09090B] leading-tight break-words">
                      {partita.squadraA}
                    </p>
                    <p className="text-xs font-mono font-semibold text-[#FF5500]">
                      {partita.classeA}
                    </p>
                  </div>

                  <div className="flex items-center justify-center shrink-0">
                    <div className="bg-[#09090B] text-white rounded-lg px-3 py-2 font-mono text-lg sm:text-xl font-bold tabular-nums tracking-tight whitespace-nowrap">
                      {partita.punteggioA} <span className="text-zinc-500">-</span> {partita.punteggioB}
                    </div>
                  </div>

                  <div className="min-w-0 text-right space-y-0.5">
                    <p className="font-display font-extrabold text-sm sm:text-base text-[#09090B] leading-tight break-words">
                      {partita.squadraB}
                    </p>
                    <p className="text-xs font-mono font-semibold text-[#FF5500]">
                      {partita.classeB}
                    </p>
                  </div>
                </div>

                {/* Bottom Schedule & Field */}
                <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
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
          {filteredGareOlimpiadi.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#FF5500] shrink-0" />
                  <h3 className="font-display font-extrabold text-sm sm:text-base text-[#09090B]">
                    Olimpiadi — Gare &amp; Vincitori Individuali (A Persona)
                  </h3>
                </div>
                <span className="font-mono text-xs text-zinc-500 tabular-nums shrink-0 whitespace-nowrap">
                  {filteredGareOlimpiadi.length}{' '}
                  {filteredGareOlimpiadi.length === 1 ? 'gara' : 'gare'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
          )}
        </div>
      )}
    </section>
  );
};
