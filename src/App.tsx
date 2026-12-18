import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  DEMO_PRESET_MAP,
  DEMO_USERS_SEED,
  INITIAL_ATTIVITA_CLASSI,
  INITIAL_CONVOCAZIONI,
  INITIAL_IMPOSTAZIONI,
  INITIAL_OLIMPIADI_GARE,
  INITIAL_PARTITE,
  INITIAL_PRE_ROLES,
  INITIAL_SEGNALAZIONI,
  INITIAL_SQUADRE,
  INITIAL_TABELLONI,
} from './data/mockSeed';
import { OFFICIAL_DISTINTE_SQUADRE } from './data/distinteSeed';
import { OFFICIAL_BRACKET_PARTITE, OFFICIAL_TABELLONI } from './data/officialBracketsSeed';
import { OFFICIAL_CALENDARS_ATTIVITA } from './data/officialCalendars';
import { OFFICIAL_CONVOCAZIONI, OFFICIAL_OLIMPIADI_GARE } from './data/officialEventsSeed';
import { isSuperAdminEmail } from './data/schoolData';
import {
  isSupabaseConfigured,
  signInWithSupabaseGoogleOAuth,
  signOutSupabase,
  supabase,
} from './supabase';
import {
  clearSessionCachedProfile,
  confirmProfileOnboardingSupabase,
  deleteAttivitaSupabase,
  deleteConvocazioneSupabase,
  deleteDocenteSupabase,
  deleteGaraOlimpiadiSupabase,
  deletePartitaSupabase,
  deletePreRoleSupabase,
  deleteProfileByStaffSupabase,
  deleteSquadraSupabase,
  deleteTabelloneSupabase,
  fetchSupabaseEventSnapshot,
  fetchSupabasePublicImpostazioni,
  importLiveBackupToSupabase,
  loadOrCreateProfileForSession,
  resolveTeacherReportSupabase,
  saveAttivitaSupabase,
  saveConvocazioneSupabase,
  saveDocenteSupabase,
  saveGaraOlimpiadiSupabase,
  saveImpostazioniSupabase,
  saveLimBroadcastSupabase,
  savePartitaSupabase,
  saveSquadraSupabase,
  saveTabelloneSupabase,
  submitTeacherReportSupabase,
  syncOfficialBracketsToSupabase,
  syncOfficialCalendarsToSupabase,
  syncOfficialDistinteToSupabase,
  syncOfficialEventsToSupabase,
  syncOfficialSeedToSupabase,
  updateProfileByStaffSupabase,
  updateTeacherSedeSupabase,
  upsertPreRoleSupabase,
  writeSessionCachedProfile,
  type LiveDatabaseBackupPayload,
} from './services/supabaseService';
import type {
  ActiveView,
  AttivitaClasse,
  ConvocazioneTorneo,
  DemoPresetId,
  DocenteRecord,
  GaraOlimpiadi,
  ImpostazioniEvento,
  LimBroadcast,
  PartitaTorneo,
  PreRole,
  SedeIstituto,
  SegnalazioneDocente,
  SquadraTorneo,
  StatoEvento,
  TabelloneTorneo,
  UserProfile,
} from './types';
import {
  buildTeamCallups,
  syncBracketFromMatchChange,
  syncMatchesStateForBracket,
  syncMatchesStateForDeletedBracket,
} from './utils/bracketUtils';
import { formatCleanErrorMessage, isQuotaOrRateLimitError } from './utils/errorUtils';
import {
  buildDefaultDocentiRecords,
  isValidSchoolEmail,
  resolveUserIdentityOnLogin,
} from './utils/teacherMatcher';
import {
  resolveActiveEventDay,
  resolveStatoEvento,
} from './utils/eventConfigUtils';
import {
  buildLimClassPath,
  buildLimLabPath,
  buildLimRefereePath,
  formatLimClassSlug,
  LIM_LAB_SLUG,
  LIM_REFEREE_SLUG,
  normalizeBasePath,
  parseLimRoute,
  type LimRouteMatch,
} from './utils/limRouteUtils';
import { DEFAULT_LIM_BROADCAST } from './utils/limBroadcastUtils';
import {
  fetchLiveAuthState,
  fetchLivePublicPayload,
  loadLocalFallbackSnapshot,
  mutateLiveServer,
  probeLiveServerBackend,
  saveLocalFallbackSnapshot,
  subscribeLiveStream,
  submitServerTeacherReport,
  syncServerUserProfile,
  type BackendMode,
  type LiveEventPayloadData,
} from './services/liveBackendService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LimKioskView } from './components/LimKioskView';
import { UrgentBanner } from './components/UrgentBanner';

const EventStatusScreen = lazy(() =>
  import('./components/EventStatusScreen').then((m) => ({ default: m.EventStatusScreen }))
);
const ExternalRefereeView = lazy(() =>
  import('./components/ExternalRefereeView').then((m) => ({ default: m.ExternalRefereeView }))
);
const Footer = lazy(() =>
  import('./components/Footer').then((m) => ({ default: m.Footer }))
);
const LoginView = lazy(() =>
  import('./components/LoginView').then((m) => ({ default: m.LoginView }))
);
const Navbar = lazy(() =>
  import('./components/Navbar').then((m) => ({ default: m.Navbar }))
);
const RefereeConsole = lazy(() =>
  import('./components/RefereeConsole').then((m) => ({ default: m.RefereeConsole }))
);
const RegulationsModal = lazy(() =>
  import('./components/RegulationsModal').then((m) => ({ default: m.RegulationsModal }))
);
const StaffDashboard = lazy(() =>
  import('./components/StaffDashboard').then((m) => ({ default: m.StaffDashboard }))
);
const StudentDashboard = lazy(() =>
  import('./components/StudentDashboard').then((m) => ({ default: m.StudentDashboard }))
);
const StudentOnboarding = lazy(() =>
  import('./components/StudentOnboarding').then((m) => ({ default: m.StudentOnboarding }))
);
const TeacherDashboard = lazy(() =>
  import('./components/TeacherDashboard').then((m) => ({ default: m.TeacherDashboard }))
);

const INVALID_DOMAIN_MSG =
  'Accesso negato: utilizza esclusivamente il tuo account istituzionale @panettipitagora.edu.it';

const AppLoadingFallback = () => (
  <div className="min-h-[100dvh] bg-[#F8FAFC] flex items-center justify-center p-6">
    <div className="text-center space-y-3">
      <div className="w-8 h-8 rounded-full border-2 border-[#FF5500] border-t-transparent animate-spin mx-auto" />
      <p className="font-display text-sm font-bold text-[#09090B]">
        Caricamento portale Lista 1 EN-CORE...
      </p>
    </div>
  </div>
);

