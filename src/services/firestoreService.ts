import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  INITIAL_ATTIVITA_CLASSI,
  INITIAL_CONVOCAZIONI,
  INITIAL_IMPOSTAZIONI,
  INITIAL_OLIMPIADI_GARE,
  INITIAL_PARTITE,
  INITIAL_SQUADRE,
  INITIAL_TABELLONI,
} from '../data/mockSeed';
import { OFFICIAL_DISTINTE_SQUADRE } from '../data/distinteSeed';
import type {
  AttivitaClasse,
  ConvocazioneTorneo,
  Disciplina,
  DocenteRecord,
  GaraOlimpiadi,
  ImpostazioniEvento,
  LimBroadcast,
  PartitaTorneo,
  PreRole,
  SedeIstituto,
  SegnalazioneDocente,
  SquadraTorneo,
  TabelloneTorneo,
  UserProfile,
} from '../types';
import { sanitizeGaraOlimpiadiPayload } from '../utils/olimpiadiUtils';
import { buildDefaultDocentiRecords } from '../utils/teacherMatcher';
import {
  isDemoModeEnabled,
  normalizeImpostazioniEvento,
  resolveStatoEvento,
} from '../utils/eventConfigUtils';
import { DEFAULT_LIM_BROADCAST } from '../utils/limBroadcastUtils';
import { MAX_VOLLEY_SETS, normalizeCallupClausola } from '../utils/tournamentUtils';

function ensureDb() {
  if (!db) {
    throw new Error('Firebase Firestore non è configurato.');
  }
  return db;
}

export function subscribePublicImpostazioni(
  onUpdate: (settings: ImpostazioniEvento) => void
): Unsubscribe {
  const firestore = ensureDb();
  return onSnapshot(
    doc(firestore, 'impostazioni', 'evento'),
    (snap) => {
      if (snap.exists()) {
        onUpdate(
          normalizeImpostazioniEvento(
            snap.data() as Partial<ImpostazioniEvento>,
            INITIAL_IMPOSTAZIONI
          )
        );
      } else {
        onUpdate(INITIAL_IMPOSTAZIONI);
      }
    },
    (error) => {
      console.warn('Lettura impostazioni pubbliche non riuscita, uso valori default:', error);
    }
  );
}

