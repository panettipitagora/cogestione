import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Film,
  FlaskConical,
  GitBranch,
  MapPin,
  Monitor,
  Search,
  Trophy,
  Users,
} from 'lucide-react';
import {
  CLASSI_ISTITUTO,
  GIORNI_EVENTO,
  getClassesForSede,
  getSedeForClasse,
} from '../data/schoolData';
import type {
  AttivitaClasse,
  ConvocazioneTorneo,
  GaraOlimpiadi,
  GiornoEvento,
  ImpostazioniEvento,
  PartitaTorneo,
  SedeIstituto,
  SquadraTorneo,
  StatoEvento,
  TabelloneTorneo,
} from '../types';
import {
  resolveActiveEventDay,
  resolveStatoEvento,
  sanitizeExternalUrl,
} from '../utils/eventConfigUtils';
import { formatLimClassSlug } from '../utils/limRouteUtils';
import {
  formatStudentCallupSummary,
  getActivityLiveState,
  getActivityPastelClass,
  sortByStartTime,
} from '../utils/tournamentUtils';
import { ListaLogoSlot } from './BrandLogo';
import { LiveScoreboard } from './LiveScoreboard';
import { PWAInstallButton } from './PWAInstallButton';
import { TournamentBracketView } from './TournamentBracketView';
import { UrgentBanner } from './UrgentBanner';

interface LimKioskViewProps {
  limClass: string | null;
  isLabMode?: boolean;
  impostazioni: ImpostazioniEvento;
  attivita: AttivitaClasse[];
  convocazioni: ConvocazioneTorneo[];
  partite: PartitaTorneo[];
  squadre?: SquadraTorneo[];
  tabelloni?: TabelloneTorneo[];
  olimpiadiGare?: GaraOlimpiadi[];
  onSelectLimClass: (classe: string) => void;
  onSelectLimLab?: () => void;
}