function AppShell() {
  const [limRoute, setLimRoute] = useState<LimRouteMatch>(() =>
    parseLimRoute(
      window.location.pathname,
      window.location.search,
      import.meta.env.BASE_URL
    )
  );
  const [hasUrlStateOverride] = useState<boolean>(() => {
    const p = new URLSearchParams(window.location.search);
    return p.has('state') || p.has('demoMode');
  });
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [backendMode, setBackendMode] = useState<BackendMode>('checking');
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [authLoading, setAuthLoading] = useState(
    () => !limRoute.isLimMode && !limRoute.isExternalRefereeMode
  );
  const [loginPending, setLoginPending] = useState(false);
  const [refreshingProfile, setRefreshingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [autoInitBanner, setAutoInitBanner] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [regulationsOpen, setRegulationsOpen] = useState(false);
  const latestServerRevisionRef = useRef<number>(0);
  const loadedProfileUidRef = useRef<string | null>(null);
  const autoSeededRef = useRef<boolean>(false);

  // Event data state (synced from Supabase or local Live Express backend / demo state)
  const [attivita, setAttivita] = useState<AttivitaClasse[]>(INITIAL_ATTIVITA_CLASSI);
  const [convocazioni, setConvocazioni] = useState<ConvocazioneTorneo[]>(INITIAL_CONVOCAZIONI);
  const [partite, setPartite] = useState<PartitaTorneo[]>(INITIAL_PARTITE);
  const [squadre, setSquadre] = useState<SquadraTorneo[]>(INITIAL_SQUADRE);
  const [tabelloni, setTabelloni] = useState<TabelloneTorneo[]>(INITIAL_TABELLONI);
  const [olimpiadiGare, setOlimpiadiGare] = useState<GaraOlimpiadi[]>(INITIAL_OLIMPIADI_GARE);
  const [impostazioni, setImpostazioni] = useState<ImpostazioniEvento>(() => {
    const p = new URLSearchParams(window.location.search);
    const stateParam = p.get('state');
    const demoModeParam = p.get('demoMode');
    if (stateParam === null && demoModeParam === null) return INITIAL_IMPOSTAZIONI;
    return {
      ...INITIAL_IMPOSTAZIONI,
      giornoEvento:
        stateParam !== null ? resolveStatoEvento(stateParam) : INITIAL_IMPOSTAZIONI.giornoEvento,
      demoAbilitate:
        demoModeParam === '1'
          ? 1
          : demoModeParam === '0'
          ? 0
          : INITIAL_IMPOSTAZIONI.demoAbilitate,
    };
  });
  const [limBroadcast, setLimBroadcast] = useState<LimBroadcast>(DEFAULT_LIM_BROADCAST);
  const [docenti, setDocenti] = useState<DocenteRecord[]>(() =>
    limRoute.isLimMode || limRoute.isExternalRefereeMode ? [] : buildDefaultDocentiRecords()
  );

  // Refs prevent stale closures during rapid sequential mobile taps (+1 / status toggles)
  const partiteRef = useRef<PartitaTorneo[]>(partite);
  const tabelloniRef = useRef<TabelloneTorneo[]>(tabelloni);
  const olimpiadiGareRef = useRef<GaraOlimpiadi[]>(olimpiadiGare);

  useEffect(() => {
    partiteRef.current = partite;
  }, [partite]);

  useEffect(() => {
    tabelloniRef.current = tabelloni;
  }, [tabelloni]);

  useEffect(() => {
    olimpiadiGareRef.current = olimpiadiGare;
  }, [olimpiadiGare]);

  // Staff-only state
  const [usersList, setUsersList] = useState<UserProfile[]>(DEMO_USERS_SEED);
  const [preRoles, setPreRoles] = useState<PreRole[]>(INITIAL_PRE_ROLES);
  const [segnalazioni, setSegnalazioni] = useState<SegnalazioneDocente[]>(INITIAL_SEGNALAZIONI);

  // Sync browser back/forward navigation for /staff and /staff/<classe>
  useEffect(() => {
    const onPopState = () => {
      setLimRoute(
        parseLimRoute(
          window.location.pathname,
          window.location.search,
          import.meta.env.BASE_URL
        )
      );
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Update PWA manifest / Apple title when locked on a LIM class or External Referee portal (/staff/arbitri)
  useEffect(() => {
    if (!limRoute.isLimMode && !limRoute.isExternalRefereeMode) return;

    const base = normalizeBasePath(import.meta.env.BASE_URL);
    const prevTitle = document.title;
    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const prevManifestHref = manifestLink?.getAttribute('href') ?? null;
    const appleTitleMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]'
    );
    const prevAppleTitle = appleTitleMeta?.getAttribute('content') ?? null;
    let blobUrl: string | null = null;

    if (limRoute.isExternalRefereeMode) {
      const targetPath = buildLimRefereePath(base);
      document.title = 'Console Arbitri Esterni — Tre Giorni di Cultura e Sport';
      if (appleTitleMeta) {
        appleTitleMeta.setAttribute('content', 'Arbitri Live');
      }
      if (manifestLink) {
        if (import.meta.env.DEV) {
          const dynamicManifest = {
            id: targetPath,
            name: 'Console Arbitri Esterni · Tre Giorni di Cultura e Sport',
            short_name: 'Arbitri Live',
            description: 'Console Arbitri Esterni per gestire punteggi e tabelloni in tempo reale',
            start_url: targetPath,
            scope: targetPath,
            display: 'standalone',
            theme_color: '#09090B',
            background_color: '#09090B',
            icons: [
              { src: `${base}pwa-192x192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
              { src: `${base}pwa-512x512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
              { src: `${base}pwa-maskable-512x512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          };
          blobUrl = URL.createObjectURL(
            new Blob([JSON.stringify(dynamicManifest)], { type: 'application/manifest+json' })
          );
          manifestLink.setAttribute('href', blobUrl);
        } else {
          manifestLink.setAttribute('href', `${base}staff/${LIM_REFEREE_SLUG}/manifest.webmanifest`);
        }
      }
    } else if (limRoute.isLabMode) {
      const targetPath = buildLimLabPath(base);
      document.title = 'LIM Laboratorio — Tre Giorni di Cultura e Sport';
      if (appleTitleMeta) {
        appleTitleMeta.setAttribute('content', 'LIM Lab');
      }
      if (manifestLink) {
        if (import.meta.env.DEV) {
          const dynamicManifest = {
            id: targetPath,
            name: 'LIM Laboratorio · Tre Giorni di Cultura e Sport',
            short_name: 'LIM Lab',
            description: 'Schermo LIM Modalità Laboratorio — tutte le classi Panetti e Pitagora',
            start_url: targetPath,
            scope: targetPath,
            display: 'standalone',
            theme_color: '#09090B',
            background_color: '#09090B',
            icons: [
              { src: `${base}pwa-192x192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
              { src: `${base}pwa-512x512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
              { src: `${base}pwa-maskable-512x512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          };
          blobUrl = URL.createObjectURL(
            new Blob([JSON.stringify(dynamicManifest)], { type: 'application/manifest+json' })
          );
          manifestLink.setAttribute('href', blobUrl);
        } else {
          manifestLink.setAttribute('href', `${base}staff/${LIM_LAB_SLUG}/manifest.webmanifest`);
        }
      }
    } else if (limRoute.limClass) {
      const cls = limRoute.limClass;
      const slug = formatLimClassSlug(cls);
      const targetPath = buildLimClassPath(cls, base);
      document.title = `LIM ${cls} — Tre Giorni di Cultura e Sport`;
      if (appleTitleMeta) {
        appleTitleMeta.setAttribute('content', `LIM ${cls}`);
      }
      if (manifestLink) {
        if (import.meta.env.DEV) {
          const dynamicManifest = {
            id: targetPath,
            name: `LIM ${cls} · Tre Giorni di Cultura e Sport`,
            short_name: `LIM ${cls}`.slice(0, 12),
            description: `Schermo LIM permanente per la classe ${cls}`,
            start_url: targetPath,
            scope: targetPath,
            display: 'standalone',
            theme_color: '#09090B',
            background_color: '#09090B',
            icons: [
              { src: `${base}pwa-192x192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
              { src: `${base}pwa-512x512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
              { src: `${base}pwa-maskable-512x512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          };
          blobUrl = URL.createObjectURL(
            new Blob([JSON.stringify(dynamicManifest)], { type: 'application/manifest+json' })
          );
          manifestLink.setAttribute('href', blobUrl);
        } else {
          manifestLink.setAttribute('href', `${base}staff/${slug}/manifest.webmanifest`);
        }
      }
    } else {
      document.title = 'Configurazione LIM — Tre Giorni di Cultura e Sport';
    }

    return () => {
      document.title = prevTitle;
      if (appleTitleMeta && prevAppleTitle) {
        appleTitleMeta.setAttribute('content', prevAppleTitle);
      }
      if (manifestLink && prevManifestHref) {
        manifestLink.setAttribute('href', prevManifestHref);
      }
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [limRoute.isLimMode, limRoute.isLabMode, limRoute.isExternalRefereeMode, limRoute.limClass]);

  // Support deterministic ?autostart=1 and ?demo=<preset> for direct preview/verification
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const demoParam = params.get('demo') as DemoPresetId | null;
    const autostart = params.get('autostart');

    if (demoParam && demoParam in DEMO_PRESET_MAP) {
      setIsDemoMode(true);
      setCurrentUser({ ...DEMO_PRESET_MAP[demoParam] });
      setActiveView(demoParam === 'arbitro_pallavolo' ? 'arbitro' : demoParam === 'staff_admin' ? 'staff' : 'dashboard');
      setAuthLoading(false);
      return;
    }
    if (autostart === '1') {
      setIsDemoMode(true);
      setCurrentUser({ ...DEMO_PRESET_MAP.studente_attivo });
      setActiveView('dashboard');
      setAuthLoading(false);
      return;
    }
  }, []);

  useEffect(() => {
    if (!limRoute.isLimMode && !limRoute.isExternalRefereeMode && docenti.length === 0) {
      setDocenti(buildDefaultDocentiRecords());
    }
  }, [limRoute.isLimMode, limRoute.isExternalRefereeMode, docenti.length]);

  // Extract clean OAuth callback error params if Google/Supabase returns an error in URL
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(
      window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash
    );
    const oauthErr =
      searchParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error_description') ||
      hashParams.get('error');

    if (oauthErr) {
      setAuthError(
        formatCleanErrorMessage(
          oauthErr,
          'Accesso Google non completato. Riprova con il tuo account istituzionale.'
        )
      );
      searchParams.delete('error');
      searchParams.delete('error_description');
      searchParams.delete('error_code');
      const nextSearch = searchParams.toString();
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, []);

  // Probe Express Live Backend on startup; fall back to direct Supabase when deployed statically
  useEffect(() => {
    let cancelled = false;
    probeLiveServerBackend().then((available) => {
      if (cancelled) return;
      setBackendMode(available ? 'server' : 'supabase');
      if (available) {
        setQuotaExceeded(false);
        console.log(
          '[DATI] Backend live Express attivo: i dati vengono letti da live-db.json / seed ufficiale (server locale), non direttamente da Supabase.'
        );
      } else {
        console.log(
          '[DATI] Backend live non disponibile: i dati verranno letti direttamente da Supabase (vedi VITE_SUPABASE_URL in .env).'
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const applyServerPayloadData = (
    revision: number,
    data: LiveEventPayloadData,
    options?: { forceApply?: boolean }
  ) => {
    if (!options?.forceApply && revision < latestServerRevisionRef.current) {
      return;
    }
    latestServerRevisionRef.current = Math.max(latestServerRevisionRef.current, revision);
    React.startTransition(() => {
      setAttivita(data.attivita);
      setConvocazioni(data.convocazioni);
      partiteRef.current = data.partite;
      setPartite(data.partite);
      setSquadre(data.squadre);
      tabelloniRef.current = data.tabelloni;
      setTabelloni(data.tabelloni);
      olimpiadiGareRef.current = data.olimpiadiGare;
      setOlimpiadiGare(data.olimpiadiGare);
      if (!hasUrlStateOverride) {
        setImpostazioni(data.impostazioni);
      }
      setLimBroadcast(data.limBroadcast);
      if (Array.isArray(data.docenti) && data.docenti.length > 0) {
        setDocenti(data.docenti);
      }
      if (Array.isArray(data.users)) {
        setUsersList(data.users);
      }
      if (Array.isArray(data.preRoles)) {
        setPreRoles(data.preRoles);
      }
      if (Array.isArray(data.segnalazioni)) {
        setSegnalazioni(data.segnalazioni);
      }
    });
  };

  const applySupabaseSnapshot = (
    snap: Awaited<ReturnType<typeof fetchSupabaseEventSnapshot>>
  ) => {
    React.startTransition(() => {
      if (snap.attivita.length > 0) setAttivita(snap.attivita);
      if (snap.convocazioni.length > 0) setConvocazioni(snap.convocazioni);
      if (snap.partite.length > 0) {
        partiteRef.current = snap.partite;
        setPartite(snap.partite);
      }
      if (snap.squadre.length > 0) setSquadre(snap.squadre);
      if (snap.tabelloni.length > 0) {
        tabelloniRef.current = snap.tabelloni;
        setTabelloni(snap.tabelloni);
      }
      if (snap.olimpiadiGare.length > 0) {
        olimpiadiGareRef.current = snap.olimpiadiGare;
        setOlimpiadiGare(snap.olimpiadiGare);
      }
      if (!hasUrlStateOverride) {
        setImpostazioni(snap.impostazioni);
      }
      setLimBroadcast(snap.limBroadcast);
      if (Array.isArray(snap.docenti) && snap.docenti.length > 0) {
        setDocenti(snap.docenti);
      }
      if (Array.isArray(snap.users)) {
        setUsersList(snap.users);
      }
      if (Array.isArray(snap.preRoles)) {
        setPreRoles(snap.preRoles);
      }
      if (Array.isArray(snap.segnalazioni)) {
        setSegnalazioni(snap.segnalazioni);
      }
    });
  };

  const applyLocalFallback = (rateLimited = false) => {
    if (rateLimited) setQuotaExceeded(true);
    const snap = loadLocalFallbackSnapshot();
    if (!snap) return;
    React.startTransition(() => {
      if (Array.isArray(snap.attivita) && snap.attivita.length > 0) setAttivita(snap.attivita);
      if (Array.isArray(snap.convocazioni) && snap.convocazioni.length > 0) {
        setConvocazioni(snap.convocazioni);
      }
      if (Array.isArray(snap.partite) && snap.partite.length > 0) {
        partiteRef.current = snap.partite;
        setPartite(snap.partite);
      }
      if (Array.isArray(snap.squadre) && snap.squadre.length > 0) setSquadre(snap.squadre);
      if (Array.isArray(snap.tabelloni) && snap.tabelloni.length > 0) {
        tabelloniRef.current = snap.tabelloni;
        setTabelloni(snap.tabelloni);
      }
      if (Array.isArray(snap.olimpiadiGare) && snap.olimpiadiGare.length > 0) {
        olimpiadiGareRef.current = snap.olimpiadiGare;
        setOlimpiadiGare(snap.olimpiadiGare);
      }
      if (snap.impostazioni && !hasUrlStateOverride) {
        setImpostazioni(snap.impostazioni);
      }
      if (snap.limBroadcast) setLimBroadcast(snap.limBroadcast);
      if (Array.isArray(snap.preRoles)) setPreRoles(snap.preRoles);
    });
  };

  // Public state bootstrap (Live Server SSE OR single Supabase fetch without persistent listeners)
  useEffect(() => {
    if (isDemoMode || backendMode === 'checking') return;

    if (backendMode === 'server') {
      let cancelled = false;
      const syncPublic = () => {
        fetchLivePublicPayload()
          .then((res) => {
            if (cancelled) return;
            if (limRoute.isLimMode || limRoute.isExternalRefereeMode) {
              applyServerPayloadData(res.revision, res.data);
            } else {
              latestServerRevisionRef.current = Math.max(
                latestServerRevisionRef.current,
                res.revision
              );
              if (!hasUrlStateOverride) {
                setImpostazioni(res.data.impostazioni);
              }
              setLimBroadcast(res.data.limBroadcast);
            }
          })
          .catch(() => {
            // Keep bundled defaults cleanly
          });
      };

      syncPublic();
      const unsubStream = subscribeLiveStream(() => {
        syncPublic();
      });
      return () => {
        cancelled = true;
        unsubStream();
      };
    }

    if (!isSupabaseConfigured) return;

    let cancelled = false;
    if (limRoute.isLimMode || limRoute.isExternalRefereeMode) {
      fetchSupabaseEventSnapshot({ onlyVisible: true })
        .then((snap) => {
          if (cancelled || snap.schemaMissing) return;
          applySupabaseSnapshot(snap);
        })
        .catch((err) => {
          if (cancelled) return;
          if (isQuotaOrRateLimitError(err)) applyLocalFallback(true);
        });
      return () => {
        cancelled = true;
      };
    }

    if (hasUrlStateOverride) return;
    fetchSupabasePublicImpostazioni()
      .then((res) => {
        if (cancelled || res.schemaMissing) return;
        setImpostazioni(res.impostazioni);
        setLimBroadcast(res.limBroadcast);
      })
      .catch((err) => {
        if (cancelled) return;
        if (isQuotaOrRateLimitError(err)) applyLocalFallback(true);
      });
    return () => {
      cancelled = true;
    };
  }, [
    isDemoMode,
    backendMode,
    hasUrlStateOverride,
    limRoute.isLimMode,
    limRoute.isExternalRefereeMode,
  ]);

  // Supabase Auth & Session-Cached Profile Resolution (reads `profiles` once per session)
  useEffect(() => {
    const client = supabase;
    if (
      limRoute.isLimMode ||
      limRoute.isExternalRefereeMode ||
      isDemoMode ||
      !isSupabaseConfigured ||
      !client
    ) {
      setAuthLoading(false);
      return;
    }

    if (backendMode === 'checking') {
      return;
    }

    let cancelled = false;

    const handleSessionUser = async (
      sessionUser: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null
    ) => {
      if (cancelled) return;

      if (!sessionUser) {
        loadedProfileUidRef.current = null;
        clearSessionCachedProfile();
        setCurrentUser(null);
        setAuthLoading(false);
        return;
      }

      if (!isValidSchoolEmail(sessionUser.email)) {
        loadedProfileUidRef.current = null;
        clearSessionCachedProfile();
        await signOutSupabase().catch(() => {});
        if (cancelled) return;
        setCurrentUser(null);
        setAuthError(INVALID_DOMAIN_MSG);
        setAuthLoading(false);
        return;
      }

      // Avoid repeated profile selects on TOKEN_REFRESHED / tab focus / re-renders
      if (loadedProfileUidRef.current === sessionUser.id) {
        setAuthLoading(false);
        return;
      }

      try {
        const email = sessionUser.email!.trim().toLowerCase();
        const meta = sessionUser.user_metadata ?? {};
        const displayName =
          (typeof meta.full_name === 'string' && meta.full_name) ||
          (typeof meta.name === 'string' && meta.name) ||
          email.split('@')[0] ||
          'Utente';

        const profileRes = await loadOrCreateProfileForSession({
          userId: sessionUser.id,
          email,
          displayName,
          docentiList: docenti,
          forceRefresh: false,
        });

        if (cancelled) return;

        let resolvedProfile = profileRes.profile;

        if (backendMode === 'server') {
          const synced = await syncServerUserProfile({ profile: resolvedProfile });
          resolvedProfile = synced.profile;
          writeSessionCachedProfile(resolvedProfile, profileRes.preRole, profileRes.schemaMissing);
        }

        loadedProfileUidRef.current = sessionUser.id;
        setQuotaExceeded(false);
        setAuthError(null);
        setCurrentUser(resolvedProfile);
        if (profileRes.schemaMissing && resolvedProfile.isStaff && backendMode !== 'server') {
          setAutoInitBanner(
            'Tabelle Supabase non ancora create: esegui supabase/migration.sql nel SQL Editor di Supabase per salvare le modifiche.'
          );
        }
      } catch (err) {
        if (cancelled) return;
        if (isQuotaOrRateLimitError(err)) {
          applyLocalFallback(true);
        }
        setAuthError(
          formatCleanErrorMessage(
            err,
            'Errore durante la verifica del profilo istituzionale.'
          )
        );
      } finally {
        if (!cancelled) {
          setAuthLoading(false);
        }
      }
    };

    client.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) {
          if (!cancelled) {
            setAuthError(formatCleanErrorMessage(error, 'Errore lettura sessione.'));
            setAuthLoading(false);
          }
          return;
        }
        return handleSessionUser(data.session?.user ?? null);
      })
      .catch((err) => {
        if (!cancelled) {
          setAuthError(formatCleanErrorMessage(err, 'Errore verifica sessione.'));
          setAuthLoading(false);
        }
      });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED' && loadedProfileUidRef.current === session?.user?.id) {
        return;
      }
      void handleSessionUser(session?.user ?? null);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [isDemoMode, backendMode, limRoute.isLimMode, limRoute.isExternalRefereeMode]);

  // Authenticated data loader (Express Live Server SSE OR one-shot Supabase snapshot)
  useEffect(() => {
    if (isDemoMode || !currentUser || backendMode === 'checking') return;

    if (backendMode === 'server') {
      let cancelled = false;
      const syncAuthenticatedState = () => {
        fetchLiveAuthState()
          .then((res) => {
            if (cancelled) return;
            applyServerPayloadData(res.revision, res.data);
            if (res.callerProfile) {
              writeSessionCachedProfile(res.callerProfile, res.callerPreRole);
              setCurrentUser((prev) => {
                if (!prev || prev.uid !== res.callerProfile!.uid) return prev;
                if (
                  prev.sede === res.callerProfile!.sede &&
                  prev.classe === res.callerProfile!.classe &&
                  prev.role === res.callerProfile!.role &&
                  prev.isStaff === res.callerProfile!.isStaff &&
                  JSON.stringify(prev.arbitroTornei) ===
                    JSON.stringify(res.callerProfile!.arbitroTornei)
                ) {
                  return prev;
                }
                return res.callerProfile!;
              });
            }
          })
          .catch(() => {
            // Keep cached state cleanly without raw JSON noise
          });
      };

      syncAuthenticatedState();
      const unsubStream = subscribeLiveStream(() => {
        syncAuthenticatedState();
      });

      return () => {
        cancelled = true;
        unsubStream();
      };
    }

    if (!isSupabaseConfigured) return;

    let cancelled = false;
    fetchSupabaseEventSnapshot({
      includeDocenti: true,
      includeAdminCollections: currentUser.isStaff,
      onlyVisible: !currentUser.isStaff,
    })
      .then(async (snap) => {
        if (cancelled) return;
        if (snap.schemaMissing) {
          if (currentUser.isStaff) {
            setAutoInitBanner(
              'Tabelle Supabase non ancora create: esegui supabase/migration.sql nel SQL Editor di Supabase.'
            );
          }
          return;
        }

        if (snap.emptyDataset && currentUser.isStaff && !autoSeededRef.current) {
          autoSeededRef.current = true;
          const seededCount = await syncOfficialSeedToSupabase(currentUser.email);
          if (cancelled) return;
          setAutoInitBanner(
            `Database Supabase inizializzato automaticamente con ${seededCount} record ufficiali.`
          );
          const refreshed = await fetchSupabaseEventSnapshot({
            includeDocenti: true,
            includeAdminCollections: true,
            onlyVisible: false,
          });
          if (!cancelled) applySupabaseSnapshot(refreshed);
          return;
        }

        applySupabaseSnapshot(snap);
      })
      .catch((err) => {
        if (cancelled) return;
        if (isQuotaOrRateLimitError(err)) {
          applyLocalFallback(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isDemoMode,
    backendMode,
    currentUser?.uid,
    currentUser?.isStaff,
  ]);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setLoginPending(true);
    try {
      await signInWithSupabaseGoogleOAuth();
    } catch (err) {
      setAuthError(
        formatCleanErrorMessage(
          err,
          'Accesso Google non completato. Riprova con il tuo account @panettipitagora.edu.it.'
        )
      );
      setLoginPending(false);
    }
  };


  const handleRefreshProfile = async () => {
    if (!currentUser || isDemoMode || !supabase) return;
    setRefreshingProfile(true);
    setProfileFeedback(null);
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error) {
        throw error;
      }
      const sessionUser = data.user;
      const email = (sessionUser?.email ?? currentUser.email).trim().toLowerCase();
      if (!isValidSchoolEmail(email)) {
        clearSessionCachedProfile();
        loadedProfileUidRef.current = null;
        await signOutSupabase().catch(() => {});
        setCurrentUser(null);
        setAuthError(INVALID_DOMAIN_MSG);
        return;
      }

      const meta = sessionUser?.user_metadata ?? {};
      const displayName =
        (typeof meta.full_name === 'string' && meta.full_name) ||
        (typeof meta.name === 'string' && meta.name) ||
        currentUser.displayName;

      const res = await loadOrCreateProfileForSession({
        userId: sessionUser?.id ?? currentUser.uid,
        email,
        displayName,
        docentiList: docenti,
        forceRefresh: true,
      });

      let refreshedProfile = res.profile;
      if (backendMode === 'server') {
        const synced = await syncServerUserProfile({ profile: refreshedProfile });
        refreshedProfile = synced.profile;
        writeSessionCachedProfile(refreshedProfile, res.preRole, res.schemaMissing);
      }

      setCurrentUser(refreshedProfile);
      setProfileFeedback(
        res.schemaMissing
          ? 'Profilo locale aggiornato (esegui supabase/migration.sql su Supabase).'
          : 'Profilo aggiornato dal database Supabase.'
      );
      window.setTimeout(() => setProfileFeedback(null), 3500);
    } catch (err) {
      setProfileFeedback(
        formatCleanErrorMessage(err, 'Impossibile aggiornare il profilo in questo momento.')
      );
    } finally {
      setRefreshingProfile(false);
    }
  };

  const handleLogout = async () => {
    setActiveView('dashboard');
    loadedProfileUidRef.current = null;
    clearSessionCachedProfile();
    if (isDemoMode) {
      setIsDemoMode(false);
      setCurrentUser(null);
      return;
    }
    try {
      await signOutSupabase();
    } catch (err) {
      setAuthError(formatCleanErrorMessage(err, 'Disconnessione non riuscita.'));
    }
    setCurrentUser(null);
  };

  // --- MUTATION HANDLERS (Demo Local State OR Live Express Server OR Supabase) ---

  const mutateAndTrack = async (op: string, payload: Record<string, unknown>) => {
    const res = await mutateLiveServer(op, payload);
    latestServerRevisionRef.current = Math.max(latestServerRevisionRef.current, res.revision);
    return res;
  };

  const runRateLimitSafeSupabase = async (
    work: () => Promise<unknown>,
    localOverride?: Partial<Parameters<typeof saveLocalFallbackSnapshot>[0]>
  ) => {
    try {
      await work();
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        setQuotaExceeded(true);
        saveLocalFallbackSnapshot({
          attivita,
          convocazioni,
          partite: partiteRef.current,
          squadre,
          tabelloni: tabelloniRef.current,
          olimpiadiGare: olimpiadiGareRef.current,
          impostazioni,
          limBroadcast,
          preRoles,
          ...localOverride,
        });
        return;
      }
      throw new Error(formatCleanErrorMessage(err));
    }
  };

  const handleConfirmRegistration = async (sede: SedeIstituto, classe: string) => {
    if (!currentUser) return;
    const updatedUser: UserProfile = { ...currentUser, sede, classe };
    setCurrentUser(updatedUser);
    setUsersList((prev) =>
      prev.map((u) => (u.uid === currentUser.uid ? { ...u, sede, classe } : u))
    );
    if (isDemoMode) return;
    writeSessionCachedProfile(updatedUser);
    if (backendMode === 'server') {
      const synced = await syncServerUserProfile({
        sede,
        classe,
        displayName: currentUser.displayName,
      });
      latestServerRevisionRef.current = Math.max(
        latestServerRevisionRef.current,
        synced.revision
      );
      writeSessionCachedProfile(synced.profile);
      setCurrentUser(synced.profile);
      return;
    }
    await runRateLimitSafeSupabase(() =>
      confirmProfileOnboardingSupabase({
        uid: currentUser.uid,
        sede,
        classe,
        displayName: currentUser.displayName,
        currentProfile: currentUser,
      })
    );
  };

  const handleChangeTeacherSede = async (sede: SedeIstituto) => {
    if (!currentUser || currentUser.role !== 'docente') return;
    const updatedUser: UserProfile = { ...currentUser, sede };
    setCurrentUser(updatedUser);
    setUsersList((prev) =>
      prev.map((u) => (u.uid === currentUser.uid ? { ...u, sede } : u))
    );
    if (isDemoMode) return;
    writeSessionCachedProfile(updatedUser);
    if (backendMode === 'server') {
      const synced = await syncServerUserProfile({ sede });
      latestServerRevisionRef.current = Math.max(
        latestServerRevisionRef.current,
        synced.revision
      );
      return;
    }
    await runRateLimitSafeSupabase(() =>
      updateTeacherSedeSupabase(currentUser.uid, sede, currentUser)
    );
  };

  const handleSelectLimClass = (classe: string) => {
    const nextPath = buildLimClassPath(classe, import.meta.env.BASE_URL);
    window.history.pushState({}, '', `${nextPath}${window.location.search}`);
    setLimRoute({
      isLimMode: true,
      isLabMode: false,
      isExternalRefereeMode: false,
      limClass: classe,
    });
  };

  const handleSelectLimLab = () => {
    const nextPath = buildLimLabPath(import.meta.env.BASE_URL);
    window.history.pushState({}, '', `${nextPath}${window.location.search}`);
    setLimRoute({
      isLimMode: true,
      isLabMode: true,
      isExternalRefereeMode: false,
      limClass: null,
    });
  };

  const handleReportTeacher = async (note: string) => {
    if (!currentUser) return;
    const report: SegnalazioneDocente = {
      id: `seg_${Date.now()}`,
      uid: currentUser.uid,
      email: currentUser.email,
      displayName: currentUser.displayName,
      note,
      stato: 'aperta',
      createdAt: new Date().toISOString(),
    };
    setSegnalazioni((prev) => [report, ...prev]);
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await submitServerTeacherReport(report);
      return;
    }
    await runRateLimitSafeSupabase(() => submitTeacherReportSupabase(report));
  };

  const handleSaveAttivita = async (
    item: Omit<AttivitaClasse, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => {
    const nextAttivita = isNew
      ? [...attivita, item]
      : attivita.map((a) => (a.id === item.id ? item : a));
    setAttivita(nextAttivita);
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('saveAttivita', { item });
      return;
    }
    await runRateLimitSafeSupabase(() => saveAttivitaSupabase(item), {
      attivita: nextAttivita,
    });
  };

  const handleDeleteAttivita = async (id: string) => {
    const nextAttivita = attivita.filter((a) => a.id !== id);
    setAttivita(nextAttivita);
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('deleteAttivita', { id });
      return;
    }
    await runRateLimitSafeSupabase(() => deleteAttivitaSupabase(id), {
      attivita: nextAttivita,
    });
  };

  const handleSaveConvocazione = async (
    item: Omit<ConvocazioneTorneo, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => {
    const nextConv = isNew
      ? [...convocazioni, item]
      : convocazioni.map((c) => (c.id === item.id ? item : c));
    setConvocazioni(nextConv);
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('saveConvocazione', { item });
      return;
    }
    await runRateLimitSafeSupabase(() => saveConvocazioneSupabase(item), {
      convocazioni: nextConv,
    });
  };

  const handleDeleteConvocazione = async (id: string) => {
    const nextConv = convocazioni.filter((c) => c.id !== id);
    setConvocazioni(nextConv);
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('deleteConvocazione', { id });
      return;
    }
    await runRateLimitSafeSupabase(() => deleteConvocazioneSupabase(id), {
      convocazioni: nextConv,
    });
  };

  const handleSavePartita = async (
    item: Omit<PartitaTorneo, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => {
    const nextPartiteLocal = isNew
      ? [...partiteRef.current.filter((p) => p.id !== item.id), item]
      : partiteRef.current.map((p) => (p.id === item.id ? item : p));
    partiteRef.current = nextPartiteLocal;

    const updatedBracket = syncBracketFromMatchChange(item, tabelloniRef.current);
    let finalPartite = nextPartiteLocal;
    let syncedChanges: {
      upserts: Array<{ match: PartitaTorneo; isNew: boolean }>;
      deleteIds: string[];
    } | null = null;

    if (updatedBracket) {
      tabelloniRef.current = tabelloniRef.current.map((t) =>
        t.id === updatedBracket.id ? updatedBracket : t
      );
      const syncRes = syncMatchesStateForBracket(updatedBracket, nextPartiteLocal);
      finalPartite = syncRes.nextPartite;
      partiteRef.current = finalPartite;
      syncedChanges = {
        upserts: syncRes.upserts.filter((u) => u.match.id !== item.id),
        deleteIds: syncRes.deleteIds.filter((delId) => delId !== item.id),
      };
    }

    setPartite(finalPartite);
    if (updatedBracket) {
      setTabelloni(tabelloniRef.current);
    }

    if (isDemoMode) return;

    if (backendMode === 'server') {
      const serverOps: Promise<unknown>[] = [mutateAndTrack('savePartita', { item })];
      if (updatedBracket) {
        serverOps.push(mutateAndTrack('saveTabellone', { bracket: updatedBracket }));
        if (syncedChanges) {
          for (const u of syncedChanges.upserts) {
            serverOps.push(mutateAndTrack('savePartita', { item: u.match }));
          }
          for (const delId of syncedChanges.deleteIds) {
            serverOps.push(mutateAndTrack('deletePartita', { id: delId }));
          }
        }
      }
      await Promise.all(serverOps);
      return;
    }

    const ops: Promise<void>[] = [savePartitaSupabase(item)];
    if (updatedBracket) {
      ops.push(saveTabelloneSupabase(updatedBracket));
      if (syncedChanges) {
        for (const u of syncedChanges.upserts) {
          ops.push(savePartitaSupabase(u.match));
        }
        for (const delId of syncedChanges.deleteIds) {
          ops.push(deletePartitaSupabase(delId));
        }
      }
    }
    await runRateLimitSafeSupabase(() => Promise.all(ops), {
      partite: finalPartite,
      tabelloni: tabelloniRef.current,
    });
  };

  const handleDeletePartita = async (id: string) => {
    partiteRef.current = partiteRef.current.filter((p) => p.id !== id);
    setPartite(partiteRef.current);
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('deletePartita', { id });
      return;
    }
    await runRateLimitSafeSupabase(() => deletePartitaSupabase(id), {
      partite: partiteRef.current,
    });
  };

  const handleSaveGaraOlimpiadi = async (
    gara: Omit<GaraOlimpiadi, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => {
    const nextList = isNew
      ? [...olimpiadiGareRef.current.filter((g) => g.id !== gara.id), gara]
      : olimpiadiGareRef.current.map((g) => (g.id === gara.id ? gara : g));
    olimpiadiGareRef.current = nextList;
    setOlimpiadiGare(nextList);
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('saveGaraOlimpiadi', { gara });
      return;
    }
    await runRateLimitSafeSupabase(() => saveGaraOlimpiadiSupabase(gara), {
      olimpiadiGare: nextList,
    });
  };

  const handleDeleteGaraOlimpiadi = async (id: string) => {
    const nextList = olimpiadiGareRef.current.filter((g) => g.id !== id);
    olimpiadiGareRef.current = nextList;
    setOlimpiadiGare(nextList);
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('deleteGaraOlimpiadi', { id });
      return;
    }
    await runRateLimitSafeSupabase(() => deleteGaraOlimpiadiSupabase(id), {
      olimpiadiGare: nextList,
    });
  };

  const handleSyncTeamCallups = async (team: SquadraTorneo) => {
    const prefix = `conv_team_${team.id}_`;
    const generated = buildTeamCallups(
      team,
      currentUser?.email ?? team.updatedBy ?? 'Staff Lista 1 EN-CORE'
    );
    const nextConv = [
      ...convocazioni.filter((c) => !c.id.startsWith(prefix)),
      ...generated,
    ];
    setConvocazioni(nextConv);

    if (isDemoMode) return;

    const existingTeamCallups = convocazioni.filter((c) => c.id.startsWith(prefix));
    const desiredIds = new Set(generated.map((c) => c.id));

    if (backendMode === 'server') {
      await Promise.all([
        ...generated.map((callup) => mutateAndTrack('saveConvocazione', { item: callup })),
        ...existingTeamCallups
          .filter((old) => !desiredIds.has(old.id))
          .map((old) => mutateAndTrack('deleteConvocazione', { id: old.id })),
      ]);
      return;
    }

    await runRateLimitSafeSupabase(
      () =>
        Promise.all([
          ...generated.map((callup) => saveConvocazioneSupabase(callup)),
          ...existingTeamCallups
            .filter((old) => !desiredIds.has(old.id))
            .map((old) => deleteConvocazioneSupabase(old.id)),
        ]),
      { convocazioni: nextConv }
    );
  };

  const handleSaveSquadra = async (
    item: Omit<SquadraTorneo, 'createdAt' | 'updatedAt'>,
    isNew: boolean,
    syncCallups: boolean
  ) => {
    const nextSquadre = isNew
      ? [...squadre, item]
      : squadre.map((s) => (s.id === item.id ? item : s));
    setSquadre(nextSquadre);
    if (isDemoMode) {
      if (syncCallups) {
        await handleSyncTeamCallups(item);
      }
      return;
    }
    if (backendMode === 'server') {
      await mutateAndTrack('saveSquadra', { item });
      if (syncCallups) {
        await handleSyncTeamCallups(item);
      }
      return;
    }
    await runRateLimitSafeSupabase(() => saveSquadraSupabase(item), {
      squadre: nextSquadre,
    });
    if (syncCallups) {
      await handleSyncTeamCallups(item);
    }
  };

  const handleDeleteSquadra = async (id: string) => {
    const prefix = `conv_team_${id}_`;
    const nextSquadre = squadre.filter((s) => s.id !== id);
    const nextConv = convocazioni.filter((c) => !c.id.startsWith(prefix));
    setSquadre(nextSquadre);
    setConvocazioni(nextConv);
    if (isDemoMode) return;
    const relatedCallups = convocazioni.filter((c) => c.id.startsWith(prefix));
    if (backendMode === 'server') {
      await Promise.all([
        mutateAndTrack('deleteSquadra', { id }),
        ...relatedCallups.map((c) => mutateAndTrack('deleteConvocazione', { id: c.id })),
      ]);
      return;
    }
    await runRateLimitSafeSupabase(
      () =>
        Promise.all([
          deleteSquadraSupabase(id),
          ...relatedCallups.map((c) => deleteConvocazioneSupabase(c.id)),
        ]),
      { squadre: nextSquadre, convocazioni: nextConv }
    );
  };

  const handleSaveTabellone = async (
    bracket: Omit<TabelloneTorneo, 'createdAt' | 'updatedAt'>,
    options?: { isStructureReset?: boolean }
  ) => {
    if (bracket.disciplina === 'Olimpiadi') return;

    const exists = tabelloniRef.current.some((t) => t.id === bracket.id);
    tabelloniRef.current = exists
      ? tabelloniRef.current.map((t) => (t.id === bracket.id ? bracket : t))
      : [...tabelloniRef.current, bracket];

    const syncRes = syncMatchesStateForBracket(bracket, partiteRef.current);
    partiteRef.current = syncRes.nextPartite;

    setTabelloni(tabelloniRef.current);
    setPartite(syncRes.nextPartite);

    if (isDemoMode) return;

    if (backendMode === 'server') {
      await Promise.all([
        mutateAndTrack('saveTabellone', {
          bracket,
          isStructureReset: Boolean(options?.isStructureReset),
        }),
        ...syncRes.upserts.map((u) => mutateAndTrack('savePartita', { item: u.match })),
        ...syncRes.deleteIds.map((delId) => mutateAndTrack('deletePartita', { id: delId })),
      ]);
      return;
    }

    await runRateLimitSafeSupabase(
      () =>
        Promise.all([
          saveTabelloneSupabase(bracket),
          ...syncRes.upserts.map((u) => savePartitaSupabase(u.match)),
          ...syncRes.deleteIds.map((delId) => deletePartitaSupabase(delId)),
        ]),
      {
        tabelloni: tabelloniRef.current,
        partite: syncRes.nextPartite,
      }
    );
  };

  const handleDeleteTabellone = async (id: string) => {
    tabelloniRef.current = tabelloniRef.current.filter((t) => t.id !== id);
    const { nextPartite, deleteIds } = syncMatchesStateForDeletedBracket(
      id,
      partiteRef.current
    );
    partiteRef.current = nextPartite;

    setTabelloni(tabelloniRef.current);
    setPartite(nextPartite);

    if (isDemoMode) return;

    if (backendMode === 'server') {
      await Promise.all([
        mutateAndTrack('deleteTabellone', { id }),
        ...deleteIds.map((delId) => mutateAndTrack('deletePartita', { id: delId })),
      ]);
      return;
    }

    await runRateLimitSafeSupabase(
      () =>
        Promise.all([
          deleteTabelloneSupabase(id),
          ...deleteIds.map((delId) => deletePartitaSupabase(delId)),
        ]),
      {
        tabelloni: tabelloniRef.current,
        partite: nextPartite,
      }
    );
  };

  const handleUpdateUser = async (
    uid: string,
    updates: Partial<Pick<UserProfile, 'sede' | 'classe' | 'role' | 'isStaff' | 'arbitroTornei' | 'displayName'>>
  ) => {
    const targetUser = usersList.find((u) => u.uid === uid);
    const safeUpdates =
      targetUser && isSuperAdminEmail(targetUser.email)
        ? {
            ...updates,
            isStaff: true,
            arbitroTornei: [],
            role: targetUser.role,
          }
        : updates;

    setUsersList((prev) =>
      prev.map((u) => (u.uid === uid ? { ...u, ...safeUpdates } : u))
    );
    if (currentUser && currentUser.uid === uid) {
      const nextCurrent = { ...currentUser, ...safeUpdates };
      setCurrentUser(nextCurrent);
      writeSessionCachedProfile(nextCurrent);
    }
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('updateUser', { uid, updates: safeUpdates });
      return;
    }
    await runRateLimitSafeSupabase(() => updateProfileByStaffSupabase(uid, safeUpdates));
  };

  const handleDeleteUser = async (uid: string) => {
    const targetUser = usersList.find((u) => u.uid === uid);
    if (targetUser && isSuperAdminEmail(targetUser.email)) {
      return;
    }
    setUsersList((prev) => prev.filter((u) => u.uid !== uid));
    if (currentUser && currentUser.uid === uid) {
      setCurrentUser(null);
    }
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('deleteUser', { uid });
      return;
    }
    await runRateLimitSafeSupabase(() => deleteProfileByStaffSupabase(uid));
  };

  const handleUpsertPreRole = async (preRole: PreRole) => {
    const nextPreRoles = preRoles.some((p) => p.email === preRole.email)
      ? preRoles.map((p) => (p.email === preRole.email ? preRole : p))
      : [...preRoles, preRole];
    setPreRoles(nextPreRoles);
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('upsertPreRole', { preRole });
      return;
    }
    await runRateLimitSafeSupabase(() => upsertPreRoleSupabase(preRole), {
      preRoles: nextPreRoles,
    });
  };

  const handleDeletePreRole = async (email: string) => {
    const nextPreRoles = preRoles.filter((p) => p.email !== email);
    setPreRoles(nextPreRoles);
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('deletePreRole', { email });
      return;
    }
    await runRateLimitSafeSupabase(() => deletePreRoleSupabase(email), {
      preRoles: nextPreRoles,
    });
  };

  const handleSaveDocente = async (docente: DocenteRecord) => {
    setDocenti((prev) =>
      prev.some((d) => d.id === docente.id)
        ? prev.map((d) => (d.id === docente.id ? docente : d))
        : [docente, ...prev]
    );
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('saveDocente', { docente });
      return;
    }
    await runRateLimitSafeSupabase(() => saveDocenteSupabase(docente));
  };

  const handleDeleteDocente = async (id: string) => {
    setDocenti((prev) => prev.filter((d) => d.id !== id));
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('deleteDocente', { id });
      return;
    }
    await runRateLimitSafeSupabase(() => deleteDocenteSupabase(id));
  };

  const handleResolveSegnalazione = async (seg: SegnalazioneDocente) => {
    setSegnalazioni((prev) =>
      prev.map((s) => (s.id === seg.id ? { ...s, stato: 'risolta' } : s))
    );
    const nextRole: PreRole = {
      email: seg.email,
      isStaff: false,
      arbitroTornei: [],
      forcedRole: 'docente',
      updatedBy: currentUser?.email ?? 'staff@panettipitagora.edu.it',
    };
    await handleUpsertPreRole(nextRole);
    const matchedUser = usersList.find((u) => u.email === seg.email);
    if (matchedUser) {
      await handleUpdateUser(matchedUser.uid, { role: 'docente', classe: '' });
    }
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('resolveSegnalazione', { id: seg.id });
      return;
    }
    await runRateLimitSafeSupabase(() => resolveTeacherReportSupabase(seg.id));
  };

  const handleSaveImpostazioni = async (settings: ImpostazioniEvento) => {
    setImpostazioni(settings);
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('saveImpostazioni', { settings });
      return;
    }
    await runRateLimitSafeSupabase(() => saveImpostazioniSupabase(settings), {
      impostazioni: settings,
    });
  };

  const handleSendLimBroadcast = async (nextBroadcast: LimBroadcast) => {
    if (!currentUser || !isSuperAdminEmail(currentUser.email)) return;
    setLimBroadcast(nextBroadcast);
    if (isDemoMode) return;
    if (backendMode === 'server') {
      await mutateAndTrack('saveLimBroadcast', { broadcast: nextBroadcast });
      return;
    }
    await runRateLimitSafeSupabase(
      () => saveLimBroadcastSupabase(nextBroadcast, currentUser.email),
      { limBroadcast: nextBroadcast }
    );
  };

  const handleSyncSeed = async () => {
    if (!currentUser) return 0;
    if (backendMode === 'server') {
      await mutateAndTrack('resetToOfficialSeed', { scope: 'docenti' });
      const fresh = await fetchLiveAuthState();
      applyServerPayloadData(fresh.revision, fresh.data, { forceApply: true });
      return fresh.data.docenti?.length ?? 172;
    }
    return syncOfficialSeedToSupabase(currentUser.email);
  };

  const handleSyncDistinte = async () => {
    const officialIds = new Set(OFFICIAL_DISTINTE_SQUADRE.map((s) => s.id));
    setSquadre((prev) => [
      ...prev.filter((s) => !officialIds.has(s.id) && s.id !== 'dist_calcio_1i'),
      ...OFFICIAL_DISTINTE_SQUADRE,
    ]);
    if (isDemoMode) return OFFICIAL_DISTINTE_SQUADRE.length;
    if (!currentUser) return 0;
    if (backendMode === 'server') {
      await mutateAndTrack('resetToOfficialSeed', { scope: 'distinte' });
      const fresh = await fetchLiveAuthState();
      applyServerPayloadData(fresh.revision, fresh.data, { forceApply: true });
      return fresh.data.squadre.length;
    }
    return syncOfficialDistinteToSupabase(currentUser.email);
  };

  const handleSyncCalendars = async () => {
    const officialIds = new Set(OFFICIAL_CALENDARS_ATTIVITA.map((a) => a.id));
    setAttivita((prev) => [
      ...prev.filter((a) => !officialIds.has(a.id)),
      ...OFFICIAL_CALENDARS_ATTIVITA,
    ]);
    if (isDemoMode) return OFFICIAL_CALENDARS_ATTIVITA.length;
    if (!currentUser) return 0;
    if (backendMode === 'server') {
      await mutateAndTrack('resetToOfficialSeed', { scope: 'calendars' });
      const fresh = await fetchLiveAuthState();
      applyServerPayloadData(fresh.revision, fresh.data, { forceApply: true });
      return fresh.data.attivita.length;
    }
    return syncOfficialCalendarsToSupabase(currentUser.email);
  };

  const handleSyncEvents = async () => {
    const olimpIds = new Set(OFFICIAL_OLIMPIADI_GARE.map((g) => g.id));
    setOlimpiadiGare((prev) => [
      ...prev.filter((g) => !olimpIds.has(g.id)),
      ...OFFICIAL_OLIMPIADI_GARE,
    ]);
    const convIds = new Set(OFFICIAL_CONVOCAZIONI.map((c) => c.id));
    setConvocazioni((prev) => [
      ...prev.filter((c) => !c.id.startsWith('conv_torneo_') && !convIds.has(c.id)),
      ...OFFICIAL_CONVOCAZIONI,
    ]);
    if (isDemoMode) return OFFICIAL_OLIMPIADI_GARE.length + OFFICIAL_CONVOCAZIONI.length;
    if (!currentUser) return 0;
    if (backendMode === 'server') {
      await mutateAndTrack('resetToOfficialSeed', { scope: 'events' });
      const fresh = await fetchLiveAuthState();
      applyServerPayloadData(fresh.revision, fresh.data, { forceApply: true });
      return fresh.data.olimpiadiGare.length + fresh.data.convocazioni.length;
    }
    return syncOfficialEventsToSupabase(currentUser.email);
  };

  const handleSyncBrackets = async () => {
    const officialBracketIds = new Set(OFFICIAL_TABELLONI.map((t) => t.id));
    const officialMatchIds = new Set(OFFICIAL_BRACKET_PARTITE.map((p) => p.id));
    setTabelloni((prev) => [
      ...prev.filter((t) => !officialBracketIds.has(t.id)),
      ...OFFICIAL_TABELLONI,
    ]);
    setPartite((prev) => [
      ...prev.filter((p) => !p.id.startsWith('br_') && !officialMatchIds.has(p.id)),
      ...OFFICIAL_BRACKET_PARTITE,
    ]);
    if (isDemoMode) return OFFICIAL_TABELLONI.length + OFFICIAL_BRACKET_PARTITE.length;
    if (!currentUser) return 0;
    if (backendMode === 'server') {
      await mutateAndTrack('resetToOfficialSeed', { scope: 'brackets' });
      const fresh = await fetchLiveAuthState();
      applyServerPayloadData(fresh.revision, fresh.data, { forceApply: true });
      return fresh.data.tabelloni.length + fresh.data.partite.length;
    }
    return syncOfficialBracketsToSupabase(currentUser.email);
  };

  const handleImportLiveBackup = async (payload: LiveDatabaseBackupPayload) => {
    let count = 0;
    if (payload.impostazioni) {
      setImpostazioni(payload.impostazioni);
      count += 1;
    }
    if (Array.isArray(payload.tabelloni) && payload.tabelloni.length > 0) {
      setTabelloni(payload.tabelloni);
      tabelloniRef.current = payload.tabelloni;
      count += payload.tabelloni.length;
    }
    if (Array.isArray(payload.partite) && payload.partite.length > 0) {
      setPartite(payload.partite);
      partiteRef.current = payload.partite;
      count += payload.partite.length;
    }
    if (Array.isArray(payload.olimpiadiGare) && payload.olimpiadiGare.length > 0) {
      setOlimpiadiGare(payload.olimpiadiGare);
      olimpiadiGareRef.current = payload.olimpiadiGare;
      count += payload.olimpiadiGare.length;
    }
    if (Array.isArray(payload.preRoles) && payload.preRoles.length > 0) {
      setPreRoles(payload.preRoles);
      count += payload.preRoles.length;
    }
    if (isDemoMode) return count;
    if (!currentUser) return 0;
    if (backendMode === 'server') {
      await mutateAndTrack('importBackup', { backup: payload as unknown as Record<string, unknown> });
      const fresh = await fetchLiveAuthState();
      applyServerPayloadData(fresh.revision, fresh.data, { forceApply: true });
      return count;
    }
    return importLiveBackupToSupabase(payload, currentUser.email);
  };

  const handleSelectDemo = (preset: DemoPresetId) => {
    setAuthError(null);
    setIsDemoMode(true);
    setCurrentUser({ ...DEMO_PRESET_MAP[preset] });
    setActiveView(
      preset === 'arbitro_pallavolo'
        ? 'arbitro'
        : preset === 'staff_admin'
        ? 'staff'
        : 'dashboard'
    );
  };

  const statoEvento: StatoEvento = resolveStatoEvento(impostazioni.giornoEvento);
  const activeEventDay = resolveActiveEventDay(statoEvento);

  if (limRoute.isLimMode) {
    return (
      <LimKioskView
        limClass={limRoute.limClass}
        isLabMode={limRoute.isLabMode}
        impostazioni={impostazioni}
        limBroadcast={limBroadcast}
        attivita={attivita}
        convocazioni={convocazioni}
        partite={partite}
        squadre={squadre}
        tabelloni={tabelloni}
        olimpiadiGare={olimpiadiGare}
        onSelectLimClass={handleSelectLimClass}
        onSelectLimLab={handleSelectLimLab}
      />
    );
  }

  if (limRoute.isExternalRefereeMode) {
    return (
      <Suspense fallback={<AppLoadingFallback />}>
        {quotaExceeded && backendMode !== 'server' && (
          <div className="bg-amber-600 text-white px-4 py-2 text-center text-xs font-display font-bold">
            Limite richieste raggiunto temporaneamente: tabelloni e dati ufficiali locali restano consultabili in fallback.
          </div>
        )}
        <ExternalRefereeView
          partite={partite}
          convocazioni={convocazioni}
          squadre={squadre}
          tabelloni={tabelloni}
          olimpiadiGare={olimpiadiGare}
          defaultDay={activeEventDay}
          onSavePartita={handleSavePartita}
          onDeletePartita={handleDeletePartita}
          onSaveTabellone={handleSaveTabellone}
          onSaveGaraOlimpiadi={handleSaveGaraOlimpiadi}
          onDeleteGaraOlimpiadi={handleDeleteGaraOlimpiadi}
        />
      </Suspense>
    );
  }

  if (authLoading) {
    return <AppLoadingFallback />;
  }

  // States 0 (Stay Tuned) and 4 (Assemblea Today) lock public and non-staff views
  if ((statoEvento === 0 || statoEvento === 4) && (!currentUser || !currentUser.isStaff)) {
    return (
      <Suspense fallback={<AppLoadingFallback />}>
        <EventStatusScreen
          mode={statoEvento}
          impostazioni={impostazioni}
          currentUser={currentUser}
          onGoogleLogin={handleGoogleLogin}
          onSelectDemo={handleSelectDemo}
          onLogout={handleLogout}
          isLoading={loginPending}
          isSupabaseConfigured={isSupabaseConfigured}
          authError={authError}
        />
      </Suspense>
    );
  }

  if (!currentUser) {
    return (
      <Suspense fallback={<AppLoadingFallback />}>
        <LoginView
          impostazioni={impostazioni}
          onGoogleLogin={handleGoogleLogin}
          onSelectDemo={handleSelectDemo}
          authError={authError}
          isLoading={loginPending}
          isSupabaseConfigured={isSupabaseConfigured}
        />
      </Suspense>
    );
  }

  // First-time onboarding (blocking until sede is selected, plus classe for students)
  const needsOnboarding =
    !currentUser.isStaff &&
    (!currentUser.sede || (currentUser.role === 'studente' && !currentUser.classe));

  if (needsOnboarding) {
    return (
      <Suspense fallback={<AppLoadingFallback />}>
        <StudentOnboarding
          user={currentUser}
          onConfirmRegistration={handleConfirmRegistration}
          onReportTeacher={handleReportTeacher}
          onLogout={handleLogout}
        />
      </Suspense>
    );
  }

  // Guard activeView against permissions
  const resolvedView: ActiveView =
    activeView === 'staff' && !currentUser.isStaff
      ? 'dashboard'
      : activeView === 'arbitro' &&
        !currentUser.isStaff &&
        currentUser.arbitroTornei.length === 0
      ? 'dashboard'
      : activeView;

  return (
    <Suspense fallback={<AppLoadingFallback />}>
      <div className="min-h-[100dvh] flex flex-col bg-[#F8FAFC]">
        <Navbar
          user={currentUser}
          activeView={resolvedView}
          onChangeView={setActiveView}
          onOpenRegulations={() => setRegulationsOpen(true)}
          onRefreshProfile={handleRefreshProfile}
          refreshingProfile={refreshingProfile}
          onLogout={handleLogout}
          isDemoMode={isDemoMode}
        />

        {profileFeedback && (
          <div className="bg-zinc-900 text-white px-4 py-2 text-center text-xs font-display font-bold flex items-center justify-center gap-3">
            <span>{profileFeedback}</span>
            <button
              type="button"
              onClick={() => setProfileFeedback(null)}
              className="underline text-[#FF7A00] hover:text-white cursor-pointer"
            >
              Chiudi
            </button>
          </div>
        )}

        {(statoEvento === 0 || statoEvento === 4) && currentUser.isStaff && (
          <div className="bg-[#FF5500] text-white px-4 py-2 text-center text-xs font-display font-bold">
            Stato pubblico impostato su: {statoEvento === 0 ? '0 · Stay Tuned' : '4 · Assemblea di Istituto Today'} (puoi cambiarlo in Console Staff → Impostazioni).
          </div>
        )}

        {autoInitBanner && currentUser.isStaff && (
          <div className="bg-emerald-700 text-white px-4 py-2 text-center text-xs font-display font-bold flex items-center justify-center gap-3">
            <span>{autoInitBanner}</span>
            <button
              type="button"
              onClick={() => setAutoInitBanner(null)}
              className="underline text-white/90 hover:text-white cursor-pointer"
            >
              Chiudi
            </button>
          </div>
        )}

        {quotaExceeded && backendMode !== 'server' && (currentUser.isStaff || activeView === 'arbitro') && (
          <div className="bg-amber-600 text-white px-4 py-2 text-center text-xs font-display font-bold">
            Limite richieste temporaneamente raggiunto. I dati ufficiali e la cache in sessione restano attivi; in Console Staff → Avvisi &amp; Regolamento puoi esportare un backup JSON.
          </div>
        )}

        <UrgentBanner impostazioni={impostazioni} />

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {resolvedView === 'staff' && currentUser.isStaff ? (
            <StaffDashboard
              user={currentUser}
              attivita={attivita}
              convocazioni={convocazioni}
              partite={partite}
              squadre={squadre}
              tabelloni={tabelloni}
              olimpiadiGare={olimpiadiGare}
              users={usersList}
              preRoles={preRoles}
              docenti={docenti}
              segnalazioni={segnalazioni}
              impostazioni={impostazioni}
              limBroadcast={limBroadcast}
              isDemoMode={isDemoMode}
              quotaExceeded={quotaExceeded && backendMode !== 'server'}
              activeDatabaseId={
                backendMode === 'server'
                  ? 'Server Live EN-CORE + Supabase Auth'
                  : 'Supabase PostgreSQL'
              }
              onSaveAttivita={handleSaveAttivita}
              onDeleteAttivita={handleDeleteAttivita}
              onSaveConvocazione={handleSaveConvocazione}
              onDeleteConvocazione={handleDeleteConvocazione}
              onSaveSquadra={handleSaveSquadra}
              onDeleteSquadra={handleDeleteSquadra}
              onSyncTeamCallups={handleSyncTeamCallups}
              onSaveTabellone={handleSaveTabellone}
              onDeleteTabellone={handleDeleteTabellone}
              onSavePartita={handleSavePartita}
              onDeletePartita={handleDeletePartita}
              onSaveGaraOlimpiadi={handleSaveGaraOlimpiadi}
              onDeleteGaraOlimpiadi={handleDeleteGaraOlimpiadi}
              onUpdateUser={handleUpdateUser}
              onDeleteUser={handleDeleteUser}
              onUpsertPreRole={handleUpsertPreRole}
              onDeletePreRole={handleDeletePreRole}
              onSaveDocente={handleSaveDocente}
              onDeleteDocente={handleDeleteDocente}
              onResolveSegnalazione={handleResolveSegnalazione}
              onSaveImpostazioni={handleSaveImpostazioni}
              onSendLimBroadcast={handleSendLimBroadcast}
              onSyncSeed={handleSyncSeed}
              onSyncDistinte={handleSyncDistinte}
              onSyncCalendars={handleSyncCalendars}
              onSyncEvents={handleSyncEvents}
              onSyncBrackets={handleSyncBrackets}
              onImportLiveBackup={handleImportLiveBackup}
            />
          ) : resolvedView === 'arbitro' &&
            (currentUser.isStaff || currentUser.arbitroTornei.length > 0) ? (
            <RefereeConsole
              user={currentUser}
              partite={partite}
              convocazioni={convocazioni}
              squadre={squadre}
              tabelloni={tabelloni}
              olimpiadiGare={olimpiadiGare}
              defaultDay={activeEventDay}
              onSavePartita={handleSavePartita}
              onDeletePartita={handleDeletePartita}
              onSaveTabellone={handleSaveTabellone}
              onSaveGaraOlimpiadi={handleSaveGaraOlimpiadi}
              onDeleteGaraOlimpiadi={handleDeleteGaraOlimpiadi}
            />
          ) : currentUser.role === 'docente' ? (
            <TeacherDashboard
              user={currentUser}
              attivita={attivita}
              convocazioni={convocazioni}
              partite={partite}
              squadre={squadre}
              tabelloni={tabelloni}
              olimpiadiGare={olimpiadiGare}
              defaultDay={activeEventDay}
              cineforumDriveUrl={impostazioni.cineforumDriveUrl}
              onChangeSede={handleChangeTeacherSede}
              onOpenRegulations={() => setRegulationsOpen(true)}
            />
          ) : (
            <StudentDashboard
              user={currentUser}
              attivita={attivita}
              convocazioni={convocazioni}
              partite={partite}
              squadre={squadre}
              tabelloni={tabelloni}
              olimpiadiGare={olimpiadiGare}
              defaultDay={activeEventDay}
              cineforumDriveUrl={impostazioni.cineforumDriveUrl}
              onOpenRegulations={() => setRegulationsOpen(true)}
            />
          )}
        </main>

        <RegulationsModal
          open={regulationsOpen}
          pdfUrl={impostazioni.regolamentoPdfUrl}
          onClose={() => setRegulationsOpen(false)}
        />

        <Footer showAdminContact />
      </div>
    </Suspense>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
