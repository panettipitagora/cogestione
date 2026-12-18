import { OFFICIAL_DISTINTE_SQUADRE } from '../data/distinteSeed';
import {
  INITIAL_ATTIVITA_CLASSI,
  INITIAL_CONVOCAZIONI,
  INITIAL_IMPOSTAZIONI,
  INITIAL_OLIMPIADI_GARE,
  INITIAL_PARTITE,
  INITIAL_PRE_ROLES,
  INITIAL_SQUADRE,
  INITIAL_TABELLONI,
} from '../data/mockSeed';
import { OFFICIAL_BRACKET_PARTITE, OFFICIAL_TABELLONI } from '../data/officialBracketsSeed';
import { OFFICIAL_CALENDARS_ATTIVITA } from '../data/officialCalendars';
import { OFFICIAL_CONVOCAZIONI, OFFICIAL_OLIMPIADI_GARE } from '../data/officialEventsSeed';
import { isSuperAdminEmail } from '../data/schoolData';
import { supabase } from '../supabase';
import type {
  AmbitoConvocazione,
  AttivitaClasse,
  BracketMatchNode,
  ClausolaConvocazione,
  ConvocazioneTorneo,
  Disciplina,
  DocenteRecord,
  FasciaClassi,
  GaraOlimpiadi,
  GiornoEvento,
  ImpostazioniEvento,
  LimBroadcast,
  MatchStatus,
  PartitaTorneo,
  PreRole,
  SedeIstituto,
  SegnalazioneDocente,
  SquadraTorneo,
  TabelloneTorneo,
  UserProfile,
  UserRole,
  VolleySetScore,
} from '../types';
import { formatCleanErrorMessage, isMissingTableError } from '../utils/errorUtils';
import { normalizeImpostazioniEvento } from '../utils/eventConfigUtils';
import { DEFAULT_LIM_BROADCAST } from '../utils/limBroadcastUtils';
import { sanitizeGaraOlimpiadiPayload } from '../utils/olimpiadiUtils';
import { buildDefaultDocentiRecords, resolveUserIdentityOnLogin } from '../utils/teacherMatcher';

export interface LiveDatabaseBackupPayload {
  exportedAt?: string;
  impostazioni?: ImpostazioniEvento;
  tabelloni?: TabelloneTorneo[];
  partite?: PartitaTorneo[];
  olimpiadiGare?: GaraOlimpiadi[];
  preRoles?: PreRole[];
}

export const SUPABASE_PROFILE_SESSION_KEY = 'encore_supabase_profile_session_v1';

interface CachedProfileEnvelope {
  uid: string;
  email: string;
  profile: UserProfile;
  preRole: PreRole | null;
  fetchedAt: number;
  schemaMissing?: boolean;
}

function ensureSupabase() {
  if (!supabase) {
    throw new Error(
      'Supabase non è configurato: controlla VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.'
    );
  }
  return supabase;
}

function throwCleanSupabaseError(error: unknown, fallback: string): never {
  throw new Error(formatCleanErrorMessage(error, fallback));
}

// ============================================================================
// SESSION PROFILE CACHE (Caricamento singolo per sessione + Aggiorna profilo)
// ============================================================================

export function readSessionCachedProfile(uid: string): CachedProfileEnvelope | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.sessionStorage.getItem(SUPABASE_PROFILE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedProfileEnvelope>;
    if (!parsed || parsed.uid !== uid || !parsed.profile?.uid) {
      return null;
    }
    return {
      uid: parsed.uid,
      email: parsed.email ?? parsed.profile.email,
      profile: parsed.profile,
      preRole: parsed.preRole ?? null,
      fetchedAt: typeof parsed.fetchedAt === 'number' ? parsed.fetchedAt : Date.now(),
      schemaMissing: Boolean(parsed.schemaMissing),
    };
  } catch {
    return null;
  }
}

