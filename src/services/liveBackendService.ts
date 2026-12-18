import { supabase } from '../supabase';
import { INITIAL_IMPOSTAZIONI } from '../data/mockSeed';
import type {
  AttivitaClasse,
  ConvocazioneTorneo,
  DocenteRecord,
  GaraOlimpiadi,
  ImpostazioniEvento,
  LimBroadcast,
  PartitaTorneo,
  PreRole,
  SegnalazioneDocente,
  SquadraTorneo,
  TabelloneTorneo,
  UserProfile,
} from '../types';
import { formatCleanErrorMessage } from '../utils/errorUtils';
import { normalizeImpostazioniEvento } from '../utils/eventConfigUtils';
import { normalizeLimBroadcast } from '../utils/limBroadcastUtils';
import { normalizeBasePath } from '../utils/limRouteUtils';

export type BackendMode = 'checking' | 'server' | 'supabase';

export interface LiveEventPayloadData {
  attivita: AttivitaClasse[];
  convocazioni: ConvocazioneTorneo[];
  partite: PartitaTorneo[];
  squadre: SquadraTorneo[];
  tabelloni: TabelloneTorneo[];
  olimpiadiGare: GaraOlimpiadi[];
  impostazioni: ImpostazioniEvento;
  limBroadcast: LimBroadcast;
  docenti?: DocenteRecord[];
  users?: UserProfile[];
  preRoles?: PreRole[];
  segnalazioni?: SegnalazioneDocente[];
}

export interface LivePublicResponse {
  ok: boolean;
  backend: string;
  revision: number;
  seeded: boolean;
  data: LiveEventPayloadData;
}

export interface LiveStateResponse extends LivePublicResponse {
  callerProfile: UserProfile | null;
  callerPreRole: PreRole | null;
}

function getApiUrl(suffix: string): string {
  const base = normalizeBasePath(import.meta.env.BASE_URL);
  const cleanSuffix = suffix.replace(/^\/+/, '');
  return `${base}api/live/${cleanSuffix}`;
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  try {
    const res = await supabase?.auth.getSession();
    const token = res?.data?.session?.access_token;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Caller may be an unauthenticated external referee or guest
  }
  return headers;
}

function normalizePayloadData(raw: Partial<LiveEventPayloadData> | undefined): LiveEventPayloadData {
  return {
    attivita: Array.isArray(raw?.attivita) ? raw.attivita : [],
    convocazioni: Array.isArray(raw?.convocazioni) ? raw.convocazioni : [],
    partite: Array.isArray(raw?.partite) ? raw.partite : [],
    squadre: Array.isArray(raw?.squadre) ? raw.squadre : [],
    tabelloni: Array.isArray(raw?.tabelloni) ? raw.tabelloni : [],
    olimpiadiGare: Array.isArray(raw?.olimpiadiGare) ? raw.olimpiadiGare : [],
    impostazioni: normalizeImpostazioniEvento(raw?.impostazioni, INITIAL_IMPOSTAZIONI),
    limBroadcast: normalizeLimBroadcast(raw?.limBroadcast),
    ...(Array.isArray(raw?.docenti) ? { docenti: raw.docenti } : {}),
    ...(Array.isArray(raw?.users) ? { users: raw.users } : {}),
    ...(Array.isArray(raw?.preRoles) ? { preRoles: raw.preRoles } : {}),
    ...(Array.isArray(raw?.segnalazioni) ? { segnalazioni: raw.segnalazioni } : {}),
  };
}