export const LimKioskView: React.FC<LimKioskViewProps> = ({
  limClass,
  isLabMode = false,
  impostazioni,
  attivita,
  convocazioni,
  partite,
  squadre = [],
  tabelloni = [],
  olimpiadiGare = [],
  onSelectLimClass,
  onSelectLimLab,
}) => {
  const [setupSede, setSetupSede] = useState<SedeIstituto>('Panetti');
  const [limTab, setLimTab] = useState<'classe' | 'tornei' | 'tabellone'>('classe');
  const [selectedLabClass, setSelectedLabClass] = useState<string | null>(null);
  const [labPickerOpen, setLabPickerOpen] = useState<boolean>(true);
  const [labSearch, setLabSearch] = useState<string>('');
  const [labSedeFilter, setLabSedeFilter] = useState<'Tutte' | SedeIstituto>('Tutte');

  const statoEvento: StatoEvento = resolveStatoEvento(impostazioni.giornoEvento);
  const activeEventDay: GiornoEvento = resolveActiveEventDay(statoEvento);
  const [selectedDay, setSelectedDay] = useState<GiornoEvento>(activeEventDay);

  useEffect(() => {
    setSelectedDay(activeEventDay);
  }, [activeEventDay]);

  const driveUrl = sanitizeExternalUrl(impostazioni.cineforumDriveUrl);
  const activeClass = isLabMode ? selectedLabClass : limClass;
  const liveSchoolMatchesCount = useMemo(
    () =>
      partite.filter((m) => m.stato === 'live').length +
      olimpiadiGare.filter((g) => g.stato === 'live').length,
    [partite, olimpiadiGare]
  );

  const setupClasses = useMemo(
    () => getClassesForSede(setupSede),
    [setupSede]
  );

  const labFilteredClasses = useMemo(() => {
    const q = labSearch.trim().toLowerCase();
    return CLASSI_ISTITUTO.filter((cls) => {
      if (labSedeFilter !== 'Tutte' && getSedeForClasse(cls) !== labSedeFilter) {
        return false;
      }
      if (q && !cls.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [labSearch, labSedeFilter]);

  const classActivities = useMemo(() => {
    if (!activeClass) return [];
    return sortByStartTime(
      attivita.filter(
        (item) => item.giorno === selectedDay && item.classi.includes(activeClass)
      )
    );
  }, [attivita, selectedDay, activeClass]);

  const classCallups = useMemo(() => {
    if (!activeClass) return [];
    return sortByStartTime(
      convocazioni.filter(
        (item) => item.giorno === selectedDay && item.classe === activeClass
      )
    );
  }, [convocazioni, selectedDay, activeClass]);

  const classMatches = useMemo(() => {
    if (!activeClass) return [];
    return sortByStartTime(
      partite.filter(
        (p) =>
          p.giorno === selectedDay &&
          (p.classeA === activeClass || p.classeB === activeClass)
      )
    );
  }, [partite, selectedDay, activeClass]);

  // Step 1: Configurator (/cogestione/staff) when neither a fixed class nor Lab Mode is selected yet
  if (!limClass && !isLabMode) {
    return (
      <div className="min-h-[100dvh] bg-[#F8FAFC] flex flex-col justify-center px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="max-w-4xl w-full mx-auto space-y-6">
          <section className="hero-encore-gradient rounded-2xl p-6 sm:p-8 text-white space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <ListaLogoSlot />
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#FF5500] text-white text-[11px] font-display font-extrabold tracking-wider uppercase">
                <Monitor className="w-3.5 h-3.5" />
                <span>LISTA 1 EN-CORE · SETUP LIM</span>
              </span>
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
                Tre Giorni di Cultura e Sport
              </h1>
              <p className="text-sm sm:text-base text-zinc-300 max-w-2xl leading-relaxed">
                Seleziona la classe di quest&apos;aula per bloccare la schermata LIM senza login (es.{' '}
                <span className="font-mono text-[#FF7A00]">/staff/1G</span>), oppure attiva la{' '}
                <strong className="text-white">Modalità Laboratorio</strong> se nella stanza ruotano classi diverse.
              </p>
            </div>
          </section>

          {onSelectLimLab && (
            <section className="bg-white border-2 border-[#FF5500]/35 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#FFF7F2] border border-[#FF5500]/25 text-[#FF5500] flex items-center justify-center shrink-0">
                  <FlaskConical className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base sm:text-lg font-extrabold text-[#09090B]">
                      Modalità Laboratorio (Cambio Classe Libero)
                    </h2>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-zinc-100 text-zinc-600">
                      /staff/laboratorio
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                    Per i laboratori dove si alternano gruppi e classi: tutte le classi Panetti e Pitagora insieme, cambiabili in qualsiasi momento senza accesso.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onSelectLimLab}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display text-xs sm:text-sm font-extrabold tracking-wide uppercase transition-colors shrink-0 cursor-pointer"
              >
                Attiva Modalità Laboratorio
              </button>
            </section>
          )}

          <section className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-zinc-100">
              <div>
                <h2 className="font-display text-lg font-extrabold text-[#09090B]">
                  1. Oppure Scegli Sede e Classe Permanente
                </h2>
                <p className="text-xs text-zinc-500">
                  La LIM mostrerà esclusivamente programmi, convocazioni e Cineforum per la classe scelta.
                </p>
              </div>

              <div className="inline-flex p-1 rounded-xl bg-zinc-100 border border-zinc-200 self-start sm:self-auto">
                {(['Panetti', 'Pitagora'] as SedeIstituto[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSetupSede(s)}
                    className={`px-4 py-2 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer ${
                      setupSede === s
                        ? 'bg-[#09090B] text-white'
                        : 'text-zinc-600 hover:text-[#09090B]'
                    }`}
                  >
                    Sede {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
              {setupClasses.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => onSelectLimClass(cls)}
                  className="min-h-[54px] px-3 py-2.5 rounded-xl border border-zinc-200 bg-[#F8FAFC] hover:border-[#FF5500] hover:bg-[#FFF7F2] text-center transition-colors cursor-pointer group"
                >
                  <span className="block font-display font-extrabold text-sm sm:text-base text-[#09090B] group-hover:text-[#FF5500]">
                    {cls}
                  </span>
                  <span className="block font-mono text-[10px] text-zinc-400 group-hover:text-zinc-600 truncate">
                    /staff/{formatLimClassSlug(cls)}
                  </span>
                </button>
              ))}
            </div>

            <div className="bg-[#F8FAFC] border border-zinc-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-xs text-zinc-600 space-y-0.5">
                <p className="font-display font-bold text-[#09090B]">
                  2. Come salvare la scorciatoia permanente sulla LIM
                </p>
                <p>
                  Dopo aver aperto la classe o la Modalità Laboratorio, usa{' '}
                  <strong>Menu Browser → Aggiungi alla schermata Home / Crea scorciatoia</strong>: si aprirà sempre direttamente quella schermata senza barre o login.
                </p>
              </div>
              <PWAInstallButton compact label="Salva sulla Home" />
            </div>
          </section>
        </div>
      </div>
    );
  }

  const activeClassSede = activeClass ? getSedeForClasse(activeClass) : null;

  // Respect State 0 (Stay Tuned) on all LIM screens too
  if (statoEvento === 0) {
    return (
      <div className="min-h-[100dvh] w-full hero-encore-gradient text-white flex flex-col justify-between px-5 sm:px-8 py-8 sm:py-10">
        <div className="h-4" aria-hidden="true" />
        <main className="flex-1 flex flex-col items-center justify-center text-center max-w-2xl mx-auto w-full space-y-6">
          <div className="flex justify-center">
            <ListaLogoSlot />
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-display font-bold uppercase tracking-widest text-[#FF7A00]">
            <span>Lista 1 EN-CORE · Cogestione Platform</span>
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-balance">
              Stay Tuned
            </h1>

            <div
              className="flex items-center justify-center gap-2.5 py-1"
              aria-hidden="true"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF5500] stay-tuned-dot-1" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF7A00] stay-tuned-dot-2" />
              <span className="w-2.5 h-2.5 rounded-full bg-white stay-tuned-dot-3" />
            </div>

            <p className="text-sm sm:text-lg font-medium text-zinc-200 max-w-lg mx-auto leading-relaxed">
              {isLabMode ? (
                <>
                  Stiamo preparando programmi, tornei e attività. A breve tutte le classi saranno consultabili su questo{' '}
                  <strong className="font-mono text-[#FF7A00]">Laboratorio</strong>.
                </>
              ) : (
                <>
                  Stiamo preparando programmi, tornei e attività. A breve il programma della classe{' '}
                  <strong className="font-mono text-[#FF7A00]">{activeClass}</strong> sarà online.
                </>
              )}
            </p>
          </div>
        </main>
        <div className="text-center text-[11px] font-mono text-zinc-400/80">
          {isLabMode ? 'Modalità Laboratorio' : `Classe ${activeClass}`} · Lista 1 EN-CORE
        </div>
      </div>
    );
  }

  // Respect State 4 (Assemblea Today) on LIM screens too, with Cineforum CTA
  if (statoEvento === 4) {
    return (
      <div className="min-h-[100dvh] w-full hero-encore-gradient text-white flex flex-col justify-center px-5 sm:px-8 py-10">
        <main className="max-w-2xl mx-auto w-full text-center space-y-6">
          <div className="flex justify-center">
            <ListaLogoSlot />
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-display font-bold uppercase tracking-widest text-[#FF7A00]">
            <span>
              Lista 1 EN-CORE · {isLabMode ? 'Modalità Laboratorio' : `Classe ${activeClass}`}
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-balance">
              Assemblea di Istituto Today
            </h1>

            <div
              className="flex items-center justify-center gap-2.5 py-1"
              aria-hidden="true"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF5500] stay-tuned-dot-1" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF7A00] stay-tuned-dot-2" />
              <span className="w-2.5 h-2.5 rounded-full bg-white stay-tuned-dot-3" />
            </div>

            <p className="text-base sm:text-xl font-medium text-zinc-200 max-w-xl mx-auto leading-relaxed">
              Da domani partono le vacanze!
            </p>
          </div>

          <div className="pt-2 max-w-md mx-auto w-full">
            {driveUrl ? (
              <a
                href={driveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[60px] px-6 py-4 rounded-2xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-extrabold text-base sm:text-lg flex items-center justify-between gap-3 transition-colors shadow-sm"
              >
                <span className="inline-flex items-center gap-3 text-left">
                  <Film className="w-6 h-6 shrink-0" />
                  <span>
                    <span className="block leading-tight">Cineforum in Classe</span>
                    <span className="block text-[11px] font-sans font-medium text-white/90">
                      Apri i film su Google Drive — accessibile senza accesso
                    </span>
                  </span>
                </span>
                <ExternalLink className="w-5 h-5 shrink-0" />
              </a>
            ) : (
              <div className="w-full min-h-[56px] px-5 py-3.5 rounded-2xl bg-white/10 border border-white/15 text-zinc-300 text-sm flex items-center justify-center gap-2">
                <Film className="w-4 h-4 text-[#FF7A00]" />
                <span>Cineforum in Classe — link Google Drive in aggiornamento</span>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // Active Days (1, 2, 3): Clean, bar-free LIM Class View (locked to `limClass`, OR dynamically switchable in Lab Mode)
  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F8FAFC]">
      <UrgentBanner impostazioni={impostazioni} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
        {/* Clean LIM Hero Card (No navbar above, No footer, Lista 1 Style) */}
        <section className="hero-encore-gradient rounded-2xl p-6 sm:p-8 text-white space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <ListaLogoSlot />
                <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#FF5500] text-white font-display text-xs font-extrabold tracking-wider uppercase">
                  LISTA 1 EN-CORE
                </span>
                {isLabMode && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/15 border border-white/25 text-white font-display text-xs font-extrabold tracking-wider uppercase">
                    <FlaskConical className="w-3.5 h-3.5 text-[#FF7A00]" />
                    Modalità Laboratorio
                  </span>
                )}
                {activeClassSede && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-white/15 border border-white/20 text-white font-display text-xs font-extrabold tracking-wider uppercase">
                    Sede {activeClassSede}
                  </span>
                )}
                {activeClass && (
                  <span className="inline-flex items-center px-3 py-1 rounded-md bg-white text-[#09090B] font-mono text-xs sm:text-sm font-extrabold tracking-wide">
                    Classe {activeClass}
                  </span>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-balance">
                Tre Giorni di Cultura e Sport
              </h1>
            </div>

            {/* Cineforum in Classe directly accessible from LIM */}
            <div className="lg:min-w-[320px] xl:min-w-[360px]">
              {driveUrl ? (
                <a
                  href={driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[60px] px-5 py-3.5 rounded-2xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-extrabold text-base flex items-center justify-between gap-3 transition-colors"
                >
                  <span className="inline-flex items-center gap-3 text-left min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-black/20 flex items-center justify-center shrink-0">
                      <Film className="w-5 h-5 text-white" />
                    </span>
                    <span className="min-w-0">
                      <span className="block leading-tight">Cineforum in Classe</span>
                      <span className="block text-[11px] font-sans font-medium text-white/90 mt-0.5">
                        Apri i film su Google Drive
                      </span>
                    </span>
                  </span>
                  <ExternalLink className="w-5 h-5 shrink-0" />
                </a>
              ) : (
                <div className="w-full min-h-[54px] px-4 py-3 rounded-2xl bg-white/10 border border-white/15 text-zinc-200 text-xs flex items-center gap-2.5">
                  <Film className="w-4 h-4 text-[#FF7A00] shrink-0" />
                  <span>Cineforum in Classe — cartella Google Drive in fase di pubblicazione</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Primary LIM Mode View Switcher: Class Board vs Real-Time School Tournament Results vs Bracket */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div
            role="tablist"
            aria-label="Sezioni schermo LIM"
            className="grid grid-cols-3 sm:inline-flex gap-1.5 sm:gap-2 p-1.5 rounded-2xl bg-zinc-200/75"
          >
            <button
              type="button"
              role="tab"
              aria-selected={limTab === 'classe'}
              onClick={() => setLimTab('classe')}
              className={`min-h-[46px] px-2 sm:px-4 py-2 rounded-xl font-display font-extrabold text-[11px] sm:text-sm inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                limTab === 'classe'
                  ? 'bg-[#09090B] text-white'
                  : 'text-zinc-700 hover:bg-white/70'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF5500] shrink-0" />
              <span className="truncate">{activeClass ? `Classe ${activeClass}` : 'Classi'}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={limTab === 'tornei'}
              onClick={() => setLimTab('tornei')}
              className={`min-h-[46px] px-2 sm:px-4 py-2 rounded-xl font-display font-extrabold text-[11px] sm:text-sm inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                limTab === 'tornei'
                  ? 'bg-[#FF5500] text-white'
                  : 'text-zinc-700 hover:bg-white/70'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">
                Tornei{liveSchoolMatchesCount > 0 ? ` · ${liveSchoolMatchesCount}` : ''}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={limTab === 'tabellone'}
              onClick={() => setLimTab('tabellone')}
              className={`min-h-[46px] px-2 sm:px-4 py-2 rounded-xl font-display font-extrabold text-[11px] sm:text-sm inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                limTab === 'tabellone'
                  ? 'bg-[#09090B] text-white'
                  : 'text-zinc-700 hover:bg-white/70'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF5500] shrink-0" />
              <span className="truncate">Tabellone</span>
            </button>
          </div>

          {isLabMode && activeClass && (
            <button
              type="button"
              onClick={() => {
                setSelectedLabClass(null);
                setLabPickerOpen(true);
                setLabSearch('');
                setLimTab('classe');
              }}
              className="min-h-[46px] px-4 py-2 rounded-xl border border-zinc-300 bg-white hover:border-[#FF5500] hover:bg-[#FFF7F2] text-xs sm:text-sm font-display font-extrabold text-[#09090B] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#FF5500]" />
              <span>Elenco Classi</span>
            </button>
          )}
        </div>

        {limTab === 'tornei' ? (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-1">
              <div>
                <h2 className="font-display text-xl font-extrabold tracking-tight text-[#09090B]">
                  Risultati Real-Time Tornei — Tutta la Scuola
                </h2>
                <p className="text-xs sm:text-sm text-zinc-500">
                  Aggiornamenti live da tutti i campi Panetti e Pitagora senza necessità di accesso
                </p>
              </div>
            </div>
            <LiveScoreboard
              partite={partite}
              olimpiadiGare={olimpiadiGare}
              defaultDay={selectedDay}
            />
          </div>
        ) : limTab === 'tabellone' ? (
          <TournamentBracketView
            tabelloni={tabelloni}
            squadre={squadre}
            highlightClasse={activeClass}
          />
        ) : (
        <>
        {/* On-the-fly Mixed Panetti + Pitagora Class Switcher (ONLY in Modalità Laboratorio) */}
        {isLabMode && (
          <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {activeClass ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLabClass(null);
                      setLabPickerOpen(true);
                      setLabSearch('');
                    }}
                    aria-label="Torna all'elenco classi"
                    className="min-h-[42px] px-3 rounded-xl border border-zinc-200 bg-[#F8FAFC] hover:border-[#FF5500] hover:bg-[#FFF7F2] text-xs font-display font-bold text-[#09090B] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4 text-[#FF5500]" />
                    <span>Back</span>
                  </button>
                ) : (
                  <FlaskConical className="w-5 h-5 text-[#FF5500] shrink-0" />
                )}
                <div>
                  <h2 className="font-display text-base font-extrabold text-[#09090B]">
                    {activeClass
                      ? `Classe in aula: ${activeClass} (${activeClassSede})`
                      : 'Seleziona la Classe presente in Laboratorio'}
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Panetti e Pitagora insieme ({CLASSI_ISTITUTO.length} classi) — cambia liberamente in ogni momento
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Cambia classe laboratorio"
                  value={activeClass ?? ''}
                  onChange={(e) => {
                    const nextCls = e.target.value;
                    if (!nextCls) return;
                    setSelectedLabClass(nextCls);
                    setLabPickerOpen(false);
                  }}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 bg-[#F8FAFC] text-sm font-display font-bold text-[#09090B] focus:outline-none focus:border-[#FF5500] cursor-pointer"
                >
                  <option value="">Scegli classe...</option>
                  {CLASSI_ISTITUTO.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls} · {getSedeForClasse(cls)}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  aria-expanded={labPickerOpen}
                  onClick={() => setLabPickerOpen((prev) => !prev)}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:border-[#FF5500] text-xs font-display font-bold text-[#09090B] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>{labPickerOpen ? 'Nascondi griglia' : 'Tutte le classi'}</span>
                  {labPickerOpen ? (
                    <ChevronUp className="w-4 h-4 text-zinc-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#FF5500]" />
                  )}
                </button>
              </div>
            </div>

            {labPickerOpen && (
              <div className="space-y-3 pt-3 border-t border-zinc-100">
                <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center sm:justify-between">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={labSearch}
                      onChange={(e) => setLabSearch(e.target.value)}
                      placeholder="Cerca classe (es. 1G, 4 ITIA, 2B)..."
                      aria-label="Cerca classe laboratorio"
                      className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-zinc-200 bg-[#F8FAFC] text-sm text-[#09090B] placeholder:text-zinc-400 focus:outline-none focus:border-[#FF5500]"
                    />
                  </div>

                  <div className="inline-flex p-1 rounded-xl bg-zinc-100 border border-zinc-200 self-start sm:self-auto">
                    {(['Tutte', 'Panetti', 'Pitagora'] as const).map((filterSede) => (
                      <button
                        key={filterSede}
                        type="button"
                        onClick={() => setLabSedeFilter(filterSede)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer ${
                          labSedeFilter === filterSede
                            ? 'bg-[#09090B] text-white'
                            : 'text-zinc-600 hover:text-[#09090B]'
                        }`}
                      >
                        {filterSede === 'Tutte' ? 'Tutte (Panetti + Pitagora)' : filterSede}
                      </button>
                    ))}
                  </div>
                </div>

                {labFilteredClasses.length === 0 ? (
                  <p className="text-sm text-zinc-500 py-4 text-center">
                    Nessuna classe corrisponde a &ldquo;{labSearch}&rdquo;.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 gap-2">
                    {labFilteredClasses.map((cls) => {
                      const clsSede = getSedeForClasse(cls);
                      const selected = activeClass === cls;
                      return (
                        <button
                          key={cls}
                          type="button"
                          onClick={() => {
                            setSelectedLabClass(cls);
                            setLabPickerOpen(false);
                          }}
                          className={`min-h-[50px] px-2.5 py-2 rounded-xl border text-center transition-colors cursor-pointer ${
                            selected
                              ? 'surface-active-orange border-[#FF5500]'
                              : 'border-zinc-200 bg-[#F8FAFC] hover:border-[#FF5500] hover:bg-[#FFF7F2]'
                          }`}
                        >
                          <span
                            className={`block font-display font-extrabold text-xs sm:text-sm ${
                              selected ? 'text-[#FF5500]' : 'text-[#09090B]'
                            }`}
                          >
                            {cls}
                          </span>
                          <span className="block text-[10px] font-medium text-zinc-500">
                            {clsSede}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Event Day Selector */}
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

        {/* Two-column Classroom Board */}
        {!activeClass ? (
          <section className="bg-white border border-zinc-200 rounded-xl p-8 text-center space-y-2">
            <FlaskConical className="w-7 h-7 text-[#FF5500] mx-auto" />
            <h3 className="font-display text-lg font-extrabold text-[#09090B]">
              Tocca una classe qui sopra per iniziare
            </h3>
            <p className="text-sm text-zinc-500 max-w-md mx-auto">
              Puoi passare liberamente da qualsiasi classe del Panetti o del Pitagora ogni volta che cambia il turno in laboratorio.
            </p>
          </section>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Programma Orario della Classe */}
          <section className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-100">
              <div className="flex items-center gap-2.5">
                <CalendarDays className="w-5 h-5 text-[#FF5500] shrink-0" />
                <div>
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-[#09090B]">
                    Programma Classe {activeClass}
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Attività del Giorno {selectedDay}
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs text-zinc-500 tabular-nums shrink-0 whitespace-nowrap">
                {classActivities.length} attività
              </span>
            </div>

            {classActivities.length === 0 ? (
              <div className="py-10 text-center text-sm text-zinc-500">
                Nessuna attività programmata per la classe {activeClass} nel Giorno {selectedDay}.
              </div>
            ) : (
              <div className="space-y-3">
                {classActivities.map((act) => {
                  const liveState = getActivityLiveState(act.oraInizio, act.oraFine);
                  const pastelClass = getActivityPastelClass(act.tipoAttivita);
                  return (
                    <article
                      key={act.id}
                      className={`p-4 rounded-xl border border-zinc-100 space-y-2 ${pastelClass || 'bg-white'}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs sm:text-sm font-bold text-[#09090B] tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-[#FF5500]" />
                            {act.oraInizio} – {act.oraFine}
                          </span>
                          {act.tipoAttivita && (
                            <span className="text-[11px] font-semibold text-zinc-600 px-1.5 py-0.5 rounded border border-zinc-200/80 bg-white/70">
                              {act.tipoAttivita}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-display font-bold uppercase tracking-wider ${
                            liveState === 'in_corso'
                              ? 'text-[#FF5500]'
                              : 'text-zinc-500'
                          }`}
                        >
                          {liveState === 'in_corso'
                            ? 'In corso ora'
                            : liveState === 'conclusa'
                            ? 'Terminata'
                            : 'In programma'}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-base sm:text-lg text-[#09090B]">
                        {act.titolo}
                      </h3>
                      <p className="text-xs sm:text-sm text-zinc-600 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span>{act.luogo}</span>
                      </p>
                      {act.note && (
                        <p className="text-xs sm:text-sm text-zinc-500 leading-relaxed">
                          {act.note}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Convocazioni & Tornei della Classe */}
          <div className="lg:col-span-5 space-y-6">
            <section className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-100">
                <div>
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-[#09090B]">
                    Convocazioni Tornei ({activeClass})
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Alunni giustificati nei tornei — Giorno {selectedDay}
                  </p>
                </div>
                <Users className="w-4 h-4 text-[#FF5500] shrink-0" />
              </div>

              {classCallups.length === 0 ? (
                <div className="py-6 text-center text-sm text-zinc-500">
                  Nessuno studente della {activeClass} convocato nei tornei per il Giorno {selectedDay}.
                </div>
              ) : (
                <div className="space-y-3">
                  {classCallups.map((conv) => {
                    const status = getActivityLiveState(conv.oraInizio, conv.oraFine);
                    return (
                      <div
                        key={conv.id}
                        className={`rounded-xl border p-4 space-y-2 ${
                          status === 'in_corso'
                            ? 'surface-active-orange border-[#FF5500]/50'
                            : 'bg-[#F8FAFC] border-zinc-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-display font-bold text-[#FF5500]">
                            {conv.disciplina} · {conv.squadraNome}
                          </span>
                          <span
                            className={`text-[11px] font-display font-bold uppercase tracking-wider ${
                              status === 'in_corso' ? 'text-[#FF5500]' : 'text-zinc-500'
                            }`}
                          >
                            {status === 'in_corso' ? 'In corso ora' : 'In programma'}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-[#09090B] leading-snug">
                          {formatStudentCallupSummary(conv)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {classMatches.length > 0 && (
              <section className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-100">
                  <div>
                    <h2 className="font-display text-base font-extrabold tracking-tight text-[#09090B]">
                      Partite della Classe {activeClass}
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Giorno {selectedDay}
                    </p>
                  </div>
                  <Trophy className="w-4 h-4 text-[#FF5500] shrink-0" />
                </div>

                <div className="space-y-2.5">
                  {classMatches.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-zinc-200 bg-[#F8FAFC] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="font-bold text-[#FF5500]">
                          {m.disciplina} · {m.fase}
                        </span>
                        <span className="text-zinc-500">
                          {m.oraInizio} · {m.campo}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-sm font-display font-bold text-[#09090B]">
                        <span className="truncate">
                          {m.squadraA} ({m.classeA})
                        </span>
                        <span className="font-mono px-2 py-0.5 rounded bg-[#09090B] text-white text-xs shrink-0 tabular-nums">
                          {m.punteggioA} - {m.punteggioB}
                        </span>
                        <span className="truncate text-right">
                          {m.squadraB} ({m.classeB})
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
        )}
        </>
        )}
      </main>
    </div>
  );
};