export function normalizeLimBroadcast(
  raw: Partial<LimBroadcast> | undefined | null
): LimBroadcast {
  const scope =
    raw?.targetScope === 'classi' ||
    raw?.targetScope === 'laboratori' ||
    raw?.targetScope === 'specific_classes' ||
    raw?.targetScope === 'all'
      ? raw.targetScope
      : 'all';
  return {
    id: 'corrente',
    targetScope: scope,
    targetClasses: Array.isArray(raw?.targetClasses)
      ? raw.targetClasses.filter((c): c is string => typeof c === 'string').slice(0, 47)
      : [],
    suonoNonce: Number.isFinite(raw?.suonoNonce) ? Math.max(0, Math.floor(raw!.suonoNonce!)) : 0,
    urgenzaAttiva: Boolean(raw?.urgenzaAttiva),
    urgenzaTitolo: (raw?.urgenzaTitolo ?? '').toString().slice(0, 120),
    urgenzaTesto: (raw?.urgenzaTesto ?? '').toString().slice(0, 400),
    visibile: raw?.visibile !== false,
    updatedBy: (raw?.updatedBy ?? DEFAULT_LIM_BROADCAST.updatedBy).toString().slice(0, 160),
    ...(raw?.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function subscribeLimEventData(handlers: {
  onAttivita: (items: AttivitaClasse[]) => void;
  onConvocazioni: (items: ConvocazioneTorneo[]) => void;
  onPartite: (items: PartitaTorneo[]) => void;
  onSquadre: (items: SquadraTorneo[]) => void;
  onTabelloni: (items: TabelloneTorneo[]) => void;
  onOlimpiadiGare?: (items: GaraOlimpiadi[]) => void;
  onImpostazioni: (settings: ImpostazioniEvento) => void;
  onLimBroadcast?: (broadcast: LimBroadcast) => void;
}): Unsubscribe[] {
  const firestore = ensureDb();
  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'attivita_classi'), where('visibile', '==', true)),
      (snap) => {
        const list: AttivitaClasse[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<AttivitaClasse, 'id'>),
          id: d.id,
        }));
        handlers.onAttivita(list);
      },
      (error) => {
        console.warn('Lettura LIM attivita_classi non riuscita:', error);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'convocazioni_tornei'), where('visibile', '==', true)),
      (snap) => {
        const list: ConvocazioneTorneo[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<ConvocazioneTorneo, 'id'>),
          id: d.id,
        }));
        handlers.onConvocazioni(list);
      },
      (error) => {
        console.warn('Lettura LIM convocazioni_tornei non riuscita:', error);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'partite_tornei'), where('visibile', '==', true)),
      (snap) => {
        const list: PartitaTorneo[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<PartitaTorneo, 'id'>),
          id: d.id,
        }));
        handlers.onPartite(list);
      },
      (error) => {
        console.warn('Lettura LIM partite_tornei non riuscita:', error);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'squadre_tornei'), where('visibile', '==', true)),
      (snap) => {
        const list: SquadraTorneo[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<SquadraTorneo, 'id'>),
          id: d.id,
        }));
        handlers.onSquadre(list);
      },
      (error) => {
        console.warn('Lettura LIM squadre_tornei non riuscita:', error);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'tabelloni_tornei'), where('visibile', '==', true)),
      (snap) => {
        const list: TabelloneTorneo[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<TabelloneTorneo, 'id'>),
          id: d.id,
        }));
        handlers.onTabelloni(list);
      },
      (error) => {
        console.warn('Lettura LIM tabelloni_tornei non riuscita:', error);
      }
    )
  );

  if (handlers.onOlimpiadiGare) {
    unsubs.push(
      onSnapshot(
        query(collection(firestore, 'olimpiadi_gare'), where('visibile', '==', true)),
        (snap) => {
          const list: GaraOlimpiadi[] = snap.docs.map((d) => ({
            ...(d.data() as Omit<GaraOlimpiadi, 'id'>),
            id: d.id,
          }));
          handlers.onOlimpiadiGare?.(list);
        },
        (error) => {
          console.warn('Lettura LIM olimpiadi_gare non riuscita:', error);
        }
      )
    );
  }

  unsubs.push(
    subscribePublicImpostazioni(handlers.onImpostazioni)
  );

  if (handlers.onLimBroadcast) {
    unsubs.push(
      onSnapshot(
        doc(firestore, 'lim_broadcasts', 'corrente'),
        (snap) => {
          if (snap.exists()) {
            handlers.onLimBroadcast?.(
              normalizeLimBroadcast(snap.data() as Partial<LimBroadcast>)
            );
          } else {
            handlers.onLimBroadcast?.(DEFAULT_LIM_BROADCAST);
          }
        },
        (error) => {
          console.warn('Lettura LIM broadcast non riuscita:', error);
        }
      )
    );
  }

  return unsubs;
}

