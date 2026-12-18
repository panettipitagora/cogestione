import React, {
  Suspense,
  lazy,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  Clock,
  ExternalLink,
  Film,
  FlaskConical,
  GitBranch,
  Info,
  MapPin,
  Monitor,
  Search,
  Trophy,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { getActivityDescription, WEEK_EXTRA_DAYS } from '../data/officialCalendars';
import {
  CLASSI_ISTITUTO,
  GIORNI_EVENTO,
  getSedeForClasse,
} from '../data/schoolData';
import type {
  AttivitaClasse,
  ConvocazioneTorneo,
  GaraOlimpiadi,
  GiornoEvento,
  ImpostazioniEvento,
  LimBroadcast,
  PartitaTorneo,
  SedeIstituto,
  SquadraTorneo,
  StatoEvento,
  TabelloneTorneo,
} from '../types';
import {
  resolveActiveEventDay,
  resolveCineforumDriveUrl,
  resolveStatoEvento,
} from '../utils/eventConfigUtils';
import {
  playAirplaneSeatbeltChime,
  unlockLimAudioContext,
} from '../utils/limAudio';
import {
  DEFAULT_LIM_BROADCAST,
  doesLimBroadcastMatch,
} from '../utils/limBroadcastUtils';
import {
  filterLimClassCatalog,
  LIM_CLASS_CATALOG,
  type LimClassCatalogItem,
} from '../utils/limRouteUtils';
import {
  getActivityColorMeta,
  getActivityLiveState,
  sortByStartTime,
} from '../utils/tournamentUtils';
import { ActivityColorLegend, ClassDisciplinaryBanner } from './ActivityColorLegend';
import { ListaLogoSlot } from './BrandLogo';
import { CallupsGroupedList } from './CallupsGroupedList';
import { PWAInstallButton } from './PWAInstallButton';
import { UrgentBanner } from './UrgentBanner';

const LiveScoreboard = lazy(() =>
  import('./LiveScoreboard').then((m) => ({ default: m.LiveScoreboard }))
);
const TournamentBracketView = lazy(() =>
  import('./TournamentBracketView').then((m) => ({ default: m.TournamentBracketView }))
);

const PANETTI_SETUP_ITEMS = LIM_CLASS_CATALOG.filter((item) => item.sede === 'Panetti');
const PITAGORA_SETUP_ITEMS = LIM_CLASS_CATALOG.filter((item) => item.sede === 'Pitagora');

function getCurrentHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

const LimTabFallback = () => (
  <div className="flex-1 min-h-[260px] bg-white border border-zinc-200 rounded-2xl flex items-center justify-center p-8">
    <div className="text-center space-y-2.5">
      <div className="w-8 h-8 rounded-full border-2 border-[#FF5500] border-t-transparent animate-spin mx-auto" />
      <p className="font-display text-base font-bold text-[#09090B]">
        Caricamento vista real-time...
      </p>
    </div>
  </div>
);

interface LimSetupClassTileProps {
  item: LimClassCatalogItem;
  onSelect: (classe: string) => void;
}

const LimSetupClassTile = React.memo<LimSetupClassTileProps>(({ item, onSelect }) => (
  <button
    type="button"
    onClick={() => onSelect(item.classe)}
    className="min-h-[66px] xl:min-h-[76px] px-2.5 py-2 rounded-xl border border-zinc-200 bg-[#F8FAFC] hover:border-[#FF5500] hover:bg-[#FFF7F2] text-center cursor-pointer group flex flex-col items-center justify-center"
  >
    <span className="block font-display font-extrabold text-base sm:text-lg xl:text-2xl text-[#09090B] group-hover:text-[#FF5500] leading-tight">
      {item.classe}
    </span>
    <span className="block font-mono text-[10px] xl:text-xs text-zinc-400 group-hover:text-zinc-600 truncate max-w-full mt-0.5">
      /staff/{item.slug}
    </span>
  </button>
));

interface LimLabClassTileProps {
  item: LimClassCatalogItem;
  onSelect: (classe: string) => void;
}

const LimLabClassTile = React.memo<LimLabClassTileProps>(({ item, onSelect }) => (
  <button
    type="button"
    onClick={() => onSelect(item.classe)}
    className="min-h-[70px] xl:min-h-[86px] px-2.5 py-2.5 rounded-xl border border-zinc-200 bg-[#F8FAFC] hover:border-[#FF5500] hover:bg-[#FFF7F2] text-center cursor-pointer group flex flex-col items-center justify-center gap-1"
  >
    <span className="block font-display font-extrabold text-base sm:text-lg xl:text-2xl text-[#09090B] group-hover:text-[#FF5500] leading-none">
      {item.classe}
    </span>
    <span
      className={`inline-block text-[11px] xl:text-xs font-display font-bold px-2 py-0.5 rounded ${
        item.sede === 'Pitagora'
          ? 'bg-zinc-200/80 text-zinc-700'
          : 'bg-[#FF5500]/10 text-[#FF5500]'
      }`}
    >
      {item.sede}
    </span>
  </button>
));

interface LimActivityCardProps {
  act: AttivitaClasse;
  nowHHMM: string;
  compact?: boolean;
  driveUrl?: string | null;
}

const LimActivityCard = React.memo<LimActivityCardProps>(({ act, nowHHMM, compact = false, driveUrl }) => {
  const [expanded, setExpanded] = useState(false);
  const liveState = getActivityLiveState(act.oraInizio, act.oraFine, nowHHMM);
  const colorMeta = getActivityColorMeta(act.tipoAttivita, act.colore);
  const ruleSpec = getActivityDescription(act.titolo, act.tipoAttivita);

  return (
    <article
      className={`content-auto-row rounded-xl border ${colorMeta.cardClass} ${
        compact ? 'px-3.5 py-2.5 xl:px-4 xl:py-3 space-y-1' : 'p-4 xl:p-5 space-y-2'
      } ${liveState === 'in_corso' ? 'ring-2 ring-[#FF5500] border-[#FF5500]' : ''}`}
    >
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 font-mono font-extrabold text-[#09090B] tabular-nums shrink-0 ${
              compact ? 'text-xs sm:text-sm xl:text-base' : 'text-sm sm:text-base xl:text-lg'
            }`}
          >
            <Clock className={`${compact ? 'w-3.5 h-3.5 xl:w-4 xl:h-4' : 'w-4 h-4 xl:w-5 xl:h-5'} text-[#FF5500] shrink-0`} />
            {act.oraInizio}–{act.oraFine}
          </span>
          {act.tipoAttivita && (
            <span
              className={`font-display font-bold uppercase tracking-wide px-2 py-0.5 rounded border shrink-0 ${colorMeta.badgeClass} ${
                compact ? 'text-[10px] xl:text-[11px]' : 'text-[11px] xl:text-xs'
              }`}
            >
              {act.tipoAttivita}
            </span>
          )}
        </div>
        <span
          className={`font-display font-extrabold uppercase tracking-wider shrink-0 ${
            compact ? 'text-[11px] xl:text-xs' : 'text-xs xl:text-sm'
          } ${liveState === 'in_corso' ? 'text-[#FF5500]' : 'text-zinc-600'}`}
        >
          {liveState === 'in_corso'
            ? 'In corso ora'
            : liveState === 'conclusa'
            ? 'Terminata'
            : 'In programma'}
        </span>
      </div>
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-x-3 gap-y-0.5">
        <h3
          className={`font-display font-extrabold text-[#09090B] leading-snug ${
            compact ? 'text-base sm:text-lg xl:text-xl' : 'text-lg sm:text-xl xl:text-2xl'
          }`}
        >
          {act.titolo}
        </h3>
        <p
          className={`font-medium text-zinc-700 inline-flex items-center gap-1.5 shrink-0 ${
            compact ? 'text-xs xl:text-sm' : 'text-sm xl:text-base'
          }`}
        >
          <MapPin className="w-3.5 h-3.5 text-[#FF5500] shrink-0" />
          <span className="truncate max-w-[300px]">{act.luogo}</span>
        </p>
      </div>
      {(act.note || ruleSpec) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {act.note ? (
            <p className={`text-zinc-600 leading-snug ${compact ? 'text-xs xl:text-sm' : 'text-sm xl:text-base'}`}>
              {act.note}
            </p>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {driveUrl && ruleSpec?.titolo === 'Cineforum in Classe' && (
              <a
                href={driveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] xl:text-xs font-display font-bold text-white bg-[#FF5500] hover:bg-[#FF7A00] rounded-lg px-2 py-0.5 transition-colors shrink-0"
              >
                <Film className="w-3 h-3 shrink-0" />
                <span>Cineforum in Classe</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            )}
            {ruleSpec && (
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[11px] xl:text-xs font-display font-bold text-[#09090B] hover:text-[#FF5500] bg-white/85 border border-zinc-300/80 rounded-lg px-2 py-0.5 cursor-pointer shrink-0"
              >
                <Info className="w-3 h-3 text-[#FF5500]" />
                <span>Come funziona</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform ${
                    expanded ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
          </div>
        </div>
      )}
      {ruleSpec && expanded && (
        <div className="rounded-lg bg-white/95 border border-zinc-200 px-3 py-2 text-xs xl:text-sm text-zinc-700 leading-snug">
          <strong className="font-display text-[#09090B]">{ruleSpec.titolo}:</strong>{' '}
          {ruleSpec.descrizione}
        </div>
      )}
    </article>
  );
});

interface LimMatchCardProps {
  match: PartitaTorneo;
}

const LimMatchCard = React.memo<LimMatchCardProps>(({ match: m }) => {
  const isLive = m.stato === 'live';
  return (
    <div
      className={`rounded-xl border p-4 space-y-2 ${
        isLive ? 'surface-active-orange border-[#FF5500]/55' : 'bg-[#F8FAFC] border-zinc-200'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-xs xl:text-sm font-mono">
        <span className="font-bold text-[#FF5500] truncate">
          {m.disciplina} · {m.fase}
        </span>
        <span className="text-zinc-600 font-semibold shrink-0 tabular-nums">
          {isLive && (
            <span className="inline-block px-1.5 py-0.5 rounded bg-[#FF5500] text-white font-display text-[10px] xl:text-xs font-extrabold uppercase mr-1.5 animate-pulse">
              LIVE
            </span>
          )}
          {m.oraInizio} · {m.campo}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm xl:text-[15px] font-display font-extrabold text-[#09090B]">
        <div className="min-w-0 flex-1">
          <p className="truncate leading-tight">{m.squadraA}</p>
          <p className="font-mono text-[11px] font-semibold text-[#FF5500] truncate">{m.classeA}</p>
        </div>
        <span className="font-mono px-2.5 py-1 rounded-lg bg-[#09090B] text-white text-sm xl:text-lg font-extrabold shrink-0 tabular-nums">
          {m.punteggioA} - {m.punteggioB}
        </span>
        <div className="min-w-0 flex-1 text-right">
          <p className="truncate leading-tight">{m.squadraB}</p>
          <p className="font-mono text-[11px] font-semibold text-[#FF5500] truncate">{m.classeB}</p>
        </div>
      </div>
    </div>
  );
});

interface LimKioskViewProps {
  limClass: string | null;
  isLabMode?: boolean;
  impostazioni: ImpostazioniEvento;
  limBroadcast?: LimBroadcast;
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
  limBroadcast = DEFAULT_LIM_BROADCAST,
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
  const [labSearch, setLabSearch] = useState<string>('');
  const deferredLabSearch = useDeferredValue(labSearch);
  const [labSedeFilter, setLabSedeFilter] = useState<'Tutte' | SedeIstituto>('Tutte');
  const [nowHHMM, setNowHHMM] = useState<string>(getCurrentHHMM);
  const [dismissedEmergencySig, setDismissedEmergencySig] = useState<string | null>(null);
  const lastSoundNonceRef = useRef<number | null>(null);

  const statoEvento: StatoEvento = resolveStatoEvento(impostazioni.giornoEvento);
  const activeEventDay: GiornoEvento = resolveActiveEventDay(statoEvento);
  const [selectedDay, setSelectedDay] = useState<GiornoEvento>(activeEventDay);

  useEffect(() => {
    setSelectedDay(activeEventDay);
  }, [activeEventDay]);

  // Refresh live "In corso ora" marker once every 60s without heavy re-renders
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowHHMM(getCurrentHHMM());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const driveUrl = resolveCineforumDriveUrl(impostazioni.cineforumDriveUrl);
  const activeClass = isLabMode ? selectedLabClass : limClass;
  const isActiveLimScreen = Boolean(limClass || isLabMode);

  // Unlock Web Audio cleanly on first touch/click/key anywhere on LIM
  useEffect(() => {
    if (!isActiveLimScreen) return;
    const handleUnlock = () => {
      void unlockLimAudioContext();
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [isActiveLimScreen]);

  // Trigger gentle airplane seatbelt chime when Intoccabili dispatch a new suonoNonce matching this LIM
  useEffect(() => {
    const incomingNonce = limBroadcast?.suonoNonce ?? 0;
    if (lastSoundNonceRef.current === null) {
      lastSoundNonceRef.current = incomingNonce;
      return;
    }
    if (incomingNonce > lastSoundNonceRef.current) {
      lastSoundNonceRef.current = incomingNonce;
      if (
        isActiveLimScreen &&
        doesLimBroadcastMatch({
          broadcast: limBroadcast,
          isLabMode,
          limClass: limClass ?? activeClass,
        })
      ) {
        void playAirplaneSeatbeltChime();
      }
    }
  }, [limBroadcast, isActiveLimScreen, isLabMode, limClass, activeClass]);

  const emergencySignature = `${limBroadcast?.suonoNonce ?? 0}::${limBroadcast?.urgenzaTitolo ?? ''}::${limBroadcast?.urgenzaTesto ?? ''}`;
  const showGiantEmergencyOverlay =
    isActiveLimScreen &&
    Boolean(limBroadcast?.urgenzaAttiva) &&
    Boolean(limBroadcast?.urgenzaTesto?.trim()) &&
    doesLimBroadcastMatch({
      broadcast: limBroadcast,
      isLabMode,
      limClass: limClass ?? activeClass,
    }) &&
    dismissedEmergencySig !== emergencySignature;

  useEffect(() => {
    if (!limBroadcast?.urgenzaAttiva) {
      setDismissedEmergencySig(null);
    }
  }, [limBroadcast?.urgenzaAttiva]);

  const liveSchoolMatchesCount = useMemo(
    () =>
      partite.filter((m) => m.stato === 'live').length +
      olimpiadiGare.filter((g) => g.stato === 'live').length,
    [partite, olimpiadiGare]
  );

  const setupItems = setupSede === 'Panetti' ? PANETTI_SETUP_ITEMS : PITAGORA_SETUP_ITEMS;

  const labFilteredItems = useMemo(
    () => filterLimClassCatalog(deferredLabSearch, labSedeFilter),
    [deferredLabSearch, labSedeFilter]
  );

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

  // Step 1: Configurator (/staff) fitted cleanly inside Promethean Chromium screen (>=1024px)
  if (!limClass && !isLabMode) {
    return (
      <div className="min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden bg-[#F8FAFC] flex flex-col">
        <div className="flex-1 min-h-0 max-w-[1880px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 lg:py-5 flex flex-col gap-4">
          {/* Compact Wide Hero */}
          <section className="hero-encore-gradient rounded-2xl px-5 py-4 xl:px-7 xl:py-5 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shrink-0">
            <div className="flex items-center gap-4 min-w-0">
              <ListaLogoSlot compact />
              <div className="min-w-0 space-y-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#FF5500] text-white text-xs font-display font-extrabold tracking-wider uppercase">
                  <Monitor className="w-3.5 h-3.5" />
                  <span>LISTA 1 EN-CORE · SETUP LIM</span>
                </span>
                <h1 className="font-display text-2xl sm:text-3xl xl:text-4xl font-extrabold tracking-tight leading-tight">
                  Tre Giorni di Cultura e Sport
                </h1>
                <p className="text-xs sm:text-sm xl:text-base text-zinc-300 leading-snug max-w-4xl">
                  Seleziona la classe di quest&apos;aula per bloccare la schermata LIM senza login (es.{' '}
                  <span className="font-mono text-[#FF7A00]">/staff/1G</span>), oppure attiva la{' '}
                  <strong className="text-white">Modalità Laboratorio</strong> se nella stanza ruotano classi diverse.
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <PWAInstallButton compact label="Salva sulla Home" />
            </div>
          </section>

          {/* Single-Frame Split Cockpit: Lab Mode Left + Permanent Class Grid Right */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5">
            {onSelectLimLab && (
              <section className="lg:col-span-4 bg-white border-2 border-[#FF5500]/40 rounded-2xl p-5 xl:p-6 flex flex-col justify-between gap-4 min-h-0">
                <div className="space-y-3.5">
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 xl:w-14 xl:h-14 rounded-xl bg-[#FFF7F2] border border-[#FF5500]/25 text-[#FF5500] flex items-center justify-center shrink-0">
                      <FlaskConical className="w-6 h-6 xl:w-7 xl:h-7" />
                    </div>
                    <div className="space-y-1">
                      <span className="inline-block font-mono text-xs px-2.5 py-0.5 rounded bg-zinc-100 text-zinc-700 font-semibold">
                        /staff/laboratorio
                      </span>
                      <h2 className="font-display text-lg lg:text-xl xl:text-2xl font-extrabold text-[#09090B] leading-tight">
                        Modalità Laboratorio (Cambio Classe Libero)
                      </h2>
                    </div>
                  </div>

                  <p className="text-xs lg:text-sm xl:text-base text-zinc-600 leading-relaxed">
                    Per i laboratori dove si alternano gruppi e classi: tutte le classi Panetti e Pitagora insieme, cambiabili in qualsiasi momento senza accesso.
                  </p>

                  <div className="bg-[#F8FAFC] border border-zinc-200 rounded-xl p-3.5 xl:p-4 space-y-1.5 text-xs xl:text-sm text-zinc-600">
                    <p className="font-display font-extrabold text-[#09090B]">
                      2. Come salvare la scorciatoia permanente sulla LIM
                    </p>
                    <p className="leading-relaxed">
                      Dopo aver aperto la classe o la Modalità Laboratorio, usa{' '}
                      <strong>Menu Browser → Aggiungi alla schermata Home / Crea scorciatoia</strong>: si aprirà sempre direttamente quella schermata senza barre o login.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onSelectLimLab}
                  className="w-full min-h-[54px] xl:min-h-[68px] px-5 py-3 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display text-sm xl:text-lg font-extrabold tracking-wide uppercase shrink-0 cursor-pointer flex items-center justify-center gap-2.5"
                >
                  <FlaskConical className="w-5 h-5 xl:w-6 xl:h-6 shrink-0" />
                  <span>Attiva Modalità Laboratorio</span>
                </button>
              </section>
            )}

            <section
              className={`${
                onSelectLimLab ? 'lg:col-span-8' : 'lg:col-span-12'
              } bg-white border border-zinc-200 rounded-2xl p-5 xl:p-6 flex flex-col gap-4 min-h-0`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-zinc-100 shrink-0">
                <div>
                  <h2 className="font-display text-lg sm:text-xl xl:text-2xl font-extrabold text-[#09090B]">
                    1. Oppure Scegli Sede e Classe Permanente
                  </h2>
                  <p className="text-xs xl:text-sm text-zinc-500">
                    La LIM mostrerà esclusivamente programmi, convocazioni e Cineforum per la classe scelta.
                  </p>
                </div>

                <div className="inline-flex p-1 rounded-xl bg-zinc-100 border border-zinc-200 self-start sm:self-auto shrink-0">
                  {(['Panetti', 'Pitagora'] as SedeIstituto[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSetupSede(s)}
                      className={`px-4 xl:px-5 py-2 xl:py-2.5 rounded-lg text-xs xl:text-base font-display font-extrabold cursor-pointer ${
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

              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-2.5 xl:gap-3 flex-1 min-h-0 content-start lg:overflow-y-auto pr-0.5">
                {setupItems.map((item) => (
                  <LimSetupClassTile
                    key={item.classe}
                    item={item}
                    onSelect={onSelectLimClass}
                  />
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  const activeClassSede = activeClass ? getSedeForClasse(activeClass) : null;

  const emergencyModal = showGiantEmergencyOverlay ? (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="lim-giant-emergency-title"
      className="fixed inset-0 z-50 bg-[#09090B]/95 backdrop-blur-md flex items-center justify-center p-6 sm:p-10"
    >
      <div className="max-w-5xl w-full rounded-3xl border-4 border-[#FF5500] bg-[#09090B] text-white p-8 sm:p-12 xl:p-16 shadow-2xl text-center space-y-6">
        <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full bg-[#FF5500] text-white font-display text-sm sm:text-base xl:text-lg font-extrabold uppercase tracking-widest">
          <AlertTriangle className="w-5 h-5 xl:w-6 xl:h-6 shrink-0" />
          <span>COMUNICAZIONE URGENTE · DIREZIONE EVENTO</span>
        </div>

        <h2
          id="lim-giant-emergency-title"
          className="font-display text-4xl sm:text-6xl xl:text-7xl font-extrabold tracking-tight text-balance text-white leading-none"
        >
          {limBroadcast.urgenzaTitolo || 'AVVISO URGENTE'}
        </h2>

        <p className="text-xl sm:text-3xl xl:text-4xl font-semibold text-zinc-100 leading-snug max-w-4xl mx-auto break-words">
          {limBroadcast.urgenzaTesto}
        </p>

        <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void playAirplaneSeatbeltChime()}
            className="min-h-[52px] px-6 py-3 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-display font-bold text-sm sm:text-base inline-flex items-center gap-2 cursor-pointer"
          >
            <Volume2 className="w-5 h-5 text-[#FF7A00]" />
            <span>Ripeti Segnale Acustico</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissedEmergencySig(emergencySignature)}
            className="min-h-[52px] px-7 py-3 rounded-2xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-extrabold text-sm sm:text-base inline-flex items-center gap-2 cursor-pointer"
          >
            <X className="w-5 h-5" />
            <span>Chiudi su questa LIM</span>
          </button>
        </div>
      </div>
    </div>
  ) : null;

  // Respect State 0 (Stay Tuned) on all LIM screens too
  if (statoEvento === 0) {
    return (
      <div className="min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden w-full hero-encore-gradient text-white flex flex-col justify-between px-5 sm:px-8 py-8 sm:py-10">
        {emergencyModal}
        <div className="h-4" aria-hidden="true" />
        <main className="flex-1 flex flex-col items-center justify-center text-center max-w-4xl mx-auto w-full space-y-6">
          <div className="flex justify-center">
            <ListaLogoSlot />
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs xl:text-sm font-display font-bold uppercase tracking-widest text-[#FF7A00]">
            <span>Lista 1 EN-CORE · Cogestione Platform</span>
          </div>

          <div className="space-y-4">
            <h1 className="font-display text-4xl sm:text-6xl xl:text-7xl font-extrabold tracking-tight text-balance">
              Stay Tuned
            </h1>

            <div
              className="flex items-center justify-center gap-3 py-1"
              aria-hidden="true"
            >
              <span className="w-3 h-3 rounded-full bg-[#FF5500] stay-tuned-dot-1" />
              <span className="w-3 h-3 rounded-full bg-[#FF7A00] stay-tuned-dot-2" />
              <span className="w-3 h-3 rounded-full bg-white stay-tuned-dot-3" />
            </div>

            <p className="text-base sm:text-xl xl:text-2xl font-medium text-zinc-200 max-w-2xl mx-auto leading-relaxed">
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
        <div className="text-center text-xs xl:text-sm font-mono text-zinc-400/80">
          {isLabMode ? 'Modalità Laboratorio' : `Classe ${activeClass}`} · Lista 1 EN-CORE
        </div>
      </div>
    );
  }

  // Respect State 4 (Assemblea Today) on LIM screens too, with Cineforum CTA
  if (statoEvento === 4) {
    return (
      <div className="min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden w-full hero-encore-gradient text-white flex flex-col justify-center px-5 sm:px-8 py-10">
        {emergencyModal}
        <main className="max-w-4xl mx-auto w-full text-center space-y-6">
          <div className="flex justify-center">
            <ListaLogoSlot />
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs xl:text-sm font-display font-bold uppercase tracking-widest text-[#FF7A00]">
            <span>
              Lista 1 EN-CORE · {isLabMode ? 'Modalità Laboratorio' : `Classe ${activeClass}`}
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-3xl sm:text-5xl xl:text-6xl font-extrabold tracking-tight text-balance">
              Assemblea di Istituto Today
            </h1>

            <div
              className="flex items-center justify-center gap-3 py-1"
              aria-hidden="true"
            >
              <span className="w-3 h-3 rounded-full bg-[#FF5500] stay-tuned-dot-1" />
              <span className="w-3 h-3 rounded-full bg-[#FF7A00] stay-tuned-dot-2" />
              <span className="w-3 h-3 rounded-full bg-white stay-tuned-dot-3" />
            </div>

            <p className="text-base sm:text-xl xl:text-2xl font-medium text-zinc-200 max-w-2xl mx-auto leading-relaxed">
              Da domani partono le vacanze!
            </p>
          </div>

          <div className="pt-2 max-w-lg mx-auto w-full">
            {driveUrl ? (
              <a
                href={driveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[64px] xl:min-h-[72px] px-6 py-4 rounded-2xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-extrabold text-base sm:text-lg xl:text-xl flex items-center justify-between gap-3 transition-colors"
              >
                <span className="inline-flex items-center gap-3 text-left">
                  <Film className="w-6 h-6 xl:w-7 xl:h-7 shrink-0" />
                  <span>
                    <span className="block leading-tight">Cineforum in Classe</span>
                    <span className="block text-xs xl:text-sm font-sans font-medium text-white/90">
                      Tutti i film direttamente in classe — accessibile senza accesso
                    </span>
                  </span>
                </span>
                <ExternalLink className="w-5 h-5 xl:w-6 xl:h-6 shrink-0" />
              </a>
            ) : (
              <div className="w-full min-h-[56px] px-5 py-3.5 rounded-2xl bg-white/10 border border-white/15 text-zinc-300 text-sm xl:text-base flex items-center justify-center gap-2">
                <Film className="w-5 h-5 text-[#FF7A00]" />
                <span>Cineforum in Classe — link Google Drive in aggiornamento</span>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // Active Days (1, 2, 3): Single-frame Promethean-fitted Classroom / Lab Cockpit
  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden flex flex-col bg-[#F8FAFC]">
      {emergencyModal}
      <UrgentBanner impostazioni={impostazioni} wideLim />

      <main className="flex-1 min-h-0 max-w-[1880px] w-full mx-auto px-4 sm:px-6 lg:px-7 py-3 lg:py-4 flex flex-col gap-3">
        {/* Compact Wide LIM Header Strip */}
        <section className="hero-encore-gradient rounded-2xl px-4 py-3.5 sm:px-6 xl:py-3.5 text-white shrink-0">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
            <div className="flex items-center gap-3.5 xl:gap-4 min-w-0">
              <ListaLogoSlot compact />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#FF5500] text-white font-display text-xs xl:text-sm font-extrabold tracking-wider uppercase">
                    LISTA 1 EN-CORE
                  </span>
                  {isLabMode && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/15 border border-white/25 text-white font-display text-xs xl:text-sm font-extrabold tracking-wider uppercase">
                      <FlaskConical className="w-3.5 h-3.5 text-[#FF7A00]" />
                      Modalità Laboratorio
                    </span>
                  )}
                  {activeClassSede && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-white/15 border border-white/20 text-white font-display text-xs xl:text-sm font-extrabold tracking-wider uppercase">
                      Sede {activeClassSede}
                    </span>
                  )}
                  {activeClass && (
                    <span className="inline-flex items-center px-3 py-0.5 rounded-md bg-white text-[#09090B] font-mono text-sm sm:text-base xl:text-lg font-extrabold tracking-wide">
                      Classe {activeClass}
                    </span>
                  )}
                </div>

                <h1 className="font-display text-xl sm:text-2xl xl:text-3xl font-extrabold tracking-tight leading-tight">
                  Tre Giorni di Cultura e Sport
                </h1>
              </div>
            </div>

            {/* Cineforum in Classe directly accessible from LIM */}
            <div className="lg:min-w-[320px] xl:min-w-[360px] shrink-0">
              {driveUrl ? (
                <a
                  href={driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[52px] xl:min-h-[58px] px-4 xl:px-5 py-2.5 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-extrabold text-sm sm:text-base xl:text-lg flex items-center justify-between gap-3 transition-colors"
                >
                  <span className="inline-flex items-center gap-3 text-left min-w-0">
                    <span className="w-9 h-9 xl:w-10 xl:h-10 rounded-lg bg-black/20 flex items-center justify-center shrink-0">
                      <Film className="w-5 h-5 text-white" />
                    </span>
                    <span className="min-w-0">
                      <span className="block leading-tight">Cineforum in Classe</span>
                      <span className="block text-[11px] xl:text-xs font-sans font-medium text-white/90">
                        Collegamento film direttamente in classe
                      </span>
                    </span>
                  </span>
                  <ExternalLink className="w-5 h-5 shrink-0" />
                </a>
              ) : (
                <div className="w-full min-h-[50px] px-4 py-2.5 rounded-xl bg-white/10 border border-white/15 text-zinc-200 text-xs xl:text-sm flex items-center gap-2.5">
                  <Film className="w-4 h-4 text-[#FF7A00] shrink-0" />
                  <span>Cineforum in Classe — cartella Google Drive in fase di pubblicazione</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Unified Horizontal Control Strip: Tabs + Inline Day Selector + Lab Back Button */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 shrink-0">
          <div
            role="tablist"
            aria-label="Sezioni schermo LIM"
            className="grid grid-cols-3 sm:inline-flex gap-1.5 p-1 rounded-xl bg-zinc-200/80 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={limTab === 'classe'}
              onClick={() => setLimTab('classe')}
              className={`min-h-[44px] xl:min-h-[48px] px-3 sm:px-4 xl:px-5 py-2 rounded-lg font-display font-extrabold text-xs sm:text-sm xl:text-base inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                limTab === 'classe'
                  ? 'bg-[#09090B] text-white'
                  : 'text-zinc-700 hover:bg-white/75'
              }`}
            >
              <CalendarDays className="w-4 h-4 text-[#FF5500] shrink-0" />
              <span className="truncate">{activeClass ? `Classe ${activeClass}` : 'Classi'}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={limTab === 'tornei'}
              onClick={() => setLimTab('tornei')}
              className={`min-h-[44px] xl:min-h-[48px] px-3 sm:px-4 xl:px-5 py-2 rounded-lg font-display font-extrabold text-xs sm:text-sm xl:text-base inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                limTab === 'tornei'
                  ? 'bg-[#FF5500] text-white'
                  : 'text-zinc-700 hover:bg-white/75'
              }`}
            >
              <Trophy className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Tornei{liveSchoolMatchesCount > 0 ? ` · ${liveSchoolMatchesCount}` : ''}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={limTab === 'tabellone'}
              onClick={() => setLimTab('tabellone')}
              className={`min-h-[44px] xl:min-h-[48px] px-3 sm:px-4 xl:px-5 py-2 rounded-lg font-display font-extrabold text-xs sm:text-sm xl:text-base inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                limTab === 'tabellone'
                  ? 'bg-[#09090B] text-white'
                  : 'text-zinc-700 hover:bg-white/75'
              }`}
            >
              <GitBranch className="w-4 h-4 text-[#FF5500] shrink-0" />
              <span className="truncate">Tabellone</span>
            </button>
          </div>

          {/* Inline Event Day Selector (only shown when viewing a class schedule) */}
          {limTab === 'classe' && Boolean(activeClass) && (
            <div className="grid grid-cols-3 gap-2 lg:flex-1 lg:max-w-3xl">
              {GIORNI_EVENTO.map((g) => {
                const active = selectedDay === g.value;
                return (
                  <button
                    key={g.value}
                    type="button"
                    onClick={() => setSelectedDay(g.value)}
                    className={`min-h-[44px] xl:min-h-[48px] px-3 xl:px-4 py-1.5 rounded-xl border text-left cursor-pointer flex flex-col justify-center ${
                      active
                        ? 'surface-active-orange border-[#FF5500]'
                        : 'bg-white border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    <p
                      className={`font-display text-xs sm:text-sm xl:text-base font-extrabold leading-tight ${
                        active ? 'text-[#FF5500]' : 'text-[#09090B]'
                      }`}
                    >
                      {g.label}
                    </p>
                    <p className="text-[11px] xl:text-xs text-zinc-500 truncate hidden sm:block">
                      {g.dateHint}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {/* Single Clean Back / Change Class Action in Modalità Laboratorio */}
          {isLabMode && activeClass && (
            <button
              type="button"
              aria-label="Torna all'elenco classi"
              onClick={() => {
                setSelectedLabClass(null);
                setLabSearch('');
                setLimTab('classe');
              }}
              className="min-h-[44px] xl:min-h-[48px] px-4 xl:px-5 py-2 rounded-xl bg-[#09090B] hover:bg-[#FF5500] text-white text-xs sm:text-sm xl:text-base font-display font-extrabold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 xl:w-5 xl:h-5 text-[#FF7A00] shrink-0" />
              <span>Cambia Classe</span>
            </button>
          )}
        </div>

        {/* Main Viewport Content */}
        {limTab === 'tornei' ? (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 shrink-0">
              <h2 className="font-display text-lg xl:text-2xl font-extrabold tracking-tight text-[#09090B]">
                Risultati Real-Time Tornei — Tutta la Scuola
              </h2>
              <p className="text-xs sm:text-sm xl:text-base text-zinc-500">
                Aggiornamenti live da tutti i campi Panetti e Pitagora senza necessità di accesso
              </p>
            </div>
            <Suspense fallback={<LimTabFallback />}>
              <LiveScoreboard
                partite={partite}
                olimpiadiGare={olimpiadiGare}
                defaultDay={selectedDay}
                limMode
              />
            </Suspense>
          </div>
        ) : limTab === 'tabellone' ? (
          <Suspense fallback={<LimTabFallback />}>
            <TournamentBracketView
              tabelloni={tabelloni}
              squadre={squadre}
              highlightClasse={activeClass}
              limMode
            />
          </Suspense>
        ) : !activeClass ? (
          /* Streamlined, Zero-Clutter Lab Class Picker fitting cleanly in 1920x1080 */
          <section className="flex-1 min-h-0 bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 xl:p-6 flex flex-col gap-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-zinc-100 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 xl:w-12 xl:h-12 rounded-xl bg-[#FFF7F2] border border-[#FF5500]/25 text-[#FF5500] flex items-center justify-center shrink-0">
                  <FlaskConical className="w-5 h-5 xl:w-6 xl:h-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl xl:text-2xl font-extrabold text-[#09090B] leading-tight">
                    Seleziona la Classe presente in Laboratorio
                  </h2>
                  <p className="text-xs sm:text-sm xl:text-base text-zinc-500">
                    Panetti e Pitagora insieme ({CLASSI_ISTITUTO.length} classi) — tocca una classe per aprire subito programma e convocazioni
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                <div className="relative min-w-[240px] xl:min-w-[290px]">
                  <Search className="w-4 h-4 xl:w-5 xl:h-5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={labSearch}
                    onChange={(e) => setLabSearch(e.target.value)}
                    placeholder="Cerca classe (es. 1G, 4 ITIA, 2B)..."
                    aria-label="Cerca classe laboratorio"
                    className="w-full min-h-[44px] xl:min-h-[48px] pl-10 pr-3 py-2 rounded-xl border border-zinc-200 bg-[#F8FAFC] text-sm xl:text-base font-medium text-[#09090B] placeholder:text-zinc-400 focus:outline-none focus:border-[#FF5500]"
                  />
                </div>

                <div className="inline-flex p-1 rounded-xl bg-zinc-100 border border-zinc-200 self-start sm:self-auto">
                  {(['Tutte', 'Panetti', 'Pitagora'] as const).map((filterSede) => (
                    <button
                      key={filterSede}
                      type="button"
                      onClick={() => setLabSedeFilter(filterSede)}
                      className={`px-3 xl:px-4 py-2 rounded-lg text-xs xl:text-sm font-display font-extrabold cursor-pointer whitespace-nowrap ${
                        labSedeFilter === filterSede
                          ? 'bg-[#09090B] text-white'
                          : 'text-zinc-600 hover:text-[#09090B]'
                      }`}
                    >
                      {filterSede === 'Tutte'
                        ? `Tutte (${CLASSI_ISTITUTO.length})`
                        : filterSede === 'Panetti'
                        ? `Panetti (${PANETTI_SETUP_ITEMS.length})`
                        : `Pitagora (${PITAGORA_SETUP_ITEMS.length})`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {labFilteredItems.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-8">
                <p className="text-base xl:text-lg font-medium text-zinc-500 text-center">
                  Nessuna classe corrisponde a &ldquo;{labSearch}&rdquo;.
                </p>
              </div>
            ) : (
              <div className="flex-1 min-h-0 grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-8 gap-2.5 xl:gap-3 content-start lg:overflow-y-auto pr-0.5">
                {labFilteredItems.map((item) => (
                  <LimLabClassTile
                    key={item.classe}
                    item={item}
                    onSelect={(cls) => {
                      setSelectedLabClass(cls);
                      setLabSearch('');
                    }}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          /* Full-Width 1920x1080 Classroom Schedule + Callups + Matches */
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5">
            {/* Programma Orario della Classe */}
            <section
              className={`${
                classMatches.length > 0 ? 'lg:col-span-5' : 'lg:col-span-7'
              } bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 xl:p-6 flex flex-col min-h-0 [contain:layout_style]`}
            >
              <div className="space-y-2 pb-2.5 border-b border-zinc-100 shrink-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CalendarDays className="w-5 h-5 xl:w-6 xl:h-6 text-[#FF5500] shrink-0" />
                    <div className="min-w-0">
                      <h2 className="font-display text-lg xl:text-2xl font-extrabold tracking-tight text-[#09090B] truncate">
                        Programma Classe {activeClass}
                      </h2>
                      <p className="text-xs xl:text-sm text-zinc-500">
                        Attività del Giorno {selectedDay}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs xl:text-sm font-bold text-zinc-500 tabular-nums shrink-0 whitespace-nowrap">
                    {classActivities.length} attività
                  </span>
                </div>
                <ActivityColorLegend compact />
                <p className="text-[11px] xl:text-xs text-zinc-600 font-medium leading-tight">
                  <strong className="text-[#09090B]">Mer 16:</strong>{' '}
                  {activeClass === '4 ITIA_A' ? 'FSL tutto il giorno' : 'Lezione Regolare'}
                  <span className="mx-1.5 text-zinc-400">·</span>
                  <strong className="text-[#09090B]">Mar 22:</strong> {WEEK_EXTRA_DAYS.martedi22.panetti}
                </p>
              </div>

              <div className="pt-2.5 empty:hidden shrink-0">
                <ClassDisciplinaryBanner classe={activeClass} limMode />
              </div>

              {classActivities.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-8 text-center text-sm xl:text-lg text-zinc-500">
                  Nessuna attività programmata per la classe {activeClass} nel Giorno {selectedDay}.
                </div>
              ) : (
                <div
                  className={`flex-1 min-h-0 overflow-y-auto pt-2.5 pr-1 ${
                    classActivities.length >= 5 ? 'space-y-2' : 'space-y-3'
                  }`}
                >
                  {classActivities.map((act) => (
                    <LimActivityCard
                      key={act.id}
                      act={act}
                      nowHHMM={nowHHMM}
                      compact={classActivities.length >= 5}
                      driveUrl={driveUrl}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Convocazioni Tornei */}
            <section
              className={`${
                classMatches.length > 0 ? 'lg:col-span-4' : 'lg:col-span-5'
              } bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 xl:p-6 flex flex-col min-h-0 [contain:layout_style]`}
            >
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-100 shrink-0">
                <div className="min-w-0">
                  <h2 className="font-display text-lg xl:text-2xl font-extrabold tracking-tight text-[#09090B] truncate">
                    Convocazioni Tornei ({activeClass})
                  </h2>
                  <p className="text-xs xl:text-sm text-zinc-500">
                    Alunni giustificati nei tornei — Giorno {selectedDay}
                  </p>
                </div>
                <Users className="w-5 h-5 xl:w-6 xl:h-6 text-[#FF5500] shrink-0" />
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto pt-3 pr-1">
                <CallupsGroupedList
                  callups={classCallups}
                  nowHHMM={nowHHMM}
                  limMode
                  emptyText={`Nessuno studente della ${activeClass} convocato nei tornei o ruoli per il Giorno ${selectedDay}.`}
                />
              </div>
            </section>

            {/* Partite della Classe (3rd full-height column on 1920px when present) */}
            {classMatches.length > 0 && (
              <section className="lg:col-span-3 bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 xl:p-6 flex flex-col min-h-0 [contain:layout_style]">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-100 shrink-0">
                  <div className="min-w-0">
                    <h2 className="font-display text-lg xl:text-2xl font-extrabold tracking-tight text-[#09090B] truncate">
                      Partite ({activeClass})
                    </h2>
                    <p className="text-xs xl:text-sm text-zinc-500">
                      Giorno {selectedDay}
                    </p>
                  </div>
                  <Trophy className="w-5 h-5 xl:w-6 xl:h-6 text-[#FF5500] shrink-0" />
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto pt-3 pr-1 space-y-3">
                  {classMatches.map((m) => (
                    <LimMatchCard key={m.id} match={m} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