export async function probeLiveServerBackend(timeoutMs = 2500): Promise<boolean> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return false;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(getApiUrl('health'), {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return false;
    const ct = (resp.headers.get('content-type') ?? '').toLowerCase();
    if (!ct.includes('application/json')) return false;
    const json = (await resp.json()) as { ok?: boolean; backend?: string };
    return Boolean(json?.ok && json?.backend === 'encore-express');
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchLivePublicPayload(): Promise<LivePublicResponse> {
  const resp = await fetch(getApiUrl('public'), {
    method: 'GET',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!resp.ok) {
    throw new Error(`Errore caricamento dati live pubblici (${resp.status}).`);
  }
  const json = (await resp.json()) as Partial<LivePublicResponse>;
  return {
    ok: Boolean(json.ok),
    backend: json.backend ?? 'encore-express',
    revision: typeof json.revision === 'number' ? json.revision : 1,
    seeded: Boolean(json.seeded),
    data: normalizePayloadData(json.data),
  };
}

export async function fetchLiveAuthState(): Promise<LiveStateResponse> {
  const headers = await getBearerHeaders();
  const resp = await fetch(getApiUrl('state'), {
    method: 'GET',
    cache: 'no-store',
    headers,
  });
  const json = (await resp.json().catch(() => ({}))) as Partial<LiveStateResponse> & {
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(
      formatCleanErrorMessage(json.error, `Errore caricamento stato live (${resp.status}).`)
    );
  }
  return {
    ok: Boolean(json.ok),
    backend: json.backend ?? 'encore-express',
    revision: typeof json.revision === 'number' ? json.revision : 1,
    seeded: Boolean(json.seeded),
    callerProfile: json.callerProfile ?? null,
    callerPreRole: json.callerPreRole ?? null,
    data: normalizePayloadData(json.data),
  };
}

export async function syncServerUserProfile(payload: {
  profile?: Partial<UserProfile>;
  sede?: string;
  classe?: string;
  displayName?: string;
}): Promise<{ profile: UserProfile; revision: number }> {
  const headers = await getBearerHeaders();
  const resp = await fetch(getApiUrl('auth/sync'), {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    profile?: UserProfile;
    revision?: number;
    error?: string;
  };
  if (!resp.ok || !json.profile) {
    throw new Error(
      formatCleanErrorMessage(json.error, `Errore sincronizzazione profilo (${resp.status}).`)
    );
  }
  return {
    profile: json.profile,
    revision: typeof json.revision === 'number' ? json.revision : 1,
  };
}

export async function submitServerTeacherReport(report: SegnalazioneDocente): Promise<void> {
  const headers = await getBearerHeaders();
  const resp = await fetch(getApiUrl('report-teacher'), {
    method: 'POST',
    headers,
    body: JSON.stringify(report),
  });
  const json = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!resp.ok) {
    throw new Error(
      formatCleanErrorMessage(json.error, `Errore invio segnalazione (${resp.status}).`)
    );
  }
}

export async function mutateLiveServer(
  op: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; revision: number }> {
  const headers = await getBearerHeaders();
  const resp = await fetch(getApiUrl('mutate'), {
    method: 'POST',
    headers,
    body: JSON.stringify({ op, payload }),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    revision?: number;
    error?: string;
  };
  if (!resp.ok || !json.ok) {
    throw new Error(
      formatCleanErrorMessage(json.error, `Errore operazione live (${resp.status}).`)
    );
  }
  return {
    ok: true,
    revision: typeof json.revision === 'number' ? json.revision : 1,
  };
}

export function subscribeLiveStream(onRevision: (revision: number) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let disposed = false;
  let lastSeenRevision = 0;

  const notifyIfNew = (rev: unknown) => {
    if (typeof rev === 'number' && Number.isFinite(rev) && rev > lastSeenRevision) {
      lastSeenRevision = rev;
      onRevision(rev);
    }
  };

  let es: EventSource | null = null;
  if (typeof EventSource !== 'undefined') {
    try {
      es = new EventSource(getApiUrl('stream'));
      const onEvent = (ev: MessageEvent) => {
        if (disposed) return;
        try {
          const parsed = JSON.parse(String(ev.data)) as { revision?: number };
          notifyIfNew(parsed?.revision);
        } catch {
          // Ignore malformed heartbeat payload
        }
      };
      es.addEventListener('hello', onEvent as EventListener);
      es.addEventListener('update', onEvent as EventListener);
    } catch {
      es = null;
    }
  }

  // Backup health poll every 20s while visible in case a proxy buffers SSE
  const pollTimer = window.setInterval(() => {
    if (disposed || document.visibilityState !== 'visible') return;
    fetch(getApiUrl('health'), { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { revision?: number } | null) => {
        if (!disposed && json) notifyIfNew(json.revision);
      })
      .catch(() => {
        // Ignore transient network poll failures
      });
  }, 20000);

  return () => {
    disposed = true;
    window.clearInterval(pollTimer);
    if (es) {
      es.close();
    }
  };
}

// Local offline fallback snapshot for static GitHub Pages when Spark quota is exhausted
const LOCAL_FALLBACK_SNAPSHOT_KEY = 'encore_local_fallback_snapshot_v1';

export interface LocalFallbackSnapshot {
  ts: number;
  attivita?: AttivitaClasse[];
  convocazioni?: ConvocazioneTorneo[];
  partite?: PartitaTorneo[];
  squadre?: SquadraTorneo[];
  tabelloni?: TabelloneTorneo[];
  olimpiadiGare?: GaraOlimpiadi[];
  impostazioni?: ImpostazioniEvento;
  limBroadcast?: LimBroadcast;
  docenti?: DocenteRecord[];
  preRoles?: PreRole[];
}

export function saveLocalFallbackSnapshot(snapshot: Omit<LocalFallbackSnapshot, 'ts'>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LOCAL_FALLBACK_SNAPSHOT_KEY,
      JSON.stringify({ ...snapshot, ts: Date.now() })
    );
  } catch {
    // Ignore localStorage quota exceeded
  }
}

export function loadLocalFallbackSnapshot(): LocalFallbackSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_FALLBACK_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalFallbackSnapshot;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}
