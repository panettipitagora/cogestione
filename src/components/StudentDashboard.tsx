import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  Clock,
  ExternalLink,
  FileText,
  Film,
  GitBranch,
  Info,
  MapPin,
  Trophy,
  Users,
} from 'lucide-react';
import { getActivityDescription, WEEK_EXTRA_DAYS } from '../data/officialCalendars';
import { GIORNI_EVENTO, getSedeForClasse } from '../data/schoolData';
import { resolveCineforumDriveUrl } from '../utils/eventConfigUtils';
import type {
  AttivitaClasse,
  ConvocazioneTorneo,
  GaraOlimpiadi,
  GiornoEvento,
  PartitaTorneo,
  SquadraTorneo,
  TabelloneTorneo,
  UserProfile,
} from '../types';
import {
  getActivityColorMeta,
  getActivityLiveState,
  sortByStartTime,
} from '../utils/tournamentUtils';
import { ActivityColorLegend, ClassDisciplinaryBanner } from './ActivityColorLegend';
import { CallupsGroupedList } from './CallupsGroupedList';

const LiveScoreboard = lazy(() =>
  import('./LiveScoreboard').then((m) => ({ default: m.LiveScoreboard }))
);
const TournamentBracketView = lazy(() =>
  import('./TournamentBracketView').then((m) => ({ default: m.TournamentBracketView }))
);

const TabLoadingFallback = () => (
  <div className="bg-white border border-zinc-200 rounded-xl p-10 flex items-center justify-center">
    <div className="w-6 h-6 rounded-full border-2 border-[#FF5500] border-t-transparent animate-spin" />
  </div>
);

