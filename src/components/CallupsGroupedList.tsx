import React, { useMemo } from 'react';
import { Bell, Clock, MapPin, ShieldCheck, Trophy } from 'lucide-react';
import type { ConvocazioneTorneo } from '../types';
import {
  getActivityLiveState,
  groupCallupsBySection,
  isSpecialCallupClausola,
} from '../utils/tournamentUtils';

interface CallupsGroupedListProps {
  callups: ConvocazioneTorneo[];
  nowHHMM?: string;
  limMode?: boolean;
  showClassTag?: boolean;
  emptyText?: string;
}

export const CallupsGroupedList: React.FC<CallupsGroupedListProps> = React.memo(
  ({
    callups,
    nowHHMM,
    limMode = false,
    showClassTag = false,
    emptyText = 'Nessuna convocazione registrata per questa classe.',
  }) => {
    const sections = useMemo(() => groupCallupsBySection(callups), [callups]);

    if (sections.length === 0) {
      return (
        <div
          className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-[#F8FAFC] px-4 text-center ${
            limMode ? 'py-8' : 'py-6'
          }`}
        >
          <Bell className={`${limMode ? 'h-7 w-7' : 'h-6 w-6'} text-zinc-300`} />
          <p className={`mt-2 text-zinc-500 ${limMode ? 'text-sm xl:text-base' : 'text-xs sm:text-sm'}`}>
            {emptyText}
          </p>
        </div>
      );
    }

    return (
      <div className={limMode ? 'space-y-2.5' : 'space-y-3'}>
        {sections.map((section) => {
          const isSpecial = section.kind === 'clausola';
          return (
            <section
              key={section.key}
              className={`overflow-hidden rounded-xl border bg-white ${
                isSpecial ? 'border-[#FF5500]/45' : 'border-zinc-200'
              }`}
            >
              <header
                className={`flex items-center justify-between gap-2 border-b px-3.5 ${
                  limMode ? 'py-1.5 xl:py-2' : 'py-2'
                } ${
                  isSpecial
                    ? 'border-[#FF5500]/20 bg-[#FFF7F2]'
                    : 'border-zinc-200/80 bg-[#F8FAFC]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {isSpecial ? (
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#FF5500]" />
                  ) : (
                    <Trophy className="h-4 w-4 shrink-0 text-[#FF5500]" />
                  )}
                  <h4
                    className={`truncate font-display font-extrabold tracking-tight ${
                      limMode ? 'text-sm xl:text-base' : 'text-xs sm:text-sm'
                    } ${isSpecial ? 'text-[#FF5500]' : 'text-[#09090B]'}`}
                  >
                    {section.title}
                  </h4>
                </div>
                <span
                  className={`shrink-0 rounded px-2 py-0.5 font-mono font-bold tabular-nums ${
                    limMode ? 'text-xs' : 'text-[11px]'
                  } ${
                    isSpecial
                      ? 'bg-[#FF5500] text-white'
                      : 'bg-[#09090B] text-white'
                  }`}
                >
                  {section.items.length}
                </span>
              </header>

              <ul className="divide-y divide-zinc-100">
                {section.items.map((conv) => {
                  const state = getActivityLiveState(
                    conv.oraInizio,
                    conv.oraFine,
                    nowHHMM
                  );
                  const isLive = state === 'in_corso';
                  const hasNote = Boolean(conv.note && conv.note.trim().length > 0);
                  const showTeamContext =
                    isSpecialCallupClausola(conv.clausola) &&
                    conv.squadraNome.trim().length > 0 &&
                    conv.squadraNome.trim().toLowerCase() !==
                      (conv.clausola ?? '').trim().toLowerCase();

                  return (
                    <li
                      key={conv.id}
                      className={`px-3.5 ${limMode ? 'py-1.5 xl:py-2' : 'py-2'} ${
                        isLive ? 'bg-[#FFF7F2]/80' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-display font-extrabold text-[#09090B] ${
                                limMode ? 'text-sm xl:text-base leading-snug' : 'text-sm'
                              }`}
                            >
                              {conv.studenteNome}
                            </span>
                            {showClassTag && (
                              <span className="rounded bg-[#09090B] px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">
                                {conv.classe}
                              </span>
                            )}
                            {isLive && (
                              <span className="inline-flex items-center gap-1 rounded bg-[#FF5500] px-1.5 py-0.5 font-display text-[10px] font-extrabold uppercase tracking-wider text-white">
                                In corso
                              </span>
                            )}
                          </div>

                          {(showTeamContext || hasNote) && (
                            <div
                              className={`mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 ${
                                limMode ? 'text-xs xl:text-[13px]' : 'text-xs'
                              } text-zinc-600`}
                            >
                              {showTeamContext && (
                                <span className="font-semibold text-zinc-700">
                                  {conv.disciplina} · {conv.squadraNome}
                                </span>
                              )}
                              {hasNote && (
                                <span className="text-zinc-500">
                                  {showTeamContext ? `· ${conv.note?.trim()}` : conv.note?.trim()}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div
                          className={`shrink-0 text-right ${
                            limMode ? 'text-xs xl:text-sm' : 'text-[11px] sm:text-xs'
                          }`}
                        >
                          <div className="inline-flex items-center gap-1 font-mono font-bold text-[#09090B] tabular-nums">
                            <Clock className="h-3 w-3 text-[#FF5500]" />
                            <span>
                              {conv.oraInizio}–{conv.oraFine}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-end gap-1 text-zinc-500">
                            <MapPin className="h-3 w-3 shrink-0 text-zinc-400" />
                            <span className="max-w-[160px] truncate">{conv.campo}</span>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    );
  }
);
