import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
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
import {
  auth,
  googleOAuthClientId,
  googleProvider,
  isFirebaseConfigured,
  signInWithDirectGoogleOAuth,
  testConnection,
} from './firebase';
import { isSuperAdminEmail } from './data/schoolData';
import {
  confirmUserOnboardingDoc,
  createUserProfileDoc,
  deleteAttivitaClasseDoc,
  deleteConvocazioneDoc,
  deleteDocenteDoc,
  deleteGaraOlimpiadiDoc,
  deletePartitaDoc,
  deletePreRoleDoc,
  deleteSquadraDoc,
  deleteTabelloneDoc,
  deleteUserProfileDoc,
  fetchPreRole,
  fetchUserProfile,
  resolveTeacherReportDoc,
  saveAttivitaClasseDoc,
  saveConvocazioneDoc,
  saveDocenteDoc,
  saveGaraOlimpiadiDoc,
  saveImpostazioniDoc,
  saveLimBroadcastDoc,
  savePartitaDoc,
  saveSquadraDoc,
  saveTabelloneDoc,
  staffUpdateUserDoc,
  submitTeacherReportDoc,
  subscribeEventData,
  subscribeLimEventData,
  subscribePublicImpostazioni,
  subscribeStaffAdminCollections,
  syncOfficialDistinteToFirestore,
  syncOfficialDocentiAndSeedIfEmpty,
  updateUserSedeDoc,
  upsertPreRoleDoc,
} from './services/firestoreService';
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
  formatLimClassSlug,
  LIM_LAB_SLUG,
  normalizeBasePath,
  parseLimRoute,
  type LimRouteMatch,
} from './utils/limRouteUtils';
import { DEFAULT_LIM_BROADCAST } from './utils/limBroadcastUtils';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LimKioskView } from './components/LimKioskView';
import { UrgentBanner } from './components/UrgentBanner';