export function writeSessionCachedProfile(
  profile: UserProfile,
  preRole: PreRole | null = null,
  schemaMissing = false
): void {
  if (typeof window === 'undefined' || !profile?.uid) return;
  try {
    const envelope: CachedProfileEnvelope = {
      uid: profile.uid,
      email: profile.email,
      profile,
      preRole,
      fetchedAt: Date.now(),
      schemaMissing,
    };
    window.sessionStorage.setItem(SUPABASE_PROFILE_SESSION_KEY, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function clearSessionCachedProfile(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SUPABASE_PROFILE_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

// ============================================================================
// ROW MAPPERS (PostgreSQL snake_case <-> TypeScript camelCase)
// ============================================================================

function mapProfileRow(row: Record<string, unknown>): UserProfile {
  return {
    uid: String(row.id ?? ''),
    email: String(row.email ?? '').trim().toLowerCase(),
    displayName: String(row.display_name ?? ''),
    role: row.role === 'docente' ? 'docente' : 'studente',
    sede:
      row.sede === 'Panetti' || row.sede === 'Pitagora'
        ? row.sede
        : '',
    classe: String(row.classe ?? ''),
    isStaff: Boolean(row.is_staff),
    arbitroTornei: Array.isArray(row.arbitro_tornei)
      ? (row.arbitro_tornei as Disciplina[])
      : [],
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapPreRoleRow(row: Record<string, unknown>): PreRole {
  return {
    email: String(row.email ?? '').trim().toLowerCase(),
    isStaff: Boolean(row.is_staff),
    arbitroTornei: Array.isArray(row.arbitro_tornei)
      ? (row.arbitro_tornei as Disciplina[])
      : [],
    forcedRole:
      row.forced_role === 'docente' || row.forced_role === 'studente'
        ? (row.forced_role as UserRole)
        : '',
    sedeOverride:
      row.sede_override === 'Panetti' || row.sede_override === 'Pitagora'
        ? (row.sede_override as SedeIstituto)
        : '',
    classeOverride: String(row.classe_override ?? ''),
    updatedBy: String(row.updated_by ?? ''),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapDocenteRow(row: Record<string, unknown>): DocenteRecord {
  return {
    id: String(row.id ?? ''),
    rawName: String(row.raw_name ?? ''),
    displayName: String(row.display_name ?? ''),
    aliases: Array.isArray(row.aliases) ? (row.aliases as string[]) : [],
    active: row.active !== false,
    createdAt: row.created_at ? String(row.created_at) : undefined,
  };
}

function mapImpostazioniRow(row: Record<string, unknown> | null | undefined): ImpostazioniEvento {
  if (!row) return INITIAL_IMPOSTAZIONI;
  return normalizeImpostazioniEvento(
    {
      bannerAttivo: row.banner_attivo !== false,
      bannerTitolo: String(row.banner_titolo ?? ''),
      bannerTesto: String(row.banner_testo ?? ''),
      bannerLivello: row.banner_livello === 'urgente' ? 'urgente' : 'info',
      regolamentoPdfUrl: String(row.regolamento_pdf_url ?? ''),
      giornoEvento: Number(row.giorno_evento ?? 1) as ImpostazioniEvento['giornoEvento'],
      cineforumDriveUrl: String(row.cineforum_drive_url ?? ''),
      demoAbilitate: Number(row.demo_abilitate ?? 0) === 1 ? 1 : 0,
      updatedBy: String(row.updated_by ?? 'Staff Lista 1 EN-CORE'),
      updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    },
    INITIAL_IMPOSTAZIONI
  );
}

function mapLimBroadcastRow(row: Record<string, unknown> | null | undefined): LimBroadcast {
  if (!row) return DEFAULT_LIM_BROADCAST;
  const scope =
    row.target_scope === 'classi' ||
    row.target_scope === 'laboratori' ||
    row.target_scope === 'specific_classes' ||
    row.target_scope === 'all'
      ? row.target_scope
      : 'all';
  return {
    id: 'corrente',
    targetScope: scope,
    targetClasses: Array.isArray(row.target_classes)
      ? (row.target_classes as string[]).slice(0, 47)
      : [],
    suonoNonce: Number.isFinite(Number(row.suono_nonce))
      ? Math.max(0, Math.floor(Number(row.suono_nonce)))
      : 0,
    urgenzaAttiva: Boolean(row.urgenza_attiva),
    urgenzaTitolo: String(row.urgenza_titolo ?? '').slice(0, 120),
    urgenzaTesto: String(row.urgenza_testo ?? '').slice(0, 400),
    visibile: row.visibile !== false,
    updatedBy: String(row.updated_by ?? DEFAULT_LIM_BROADCAST.updatedBy),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapAttivitaRow(row: Record<string, unknown>): AttivitaClasse {
  return {
    id: String(row.id ?? ''),
    giorno: Number(row.giorno ?? 1) as GiornoEvento,
    oraInizio: String(row.ora_inizio ?? ''),
    oraFine: String(row.ora_fine ?? ''),
    titolo: String(row.titolo ?? ''),
    tipoAttivita: String(row.tipo_attivita ?? ''),
    colore: String(row.colore ?? ''),
    luogo: String(row.luogo ?? ''),
    note: String(row.note ?? ''),
    classi: Array.isArray(row.classi) ? (row.classi as string[]) : [],
    visibile: row.visibile !== false,
    updatedBy: String(row.updated_by ?? ''),
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapConvocazioneRow(row: Record<string, unknown>): ConvocazioneTorneo {
  return {
    id: String(row.id ?? ''),
    studenteNome: String(row.studente_nome ?? ''),
    classe: String(row.classe ?? ''),
    squadraNome: String(row.squadra_nome ?? ''),
    disciplina: String(row.disciplina ?? 'Calcio') as AmbitoConvocazione,
    clausola: String(row.clausola ?? '') as ClausolaConvocazione,
    note: String(row.note ?? ''),
    giorno: Number(row.giorno ?? 1) as GiornoEvento,
    oraInizio: String(row.ora_inizio ?? ''),
    oraFine: String(row.ora_fine ?? ''),
    tuttoIlGiorno: Boolean(row.tutto_il_giorno),
    campo: String(row.campo ?? ''),
    visibile: row.visibile !== false,
    updatedBy: String(row.updated_by ?? ''),
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapSquadraRow(row: Record<string, unknown>): SquadraTorneo {
  return {
    id: String(row.id ?? ''),
    disciplina: String(row.disciplina ?? 'Calcio') as Disciplina,
    nomeSquadra: String(row.nome_squadra ?? ''),
    classe: String(row.classe ?? ''),
    capitano: String(row.capitano ?? ''),
    membri: Array.isArray(row.membri) ? (row.membri as string[]) : [],
    giornoDefault: Number(row.giorno_default ?? 1) as GiornoEvento,
    oraInizioDefault: String(row.ora_inizio_default ?? ''),
    oraFineDefault: String(row.ora_fine_default ?? ''),
    campoDefault: String(row.campo_default ?? ''),
    convocazioniGenerate: row.convocazioni_generate !== false,
    visibile: row.visibile !== false,
    updatedBy: String(row.updated_by ?? ''),
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapTabelloneRow(row: Record<string, unknown>): TabelloneTorneo {
  return {
    id: String(row.id ?? ''),
    disciplina: String(row.disciplina ?? 'Calcio') as Disciplina,
    titolo: String(row.titolo ?? ''),
    sede: (row.sede === 'Panetti' || row.sede === 'Pitagora' ? row.sede : '') as '' | SedeIstituto,
    fascia: (row.fascia === '1-3' || row.fascia === '4-5' ? row.fascia : '') as FasciaClassi,
    formato: row.formato === 'girone' ? 'girone' : 'eliminazione',
    roundRobinMode:
      row.round_robin_mode === 'pallavolo' || row.round_robin_mode === 'scacchi'
        ? row.round_robin_mode
        : '',
    totalTeams: Number(row.total_teams ?? 0),
    bracketSize: Number(row.bracket_size ?? 0),
    nodes: Array.isArray(row.nodes) ? (row.nodes as BracketMatchNode[]) : [],
    visibile: row.visibile !== false,
    updatedBy: String(row.updated_by ?? ''),
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapPartitaRow(row: Record<string, unknown>): PartitaTorneo {
  return {
    id: String(row.id ?? ''),
    disciplina: String(row.disciplina ?? 'Calcio') as Disciplina,
    giorno: Number(row.giorno ?? 1) as GiornoEvento,
    fase: String(row.fase ?? ''),
    oraInizio: String(row.ora_inizio ?? ''),
    campo: String(row.campo ?? ''),
    squadraA: String(row.squadra_a ?? ''),
    classeA: String(row.classe_a ?? ''),
    squadraB: String(row.squadra_b ?? ''),
    classeB: String(row.classe_b ?? ''),
    punteggioA: Number(row.punteggio_a ?? 0),
    punteggioB: Number(row.punteggio_b ?? 0),
    sets: Array.isArray(row.sets) ? (row.sets as VolleySetScore[]) : [],
    setCorrente: Number(row.set_corrente ?? 1),
    stato:
      row.stato === 'live' || row.stato === 'conclusa'
        ? (row.stato as MatchStatus)
        : 'in_programma',
    note: String(row.note ?? ''),
    tabelloneId: String(row.tabellone_id ?? ''),
    tabelloneNodeId: String(row.tabellone_node_id ?? ''),
    tabelloneTitolo: String(row.tabellone_titolo ?? ''),
    visibile: row.visibile !== false,
    updatedBy: String(row.updated_by ?? ''),
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapOlimpiadiRow(row: Record<string, unknown>): GaraOlimpiadi {
  return {
    id: String(row.id ?? ''),
    titolo: String(row.titolo ?? ''),
    giorno: Number(row.giorno ?? 1) as GiornoEvento,
    oraInizio: String(row.ora_inizio ?? ''),
    campo: String(row.campo ?? ''),
    stato:
      row.stato === 'live' || row.stato === 'conclusa'
        ? (row.stato as MatchStatus)
        : 'in_programma',
    atleti: Array.isArray(row.atleti) ? (row.atleti as GaraOlimpiadi['atleti']) : [],
    vincitoreId: String(row.vincitore_id ?? ''),
    vincitoreNome: String(row.vincitore_nome ?? ''),
    vincitoreClasse: String(row.vincitore_classe ?? ''),
    note: String(row.note ?? ''),
    visibile: row.visibile !== false,
    updatedBy: String(row.updated_by ?? ''),
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapSegnalazioneRow(row: Record<string, unknown>): SegnalazioneDocente {
  return {
    id: String(row.id ?? ''),
    uid: String(row.user_id ?? ''),
    email: String(row.email ?? ''),
    displayName: String(row.display_name ?? ''),
    note: String(row.note ?? ''),
    stato: row.stato === 'risolta' ? 'risolta' : 'aperta',
    createdAt: row.created_at ? String(row.created_at) : undefined,
  };
}

// ============================================================================
// SESSION-CACHED USER PROFILE LOADER (1 lettura per sessione + refresh manuale)
// ============================================================================

export interface LoadProfileResult {
  profile: UserProfile;
  preRole: PreRole | null;
  fromCache: boolean;
  schemaMissing: boolean;
}

export async function loadOrCreateProfileForSession(params: {
  userId: string;
  email: string;
  displayName?: string | null;
  docentiList?: DocenteRecord[];
  forceRefresh?: boolean;
}): Promise<LoadProfileResult> {
  const normalizedEmail = params.email.trim().toLowerCase();

  // 1. Check sessionStorage first unless forceRefresh is explicitly requested
  if (!params.forceRefresh) {
    const cached = readSessionCachedProfile(params.userId);
    if (cached && cached.email === normalizedEmail) {
      return {
        profile: cached.profile,
        preRole: cached.preRole,
        fromCache: true,
        schemaMissing: Boolean(cached.schemaMissing),
      };
    }
  }

  const client = ensureSupabase();

  // 2. Single explicit query on `profiles` + `pre_roles` for this session
  const [profileRes, preRoleRes] = await Promise.all([
    client
      .from('profiles')
      .select(
        'id, email, display_name, role, sede, classe, is_staff, arbitro_tornei, created_at, updated_at'
      )
      .eq('id', params.userId)
      .maybeSingle(),
    client
      .from('pre_roles')
      .select(
        'email, is_staff, arbitro_tornei, forced_role, sede_override, classe_override, updated_by, updated_at'
      )
      .eq('email', normalizedEmail)
      .maybeSingle(),
  ]);

  if (profileRes.error && isMissingTableError(profileRes.error)) {
    const fallbackProfile = resolveUserIdentityOnLogin({
      uid: params.userId,
      email: normalizedEmail,
      displayName: params.displayName,
      existingProfile: null,
      preRole: null,
      docentiList: params.docentiList,
    });
    writeSessionCachedProfile(fallbackProfile, null, true);
    return {
      profile: fallbackProfile,
      preRole: null,
      fromCache: false,
      schemaMissing: true,
    };
  }

  if (profileRes.error) {
    throwCleanSupabaseError(
      profileRes.error,
      'Impossibile leggere il profilo utente dal database.'
    );
  }

  const existingProfile = profileRes.data
    ? mapProfileRow(profileRes.data as Record<string, unknown>)
    : null;
  const preRole =
    !preRoleRes.error && preRoleRes.data
      ? mapPreRoleRow(preRoleRes.data as Record<string, unknown>)
      : null;

  const resolved = resolveUserIdentityOnLogin({
    uid: params.userId,
    email: normalizedEmail,
    displayName: params.displayName,
    existingProfile,
    preRole,
    docentiList: params.docentiList,
  });

  if (!existingProfile) {
    const { data: inserted, error: insertErr } = await client
      .from('profiles')
      .upsert(
        {
          id: resolved.uid,
          email: resolved.email,
          display_name: resolved.displayName,
          role: resolved.role,
          sede: resolved.sede ?? '',
          classe: resolved.classe,
          is_staff: resolved.isStaff,
          arbitro_tornei: resolved.arbitroTornei,
        },
        { onConflict: 'id' }
      )
      .select(
        'id, email, display_name, role, sede, classe, is_staff, arbitro_tornei, created_at, updated_at'
      )
      .maybeSingle();

    if (insertErr && !isMissingTableError(insertErr)) {
      throwCleanSupabaseError(insertErr, 'Impossibile creare il profilo utente iniziale.');
    }

    const finalProfile = inserted
      ? mapProfileRow(inserted as Record<string, unknown>)
      : resolved;
    writeSessionCachedProfile(finalProfile, preRole, false);
    return {
      profile: finalProfile,
      preRole,
      fromCache: false,
      schemaMissing: false,
    };
  }

  // Align pre-roles or super-admin flags if updated since last session
  const needsPrivilegeSync =
    resolved.isStaff !== existingProfile.isStaff ||
    resolved.role !== existingProfile.role ||
    JSON.stringify(resolved.arbitroTornei) !==
      JSON.stringify(existingProfile.arbitroTornei);

  let finalProfile = resolved;
  if (needsPrivilegeSync) {
    const { data: updated } = await client
      .from('profiles')
      .update({
        role: resolved.role,
        classe: resolved.classe,
        sede: resolved.sede ?? '',
        is_staff: resolved.isStaff,
        arbitro_tornei: resolved.arbitroTornei,
      })
      .eq('id', params.userId)
      .select(
        'id, email, display_name, role, sede, classe, is_staff, arbitro_tornei, created_at, updated_at'
      )
      .maybeSingle();
    if (updated) {
      finalProfile = mapProfileRow(updated as Record<string, unknown>);
    }
  }

  writeSessionCachedProfile(finalProfile, preRole, false);
  return {
    profile: finalProfile,
    preRole,
    fromCache: false,
    schemaMissing: false,
  };
}

export async function confirmProfileOnboardingSupabase(params: {
  uid: string;
  sede: SedeIstituto;
  classe: string;
  displayName: string;
  currentProfile: UserProfile;
}): Promise<UserProfile> {
  const client = ensureSupabase();
  const nextProfile: UserProfile = {
    ...params.currentProfile,
    sede: params.sede,
    classe: params.classe,
    displayName: params.displayName,
  };

  const { data, error } = await client
    .from('profiles')
    .update({
      sede: params.sede,
      classe: params.classe,
      display_name: params.displayName,
    })
    .eq('id', params.uid)
    .select(
      'id, email, display_name, role, sede, classe, is_staff, arbitro_tornei, created_at, updated_at'
    )
    .maybeSingle();

  if (error && !isMissingTableError(error)) {
    throwCleanSupabaseError(error, 'Impossibile salvare sede e classe.');
  }

  const finalProfile = data
    ? mapProfileRow(data as Record<string, unknown>)
    : nextProfile;
  writeSessionCachedProfile(finalProfile);
  return finalProfile;
}

export async function updateTeacherSedeSupabase(
  uid: string,
  sede: SedeIstituto,
  currentProfile: UserProfile
): Promise<UserProfile> {
  const client = ensureSupabase();
  const nextProfile: UserProfile = { ...currentProfile, sede };

  const { data, error } = await client
    .from('profiles')
    .update({ sede })
    .eq('id', uid)
    .select(
      'id, email, display_name, role, sede, classe, is_staff, arbitro_tornei, created_at, updated_at'
    )
    .maybeSingle();

  if (error && !isMissingTableError(error)) {
    throwCleanSupabaseError(error, 'Impossibile aggiornare la sede selezionata.');
  }

  const finalProfile = data
    ? mapProfileRow(data as Record<string, unknown>)
    : nextProfile;
  writeSessionCachedProfile(finalProfile);
  return finalProfile;
}

// ============================================================================
// PUBLIC & EVENT DATA SNAPSHOT LOADERS
// ============================================================================

export async function fetchSupabasePublicImpostazioni(): Promise<{
  impostazioni: ImpostazioniEvento;
  limBroadcast: LimBroadcast;
  schemaMissing: boolean;
}> {
  const client = ensureSupabase();
  const [impRes, limRes] = await Promise.all([
    client.from('impostazioni_evento').select('*').eq('id', 'evento').maybeSingle(),
    client.from('lim_broadcasts').select('*').eq('id', 'corrente').maybeSingle(),
  ]);

  if ((impRes.error && isMissingTableError(impRes.error)) || (limRes.error && isMissingTableError(limRes.error))) {
    return {
      impostazioni: INITIAL_IMPOSTAZIONI,
      limBroadcast: DEFAULT_LIM_BROADCAST,
      schemaMissing: true,
    };
  }

  return {
    impostazioni: mapImpostazioniRow(impRes.data as Record<string, unknown> | null),
    limBroadcast: mapLimBroadcastRow(limRes.data as Record<string, unknown> | null),
    schemaMissing: false,
  };
}

export interface SupabaseEventSnapshot {
  schemaMissing: boolean;
  emptyDataset: boolean;
  impostazioni: ImpostazioniEvento;
  limBroadcast: LimBroadcast;
  attivita: AttivitaClasse[];
  convocazioni: ConvocazioneTorneo[];
  squadre: SquadraTorneo[];
  tabelloni: TabelloneTorneo[];
  partite: PartitaTorneo[];
  olimpiadiGare: GaraOlimpiadi[];
  docenti?: DocenteRecord[];
  users?: UserProfile[];
  preRoles?: PreRole[];
  segnalazioni?: SegnalazioneDocente[];
}

export async function fetchSupabaseEventSnapshot(options: {
  includeDocenti?: boolean;
  includeAdminCollections?: boolean;
  onlyVisible?: boolean;
}): Promise<SupabaseEventSnapshot> {
  const client = ensureSupabase();
  const visibleOnly = options.onlyVisible !== false && !options.includeAdminCollections;

  const attQuery = visibleOnly
    ? client.from('attivita_classi').select('*').eq('visibile', true)
    : client.from('attivita_classi').select('*');
  const convQuery = visibleOnly
    ? client.from('convocazioni_tornei').select('*').eq('visibile', true)
    : client.from('convocazioni_tornei').select('*');
  const sqQuery = visibleOnly
    ? client.from('squadre_tornei').select('*').eq('visibile', true)
    : client.from('squadre_tornei').select('*');
  const tabQuery = visibleOnly
    ? client.from('tabelloni_tornei').select('*').eq('visibile', true)
    : client.from('tabelloni_tornei').select('*');
  const partQuery = visibleOnly
    ? client.from('partite_tornei').select('*').eq('visibile', true)
    : client.from('partite_tornei').select('*');
  const olimpQuery = visibleOnly
    ? client.from('olimpiadi_gare').select('*').eq('visibile', true)
    : client.from('olimpiadi_gare').select('*');

  const [impRes, limRes, attRes, convRes, sqRes, tabRes, partRes, olimpRes] =
    await Promise.all([
      client.from('impostazioni_evento').select('*').eq('id', 'evento').maybeSingle(),
      client.from('lim_broadcasts').select('*').eq('id', 'corrente').maybeSingle(),
      attQuery,
      convQuery,
      sqQuery,
      tabQuery,
      partQuery,
      olimpQuery,
    ]);

  const errors = [
    impRes.error,
    limRes.error,
    attRes.error,
    convRes.error,
    sqRes.error,
    tabRes.error,
    partRes.error,
    olimpRes.error,
  ].filter(Boolean);

  if (errors.some((e) => isMissingTableError(e))) {
    return {
      schemaMissing: true,
      emptyDataset: true,
      impostazioni: INITIAL_IMPOSTAZIONI,
      limBroadcast: DEFAULT_LIM_BROADCAST,
      attivita: [],
      convocazioni: [],
      squadre: [],
      tabelloni: [],
      partite: [],
      olimpiadiGare: [],
    };
  }

  if (errors.length > 0) {
    throwCleanSupabaseError(errors[0], 'Impossibile caricare i dati live da Supabase.');
  }

  const attivita = (attRes.data ?? []).map((r) => mapAttivitaRow(r as Record<string, unknown>));
  const convocazioni = (convRes.data ?? []).map((r) =>
    mapConvocazioneRow(r as Record<string, unknown>)
  );
  const squadre = (sqRes.data ?? []).map((r) => mapSquadraRow(r as Record<string, unknown>));
  const tabelloni = (tabRes.data ?? []).map((r) =>
    mapTabelloneRow(r as Record<string, unknown>)
  );
  const partite = (partRes.data ?? []).map((r) => mapPartitaRow(r as Record<string, unknown>));
  const olimpiadiGare = (olimpRes.data ?? []).map((r) =>
    mapOlimpiadiRow(r as Record<string, unknown>)
  );

  let docenti: DocenteRecord[] | undefined;
  if (options.includeDocenti) {
    const docRes = await client.from('docenti').select('*');
    if (!docRes.error && Array.isArray(docRes.data)) {
      docenti = docRes.data.map((r) => mapDocenteRow(r as Record<string, unknown>));
    }
  }

  let users: UserProfile[] | undefined;
  let preRoles: PreRole[] | undefined;
  let segnalazioni: SegnalazioneDocente[] | undefined;

  if (options.includeAdminCollections) {
    const [usersRes, preRes, segRes] = await Promise.all([
      client.from('profiles').select('*'),
      client.from('pre_roles').select('*'),
      client.from('segnalazioni_docenti').select('*').order('created_at', { ascending: false }),
    ]);
    if (!usersRes.error && Array.isArray(usersRes.data)) {
      users = usersRes.data.map((r) => mapProfileRow(r as Record<string, unknown>));
    }
    if (!preRes.error && Array.isArray(preRes.data)) {
      preRoles = preRes.data.map((r) => mapPreRoleRow(r as Record<string, unknown>));
    }
    if (!segRes.error && Array.isArray(segRes.data)) {
      segnalazioni = segRes.data.map((r) =>
        mapSegnalazioneRow(r as Record<string, unknown>)
      );
    }
  }

  const emptyDataset =
    attivita.length === 0 &&
    convocazioni.length === 0 &&
    squadre.length === 0 &&
    tabelloni.length === 0 &&
    partite.length === 0;

  return {
    schemaMissing: false,
    emptyDataset,
    impostazioni: mapImpostazioniRow(impRes.data as Record<string, unknown> | null),
    limBroadcast: mapLimBroadcastRow(limRes.data as Record<string, unknown> | null),
    attivita,
    convocazioni,
    squadre,
    tabelloni,
    partite,
    olimpiadiGare,
    ...(docenti ? { docenti } : {}),
    ...(users ? { users } : {}),
    ...(preRoles ? { preRoles } : {}),
    ...(segnalazioni ? { segnalazioni } : {}),
  };
}

// ============================================================================
// CRUD MUTATIONS ON SUPABASE TABLES
// ============================================================================

async function upsertBatch(
  table: string,
  rows: Record<string, unknown>[],
  conflictColumn = 'id',
  chunkSize = 200
): Promise<void> {
  const client = ensureSupabase();
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await client
      .from(table)
      .upsert(chunk, { onConflict: conflictColumn });
    if (error) {
      throwCleanSupabaseError(error, `Errore salvataggio su tabella ${table}.`);
    }
  }
}

export async function saveAttivitaSupabase(
  item: Omit<AttivitaClasse, 'createdAt' | 'updatedAt'>
): Promise<void> {
  await upsertBatch('attivita_classi', [
    {
      id: item.id,
      giorno: item.giorno,
      ora_inizio: item.oraInizio,
      ora_fine: item.oraFine,
      titolo: item.titolo,
      tipo_attivita: item.tipoAttivita ?? '',
      colore: item.colore ?? '',
      luogo: item.luogo,
      note: item.note ?? '',
      classi: item.classi,
      visibile: item.visibile,
      updated_by: item.updatedBy,
      updated_at: new Date().toISOString(),
    },
  ]);
}

export async function deleteAttivitaSupabase(id: string): Promise<void> {
  const client = ensureSupabase();
  const { error } = await client.from('attivita_classi').delete().eq('id', id);
  if (error) throwCleanSupabaseError(error, 'Impossibile eliminare l’attività.');
}

export async function saveConvocazioneSupabase(
  item: Omit<ConvocazioneTorneo, 'createdAt' | 'updatedAt'>
): Promise<void> {
  await upsertBatch('convocazioni_tornei', [
    {
      id: item.id,
      studente_nome: item.studenteNome,
      classe: item.classe,
      squadra_nome: item.squadraNome,
      disciplina: item.disciplina,
      clausola: item.clausola ?? '',
      note: item.note ?? '',
      giorno: item.giorno,
      ora_inizio: item.oraInizio,
      ora_fine: item.oraFine,
      tutto_il_giorno: Boolean(item.tuttoIlGiorno),
      campo: item.campo,
      visibile: item.visibile,
      updated_by: item.updatedBy,
      updated_at: new Date().toISOString(),
    },
  ]);
}

export async function deleteConvocazioneSupabase(id: string): Promise<void> {
  const client = ensureSupabase();
  const { error } = await client.from('convocazioni_tornei').delete().eq('id', id);
  if (error) throwCleanSupabaseError(error, 'Impossibile eliminare la convocazione.');
}

export async function savePartitaSupabase(
  item: Omit<PartitaTorneo, 'createdAt' | 'updatedAt'>
): Promise<void> {
  await upsertBatch('partite_tornei', [
    {
      id: item.id,
      disciplina: item.disciplina,
      giorno: item.giorno,
      fase: item.fase,
      ora_inizio: item.oraInizio,
      campo: item.campo,
      squadra_a: item.squadraA,
      classe_a: item.classeA,
      squadra_b: item.squadraB,
      classe_b: item.classeB,
      punteggio_a: item.punteggioA,
      punteggio_b: item.punteggioB,
      sets: item.sets ?? [],
      set_corrente: item.setCorrente ?? 1,
      stato: item.stato,
      note: item.note ?? '',
      tabellone_id: item.tabelloneId ?? '',
      tabellone_node_id: item.tabelloneNodeId ?? '',
      tabellone_titolo: item.tabelloneTitolo ?? '',
      visibile: item.visibile,
      updated_by: item.updatedBy,
      updated_at: new Date().toISOString(),
    },
  ]);
}

export async function deletePartitaSupabase(id: string): Promise<void> {
  const client = ensureSupabase();
  const { error } = await client.from('partite_tornei').delete().eq('id', id);
  if (error) throwCleanSupabaseError(error, 'Impossibile eliminare la partita.');
}

export async function saveGaraOlimpiadiSupabase(
  gara: Omit<GaraOlimpiadi, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const safe = sanitizeGaraOlimpiadiPayload(gara);
  await upsertBatch('olimpiadi_gare', [
    {
      id: safe.id,
      titolo: safe.titolo,
      giorno: safe.giorno,
      ora_inizio: safe.oraInizio,
      campo: safe.campo,
      stato: safe.stato,
      atleti: safe.atleti,
      vincitore_id: safe.vincitoreId ?? '',
      vincitore_nome: safe.vincitoreNome,
      vincitore_classe: safe.vincitoreClasse,
      note: safe.note ?? '',
      visibile: safe.visibile,
      updated_by: safe.updatedBy,
      updated_at: new Date().toISOString(),
    },
  ]);
}

export async function deleteGaraOlimpiadiSupabase(id: string): Promise<void> {
  const client = ensureSupabase();
  const { error } = await client.from('olimpiadi_gare').delete().eq('id', id);
  if (error) throwCleanSupabaseError(error, 'Impossibile eliminare la gara.');
}

export async function saveSquadraSupabase(
  item: Omit<SquadraTorneo, 'createdAt' | 'updatedAt'>
): Promise<void> {
  await upsertBatch('squadre_tornei', [
    {
      id: item.id,
      disciplina: item.disciplina,
      nome_squadra: item.nomeSquadra,
      classe: item.classe,
      capitano: item.capitano,
      membri: item.membri,
      giorno_default: item.giornoDefault,
      ora_inizio_default: item.oraInizioDefault,
      ora_fine_default: item.oraFineDefault,
      campo_default: item.campoDefault,
      convocazioni_generate: item.convocazioniGenerate !== false,
      visibile: item.visibile,
      updated_by: item.updatedBy,
      updated_at: new Date().toISOString(),
    },
  ]);
}

export async function deleteSquadraSupabase(id: string): Promise<void> {
  const client = ensureSupabase();
  const { error } = await client.from('squadre_tornei').delete().eq('id', id);
  if (error) throwCleanSupabaseError(error, 'Impossibile eliminare la squadra.');
}

export async function saveTabelloneSupabase(
  bracket: Omit<TabelloneTorneo, 'createdAt' | 'updatedAt'>
): Promise<void> {
  await upsertBatch('tabelloni_tornei', [
    {
      id: bracket.id,
      disciplina: bracket.disciplina,
      titolo: bracket.titolo ?? '',
      sede: bracket.sede ?? '',
      fascia: bracket.fascia ?? '',
      formato: bracket.formato ?? 'eliminazione',
      round_robin_mode: bracket.roundRobinMode ?? '',
      total_teams: bracket.totalTeams,
      bracket_size: bracket.bracketSize,
      nodes: bracket.nodes,
      visibile: bracket.visibile,
      updated_by: bracket.updatedBy,
      updated_at: new Date().toISOString(),
    },
  ]);
}

export async function deleteTabelloneSupabase(id: string): Promise<void> {
  const client = ensureSupabase();
  const { error } = await client.from('tabelloni_tornei').delete().eq('id', id);
  if (error) throwCleanSupabaseError(error, 'Impossibile eliminare il tabellone.');
}

export async function updateProfileByStaffSupabase(
  uid: string,
  updates: Partial<
    Pick<UserProfile, 'sede' | 'classe' | 'role' | 'isStaff' | 'arbitroTornei' | 'displayName'>
  >
): Promise<void> {
  const client = ensureSupabase();
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (updates.sede !== undefined) payload.sede = updates.sede;
  if (updates.classe !== undefined) payload.classe = updates.classe;
  if (updates.role !== undefined) payload.role = updates.role;
  if (updates.isStaff !== undefined) payload.is_staff = updates.isStaff;
  if (updates.arbitroTornei !== undefined) payload.arbitro_tornei = updates.arbitroTornei;
  if (updates.displayName !== undefined) payload.display_name = updates.displayName;

  const { error } = await client.from('profiles').update(payload).eq('id', uid);
  if (error) throwCleanSupabaseError(error, 'Impossibile aggiornare il profilo utente.');
}

export async function deleteProfileByStaffSupabase(uid: string): Promise<void> {
  const client = ensureSupabase();
  const { error } = await client.from('profiles').delete().eq('id', uid);
  if (error) throwCleanSupabaseError(error, 'Impossibile rimuovere il profilo utente.');
}

export async function upsertPreRoleSupabase(preRole: PreRole): Promise<void> {
  const normEmail = preRole.email.trim().toLowerCase();
  await upsertBatch(
    'pre_roles',
    [
      {
        email: normEmail,
        is_staff: isSuperAdminEmail(normEmail) ? true : Boolean(preRole.isStaff),
        arbitro_tornei: preRole.arbitroTornei,
        forced_role: preRole.forcedRole ?? '',
        sede_override: preRole.sedeOverride ?? '',
        classe_override: preRole.classeOverride ?? '',
        updated_by: preRole.updatedBy,
        updated_at: new Date().toISOString(),
      },
    ],
    'email'
  );
}

export async function deletePreRoleSupabase(email: string): Promise<void> {
  const client = ensureSupabase();
  const { error } = await client
    .from('pre_roles')
    .delete()
    .eq('email', email.trim().toLowerCase());
  if (error) throwCleanSupabaseError(error, 'Impossibile rimuovere il ruolo preassegnato.');
}

export async function saveDocenteSupabase(docente: DocenteRecord): Promise<void> {
  await upsertBatch('docenti', [
    {
      id: docente.id,
      raw_name: docente.rawName,
      display_name: docente.displayName,
      aliases: docente.aliases,
      active: docente.active,
    },
  ]);
}

export async function deleteDocenteSupabase(id: string): Promise<void> {
  const client = ensureSupabase();
  const { error } = await client.from('docenti').delete().eq('id', id);
  if (error) throwCleanSupabaseError(error, 'Impossibile eliminare il docente.');
}

export async function submitTeacherReportSupabase(
  report: SegnalazioneDocente
): Promise<void> {
  await upsertBatch('segnalazioni_docenti', [
    {
      id: report.id,
      user_id: report.uid,
      email: report.email,
      display_name: report.displayName,
      note: report.note,
      stato: report.stato,
    },
  ]);
}

export async function resolveTeacherReportSupabase(id: string): Promise<void> {
  const client = ensureSupabase();
  const { error } = await client
    .from('segnalazioni_docenti')
    .update({ stato: 'risolta' })
    .eq('id', id);
  if (error) throwCleanSupabaseError(error, 'Impossibile chiudere la segnalazione.');
}

export async function saveImpostazioniSupabase(
  settings: ImpostazioniEvento
): Promise<void> {
  const normalized = normalizeImpostazioniEvento(settings, INITIAL_IMPOSTAZIONI);
  await upsertBatch('impostazioni_evento', [
    {
      id: 'evento',
      banner_attivo: normalized.bannerAttivo,
      banner_titolo: normalized.bannerTitolo,
      banner_testo: normalized.bannerTesto,
      banner_livello: normalized.bannerLivello,
      regolamento_pdf_url: normalized.regolamentoPdfUrl,
      giorno_evento: normalized.giornoEvento ?? 1,
      cineforum_drive_url: normalized.cineforumDriveUrl ?? '',
      demo_abilitate: normalized.demoAbilitate ?? 0,
      updated_by: normalized.updatedBy,
      updated_at: new Date().toISOString(),
    },
  ]);
}

export async function saveLimBroadcastSupabase(
  broadcast: LimBroadcast,
  updatedBy: string
): Promise<void> {
  await upsertBatch('lim_broadcasts', [
    {
      id: 'corrente',
      target_scope: broadcast.targetScope,
      target_classes: broadcast.targetClasses,
      suono_nonce: broadcast.suonoNonce,
      urgenza_attiva: broadcast.urgenzaAttiva,
      urgenza_titolo: broadcast.urgenzaTitolo,
      urgenza_testo: broadcast.urgenzaTesto,
      visibile: true,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    },
  ]);
}

// ============================================================================
// OFFICIAL SEED & BACKUP SYNC HELPERS FOR SUPABASE
// ============================================================================

export async function syncOfficialSeedToSupabase(staffEmail: string): Promise<number> {
  const docenti = buildDefaultDocentiRecords();
  await upsertBatch(
    'docenti',
    docenti.map((d) => ({
      id: d.id,
      raw_name: d.rawName,
      display_name: d.displayName,
      aliases: d.aliases,
      active: d.active,
    }))
  );

  await upsertBatch(
    'pre_roles',
    INITIAL_PRE_ROLES.map((pr) => ({
      email: pr.email.toLowerCase(),
      is_staff: pr.isStaff,
      arbitro_tornei: pr.arbitroTornei,
      forced_role: pr.forcedRole ?? '',
      sede_override: pr.sedeOverride ?? '',
      classe_override: pr.classeOverride ?? '',
      updated_by: staffEmail,
      updated_at: new Date().toISOString(),
    })),
    'email'
  );

  await saveImpostazioniSupabase({ ...INITIAL_IMPOSTAZIONI, updatedBy: staffEmail });
  await upsertBatch(
    'attivita_classi',
    INITIAL_ATTIVITA_CLASSI.map((item) => ({
      id: item.id,
      giorno: item.giorno,
      ora_inizio: item.oraInizio,
      ora_fine: item.oraFine,
      titolo: item.titolo,
      tipo_attivita: item.tipoAttivita ?? '',
      colore: item.colore ?? '',
      luogo: item.luogo,
      note: item.note ?? '',
      classi: item.classi,
      visibile: item.visibile,
      updated_by: staffEmail,
    }))
  );
  await upsertBatch(
    'convocazioni_tornei',
    INITIAL_CONVOCAZIONI.map((item) => ({
      id: item.id,
      studente_nome: item.studenteNome,
      classe: item.classe,
      squadra_nome: item.squadraNome,
      disciplina: item.disciplina,
      clausola: item.clausola ?? '',
      note: item.note ?? '',
      giorno: item.giorno,
      ora_inizio: item.oraInizio,
      ora_fine: item.oraFine,
      tutto_il_giorno: Boolean(item.tuttoIlGiorno),
      campo: item.campo,
      visibile: item.visibile,
      updated_by: staffEmail,
    }))
  );
  await upsertBatch(
    'squadre_tornei',
    INITIAL_SQUADRE.map((item) => ({
      id: item.id,
      disciplina: item.disciplina,
      nome_squadra: item.nomeSquadra,
      classe: item.classe,
      capitano: item.capitano,
      membri: item.membri,
      giorno_default: item.giornoDefault,
      ora_inizio_default: item.oraInizioDefault,
      ora_fine_default: item.oraFineDefault,
      campo_default: item.campoDefault,
      convocazioni_generate: item.convocazioniGenerate !== false,
      visibile: item.visibile,
      updated_by: staffEmail,
    }))
  );
  await upsertBatch(
    'tabelloni_tornei',
    INITIAL_TABELLONI.map((b) => ({
      id: b.id,
      disciplina: b.disciplina,
      titolo: b.titolo ?? '',
      sede: b.sede ?? '',
      fascia: b.fascia ?? '',
      formato: b.formato ?? 'eliminazione',
      round_robin_mode: b.roundRobinMode ?? '',
      total_teams: b.totalTeams,
      bracket_size: b.bracketSize,
      nodes: b.nodes,
      visibile: b.visibile,
      updated_by: staffEmail,
    }))
  );
  await upsertBatch(
    'partite_tornei',
    INITIAL_PARTITE.map((item) => ({
      id: item.id,
      disciplina: item.disciplina,
      giorno: item.giorno,
      fase: item.fase,
      ora_inizio: item.oraInizio,
      campo: item.campo,
      squadra_a: item.squadraA,
      classe_a: item.classeA,
      squadra_b: item.squadraB,
      classe_b: item.classeB,
      punteggio_a: item.punteggioA,
      punteggio_b: item.punteggioB,
      sets: item.sets ?? [],
      set_corrente: item.setCorrente ?? 1,
      stato: item.stato,
      note: item.note ?? '',
      tabellone_id: item.tabelloneId ?? '',
      tabellone_node_id: item.tabelloneNodeId ?? '',
      tabellone_titolo: item.tabelloneTitolo ?? '',
      visibile: item.visibile,
      updated_by: staffEmail,
    }))
  );
  await upsertBatch(
    'olimpiadi_gare',
    INITIAL_OLIMPIADI_GARE.map((g) => ({
      id: g.id,
      titolo: g.titolo,
      giorno: g.giorno,
      ora_inizio: g.oraInizio,
      campo: g.campo,
      stato: g.stato,
      atleti: g.atleti,
      vincitore_id: g.vincitoreId ?? '',
      vincitore_nome: g.vincitoreNome,
      vincitore_classe: g.vincitoreClasse,
      note: g.note ?? '',
      visibile: g.visibile,
      updated_by: staffEmail,
    }))
  );

  return (
    docenti.length +
    INITIAL_ATTIVITA_CLASSI.length +
    INITIAL_CONVOCAZIONI.length +
    INITIAL_SQUADRE.length +
    INITIAL_TABELLONI.length +
    INITIAL_PARTITE.length +
    INITIAL_OLIMPIADI_GARE.length
  );
}

export async function syncOfficialCalendarsToSupabase(staffEmail: string): Promise<number> {
  await upsertBatch(
    'attivita_classi',
    OFFICIAL_CALENDARS_ATTIVITA.map((item) => ({
      id: item.id,
      giorno: item.giorno,
      ora_inizio: item.oraInizio,
      ora_fine: item.oraFine,
      titolo: item.titolo,
      tipo_attivita: item.tipoAttivita ?? '',
      colore: item.colore ?? '',
      luogo: item.luogo,
      note: item.note ?? '',
      classi: item.classi,
      visibile: item.visibile,
      updated_by: staffEmail,
      updated_at: new Date().toISOString(),
    }))
  );
  return OFFICIAL_CALENDARS_ATTIVITA.length;
}

export async function syncOfficialDistinteToSupabase(staffEmail: string): Promise<number> {
  await upsertBatch(
    'squadre_tornei',
    OFFICIAL_DISTINTE_SQUADRE.map((item) => ({
      id: item.id,
      disciplina: item.disciplina,
      nome_squadra: item.nomeSquadra,
      classe: item.classe,
      capitano: item.capitano,
      membri: item.membri,
      giorno_default: item.giornoDefault,
      ora_inizio_default: item.oraInizioDefault,
      ora_fine_default: item.oraFineDefault,
      campo_default: item.campoDefault,
      convocazioni_generate: item.convocazioniGenerate !== false,
      visibile: item.visibile,
      updated_by: staffEmail,
      updated_at: new Date().toISOString(),
    }))
  );
  return OFFICIAL_DISTINTE_SQUADRE.length;
}

export async function syncOfficialEventsToSupabase(staffEmail: string): Promise<number> {
  await upsertBatch(
    'olimpiadi_gare',
    OFFICIAL_OLIMPIADI_GARE.map((g) => ({
      id: g.id,
      titolo: g.titolo,
      giorno: g.giorno,
      ora_inizio: g.oraInizio,
      campo: g.campo,
      stato: g.stato,
      atleti: g.atleti,
      vincitore_id: g.vincitoreId ?? '',
      vincitore_nome: g.vincitoreNome,
      vincitore_classe: g.vincitoreClasse,
      note: g.note ?? '',
      visibile: g.visibile,
      updated_by: staffEmail,
      updated_at: new Date().toISOString(),
    }))
  );
  await upsertBatch(
    'convocazioni_tornei',
    OFFICIAL_CONVOCAZIONI.map((item) => ({
      id: item.id,
      studente_nome: item.studenteNome,
      classe: item.classe,
      squadra_nome: item.squadraNome,
      disciplina: item.disciplina,
      clausola: item.clausola ?? '',
      note: item.note ?? '',
      giorno: item.giorno,
      ora_inizio: item.oraInizio,
      ora_fine: item.oraFine,
      tutto_il_giorno: Boolean(item.tuttoIlGiorno),
      campo: item.campo,
      visibile: item.visibile,
      updated_by: staffEmail,
      updated_at: new Date().toISOString(),
    }))
  );
  return OFFICIAL_OLIMPIADI_GARE.length + OFFICIAL_CONVOCAZIONI.length;
}

export async function syncOfficialBracketsToSupabase(staffEmail: string): Promise<number> {
  await upsertBatch(
    'tabelloni_tornei',
    OFFICIAL_TABELLONI.map((b) => ({
      id: b.id,
      disciplina: b.disciplina,
      titolo: b.titolo ?? '',
      sede: b.sede ?? '',
      fascia: b.fascia ?? '',
      formato: b.formato ?? 'eliminazione',
      round_robin_mode: b.roundRobinMode ?? '',
      total_teams: b.totalTeams,
      bracket_size: b.bracketSize,
      nodes: b.nodes,
      visibile: b.visibile,
      updated_by: staffEmail,
      updated_at: new Date().toISOString(),
    }))
  );
  await upsertBatch(
    'partite_tornei',
    OFFICIAL_BRACKET_PARTITE.map((item) => ({
      id: item.id,
      disciplina: item.disciplina,
      giorno: item.giorno,
      fase: item.fase,
      ora_inizio: item.oraInizio,
      campo: item.campo,
      squadra_a: item.squadraA,
      classe_a: item.classeA,
      squadra_b: item.squadraB,
      classe_b: item.classeB,
      punteggio_a: item.punteggioA,
      punteggio_b: item.punteggioB,
      sets: item.sets ?? [],
      set_corrente: item.setCorrente ?? 1,
      stato: item.stato,
      note: item.note ?? '',
      tabellone_id: item.tabelloneId ?? '',
      tabellone_node_id: item.tabelloneNodeId ?? '',
      tabellone_titolo: item.tabelloneTitolo ?? '',
      visibile: item.visibile,
      updated_by: staffEmail,
      updated_at: new Date().toISOString(),
    }))
  );
  return OFFICIAL_TABELLONI.length + OFFICIAL_BRACKET_PARTITE.length;
}

export async function importLiveBackupToSupabase(
  payload: LiveDatabaseBackupPayload,
  staffEmail: string
): Promise<number> {
  let count = 0;
  if (payload.impostazioni) {
    await saveImpostazioniSupabase({ ...payload.impostazioni, updatedBy: staffEmail });
    count += 1;
  }
  if (Array.isArray(payload.tabelloni) && payload.tabelloni.length > 0) {
    await upsertBatch(
      'tabelloni_tornei',
      payload.tabelloni.map((b) => ({
        id: b.id,
        disciplina: b.disciplina,
        titolo: b.titolo ?? '',
        sede: b.sede ?? '',
        fascia: b.fascia ?? '',
        formato: b.formato ?? 'eliminazione',
        round_robin_mode: b.roundRobinMode ?? '',
        total_teams: b.totalTeams,
        bracket_size: b.bracketSize,
        nodes: b.nodes,
        visibile: b.visibile,
        updated_by: staffEmail,
      }))
    );
    count += payload.tabelloni.length;
  }
  if (Array.isArray(payload.partite) && payload.partite.length > 0) {
    await upsertBatch(
      'partite_tornei',
      payload.partite.map((item) => ({
        id: item.id,
        disciplina: item.disciplina,
        giorno: item.giorno,
        fase: item.fase,
        ora_inizio: item.oraInizio,
        campo: item.campo,
        squadra_a: item.squadraA,
        classe_a: item.classeA,
        squadra_b: item.squadraB,
        classe_b: item.classeB,
        punteggio_a: item.punteggioA,
        punteggio_b: item.punteggioB,
        sets: item.sets ?? [],
        set_corrente: item.setCorrente ?? 1,
        stato: item.stato,
        note: item.note ?? '',
        tabellone_id: item.tabelloneId ?? '',
        tabellone_node_id: item.tabelloneNodeId ?? '',
        tabellone_titolo: item.tabelloneTitolo ?? '',
        visibile: item.visibile,
        updated_by: staffEmail,
      }))
    );
    count += payload.partite.length;
  }
  if (Array.isArray(payload.olimpiadiGare) && payload.olimpiadiGare.length > 0) {
    await upsertBatch(
      'olimpiadi_gare',
      payload.olimpiadiGare.map((g) => {
        const safe = sanitizeGaraOlimpiadiPayload(g);
        return {
          id: safe.id,
          titolo: safe.titolo,
          giorno: safe.giorno,
          ora_inizio: safe.oraInizio,
          campo: safe.campo,
          stato: safe.stato,
          atleti: safe.atleti,
          vincitore_id: safe.vincitoreId ?? '',
          vincitore_nome: safe.vincitoreNome,
          vincitore_classe: safe.vincitoreClasse,
          note: safe.note ?? '',
          visibile: safe.visibile,
          updated_by: staffEmail,
        };
      })
    );
    count += payload.olimpiadiGare.length;
  }
  if (Array.isArray(payload.preRoles) && payload.preRoles.length > 0) {
    await upsertBatch(
      'pre_roles',
      payload.preRoles.map((pr) => ({
        email: pr.email.toLowerCase(),
        is_staff: isSuperAdminEmail(pr.email) ? true : Boolean(pr.isStaff),
        arbitro_tornei: pr.arbitroTornei,
        forced_role: pr.forcedRole ?? '',
        sede_override: pr.sedeOverride ?? '',
        classe_override: pr.classeOverride ?? '',
        updated_by: staffEmail,
      })),
      'email'
    );
    count += payload.preRoles.length;
  }
  return count;
}
