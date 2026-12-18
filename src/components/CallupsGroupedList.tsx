import React, { useMemo } from 'react';
import { Bell, Clock, MapPin, ShieldCheck, Trophy } from 'lucide-react';
import type { ConvocazioneTorneo } from '../types';
import {
  formatCallupTimeLabel,
  getCallupLiveState,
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
      <div className={limMode ? 'space-y-2' : 'space-y-2.5'}>
        {sections.map((section) => {
          const isRep = section.clausola === 'Rappresentante di Istituto';
          const isSpecial = section.kind === 'clausola';
          const isVenue = Boolean(section.isVenue);
          const isCompactTournament = !isSpecial && !isVenue;

          const firstCampo = section.items[0]?.campo?.trim() ?? '';
          const hasUniformCampo =
            isCompactTournament &&
            firstCampo.length > 0 &&
            section.items.every((item) => item.campo.trim() === firstCampo);

          return (
            <section
              key={section.key}
              className={`overflow-hidden bg-white ${
                isRep
                  ? 'rounded-xl border border-red-500/60'
                  : isSpecial
                  ? 'rounded-xl border border-[#FF5500]/45'
                  : isCompactTournament
                  ? 'rounded-lg border border-zinc-200/80'
                  : 'rounded-xl border border-zinc-200'
              }`}
            >
              <header
                className={`flex items-center justify-between gap-2 border-b ${
                  isCompactTournament
                    ? 'border-zinc-200/70 bg-zinc-50/90 px-2.5 sm:px-3 py-1'
                    : limMode
                    ? 'px-3.5 py-1.5 lg:py-2'
                    : 'px-3.5 py-2'
                } ${
                  isRep
                    ? 'border-red-200/80 bg-red-50'
                    : isSpecial
                    ? 'border-[#FF5500]/20 bg-[#FFF7F2]'
                    : !isCompactTournament
                    ? 'border-zinc-200/80 bg-[#F8FAFC]'
                    : ''
                }`}
              >
                <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                  {isSpecial ? (
                    <ShieldCheck
                      className={`h-4 w-4 shrink-0 ${
                        isRep ? 'text-red-600' : 'text-[#FF5500]'
                      }`}
                    />
                  ) : isVenue ? (
                    <MapPin className="h-4 w-4 shrink-0 text-[#FF5500]" />
                  ) : (
                    <Trophy className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  )}
                  <h4
                    className={`truncate tracking-tight ${
                      isCompactTournament
                        ? 'font-sans font-bold text-zinc-700 text-[11px] xl:text-xs'
                        : `font-display font-extrabold ${
                            limMode ? 'text-sm lg:text-base' : 'text-xs sm:text-sm'
                          } ${
                            isRep
                              ? 'text-red-700'
                              : isSpecial
                              ? 'text-[#FF5500]'
                              : 'text-[#09090B]'
                          }`
                    }`}
                  >
                    {section.title}
                  </h4>
                  {hasUniformCampo && (
                    <span className="hidden sm:inline-flex items-center gap-0.5 truncate text-[10px] font-medium text-zinc-500">
                      <span>·</span>
                      <span className="truncate">{firstCampo}</span>
                    </span>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded font-mono font-bold tabular-nums ${
                    isCompactTournament
                      ? 'bg-zinc-200 px-1.5 py-0 text-[10px] text-zinc-700'
                      : `${limMode ? 'text-xs' : 'text-[11px]'} px-2 py-0.5 ${
                          isRep
                            ? 'bg-red-600 text-white'
                            : isSpecial
                            ? 'bg-[#FF5500] text-white'
                            : 'bg-[#09090B] text-white'
                        }`
                  }`}
                >
                  {section.items.length}
                </span>
              </header>

              <ul
                className={
                  isCompactTournament
                    ? 'divide-y divide-zinc-100/80'
                    : 'divide-y divide-zinc-100'
                }
              >
                {section.items.map((conv) => {
                  const isAllDay = Boolean(conv.tuttoIlGiorno);
                  const state = getCallupLiveState(conv, nowHHMM);
                  const isLive = state === 'in_corso';
                  const noteText = conv.note?.trim() ?? '';
                  const hasNote = noteText.length > 0;
                  const showTeamContext =
                    isSpecialCallupClausola(conv.clausola) &&
                    conv.squadraNome.trim().length > 0 &&
                    conv.squadraNome.trim().toLowerCase() !==
                      (conv.clausola ?? '').trim().toLowerCase();
                  const duplicateDisciplinaTeam =
                    conv.disciplina.trim().toLowerCase() ===
                    conv.squadraNome.trim().toLowerCase();
                  const hideRedundantCampo =
                    (isVenue &&
                      conv.campo.trim().toLowerCase() ===
                        conv.disciplina.trim().toLowerCase()) ||
                    hasUniformCampo;

                  if (isCompactTournament) {
                    return (
                      <li
                        key={conv.id}
                        className={`content-auto-row px-2.5 sm:px-3 ${
                          limMode ? 'py-0.5 xl:py-1' : 'py-1'
                        } ${isLive && !isAllDay ? 'bg-zinc-50/60' : 'bg-white'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`font-sans font-semibold text-zinc-800 ${
                                limMode ? 'text-[11px] xl:text-xs leading-tight' : 'text-xs'
                              }`}
                            >
                              {conv.studenteNome}
                            </span>
                            {showClassTag && (
                              <span className="rounded bg-zinc-700 px-1 py-0 font-mono text-[10px] font-bold text-white">
                                {conv.classe}
                              </span>
                            )}
                            {hasNote && (
                              <span className="rounded bg-zinc-100 px-1.5 py-0 text-[10px] font-medium text-zinc-600 truncate max-w-[190px]">
                                {noteText}
                              </span>
                            )}
                          </div>

                          <div className="shrink-0 flex items-center gap-2 text-right">
                            {!hideRedundantCampo && conv.campo.trim().length > 0 && (
                              <span className="hidden sm:inline truncate max-w-[120px] text-[10px] text-zinc-400">
                                {conv.campo}
                              </span>
                            )}
                            <span
                              className={`font-mono font-medium tabular-nums ${
                                limMode ? 'text-[10px] xl:text-[11px]' : 'text-[10px]'
                              } text-zinc-500`}
                            >
                              {formatCallupTimeLabel(conv)}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  }

                  return (
                    <li
                      key={conv.id}
                      className={`content-auto-row px-3.5 ${limMode ? 'py-1.5 xl:py-2' : 'py-2'} ${
                        isLive && !isAllDay ? 'bg-[#FFF7F2]/80' : isAllDay ? 'bg-[#FFF7F2]/35' : 'bg-white'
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
                            {isLive && !isAllDay && (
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
                                  {duplicateDisciplinaTeam
                                    ? conv.disciplina
                                    : `${conv.disciplina} · ${conv.squadraNome}`}
                                </span>
                              )}
                              {hasNote && (
                                <span className="text-zinc-500">
                                  {showTeamContext ? `· ${noteText}` : noteText}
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
                          <div
                            className={`inline-flex items-center gap-1 font-mono font-bold tabular-nums ${
                              isAllDay ? 'text-[#FF5500]' : 'text-[#09090B]'
                            }`}
                          >
                            <Clock className="h-3 w-3 shrink-0 text-[#FF5500]" />
                            <span>{formatCallupTimeLabel(conv)}</span>
                          </div>
                          {!hideRedundantCampo && conv.campo.trim().length > 0 && (
                            <div className="mt-0.5 flex items-center justify-end gap-1 text-zinc-500">
                              <MapPin className="h-3 w-3 shrink-0 text-zinc-400" />
                              <span className="max-w-[160px] truncate">{conv.campo}</span>
                            </div>
                          )}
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