const EventStatusScreen = lazy(() =>
  import('./components/EventStatusScreen').then((m) => ({ default: m.EventStatusScreen }))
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
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [authLoading, setAuthLoading] = useState(() => !limRoute.isLimMode);
  const [loginPending, setLoginPending] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [regulationsOpen, setRegulationsOpen] = useState(false);

  // Event data state (synced from Firestore when logged in with Firebase, or local demo state)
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
    limRoute.isLimMode ? [] : buildDefaultDocentiRecords()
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

  // Update PWA manifest / Apple title when locked on a LIM class (/staff/1G) so "Add to Home Screen" opens that exact class
  useEffect(() => {
    if (!limRoute.isLimMode) return;

    const base = normalizeBasePath(import.meta.env.BASE_URL);
    const prevTitle = document.title;
    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const prevManifestHref = manifestLink?.getAttribute('href') ?? null;
    const appleTitleMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]'
    );
    const prevAppleTitle = appleTitleMeta?.getAttribute('content') ?? null;
    let blobUrl: string | null = null;

    if (limRoute.isLabMode) {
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
  }, [limRoute.isLimMode, limRoute.isLabMode, limRoute.limClass]);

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
    if (!limRoute.isLimMode && docenti.length === 0) {
      setDocenti(buildDefaultDocentiRecords());
    }
  }, [limRoute.isLimMode, docenti.length]);

  // Public real-time listener for impostazioni/evento (and full visible schedule on unauthenticated /staff LIM mode)
  useEffect(() => {
    if (isDemoMode || !isFirebaseConfigured) return;

    if (limRoute.isLimMode) {
      const unsubs = subscribeLimEventData({
        onAttivita: setAttivita,
        onConvocazioni: setConvocazioni,
        onPartite: setPartite,
        onSquadre: setSquadre,
        onTabelloni: setTabelloni,
        onOlimpiadiGare: setOlimpiadiGare,
        onImpostazioni: (settings) => {
          if (!hasUrlStateOverride) {
            setImpostazioni(settings);
          }
        },
        onLimBroadcast: setLimBroadcast,
      });
      return () => {
        unsubs.forEach((u) => u());
      };
    }

    if (hasUrlStateOverride) return;
    const unsub = subscribePublicImpostazioni(setImpostazioni);
    return () => unsub();
  }, [isDemoMode, hasUrlStateOverride, limRoute.isLimMode]);

  // Firebase Auth & connection initialization
  useEffect(() => {
    const activeAuth = auth;
    if (limRoute.isLimMode || isDemoMode || !isFirebaseConfigured || !activeAuth) {
      setAuthLoading(false);
      return;
    }

    testConnection();

    const unsub = onAuthStateChanged(activeAuth, async (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setAuthLoading(false);
        return;
      }

      if (!isValidSchoolEmail(fbUser.email)) {
        await signOut(activeAuth);
        setCurrentUser(null);
        setAuthError(INVALID_DOMAIN_MSG);
        setAuthLoading(false);
        return;
      }

      try {
        const email = fbUser.email!.trim().toLowerCase();
        const [existingProfile, preRole] = await Promise.all([
          fetchUserProfile(fbUser.uid),
          fetchPreRole(email).catch(() => null),
        ]);

        const resolved = resolveUserIdentityOnLogin({
          uid: fbUser.uid,
          email,
          displayName: fbUser.displayName,
          existingProfile,
          preRole,
          docentiList: docenti,
        });

        if (!existingProfile) {
          await createUserProfileDoc(resolved);
        } else if (
          resolved.isStaff !== existingProfile.isStaff ||
          resolved.role !== existingProfile.role ||
          JSON.stringify(resolved.arbitroTornei) !== JSON.stringify(existingProfile.arbitroTornei)
        ) {
          // Keep existing profile aligned if pre_roles or super-admin rights changed since last login
          if (resolved.isStaff) {
            await staffUpdateUserDoc(fbUser.uid, {
              isStaff: resolved.isStaff,
              role: resolved.role,
              arbitroTornei: resolved.arbitroTornei,
            });
          }
        }

        setAuthError(null);
        setCurrentUser(resolved);
      } catch (err) {
        console.error('Errore risoluzione profilo:', err);
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Errore durante la verifica del profilo istituzionale.'
        );
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsub();
  }, [isDemoMode, limRoute.isLimMode]);

  // Real-time Firestore subscriptions when authenticated with Firebase
  useEffect(() => {
    if (isDemoMode || !currentUser || !isFirebaseConfigured) return;

    const unsubs = subscribeEventData({
      onAttivita: setAttivita,
      onConvocazioni: setConvocazioni,
      onPartite: setPartite,
      onSquadre: setSquadre,
      onTabelloni: setTabelloni,
      onOlimpiadiGare: setOlimpiadiGare,
      onImpostazioni: setImpostazioni,
      onLimBroadcast: setLimBroadcast,
      onDocenti: setDocenti,
    });

    let staffUnsubs: (() => void)[] = [];
    if (currentUser.isStaff) {
      staffUnsubs = subscribeStaffAdminCollections({
        onUsers: setUsersList,
        onPreRoles: setPreRoles,
        onSegnalazioni: setSegnalazioni,
      });
    }

    return () => {
      unsubs.forEach((u) => u());
      staffUnsubs.forEach((u) => u());
    };
  }, [isDemoMode, currentUser?.uid, currentUser?.isStaff]);

  const handleGoogleLogin = async () => {
    if (!auth) return;
    setAuthError(null);
    setLoginPending(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!isValidSchoolEmail(cred.user.email)) {
        await signOut(auth);
        setAuthError(INVALID_DOMAIN_MSG);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes('unauthorized-domain')) {
        setAuthError(
          'Dominio non ancora autorizzato in Firebase Authentication → Settings → Authorized domains.'
        );
      } else if (message.includes('popup-blocked')) {
        setAuthError(
          'Popup bloccato dal browser: consenti i popup per questo sito e riprova.'
        );
      } else if (
        message.includes('network-request-failed') ||
        message.includes('internal-error') ||
        message.includes('popup-closed-by-user')
      ) {
        setAuthError(
          'Connessione verso Firebase interrotta dalla rete scolastica: usa il pulsante principale "Accedi con Google".'
        );
      } else {
        setAuthError(
          'Accesso Google non completato. Riprova con il tuo account @panettipitagora.edu.it.'
        );
      }
    } finally {
      setLoginPending(false);
    }
  };

  const handleDirectGoogleLogin = async () => {
    if (!auth) return;
    setAuthError(null);
    setLoginPending(true);
    try {
      const cred = await signInWithDirectGoogleOAuth();
      if (!isValidSchoolEmail(cred.user.email)) {
        await signOut(auth);
        setAuthError(INVALID_DOMAIN_MSG);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!message.includes('popup-closed-by-user')) {
        setAuthError(
          `Accesso Google non completato (${message}). Se il problema persiste prova "In caso di malfunzionamento clicca qui" qui sotto.`
        );
      }
    } finally {
      setLoginPending(false);
    }
  };

  const handleLogout = async () => {
    setActiveView('dashboard');
    if (isDemoMode) {
      setIsDemoMode(false);
      setCurrentUser(null);
      return;
    }
    if (auth) {
      await signOut(auth);
    }
    setCurrentUser(null);
  };

  // --- MUTATION HANDLERS (Demo Local State OR Cloud Firestore) ---

  const handleConfirmRegistration = async (sede: SedeIstituto, classe: string) => {
    if (!currentUser) return;
    if (isDemoMode) {
      setCurrentUser({ ...currentUser, sede, classe });
      setUsersList((prev) =>
        prev.map((u) => (u.uid === currentUser.uid ? { ...u, sede, classe } : u))
      );
      return;
    }
    await confirmUserOnboardingDoc(currentUser.uid, sede, classe, currentUser.displayName);
    setCurrentUser({ ...currentUser, sede, classe });
  };

  const handleChangeTeacherSede = async (sede: SedeIstituto) => {
    if (!currentUser || currentUser.role !== 'docente') return;
    if (isDemoMode) {
      setCurrentUser({ ...currentUser, sede });
      setUsersList((prev) =>
        prev.map((u) => (u.uid === currentUser.uid ? { ...u, sede } : u))
      );
      return;
    }
    await updateUserSedeDoc(currentUser.uid, sede);
    setCurrentUser({ ...currentUser, sede });
  };

  const handleSelectLimClass = (classe: string) => {
    const nextPath = buildLimClassPath(classe, import.meta.env.BASE_URL);
    window.history.pushState({}, '', `${nextPath}${window.location.search}`);
    setLimRoute({ isLimMode: true, isLabMode: false, limClass: classe });
  };

  const handleSelectLimLab = () => {
    const nextPath = buildLimLabPath(import.meta.env.BASE_URL);
    window.history.pushState({}, '', `${nextPath}${window.location.search}`);
    setLimRoute({ isLimMode: true, isLabMode: true, limClass: null });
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
    if (isDemoMode) {
      setSegnalazioni((prev) => [report, ...prev]);
      return;
    }
    await submitTeacherReportDoc(report);
  };

  const handleSaveAttivita = async (
    item: Omit<AttivitaClasse, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => {
    if (isDemoMode) {
      setAttivita((prev) =>
        isNew ? [...prev, item] : prev.map((a) => (a.id === item.id ? item : a))
      );
      return;
    }
    await saveAttivitaClasseDoc(item, isNew);
  };

  const handleDeleteAttivita = async (id: string) => {
    if (isDemoMode) {
      setAttivita((prev) => prev.filter((a) => a.id !== id));
      return;
    }
    await deleteAttivitaClasseDoc(id);
  };

  const handleSaveConvocazione = async (
    item: Omit<ConvocazioneTorneo, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => {
    if (isDemoMode) {
      setConvocazioni((prev) =>
        isNew ? [...prev, item] : prev.map((c) => (c.id === item.id ? item : c))
      );
      return;
    }
    await saveConvocazioneDoc(item, isNew);
  };

  const handleDeleteConvocazione = async (id: string) => {
    if (isDemoMode) {
      setConvocazioni((prev) => prev.filter((c) => c.id !== id));
      return;
    }
    await deleteConvocazioneDoc(id);
  };

  const handleSavePartita = async (
    item: Omit<PartitaTorneo, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => {
    const nextPartiteLocal = isNew
      ? [...partiteRef.current.filter((p) => p.id !== item.id), item]
      : partiteRef.current.map((p) => (p.id === item.id ? item : p));
    partiteRef.current = nextPartiteLocal;

    // Check if this match is linked to a tournament bracket node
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

    if (isDemoMode) {
      setPartite(finalPartite);
      if (updatedBracket) {
        setTabelloni(tabelloniRef.current);
      }
      return;
    }

    const ops: Promise<void>[] = [savePartitaDoc(item, isNew)];
    if (updatedBracket) {
      // Do NOT pass isStructureReset here so Referees respect Firestore rules (keys: ['nodes', 'updatedBy', 'updatedAt'])
      ops.push(saveTabelloneDoc(updatedBracket, { knownExists: true }));
      if (syncedChanges) {
        for (const u of syncedChanges.upserts) {
          ops.push(savePartitaDoc(u.match, u.isNew));
        }
        for (const delId of syncedChanges.deleteIds) {
          ops.push(deletePartitaDoc(delId));
        }
      }
    }
    await Promise.all(ops);
  };

  const handleDeletePartita = async (id: string) => {
    partiteRef.current = partiteRef.current.filter((p) => p.id !== id);
    if (isDemoMode) {
      setPartite(partiteRef.current);
      return;
    }
    await deletePartitaDoc(id);
  };

  const handleSaveGaraOlimpiadi = async (
    gara: Omit<GaraOlimpiadi, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => {
    const nextList = isNew
      ? [...olimpiadiGareRef.current.filter((g) => g.id !== gara.id), gara]
      : olimpiadiGareRef.current.map((g) => (g.id === gara.id ? gara : g));
    olimpiadiGareRef.current = nextList;
    if (isDemoMode) {
      setOlimpiadiGare(nextList);
      return;
    }
    await saveGaraOlimpiadiDoc(gara, isNew);
  };

  const handleDeleteGaraOlimpiadi = async (id: string) => {
    const nextList = olimpiadiGareRef.current.filter((g) => g.id !== id);
    olimpiadiGareRef.current = nextList;
    if (isDemoMode) {
      setOlimpiadiGare(nextList);
      return;
    }
    await deleteGaraOlimpiadiDoc(id);
  };

  const handleSyncTeamCallups = async (team: SquadraTorneo) => {
    const prefix = `conv_team_${team.id}_`;
    const generated = buildTeamCallups(
      team,
      currentUser?.email ?? team.updatedBy ?? 'Staff Lista 1 EN-CORE'
    );

    if (isDemoMode) {
      setConvocazioni((prev) => [
        ...prev.filter((c) => !c.id.startsWith(prefix)),
        ...generated,
      ]);
      return;
    }

    const existingTeamCallups = convocazioni.filter((c) => c.id.startsWith(prefix));
    const existingIds = new Set(existingTeamCallups.map((c) => c.id));
    const desiredIds = new Set(generated.map((c) => c.id));

    await Promise.all([
      ...generated.map((callup) =>
        saveConvocazioneDoc(callup, !existingIds.has(callup.id))
      ),
      ...existingTeamCallups
        .filter((old) => !desiredIds.has(old.id))
        .map((old) => deleteConvocazioneDoc(old.id)),
    ]);
  };

  const handleSaveSquadra = async (
    item: Omit<SquadraTorneo, 'createdAt' | 'updatedAt'>,
    isNew: boolean,
    syncCallups: boolean
  ) => {
    if (isDemoMode) {
      setSquadre((prev) =>
        isNew ? [...prev, item] : prev.map((s) => (s.id === item.id ? item : s))
      );
      if (syncCallups) {
        await handleSyncTeamCallups(item);
      }
      return;
    }
    await saveSquadraDoc(item, isNew);
    if (syncCallups) {
      await handleSyncTeamCallups(item);
    }
  };

  const handleDeleteSquadra = async (id: string) => {
    const prefix = `conv_team_${id}_`;
    if (isDemoMode) {
      setSquadre((prev) => prev.filter((s) => s.id !== id));
      setConvocazioni((prev) => prev.filter((c) => !c.id.startsWith(prefix)));
      return;
    }
    const relatedCallups = convocazioni.filter((c) => c.id.startsWith(prefix));
    await Promise.all([
      deleteSquadraDoc(id),
      ...relatedCallups.map((c) => deleteConvocazioneDoc(c.id)),
    ]);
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

    if (isDemoMode) {
      setTabelloni(tabelloniRef.current);
      setPartite(syncRes.nextPartite);
      return;
    }

    await Promise.all([
      saveTabelloneDoc(bracket, { ...options, knownExists: exists }),
      ...syncRes.upserts.map((u) => savePartitaDoc(u.match, u.isNew)),
      ...syncRes.deleteIds.map((delId) => deletePartitaDoc(delId)),
    ]);
  };

  const handleDeleteTabellone = async (id: string) => {
    tabelloniRef.current = tabelloniRef.current.filter((t) => t.id !== id);
    const { nextPartite, deleteIds } = syncMatchesStateForDeletedBracket(
      id,
      partiteRef.current
    );
    partiteRef.current = nextPartite;

    if (isDemoMode) {
      setTabelloni(tabelloniRef.current);
      setPartite(nextPartite);
      return;
    }

    await Promise.all([
      deleteTabelloneDoc(id),
      ...deleteIds.map((delId) => deletePartitaDoc(delId)),
    ]);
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

    if (isDemoMode) {
      setUsersList((prev) =>
        prev.map((u) => (u.uid === uid ? { ...u, ...safeUpdates } : u))
      );
      if (currentUser && currentUser.uid === uid) {
        setCurrentUser({ ...currentUser, ...safeUpdates });
      }
      return;
    }
    await staffUpdateUserDoc(uid, safeUpdates);
    if (currentUser && currentUser.uid === uid) {
      setCurrentUser({ ...currentUser, ...safeUpdates });
    }
  };

  const handleDeleteUser = async (uid: string) => {
    const targetUser = usersList.find((u) => u.uid === uid);
    if (targetUser && isSuperAdminEmail(targetUser.email)) {
      return;
    }
    if (isDemoMode) {
      setUsersList((prev) => prev.filter((u) => u.uid !== uid));
      if (currentUser && currentUser.uid === uid) {
        setCurrentUser(null);
      }
      return;
    }
    await deleteUserProfileDoc(uid);
  };

  const handleUpsertPreRole = async (preRole: PreRole) => {
    if (isDemoMode) {
      setPreRoles((prev) => {
        const exists = prev.some((p) => p.email === preRole.email);
        return exists
          ? prev.map((p) => (p.email === preRole.email ? preRole : p))
          : [...prev, preRole];
      });
      return;
    }
    await upsertPreRoleDoc(preRole);
  };

  const handleDeletePreRole = async (email: string) => {
    if (isDemoMode) {
      setPreRoles((prev) => prev.filter((p) => p.email !== email));
      return;
    }
    await deletePreRoleDoc(email);
  };

  const handleSaveDocente = async (docente: DocenteRecord, isNew: boolean) => {
    if (isDemoMode) {
      setDocenti((prev) =>
        isNew ? [docente, ...prev] : prev.map((d) => (d.id === docente.id ? docente : d))
      );
      return;
    }
    await saveDocenteDoc(docente, isNew);
  };

  const handleDeleteDocente = async (id: string) => {
    if (isDemoMode) {
      setDocenti((prev) => prev.filter((d) => d.id !== id));
      return;
    }
    await deleteDocenteDoc(id);
  };

  const handleResolveSegnalazione = async (seg: SegnalazioneDocente) => {
    if (isDemoMode) {
      setSegnalazioni((prev) =>
        prev.map((s) => (s.id === seg.id ? { ...s, stato: 'risolta' } : s))
      );
      await handleUpsertPreRole({
        email: seg.email,
        isStaff: false,
        arbitroTornei: [],
        forcedRole: 'docente',
        updatedBy: currentUser?.email ?? 'staff@panettipitagora.edu.it',
      });
      return;
    }
    await upsertPreRoleDoc({
      email: seg.email,
      isStaff: false,
      arbitroTornei: [],
      forcedRole: 'docente',
      updatedBy: currentUser?.email ?? 'staff@panettipitagora.edu.it',
    });
    const matchedUser = usersList.find((u) => u.email === seg.email);
    if (matchedUser) {
      await staffUpdateUserDoc(matchedUser.uid, { role: 'docente', classe: '' });
    }
    await resolveTeacherReportDoc(seg.id);
  };

  const handleSaveImpostazioni = async (settings: ImpostazioniEvento) => {
    if (isDemoMode) {
      setImpostazioni(settings);
      return;
    }
    await saveImpostazioniDoc(settings);
  };

  const handleSendLimBroadcast = async (nextBroadcast: LimBroadcast) => {
    if (!currentUser || !isSuperAdminEmail(currentUser.email)) return;
    if (isDemoMode) {
      setLimBroadcast(nextBroadcast);
      return;
    }
    await saveLimBroadcastDoc(nextBroadcast, currentUser.email);
  };

  const handleSyncSeedToFirestore = async () => {
    if (!currentUser) return 0;
    const res = await syncOfficialDocentiAndSeedIfEmpty(currentUser.email);
    return res.seededCount;
  };

  const handleSyncDistinteToFirestore = async () => {
    if (isDemoMode) {
      const existingIds = new Set(squadre.map((s) => s.id));
      const missing = OFFICIAL_DISTINTE_SQUADRE.filter((s) => !existingIds.has(s.id));
      if (missing.length > 0) {
        setSquadre((prev) => [...prev, ...missing]);
      }
      return missing.length;
    }
    if (!currentUser) return 0;
    const res = await syncOfficialDistinteToFirestore(currentUser.email);
    return res.importedCount;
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

  if (authLoading) {
    return <AppLoadingFallback />;
  }

  const statoEvento: StatoEvento = resolveStatoEvento(impostazioni.giornoEvento);
  const activeEventDay = resolveActiveEventDay(statoEvento);

  // States 0 (Stay Tuned) and 4 (Assemblea Today) lock public and non-staff views
  if ((statoEvento === 0 || statoEvento === 4) && (!currentUser || !currentUser.isStaff)) {
    return (
      <Suspense fallback={<AppLoadingFallback />}>
        <EventStatusScreen
          mode={statoEvento}
          impostazioni={impostazioni}
          currentUser={currentUser}
          onGoogleLogin={handleGoogleLogin}
          onDirectGoogleLogin={googleOAuthClientId ? handleDirectGoogleLogin : undefined}
          onSelectDemo={handleSelectDemo}
          onLogout={handleLogout}
          isLoading={loginPending}
          isFirebaseConfigured={isFirebaseConfigured}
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
          onDirectGoogleLogin={googleOAuthClientId ? handleDirectGoogleLogin : undefined}
          onSelectDemo={handleSelectDemo}
          authError={authError}
          isLoading={loginPending}
          isFirebaseConfigured={isFirebaseConfigured}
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
          onLogout={handleLogout}
          isDemoMode={isDemoMode}
        />

        {(statoEvento === 0 || statoEvento === 4) && currentUser.isStaff && (
          <div className="bg-[#FF5500] text-white px-4 py-2 text-center text-xs font-display font-bold">
            Stato pubblico impostato su: {statoEvento === 0 ? '0 · Stay Tuned' : '4 · Assemblea di Istituto Today'} (puoi cambiarlo in Console Staff → Impostazioni).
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
              onSyncSeedToFirestore={handleSyncSeedToFirestore}
              onSyncDistinteToFirestore={handleSyncDistinteToFirestore}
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