export function subscribeEventData(handlers: {
  onAttivita: (items: AttivitaClasse[]) => void;
  onConvocazioni: (items: ConvocazioneTorneo[]) => void;
  onPartite: (items: PartitaTorneo[]) => void;
  onSquadre: (items: SquadraTorneo[]) => void;
  onTabelloni: (items: TabelloneTorneo[]) => void;
  onOlimpiadiGare?: (items: GaraOlimpiadi[]) => void;
  onImpostazioni: (settings: ImpostazioniEvento) => void;
  onLimBroadcast?: (broadcast: LimBroadcast) => void;
  onDocenti: (items: DocenteRecord[]) => void;
}): Unsubscribe[] {
  const firestore = ensureDb();
  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'attivita_classi'), where('visibile', '==', true)),
      (snap) => {
        const list: AttivitaClasse[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<AttivitaClasse, 'id'>),
          id: d.id,
        }));
        handlers.onAttivita(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'attivita_classi')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'convocazioni_tornei'), where('visibile', '==', true)),
      (snap) => {
        const list: ConvocazioneTorneo[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<ConvocazioneTorneo, 'id'>),
          id: d.id,
        }));
        handlers.onConvocazioni(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'convocazioni_tornei')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'partite_tornei'), where('visibile', '==', true)),
      (snap) => {
        const list: PartitaTorneo[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<PartitaTorneo, 'id'>),
          id: d.id,
        }));
        handlers.onPartite(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'partite_tornei')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'squadre_tornei'), where('visibile', '==', true)),
      (snap) => {
        const list: SquadraTorneo[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<SquadraTorneo, 'id'>),
          id: d.id,
        }));
        handlers.onSquadre(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'squadre_tornei')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'tabelloni_tornei'), where('visibile', '==', true)),
      (snap) => {
        const list: TabelloneTorneo[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<TabelloneTorneo, 'id'>),
          id: d.id,
        }));
        handlers.onTabelloni(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'tabelloni_tornei')
    )
  );

  if (handlers.onOlimpiadiGare) {
    unsubs.push(
      onSnapshot(
        query(collection(firestore, 'olimpiadi_gare'), where('visibile', '==', true)),
        (snap) => {
          const list: GaraOlimpiadi[] = snap.docs.map((d) => ({
            ...(d.data() as Omit<GaraOlimpiadi, 'id'>),
            id: d.id,
          }));
          handlers.onOlimpiadiGare?.(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'olimpiadi_gare')
      )
    );
  }

  unsubs.push(
    onSnapshot(
      doc(firestore, 'impostazioni', 'evento'),
      (snap) => {
        if (snap.exists()) {
          handlers.onImpostazioni(
            normalizeImpostazioniEvento(
              snap.data() as Partial<ImpostazioniEvento>,
              INITIAL_IMPOSTAZIONI
            )
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'impostazioni/evento')
    )
  );

  if (handlers.onLimBroadcast) {
    unsubs.push(
      onSnapshot(
        doc(firestore, 'lim_broadcasts', 'corrente'),
        (snap) => {
          if (snap.exists()) {
            handlers.onLimBroadcast?.(
              normalizeLimBroadcast(snap.data() as Partial<LimBroadcast>)
            );
          } else {
            handlers.onLimBroadcast?.(DEFAULT_LIM_BROADCAST);
          }
        },
        (error) => {
          console.warn('Lettura broadcast LIM non riuscita:', error);
        }
      )
    );
  }

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'docenti'), where('active', '==', true)),
      (snap) => {
        if (!snap.empty) {
          const list: DocenteRecord[] = snap.docs.map((d) => ({
            ...(d.data() as Omit<DocenteRecord, 'id'>),
            id: d.id,
          }));
          handlers.onDocenti(list);
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'docenti')
    )
  );

  return unsubs;
}