interface StudentDashboardProps {
  user: UserProfile;
  attivita: AttivitaClasse[];
  convocazioni: ConvocazioneTorneo[];
  partite: PartitaTorneo[];
  squadre?: SquadraTorneo[];
  tabelloni?: TabelloneTorneo[];
  olimpiadiGare?: GaraOlimpiadi[];
  defaultDay?: GiornoEvento;
  cineforumDriveUrl?: string;
  onOpenRegulations: () => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  user,
  attivita,
  convocazioni,
  partite,
  squadre = [],
  tabelloni = [],
  olimpiadiGare = [],
  defaultDay = 1,
  cineforumDriveUrl,
  onOpenRegulations,
}) => {
  const [activeTab, setActiveTab] = useState<'classe' | 'tornei' | 'tabellone'>('classe');
  const [selectedDay, setSelectedDay] = useState<GiornoEvento>(defaultDay);
  const [expandedActivities, setExpandedActivities] = useState<Record<string, boolean>>({});
  const driveUrl = resolveCineforumDriveUrl(cineforumDriveUrl);

  React.useEffect(() => {
    setSelectedDay(defaultDay);
  }, [defaultDay]);

  const userSede = user.sede || (user.classe ? getSedeForClasse(user.classe) : '');

  const classActivities = useMemo(() => {
    const matching = attivita.filter(
      (item) => item.giorno === selectedDay && item.classi.includes(user.classe)
    );
    return sortByStartTime(matching);
  }, [attivita, selectedDay, user.classe]);

  const classCallups = useMemo(() => {
    const matching = convocazioni.filter(
      (item) => item.giorno === selectedDay && item.classe === user.classe
    );
    return sortByStartTime(matching);
  }, [convocazioni, selectedDay, user.classe]);

  return (
    <div className="space-y-6">
      {/* Student Profile Header */}
      <section className="hero-encore-gradient rounded-2xl p-6 sm:p-8 text-white">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5">
          <div className="space-y-2.5">
            <p className="text-xs font-display font-bold uppercase tracking-widest text-[#FF7A00]">
              Area Studente · Tre Giorni di Cultura e Sport
            </p>
            <h1 className="font-display text-2xl md:text-3xl font-extrabold tracking-tight">
              {user.displayName}
            </h1>
            <div className="flex flex-wrap items-center gap-2.5">
              {userSede && (
                <span className="inline-flex items-center px-3 py-1 rounded-md bg-white/15 border border-white/20 text-white font-display text-xs font-extrabold tracking-wider uppercase">
                  Sede {userSede}
                </span>
              )}
              <span className="inline-flex items-center px-3 py-1 rounded-md bg-[#FF5500] text-white font-mono text-xs font-bold tracking-wide">
                {user.classe}
              </span>
              <span className="text-xs font-mono text-zinc-300">
                {user.email}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {driveUrl && (
              <a
                href={driveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] text-xs sm:text-sm font-display font-bold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Film className="w-4 h-4 shrink-0" />
                <span>Cineforum in Classe</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            )}
            <button
              type="button"
              onClick={onOpenRegulations}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#FF7A00]" />
              <span>Regolamenti Ufficiali PDF</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Dashboard Tabs */}
      <div className="grid grid-cols-3 sm:flex sm:items-center gap-1.5 sm:gap-2 border-b border-zinc-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('classe')}
          className={`inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2 sm:px-4 py-2.5 rounded-xl text-[11px] sm:text-sm font-display font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'classe'
              ? 'bg-[#09090B] text-white'
              : 'bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF5500] shrink-0" />
          <span className="truncate">Classe</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tornei')}
          className={`inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2 sm:px-4 py-2.5 rounded-xl text-[11px] sm:text-sm font-display font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'tornei'
              ? 'bg-[#09090B] text-white'
              : 'bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50'
          }`}
        >
          <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF5500] shrink-0" />
          <span className="truncate">Risultati Live</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tabellone')}
          className={`inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2 sm:px-4 py-2.5 rounded-xl text-[11px] sm:text-sm font-display font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'tabellone'
              ? 'bg-[#09090B] text-white'
              : 'bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF5500] shrink-0" />
          <span className="truncate">Tabellone</span>
        </button>
      </div>

      {activeTab === 'classe' ? (
        <div className="space-y-6">
          {/* Day Selector */}
          <div className="grid grid-cols-3 gap-3">
            {GIORNI_EVENTO.map((g) => {
              const active = selectedDay === g.value;
              return (
                <button
                  key={g.value}
                  type="button"
                  onClick={() => setSelectedDay(g.value)}
                  className={`p-3.5 sm:p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'surface-active-orange border-[#FF5500]'
                      : 'bg-white border-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  <p
                    className={`font-display text-sm sm:text-base font-extrabold ${
                      active ? 'text-[#FF5500]' : 'text-[#09090B]'
                    }`}
                  >
                    {g.label}
                  </p>
                  <p className="text-xs text-zinc-500 mt-0.5 hidden sm:block">
                    {g.dateHint}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Programma della Classe */}
            <section className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="space-y-2.5 pb-3 border-b border-zinc-100">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-extrabold tracking-tight text-[#09090B]">
                      Programma Classe {user.classe}
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Attività culturali e didattiche del Giorno {selectedDay}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-zinc-500 tabular-nums shrink-0">
                    {classActivities.length} attività
                  </span>
                </div>
                <ActivityColorLegend />
              </div>

              <ClassDisciplinaryBanner classe={user.classe} />

              <div className="rounded-xl border border-zinc-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-zinc-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
                <span>
                  <strong className="text-[#09090B]">{WEEK_EXTRA_DAYS.mercoledi16.label}:</strong>{' '}
                  {userSede === 'Pitagora'
                    ? WEEK_EXTRA_DAYS.mercoledi16.pitagora
                    : WEEK_EXTRA_DAYS.mercoledi16.panetti}
                </span>
                <span>
                  <strong className="text-[#09090B]">{WEEK_EXTRA_DAYS.martedi22.label}:</strong>{' '}
                  {WEEK_EXTRA_DAYS.martedi22.panetti}
                </span>
              </div>

              {classActivities.length === 0 ? (
                <div className="py-8 text-center text-sm text-zinc-500">
                  Nessuna attività programmata per la classe {user.classe} nel Giorno {selectedDay}.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {classActivities.map((act) => {
                    const liveState = getActivityLiveState(act.oraInizio, act.oraFine);
                    const colorMeta = getActivityColorMeta(act.tipoAttivita, act.colore);
                    const ruleSpec = getActivityDescription(act.titolo, act.tipoAttivita);
                    const isExpanded = Boolean(expandedActivities[act.id]);
                    return (
                      <article
                        key={act.id}
                        className={`content-auto-row p-4 rounded-xl border space-y-1.5 transition-colors hover:border-[#09090B]/30 ${colorMeta.cardClass} ${
                          liveState === 'in_corso' ? 'ring-2 ring-[#FF5500] border-[#FF5500]' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-extrabold text-[#09090B] tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-[#FF5500]" />
                              {act.oraInizio}–{act.oraFine}
                            </span>
                            {act.tipoAttivita && (
                              <span
                                className={`text-[10px] font-display font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border ${colorMeta.badgeClass}`}
                              >
                                {act.tipoAttivita}
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-[11px] font-display font-bold uppercase tracking-wider shrink-0 ${
                              liveState === 'in_corso'
                                ? 'text-[#FF5500]'
                                : 'text-zinc-600'
                            }`}
                          >
                            {liveState === 'in_corso'
                              ? 'In corso ora'
                              : liveState === 'conclusa'
                              ? 'Terminata'
                              : 'In programma'}
                          </span>
                        </div>
                        <h3 className="font-display font-extrabold text-base text-[#09090B] leading-snug">
                          {act.titolo}
                        </h3>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-zinc-700 font-medium flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                            <span>{act.luogo}</span>
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {driveUrl && ruleSpec?.titolo === 'Cineforum in Classe' && (
                              <a
                                href={driveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-display font-bold text-white bg-[#FF5500] hover:bg-[#FF7A00] rounded-lg px-2.5 py-1 transition-colors"
                              >
                                <Film className="w-3 h-3 shrink-0" />
                                <span>Cineforum in Classe</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            )}
                            {ruleSpec && (
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setExpandedActivities((prev) => ({
                                    ...prev,
                                    [act.id]: !prev[act.id],
                                  }))
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-display font-bold text-[#09090B] hover:text-[#FF5500] bg-white/80 border border-zinc-300/80 rounded-lg px-2 py-1 cursor-pointer"
                              >
                                <Info className="w-3 h-3 text-[#FF5500]" />
                                <span>Come funziona</span>
                                <ChevronDown
                                  className={`w-3 h-3 transition-transform ${
                                    isExpanded ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>
                            )}
                          </div>
                        </div>
                        {act.note && (
                          <p className="text-xs text-zinc-600 leading-relaxed">
                            {act.note}
                          </p>
                        )}
                        {ruleSpec && isExpanded && (
                          <div className="mt-1.5 rounded-lg bg-white/90 border border-zinc-200 px-3 py-2 text-xs text-zinc-700 leading-relaxed">
                            <strong className="font-display text-[#09090B]">{ruleSpec.titolo}:</strong>{' '}
                            {ruleSpec.descrizione}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Convocazioni Tornei della Classe */}
            <section className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-100">
                <div>
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-[#09090B]">
                    Convocazioni Tornei ({user.classe})
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Compagni impegnati nei tornei — Giorno {selectedDay}
                  </p>
                </div>
                <Users className="w-4 h-4 text-[#FF5500] shrink-0" />
              </div>

              <CallupsGroupedList
                callups={classCallups}
                emptyText={`Nessuno studente della ${user.classe} risulta convocato nei tornei o ruoli per il Giorno ${selectedDay}.`}
              />
            </section>
          </div>
        </div>
      ) : activeTab === 'tornei' ? (
        <Suspense fallback={<TabLoadingFallback />}>
          <LiveScoreboard
            partite={partite}
            olimpiadiGare={olimpiadiGare}
            sedeFilter={userSede}
            defaultDay={defaultDay}
          />
        </Suspense>
      ) : (
        <Suspense fallback={<TabLoadingFallback />}>
          <TournamentBracketView
            tabelloni={tabelloni}
            squadre={squadre}
            highlightClasse={user.classe}
          />
        </Suspense>
      )}
    </div>
  );
};