export function subscribeStaffAdminCollections(handlers: {
  onUsers: (items: UserProfile[]) => void;
  onPreRoles: (items: PreRole[]) => void;
  onSegnalazioni: (items: SegnalazioneDocente[]) => void;
}): Unsubscribe[] {
  const firestore = ensureDb();
  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(
      collection(firestore, 'users'),
      (snap) => {
        handlers.onUsers(snap.docs.map((d) => d.data() as UserProfile));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'users')
    )
  );

  unsubs.push(
    onSnapshot(
      collection(firestore, 'pre_roles'),
      (snap) => {
        handlers.onPreRoles(snap.docs.map((d) => d.data() as PreRole));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'pre_roles')
    )
  );

  unsubs.push(
    onSnapshot(
      collection(firestore, 'segnalazioni_docenti'),
      (snap) => {
        handlers.onSegnalazioni(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<SegnalazioneDocente, 'id'>),
            id: d.id,
          }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'segnalazioni_docenti')
    )
  );

  return unsubs;
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const firestore = ensureDb();
  try {
    const snap = await getDoc(doc(firestore, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function fetchPreRole(email: string): Promise<PreRole | null> {
  const firestore = ensureDb();
  const normalized = email.trim().toLowerCase();
  try {
    const snap = await getDoc(doc(firestore, 'pre_roles', normalized));
    return snap.exists() ? (snap.data() as PreRole) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `pre_roles/${normalized}`);
  }
}

export async function createUserProfileDoc(profile: UserProfile): Promise<void> {
  const firestore = ensureDb();
  try {
    await setDoc(doc(firestore, 'users', profile.uid), {
      uid: profile.uid,
      email: profile.email.toLowerCase(),
      displayName: profile.displayName,
      role: profile.role,
      sede: profile.sede ?? '',
      classe: profile.classe,
      isStaff: profile.isStaff,
      arbitroTornei: profile.arbitroTornei,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${profile.uid}`);
  }
}

export async function confirmUserOnboardingDoc(
  uid: string,
  sede: SedeIstituto,
  classe: string,
  displayName: string
): Promise<void> {
  const firestore = ensureDb();
  try {
    await updateDoc(doc(firestore, 'users', uid), {
      sede,
      classe,
      displayName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserSedeDoc(
  uid: string,
  sede: SedeIstituto
): Promise<void> {
  const firestore = ensureDb();
  try {
    await updateDoc(doc(firestore, 'users', uid), {
      sede,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function staffUpdateUserDoc(
  uid: string,
  updates: Partial<Pick<UserProfile, 'sede' | 'classe' | 'role' | 'isStaff' | 'arbitroTornei' | 'displayName'>>
): Promise<void> {
  const firestore = ensureDb();
  try {
    await updateDoc(doc(firestore, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function deleteUserProfileDoc(uid: string): Promise<void> {
  const firestore = ensureDb();
  try {
    await deleteDoc(doc(firestore, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export async function upsertPreRoleDoc(preRole: PreRole): Promise<void> {
  const firestore = ensureDb();
  const emailKey = preRole.email.trim().toLowerCase();
  try {
    await setDoc(doc(firestore, 'pre_roles', emailKey), {
      email: emailKey,
      isStaff: preRole.isStaff,
      arbitroTornei: preRole.arbitroTornei,
      forcedRole: preRole.forcedRole ?? '',
      sedeOverride: preRole.sedeOverride ?? '',
      classeOverride: preRole.classeOverride ?? '',
      updatedBy: preRole.updatedBy,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pre_roles/${emailKey}`);
  }
}

export async function deletePreRoleDoc(email: string): Promise<void> {
  const firestore = ensureDb();
  const emailKey = email.trim().toLowerCase();
  try {
    await deleteDoc(doc(firestore, 'pre_roles', emailKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pre_roles/${emailKey}`);
  }
}

export async function saveAttivitaClasseDoc(
  item: Omit<AttivitaClasse, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const firestore = ensureDb();
  const safeTipo = (item.tipoAttivita ?? '').trim().slice(0, 60);
  try {
    if (isNew) {
      await setDoc(doc(firestore, 'attivita_classi', item.id), {
        giorno: item.giorno,
        oraInizio: item.oraInizio,
        oraFine: item.oraFine,
        titolo: item.titolo.trim().slice(0, 160),
        tipoAttivita: safeTipo,
        luogo: item.luogo.trim().slice(0, 120),
        note: (item.note ?? '').trim().slice(0, 400),
        classi: item.classi,
        visibile: item.visibile,
        updatedBy: item.updatedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(firestore, 'attivita_classi', item.id), {
        giorno: item.giorno,
        oraInizio: item.oraInizio,
        oraFine: item.oraFine,
        titolo: item.titolo.trim().slice(0, 160),
        tipoAttivita: safeTipo,
        luogo: item.luogo.trim().slice(0, 120),
        note: (item.note ?? '').trim().slice(0, 400),
        classi: item.classi,
        visibile: item.visibile,
        updatedBy: item.updatedBy,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `attivita_classi/${item.id}`);
  }
}

export async function deleteAttivitaClasseDoc(id: string): Promise<void> {
  const firestore = ensureDb();
  try {
    await deleteDoc(doc(firestore, 'attivita_classi', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `attivita_classi/${id}`);
  }
}

export async function saveConvocazioneDoc(
  item: Omit<ConvocazioneTorneo, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const firestore = ensureDb();
  const safeClausola = normalizeCallupClausola(item.clausola);
  const safeNote = (item.note ?? '').trim().slice(0, 300);
  try {
    const basePayload = {
      studenteNome: item.studenteNome.trim().slice(0, 120),
      classe: item.classe.trim().slice(0, 20),
      squadraNome: (item.squadraNome.trim() || safeClausola || 'Torneo').slice(0, 80),
      disciplina: item.disciplina,
      clausola: safeClausola,
      note: safeNote,
      giorno: item.giorno,
      oraInizio: item.oraInizio,
      oraFine: item.oraFine,
      campo: item.campo.trim().slice(0, 100),
      visibile: item.visibile,
      updatedBy: item.updatedBy,
    };
    if (isNew) {
      await setDoc(doc(firestore, 'convocazioni_tornei', item.id), {
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(firestore, 'convocazioni_tornei', item.id), {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `convocazioni_tornei/${item.id}`);
  }
}

export async function deleteConvocazioneDoc(id: string): Promise<void> {
  const firestore = ensureDb();
  try {
    await deleteDoc(doc(firestore, 'convocazioni_tornei', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `convocazioni_tornei/${id}`);
  }
}

const matchWriteQueues = new Map<string, Promise<void>>();
const pendingMatchUpdates = new Map<
  string,
  { item: Omit<PartitaTorneo, 'createdAt' | 'updatedAt'>; isNew: boolean }
>();

async function performSavePartitaDoc(
  item: Omit<PartitaTorneo, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const firestore = ensureDb();
  const normalizedSets =
    Array.isArray(item.sets) && item.sets.length > 0
      ? item.sets.slice(0, MAX_VOLLEY_SETS).map((s) => ({
          a: Math.max(0, Math.min(99, Math.floor(Number(s?.a) || 0))),
          b: Math.max(0, Math.min(99, Math.floor(Number(s?.b) || 0))),
        }))
      : null;
  const payload: Record<string, unknown> = {
    disciplina: item.disciplina,
    giorno: item.giorno,
    fase: item.fase.trim().slice(0, 60),
    oraInizio: item.oraInizio,
    campo: item.campo.trim().slice(0, 100),
    squadraA: item.squadraA.trim().slice(0, 80),
    classeA: item.classeA.trim().slice(0, 20),
    squadraB: item.squadraB.trim().slice(0, 80),
    classeB: item.classeB.trim().slice(0, 20),
    punteggioA: Math.max(0, Math.min(999, Math.floor(item.punteggioA || 0))),
    punteggioB: Math.max(0, Math.min(999, Math.floor(item.punteggioB || 0))),
    stato: item.stato,
    note: (item.note ?? '').trim().slice(0, 300),
    tabelloneId: (item.tabelloneId ?? '').trim().slice(0, 120),
    tabelloneNodeId: (item.tabelloneNodeId ?? '').trim().slice(0, 40),
    tabelloneTitolo: (item.tabelloneTitolo ?? '').trim().slice(0, 100),
    visibile: item.visibile,
    updatedBy: item.updatedBy.trim().slice(0, 160),
  };
  if (normalizedSets) {
    payload.sets = normalizedSets;
    const rawSet = Math.floor(Number(item.setCorrente) || 1);
    payload.setCorrente = Math.max(
      1,
      Math.min(MAX_VOLLEY_SETS, Math.min(normalizedSets.length, rawSet))
    );
  } else if (item.disciplina === 'Pallavolo' && isNew) {
    payload.sets = [{ a: 0, b: 0 }];
    payload.setCorrente = 1;
  }
  try {
    if (isNew) {
      await setDoc(doc(firestore, 'partite_tornei', item.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(firestore, 'partite_tornei', item.id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `partite_tornei/${item.id}`);
  }
}

export async function savePartitaDoc(
  item: Omit<PartitaTorneo, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  // Coalesce burst writes per match id so rapid referee taps serialize cleanly without stale overwrites
  if (isNew) {
    return performSavePartitaDoc(item, true);
  }
  const existingQueue = matchWriteQueues.get(item.id);
  pendingMatchUpdates.set(item.id, { item, isNew: false });

  if (existingQueue) {
    return existingQueue;
  }

  const runLoop = (async () => {
    try {
      while (pendingMatchUpdates.has(item.id)) {
        const next = pendingMatchUpdates.get(item.id)!;
        pendingMatchUpdates.delete(item.id);
        await performSavePartitaDoc(next.item, next.isNew);
      }
    } finally {
      matchWriteQueues.delete(item.id);
    }
  })();

  matchWriteQueues.set(item.id, runLoop);
  return runLoop;
}

export async function deletePartitaDoc(id: string): Promise<void> {
  const firestore = ensureDb();
  try {
    await deleteDoc(doc(firestore, 'partite_tornei', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `partite_tornei/${id}`);
  }
}

export async function saveSquadraDoc(
  item: Omit<SquadraTorneo, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const firestore = ensureDb();
  const payload = {
    disciplina: item.disciplina,
    nomeSquadra: item.nomeSquadra.trim().slice(0, 80),
    classe: item.classe.trim().slice(0, 20),
    capitano: item.capitano.trim().slice(0, 120),
    membri: item.membri.slice(0, 25).map((m) => m.trim().slice(0, 120)).filter(Boolean),
    giornoDefault: item.giornoDefault,
    oraInizioDefault: item.oraInizioDefault,
    oraFineDefault: item.oraFineDefault,
    campoDefault: item.campoDefault.trim().slice(0, 100),
    convocazioniGenerate: Boolean(item.convocazioniGenerate),
    visibile: item.visibile,
    updatedBy: item.updatedBy,
  };
  try {
    if (isNew) {
      await setDoc(doc(firestore, 'squadre_tornei', item.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(firestore, 'squadre_tornei', item.id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `squadre_tornei/${item.id}`);
  }
}

export async function deleteSquadraDoc(id: string): Promise<void> {
  const firestore = ensureDb();
  try {
    await deleteDoc(doc(firestore, 'squadre_tornei', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `squadre_tornei/${id}`);
  }
}

export async function saveTabelloneDoc(
  item: Omit<TabelloneTorneo, 'createdAt' | 'updatedAt'>,
  options?: { isStructureReset?: boolean; knownExists?: boolean }
): Promise<void> {
  const firestore = ensureDb();
  const ref = doc(firestore, 'tabelloni_tornei', item.id);
  const safeTitolo = (item.titolo ?? '').trim().slice(0, 100);
  const safeSede = item.sede ?? '';
  const safeFascia = item.fascia ?? '';
  try {
    const exists =
      options?.knownExists !== undefined
        ? options.knownExists
        : (await getDoc(ref)).exists();

    if (!exists) {
      await setDoc(ref, {
        disciplina: item.disciplina,
        titolo: safeTitolo,
        sede: safeSede,
        fascia: safeFascia,
        totalTeams: item.totalTeams,
        bracketSize: item.bracketSize,
        nodes: item.nodes.slice(0, 31),
        visibile: item.visibile,
        updatedBy: item.updatedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (options?.isStructureReset) {
      await updateDoc(ref, {
        titolo: safeTitolo,
        sede: safeSede,
        fascia: safeFascia,
        totalTeams: item.totalTeams,
        bracketSize: item.bracketSize,
        nodes: item.nodes.slice(0, 31),
        visibile: item.visibile,
        updatedBy: item.updatedBy,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        nodes: item.nodes.slice(0, 31),
        updatedBy: item.updatedBy,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tabelloni_tornei/${item.id}`);
  }
}

export async function deleteTabelloneDoc(id: string): Promise<void> {
  const firestore = ensureDb();
  try {
    await deleteDoc(doc(firestore, 'tabelloni_tornei', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tabelloni_tornei/${id}`);
  }
}

export async function saveGaraOlimpiadiDoc(
  item: Omit<GaraOlimpiadi, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const firestore = ensureDb();
  const safe = sanitizeGaraOlimpiadiPayload(item);
  const payload = {
    titolo: safe.titolo,
    giorno: safe.giorno,
    oraInizio: safe.oraInizio,
    campo: safe.campo,
    stato: safe.stato,
    atleti: safe.atleti,
    vincitoreId: safe.vincitoreId ?? '',
    vincitoreNome: safe.vincitoreNome,
    vincitoreClasse: safe.vincitoreClasse,
    note: safe.note ?? '',
    visibile: safe.visibile,
    updatedBy: safe.updatedBy,
  };
  try {
    if (isNew) {
      await setDoc(doc(firestore, 'olimpiadi_gare', safe.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(firestore, 'olimpiadi_gare', safe.id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `olimpiadi_gare/${safe.id}`);
  }
}

export async function deleteGaraOlimpiadiDoc(id: string): Promise<void> {
  const firestore = ensureDb();
  try {
    await deleteDoc(doc(firestore, 'olimpiadi_gare', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `olimpiadi_gare/${id}`);
  }
}

export async function saveImpostazioniDoc(settings: ImpostazioniEvento): Promise<void> {
  const firestore = ensureDb();
  try {
    await setDoc(doc(firestore, 'impostazioni', 'evento'), {
      bannerAttivo: settings.bannerAttivo,
      bannerTitolo: settings.bannerTitolo,
      bannerTesto: settings.bannerTesto,
      bannerLivello: settings.bannerLivello,
      regolamentoPdfUrl: settings.regolamentoPdfUrl,
      giornoEvento: resolveStatoEvento(settings.giornoEvento),
      cineforumDriveUrl: (settings.cineforumDriveUrl ?? '').trim().slice(0, 500),
      demoAbilitate: isDemoModeEnabled(settings.demoAbilitate) ? 1 : 0,
      updatedBy: 'Staff Lista 1 EN-CORE',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'impostazioni/evento');
  }
}

export async function saveLimBroadcastDoc(
  broadcast: LimBroadcast,
  staffEmail: string
): Promise<void> {
  const firestore = ensureDb();
  const safeClasses = Array.isArray(broadcast.targetClasses)
    ? broadcast.targetClasses.filter((c) => typeof c === 'string' && c.trim().length >= 2).slice(0, 47)
    : [];
  try {
    await setDoc(doc(firestore, 'lim_broadcasts', 'corrente'), {
      targetScope: broadcast.targetScope,
      targetClasses: safeClasses,
      suonoNonce: Math.max(0, Math.floor(Number(broadcast.suonoNonce) || 0)),
      urgenzaAttiva: Boolean(broadcast.urgenzaAttiva),
      urgenzaTitolo: (broadcast.urgenzaTitolo ?? '').trim().slice(0, 120),
      urgenzaTesto: (broadcast.urgenzaTesto ?? '').trim().slice(0, 400),
      visibile: true,
      updatedBy: staffEmail.trim().toLowerCase().slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'lim_broadcasts/corrente');
  }
}

export async function saveDocenteDoc(docente: DocenteRecord, isNew: boolean): Promise<void> {
  const firestore = ensureDb();
  try {
    if (isNew) {
      await setDoc(doc(firestore, 'docenti', docente.id), {
        rawName: docente.rawName,
        displayName: docente.displayName,
        aliases: docente.aliases,
        active: docente.active,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(firestore, 'docenti', docente.id), {
        rawName: docente.rawName,
        displayName: docente.displayName,
        aliases: docente.aliases,
        active: docente.active,
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `docenti/${docente.id}`);
  }
}

export async function deleteDocenteDoc(id: string): Promise<void> {
  const firestore = ensureDb();
  try {
    await deleteDoc(doc(firestore, 'docenti', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `docenti/${id}`);
  }
}

export async function submitTeacherReportDoc(report: Omit<SegnalazioneDocente, 'createdAt'>): Promise<void> {
  const firestore = ensureDb();
  try {
    await setDoc(doc(firestore, 'segnalazioni_docenti', report.id), {
      uid: report.uid,
      email: report.email.toLowerCase(),
      displayName: report.displayName,
      note: report.note,
      stato: 'aperta',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `segnalazioni_docenti/${report.id}`);
  }
}

export async function resolveTeacherReportDoc(id: string): Promise<void> {
  const firestore = ensureDb();
  try {
    await updateDoc(doc(firestore, 'segnalazioni_docenti', id), {
      stato: 'risolta',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `segnalazioni_docenti/${id}`);
  }
}

export async function syncOfficialDocentiAndSeedIfEmpty(staffEmail: string): Promise<{ seededCount: number }> {
  const firestore = ensureDb();
  let seededCount = 0;

  // 1. Sync 172 official docenti if collection is empty
  const existingDocenti = await getDocs(query(collection(firestore, 'docenti'), where('active', '==', true)));
  if (existingDocenti.empty) {
    const records = buildDefaultDocentiRecords();
    const batch = writeBatch(firestore);
    for (const r of records) {
      batch.set(doc(firestore, 'docenti', r.id), {
        rawName: r.rawName,
        displayName: r.displayName,
        aliases: r.aliases,
        active: true,
        createdAt: serverTimestamp(),
      });
      seededCount += 1;
    }
    await batch.commit();
  }

  // 2. Seed initial activities, callups, matches, and settings if empty
  const existingAtt = await getDocs(query(collection(firestore, 'attivita_classi'), where('visibile', '==', true)));
  if (existingAtt.empty) {
    const batch = writeBatch(firestore);
    for (const att of INITIAL_ATTIVITA_CLASSI) {
      const { id, ...rest } = att;
      batch.set(doc(firestore, 'attivita_classi', id), {
        ...rest,
        updatedBy: staffEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      seededCount += 1;
    }
    for (const conv of INITIAL_CONVOCAZIONI) {
      const { id, ...rest } = conv;
      batch.set(doc(firestore, 'convocazioni_tornei', id), {
        ...rest,
        updatedBy: staffEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      seededCount += 1;
    }
    for (const part of INITIAL_PARTITE) {
      const { id, ...rest } = part;
      batch.set(doc(firestore, 'partite_tornei', id), {
        ...rest,
        updatedBy: staffEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      seededCount += 1;
    }
    for (const sq of INITIAL_SQUADRE) {
      const { id, ...rest } = sq;
      batch.set(doc(firestore, 'squadre_tornei', id), {
        ...rest,
        updatedBy: staffEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      seededCount += 1;
    }
    for (const tab of INITIAL_TABELLONI) {
      const { id, ...rest } = tab;
      batch.set(doc(firestore, 'tabelloni_tornei', id), {
        ...rest,
        updatedBy: staffEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      seededCount += 1;
    }
    for (const gara of INITIAL_OLIMPIADI_GARE) {
      const { id, ...rest } = gara;
      batch.set(doc(firestore, 'olimpiadi_gare', id), {
        ...rest,
        updatedBy: staffEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      seededCount += 1;
    }
    batch.set(doc(firestore, 'impostazioni', 'evento'), {
      ...INITIAL_IMPOSTAZIONI,
      updatedBy: staffEmail,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  }

  return { seededCount };
}

export async function syncOfficialDistinteToFirestore(
  staffEmail: string
): Promise<{ importedCount: number }> {
  const firestore = ensureDb();
  const existingSnap = await getDocs(
    query(collection(firestore, 'squadre_tornei'), where('visibile', '==', true))
  );
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));
  const missing = OFFICIAL_DISTINTE_SQUADRE.filter((sq) => !existingIds.has(sq.id));
  if (missing.length === 0) {
    return { importedCount: 0 };
  }

  let importedCount = 0;
  const CHUNK_SIZE = 400;
  for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
    const chunk = missing.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(firestore);
    for (const sq of chunk) {
      const { id, ...rest } = sq;
      batch.set(doc(firestore, 'squadre_tornei', id), {
        ...rest,
        updatedBy: staffEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      importedCount += 1;
    }
    await batch.commit();
  }

  return { importedCount };
}

export function normalizeArbitroInput(disciplines: string[]): Disciplina[] {
  const valid: Disciplina[] = ['Calcio', 'Pallavolo', 'Ping Pong', 'Scacchi', 'Olimpiadi'];
  return disciplines.filter((d): d is Disciplina => valid.includes(d as Disciplina));
}
