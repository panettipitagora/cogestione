import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';

const ROOT_DIR = process.cwd();
dotenv.config({ path: path.resolve(ROOT_DIR, '.env.local') });
dotenv.config({ path: path.resolve(ROOT_DIR, '.env') });

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const SCHOOL_DOMAIN = 'panettipitagora.edu.it';
const SUPER_ADMIN_EMAILS = new Set([
  'diliso.danilo@panettipitagora.edu.it',
  'liseno.giulia@panettipitagora.edu.it',
  'lobefaro.fabiana@panettipitagora.edu.it',
  'chiapparino.davide@panettipitagora.edu.it',
]);

const DEFAULT_CINEFORUM_DRIVE_URL =
  'https://drive.google.com/drive/folders/1EfwH9-OzzN4CNyP3mF-sR1cLDyyxhVlP';

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const EXTERNAL_REFEREE_RE = /^Arbitro esterno: .{2,140}$/;
const OLIMP_ALLOWED_ID_RE =
  /^olimp_(surgent_test|plank|funicella_30s|piegamenti|side_plank)$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

interface VerifiedUserToken {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

interface StoreData {
  revision: number;
  seeded: boolean;
  impostazioni: Record<string, unknown>;
  limBroadcast: Record<string, unknown>;
  attivita: Record<string, unknown>[];
  convocazioni: Record<string, unknown>[];
  partite: Record<string, unknown>[];
  squadre: Record<string, unknown>[];
  tabelloni: Record<string, unknown>[];
  olimpiadiGare: Record<string, unknown>[];
  preRoles: Record<string, unknown>[];
  docenti: Record<string, unknown>[];
  users: Record<string, unknown>[];
  segnalazioni: Record<string, unknown>[];
}

const SUPABASE_HOST_RE = /^[a-z0-9-]{4,64}\.supabase\.co$/i;

function resolveSupabaseServerAuthConfig(): { url: string; publishableKey: string } | null {
  const rawUrl = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
  const rawKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ??
    process.env.SUPABASE_ANON_KEY ??
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    ''
  ).trim();
  if (!rawUrl || !rawKey) return null;
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      !SUPABASE_HOST_RE.test(parsed.hostname)
    ) {
      return null;
    }
    return {
      url: parsed.origin,
      publishableKey: rawKey,
    };
  } catch {
    return null;
  }
}

function resolveStorageFilePath(): string {
  const localDir = path.resolve(ROOT_DIR, '.encore-data');
  try {
    fs.mkdirSync(localDir, { recursive: true });
    const testPath = path.join(localDir, '.write-check');
    fs.writeFileSync(testPath, 'ok', 'utf8');
    fs.unlinkSync(testPath);
    return path.join(localDir, 'live-db.json');
  } catch {
    return path.join(os.tmpdir(), 'encore-live-db.json');
  }
}

const STORAGE_FILE_PATH = resolveStorageFilePath();
const SEED_FILE_PATH = path.resolve(ROOT_DIR, 'encore-seed.json');

function sanitizeExternalUrl(url: unknown): string {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed.slice(0, 500);
  return '';
}

function resolveCineforumDriveUrl(url: unknown): string {
  const clean = sanitizeExternalUrl(url);
  if (!clean || /^https?:\/\/drive\.google\.com\/?$/i.test(clean)) {
    return DEFAULT_CINEFORUM_DRIVE_URL;
  }
  return clean;
}

function isSafeId(id: unknown): id is string {
  return typeof id === 'string' && VALID_ID_RE.test(id) && !FORBIDDEN_KEYS.has(id);
}

function isSafeEmailKey(email: unknown): email is string {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim().toLowerCase();
  return (
    trimmed.length >= 24 &&
    trimmed.length <= 160 &&
    trimmed.endsWith(`@${SCHOOL_DOMAIN}`) &&
    !FORBIDDEN_KEYS.has(trimmed)
  );
}

function createInitialStore(): StoreData {
  const fallback: StoreData = {
    revision: 1,
    seeded: false,
    impostazioni: {
      bannerAttivo: true,
      bannerTitolo: 'Aggiornamento Campi Giorno 1',
      bannerTesto:
        'Le sfide di Pallavolo del mattino si svolgono regolarmente in Palestra Centrale. Presentarsi 10 minuti prima al tavolo arbitri.',
      bannerLivello: 'urgente',
      regolamentoPdfUrl:
        'https://www.panettipitagora.edu.it/documenti/regolamento-tre-giorni-encore.pdf',
      giornoEvento: 1,
      cineforumDriveUrl: DEFAULT_CINEFORUM_DRIVE_URL,
      demoAbilitate: 0,
      updatedBy: 'Staff Lista 1 EN-CORE',
    },
    limBroadcast: {
      id: 'corrente',
      targetScope: 'all',
      targetClasses: [],
      suonoNonce: 0,
      urgenzaAttiva: false,
      urgenzaTitolo: '',
      urgenzaTesto: '',
      visibile: true,
      updatedBy: 'Staff Lista 1 EN-CORE',
    },
    attivita: [],
    convocazioni: [],
    partite: [],
    squadre: [],
    tabelloni: [],
    olimpiadiGare: [],
    preRoles: [],
    docenti: [],
    users: [],
    segnalazioni: [],
  };

  let seedLoaded: Partial<StoreData> | null = null;
  if (fs.existsSync(SEED_FILE_PATH)) {
    try {
      seedLoaded = JSON.parse(fs.readFileSync(SEED_FILE_PATH, 'utf8')) as Partial<StoreData>;
    } catch (err) {
      console.warn('Impossibile leggere encore-seed.json:', err);
    }
  }

  if (fs.existsSync(STORAGE_FILE_PATH)) {
    try {
      const saved = JSON.parse(fs.readFileSync(STORAGE_FILE_PATH, 'utf8')) as Partial<StoreData>;
      if (saved && typeof saved === 'object' && Array.isArray(saved.attivita)) {
        const merged: StoreData = {
          ...fallback,
          ...saved,
          revision: typeof saved.revision === 'number' && saved.revision > 0 ? saved.revision : 1,
          seeded: Boolean(saved.seeded || (saved.attivita?.length ?? 0) > 0),
          impostazioni: {
            ...fallback.impostazioni,
            ...(saved.impostazioni ?? {}),
            cineforumDriveUrl: resolveCineforumDriveUrl(saved.impostazioni?.cineforumDriveUrl),
          },
          limBroadcast: {
            ...fallback.limBroadcast,
            ...(saved.limBroadcast ?? {}),
          },
          attivita: Array.isArray(saved.attivita) ? saved.attivita : [],
          convocazioni: Array.isArray(saved.convocazioni) ? saved.convocazioni : [],
          partite: Array.isArray(saved.partite) ? saved.partite : [],
          squadre: Array.isArray(saved.squadre) ? saved.squadre : [],
          tabelloni: Array.isArray(saved.tabelloni) ? saved.tabelloni : [],
          olimpiadiGare: Array.isArray(saved.olimpiadiGare) ? saved.olimpiadiGare : [],
          preRoles: Array.isArray(saved.preRoles) ? saved.preRoles : [],
          docenti: Array.isArray(saved.docenti) ? saved.docenti : [],
          users: Array.isArray(saved.users) ? saved.users : [],
          segnalazioni: Array.isArray(saved.segnalazioni) ? saved.segnalazioni : [],
        };
        if (!merged.seeded && seedLoaded) {
          return applySeedToStore(merged, seedLoaded);
        }
        return merged;
      }
    } catch (err) {
      console.warn('Ripristino da live-db.json non riuscito, uso seed ufficiale:', err);
    }
  }

  if (seedLoaded) {
    return applySeedToStore(fallback, seedLoaded);
  }
  return fallback;
}

function applySeedToStore(base: StoreData, seed: Partial<StoreData>): StoreData {
  return {
    ...base,
    revision: Math.max(1, base.revision),
    seeded: true,
    impostazioni: {
      ...base.impostazioni,
      ...(seed.impostazioni ?? {}),
      cineforumDriveUrl: resolveCineforumDriveUrl(seed.impostazioni?.cineforumDriveUrl),
    },
    limBroadcast: {
      ...base.limBroadcast,
      ...(seed.limBroadcast ?? {}),
    },
    attivita: Array.isArray(seed.attivita) ? seed.attivita : base.attivita,
    convocazioni: Array.isArray(seed.convocazioni) ? seed.convocazioni : base.convocazioni,
    partite: Array.isArray(seed.partite) ? seed.partite : base.partite,
    squadre: Array.isArray(seed.squadre) ? seed.squadre : base.squadre,
    tabelloni: Array.isArray(seed.tabelloni) ? seed.tabelloni : base.tabelloni,
    olimpiadiGare: Array.isArray(seed.olimpiadiGare)
      ? seed.olimpiadiGare
      : base.olimpiadiGare,
    preRoles: Array.isArray(seed.preRoles) ? seed.preRoles : base.preRoles,
    docenti: Array.isArray(seed.docenti) ? seed.docenti : base.docenti,
    users: Array.isArray(seed.users) ? seed.users : base.users,
    segnalazioni: Array.isArray(seed.segnalazioni) ? seed.segnalazioni : base.segnalazioni,
  };
}

const store: StoreData = createInitialStore();
let persistChain: Promise<void> = Promise.resolve();
const sseClients = new Set<Response>();

function schedulePersistAndBroadcast(skipBroadcast = false): void {
  store.revision += 1;
  const rev = store.revision;
  const snapshotJson = JSON.stringify(store);
  persistChain = persistChain
    .then(async () => {
      const tmpFile = `${STORAGE_FILE_PATH}.${process.pid}.tmp`;
      await fs.promises.writeFile(tmpFile, snapshotJson, 'utf8');
      await fs.promises.rename(tmpFile, STORAGE_FILE_PATH);
    })
    .catch((err) => {
      console.error('Errore salvataggio su disco live-db.json:', err);
    });

  if (!skipBroadcast) {
    const payload = `event: update\ndata: ${JSON.stringify({ revision: rev })}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  }
}

// Persist initial seeded store on startup if file didn't exist yet
if (!fs.existsSync(STORAGE_FILE_PATH) && store.seeded) {
  schedulePersistAndBroadcast(true);
}

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

function cleanServerErrorMessage(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const trimmed = msg.trim();
  if (!trimmed || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return fallback;
  }
  const lower = trimmed.toLowerCase();
  if (lower.includes('authinfo') || lower.includes('"userid"')) {
    return fallback;
  }
  const sanitized = trimmed
    .replace(EMAIL_RE, '[email protetta]')
    .replace(UUID_RE, '[id]')
    .replace(/[\r\n]+/g, ' ')
    .trim();
  if (!sanitized || sanitized.includes('{') || sanitized.includes('}')) {
    return fallback;
  }
  return sanitized.length > 180 ? `${sanitized.slice(0, 177)}...` : sanitized;
}

const TOKEN_CACHE_TTL_MS = 60_000;
const TOKEN_CACHE_MAX_ENTRIES = 500;
const verifiedTokenCache = new Map<string, { user: VerifiedUserToken; expiresAt: number }>();

function cacheVerifiedToken(tokenHash: string, user: VerifiedUserToken): void {
  if (verifiedTokenCache.size >= TOKEN_CACHE_MAX_ENTRIES) {
    const oldestKey = verifiedTokenCache.keys().next().value;
    if (oldestKey) {
      verifiedTokenCache.delete(oldestKey);
    }
  }
  verifiedTokenCache.set(tokenHash, {
    user,
    expiresAt: Date.now() + TOKEN_CACHE_TTL_MS,
  });
}

async function verifySupabaseAccessToken(
  authHeader: string | undefined
): Promise<VerifiedUserToken> {
  const cfg = resolveSupabaseServerAuthConfig();
  if (!cfg) {
    throw new Error('Autenticazione Supabase non configurata sul server.');
  }
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Token di autenticazione mancante.');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (token.length < 20 || token.length > 8192) {
    throw new Error('Formato token non valido.');
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const cached = verifiedTokenCache.get(tokenHash);
  if (cached) {
    if (cached.expiresAt > Date.now()) {
      return cached.user;
    }
    verifiedTokenCache.delete(tokenHash);
  }

  let resp: globalThis.Response;
  try {
    resp = await fetch(`${cfg.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: cfg.publishableKey,
      },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw new Error('Verifica sessione temporaneamente non disponibile.');
  }

  if (resp.status === 401 || resp.status === 403) {
    throw new Error('Sessione scaduta o non valida: effettua di nuovo il login.');
  }
  if (!resp.ok) {
    throw new Error('Impossibile verificare la sessione in questo momento.');
  }

  let userJson: {
    id?: unknown;
    email?: unknown;
    email_confirmed_at?: unknown;
    confirmed_at?: unknown;
    user_metadata?: Record<string, unknown>;
  };
  try {
    userJson = (await resp.json()) as typeof userJson;
  } catch {
    throw new Error('Risposta di autenticazione non valida.');
  }

  if (!isSafeId(userJson.id)) {
    throw new Error('ID utente non valido.');
  }

  const email =
    typeof userJson.email === 'string' ? userJson.email.trim().toLowerCase() : '';
  const emailVerified = Boolean(userJson.email_confirmed_at || userJson.confirmed_at);
  if (!emailVerified || !email.endsWith(`@${SCHOOL_DOMAIN}`)) {
    throw new Error('Accesso riservato agli account verificati dell’istituto.');
  }

  const meta = userJson.user_metadata ?? {};
  const rawName =
    typeof meta.full_name === 'string' && meta.full_name.trim()
      ? meta.full_name
      : typeof meta.name === 'string' && meta.name.trim()
      ? meta.name
      : email.split('@')[0] ?? 'Utente';

  const verified: VerifiedUserToken = {
    uid: userJson.id,
    email,
    displayName: rawName.trim().slice(0, 120),
    emailVerified: true,
  };
  cacheVerifiedToken(tokenHash, verified);
  return verified;
}

function getCallerRights(email: string, uid: string): {
  isSuperAdmin: boolean;
  isStaff: boolean;
  arbitroTornei: string[];
} {
  const normEmail = email.trim().toLowerCase();
  const isSuperAdmin = SUPER_ADMIN_EMAILS.has(normEmail);
  const preRole = store.preRoles.find(
    (p) => typeof p.email === 'string' && p.email.toLowerCase() === normEmail
  );
  const userDoc = store.users.find((u) => u.uid === uid);
  const isStaff =
    isSuperAdmin || Boolean(preRole?.isStaff) || Boolean(userDoc?.isStaff);

  const arbSet = new Set<string>();
  if (Array.isArray(preRole?.arbitroTornei)) {
    for (const d of preRole.arbitroTornei) {
      if (typeof d === 'string') arbSet.add(d);
    }
  }
  if (Array.isArray(userDoc?.arbitroTornei)) {
    for (const d of userDoc.arbitroTornei) {
      if (typeof d === 'string') arbSet.add(d);
    }
  }

  return {
    isSuperAdmin,
    isStaff,
    arbitroTornei: isSuperAdmin ? [] : Array.from(arbSet),
  };
}

function upsertByKey<T extends Record<string, unknown>>(
  list: T[],
  keyField: string,
  item: T
): T[] {
  const keyVal = item[keyField];
  const idx = list.findIndex((x) => x[keyField] === keyVal);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = item;
    return next;
  }
  return [...list, item];
}

function buildPublicPayload() {
  return {
    ok: true,
    backend: 'encore-express',
    revision: store.revision,
    seeded: store.seeded,
    data: {
      impostazioni: store.impostazioni,
      limBroadcast: store.limBroadcast,
      attivita: store.attivita.filter((a) => a.visibile !== false),
      convocazioni: store.convocazioni.filter((c) => c.visibile !== false),
      partite: store.partite.filter((p) => p.visibile !== false),
      squadre: store.squadre.filter((s) => s.visibile !== false),
      tabelloni: store.tabelloni.filter((t) => t.visibile !== false),
      olimpiadiGare: store.olimpiadiGare.filter((g) => g.visibile !== false),
    },
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/live/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      backend: 'encore-express',
      revision: store.revision,
      seeded: store.seeded,
    });
  });

  app.get('/api/live/public', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildPublicPayload());
  });

  app.get('/api/live/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(
      `event: hello\ndata: ${JSON.stringify({ revision: store.revision })}\n\n`
    );
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  app.get('/api/live/state', async (req: Request, res: Response) => {
    try {
      const caller = await verifySupabaseAccessToken(req.headers.authorization);
      const rights = getCallerRights(caller.email, caller.uid);
      const callerProfile =
        store.users.find((u) => u.uid === caller.uid) ?? null;
      const callerPreRole =
        store.preRoles.find(
          (p) => typeof p.email === 'string' && p.email.toLowerCase() === caller.email
        ) ?? null;

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ...buildPublicPayload(),
        callerProfile,
        callerPreRole,
        data: {
          ...buildPublicPayload().data,
          docenti: store.docenti.filter((d) => d.active !== false),
          ...(rights.isStaff
            ? {
                users: store.users,
                preRoles: store.preRoles,
                segnalazioni: store.segnalazioni,
              }
            : {}),
        },
      });
    } catch (err) {
      res.status(401).json({
        ok: false,
        error: cleanServerErrorMessage(err, 'Autenticazione richiesta.'),
      });
    }
  });

  app.post('/api/live/auth/sync', async (req: Request, res: Response) => {
    try {
      const caller = await verifySupabaseAccessToken(req.headers.authorization);
      const rights = getCallerRights(caller.email, caller.uid);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const existing = store.users.find((u) => u.uid === caller.uid);
      const preRole = store.preRoles.find(
        (p) => typeof p.email === 'string' && p.email.toLowerCase() === caller.email
      );
      const matchedTeacher = store.docenti.find(
        (d) =>
          d.active !== false &&
          Array.isArray(d.aliases) &&
          d.aliases.some(
            (alias) => typeof alias === 'string' && alias.toLowerCase() === caller.email
          )
      );
      const nowIso = new Date().toISOString();

      if (!existing) {
        const requestedProfile = (body.profile ?? {}) as Record<string, unknown>;
        const forcedRole =
          preRole?.forcedRole === 'docente' || preRole?.forcedRole === 'studente'
            ? preRole.forcedRole
            : null;
        const role =
          forcedRole ??
          (matchedTeacher
            ? 'docente'
            : requestedProfile.role === 'docente'
            ? 'docente'
            : 'studente');
        const sedeOverride =
          preRole?.sedeOverride === 'Panetti' || preRole?.sedeOverride === 'Pitagora'
            ? preRole.sedeOverride
            : null;
        const sede =
          sedeOverride ??
          (requestedProfile.sede === 'Panetti' || requestedProfile.sede === 'Pitagora'
            ? requestedProfile.sede
            : '');
        const classeOverride =
          typeof preRole?.classeOverride === 'string' ? preRole.classeOverride.trim().slice(0, 20) : '';
        const classe =
          role === 'docente'
            ? ''
            : classeOverride ||
              (typeof requestedProfile.classe === 'string'
                ? requestedProfile.classe.trim().slice(0, 20)
                : '');
        const displayName =
          typeof requestedProfile.displayName === 'string' &&
          requestedProfile.displayName.trim()
            ? requestedProfile.displayName.trim().slice(0, 120)
            : typeof matchedTeacher?.displayName === 'string' && matchedTeacher.displayName.trim()
            ? matchedTeacher.displayName.trim().slice(0, 120)
            : caller.displayName;

        const nextProfile = {
          uid: caller.uid,
          email: caller.email,
          displayName,
          role,
          sede,
          classe,
          isStaff: rights.isStaff,
          arbitroTornei: rights.arbitroTornei,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        store.users = upsertByKey(store.users, 'uid', nextProfile);
        schedulePersistAndBroadcast();
        res.json({ ok: true, profile: nextProfile, revision: store.revision });
        return;
      }

      const updates: Record<string, unknown> = {};
      if (body.sede === '' || body.sede === 'Panetti' || body.sede === 'Pitagora') {
        const existingSede = typeof existing.sede === 'string' ? existing.sede : '';
        if (!existingSede || existing.role === 'docente' || rights.isStaff) {
          updates.sede = body.sede;
        }
      }
      if (typeof body.classe === 'string') {
        const existingClasse =
          typeof existing.classe === 'string' ? existing.classe : '';
        if (!existingClasse || rights.isStaff) {
          updates.classe = body.classe.trim().slice(0, 20);
        }
      }
      if (typeof body.displayName === 'string' && body.displayName.trim()) {
        updates.displayName = body.displayName.trim().slice(0, 120);
      }

      if (preRole?.forcedRole === 'docente' || preRole?.forcedRole === 'studente') {
        updates.role = preRole.forcedRole;
        if (preRole.forcedRole === 'docente') {
          updates.classe = '';
        }
      } else if (rights.isStaff && typeof body.role === 'string') {
        if (body.role === 'docente' || body.role === 'studente') {
          updates.role = body.role;
        }
      }

      if (preRole?.sedeOverride === 'Panetti' || preRole?.sedeOverride === 'Pitagora') {
        updates.sede = preRole.sedeOverride;
      }
      if (typeof preRole?.classeOverride === 'string' && preRole.classeOverride.trim() && updates.role !== 'docente') {
        updates.classe = preRole.classeOverride.trim().slice(0, 20);
      }

      // Always keep Staff / Referee rights synchronized with pre_roles / super-admin list
      const syncedProfile = {
        ...existing,
        ...updates,
        isStaff: rights.isStaff,
        arbitroTornei: rights.arbitroTornei,
        updatedAt: nowIso,
      };
      store.users = upsertByKey(store.users, 'uid', syncedProfile);
      schedulePersistAndBroadcast();
      res.json({ ok: true, profile: syncedProfile, revision: store.revision });
    } catch (err) {
      res.status(401).json({
        ok: false,
        error: cleanServerErrorMessage(err, 'Autenticazione non riuscita.'),
      });
    }
  });

  app.post('/api/live/report-teacher', async (req: Request, res: Response) => {
    try {
      const caller = await verifySupabaseAccessToken(req.headers.authorization);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const note =
        typeof body.note === 'string' ? body.note.trim().slice(0, 400) : '';
      const id = isSafeId(body.id) ? body.id : `seg_${Date.now()}`;
      const record = {
        id,
        uid: caller.uid,
        email: caller.email,
        displayName:
          typeof body.displayName === 'string' && body.displayName.trim()
            ? body.displayName.trim().slice(0, 120)
            : caller.displayName,
        note,
        stato: 'aperta',
        createdAt: new Date().toISOString(),
      };
      store.segnalazioni = [
        record,
        ...store.segnalazioni.filter((s) => s.id !== id),
      ];
      schedulePersistAndBroadcast();
      res.json({ ok: true, revision: store.revision });
    } catch (err) {
      res.status(401).json({
        ok: false,
        error: cleanServerErrorMessage(err, 'Richiesta non autorizzata.'),
      });
    }
  });

  app.post('/api/live/mutate', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const op = typeof body.op === 'string' ? body.op : '';
      const payload = (body.payload ?? {}) as Record<string, unknown>;
      const hasAuthHeader = Boolean(req.headers.authorization);

      let caller: VerifiedUserToken | null = null;
      let rights: ReturnType<typeof getCallerRights> = {
        isSuperAdmin: false,
        isStaff: false,
        arbitroTornei: [],
      };
      let isExternalReferee = false;

      if (hasAuthHeader) {
        caller = await verifySupabaseAccessToken(req.headers.authorization);
        rights = getCallerRights(caller.email, caller.uid);
      } else {
        const actor = typeof payload.updatedBy === 'string' ? payload.updatedBy.trim() : '';
        if (EXTERNAL_REFEREE_RE.test(actor)) {
          isExternalReferee = true;
        }
      }

      if (!caller && !isExternalReferee) {
        res.status(401).json({ ok: false, error: 'Autenticazione richiesta.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const actorLabel = caller
        ? caller.email
        : String(payload.updatedBy ?? 'Arbitro esterno').trim().slice(0, 160);

      switch (op) {
        case 'savePartita': {
          const item = (payload.item ?? {}) as Record<string, unknown>;
          if (!isSafeId(item.id)) {
            res.status(400).json({ ok: false, error: 'ID partita non valido.' });
            return;
          }
          const disc = String(item.disciplina ?? '');
          const allowed =
            rights.isStaff ||
            rights.arbitroTornei.includes(disc) ||
            (isExternalReferee && EXTERNAL_REFEREE_RE.test(String(item.updatedBy ?? '')));
          if (!allowed) {
            res.status(403).json({ ok: false, error: 'Permessi insufficienti per modificare questa partita.' });
            return;
          }
          const existing = store.partite.find((p) => p.id === item.id);
          if (isExternalReferee && existing && existing.disciplina !== disc) {
            res.status(403).json({ ok: false, error: 'Disciplina non modificabile da arbitro esterno.' });
            return;
          }
          const cleanItem = {
            ...item,
            visibile: isExternalReferee ? (existing?.visibile !== false) : item.visibile !== false,
            updatedBy: isExternalReferee
              ? String(item.updatedBy).trim().slice(0, 160)
              : actorLabel,
            updatedAt: nowIso,
          };
          store.partite = upsertByKey(store.partite, 'id', cleanItem);
          break;
        }

        case 'deletePartita': {
          const id = payload.id;
          if (!isSafeId(id)) {
            res.status(400).json({ ok: false, error: 'ID partita non valido.' });
            return;
          }
          const existing = store.partite.find((p) => p.id === id);
          const disc = existing ? String(existing.disciplina ?? '') : '';
          const allowed =
            rights.isStaff || (disc !== '' && rights.arbitroTornei.includes(disc));
          if (!allowed) {
            res.status(403).json({ ok: false, error: 'Permessi insufficienti per eliminare la partita.' });
            return;
          }
          store.partite = store.partite.filter((p) => p.id !== id);
          break;
        }

        case 'saveTabellone': {
          const bracket = (payload.bracket ?? {}) as Record<string, unknown>;
          if (!isSafeId(bracket.id)) {
            res.status(400).json({ ok: false, error: 'ID tabellone non valido.' });
            return;
          }
          const disc = String(bracket.disciplina ?? '');
          const isStructureReset = Boolean(payload.isStructureReset);
          const existing = store.tabelloni.find((t) => t.id === bracket.id);
          const allowed =
            rights.isStaff ||
            (!isStructureReset &&
              (rights.arbitroTornei.includes(disc) ||
                (isExternalReferee &&
                  Boolean(existing) &&
                  existing?.disciplina === disc &&
                  EXTERNAL_REFEREE_RE.test(String(bracket.updatedBy ?? '')))));
          if (!allowed) {
            res.status(403).json({ ok: false, error: 'Permessi insufficienti sul tabellone.' });
            return;
          }
          const nextNodes = Array.isArray(bracket.nodes) ? bracket.nodes.slice(0, 63) : [];
          const cleanBracket =
            !rights.isStaff && existing
              ? {
                  ...existing,
                  nodes: nextNodes,
                  updatedBy: isExternalReferee
                    ? String(bracket.updatedBy).trim().slice(0, 160)
                    : actorLabel,
                  updatedAt: nowIso,
                }
              : {
                  ...bracket,
                  nodes: nextNodes,
                  visibile: bracket.visibile !== false,
                  updatedBy: actorLabel,
                  updatedAt: nowIso,
                };
          store.tabelloni = upsertByKey(store.tabelloni, 'id', cleanBracket);
          break;
        }

        case 'deleteTabellone': {
          if (!rights.isStaff || !isSafeId(payload.id)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può eliminare un tabellone.' });
            return;
          }
          store.tabelloni = store.tabelloni.filter((t) => t.id !== payload.id);
          break;
        }

        case 'saveGaraOlimpiadi': {
          const gara = (payload.gara ?? {}) as Record<string, unknown>;
          if (!isSafeId(gara.id)) {
            res.status(400).json({ ok: false, error: 'ID gara non valido.' });
            return;
          }
          const existing = store.olimpiadiGare.find((g) => g.id === gara.id);
          const extValid =
            isExternalReferee &&
            EXTERNAL_REFEREE_RE.test(String(gara.updatedBy ?? '')) &&
            (Boolean(existing) || OLIMP_ALLOWED_ID_RE.test(gara.id));
          if (!rights.isStaff && !rights.arbitroTornei.includes('Olimpiadi') && !extValid) {
            res.status(403).json({ ok: false, error: 'Permessi insufficienti per Olimpiadi.' });
            return;
          }
          const cleanGara =
            !rights.isStaff && !rights.arbitroTornei.includes('Olimpiadi') && existing
              ? {
                  ...existing,
                  stato: gara.stato,
                  atleti: Array.isArray(gara.atleti) ? gara.atleti.slice(0, 25) : existing.atleti,
                  vincitoreId: gara.vincitoreId ?? '',
                  vincitoreNome: gara.vincitoreNome ?? '',
                  vincitoreClasse: gara.vincitoreClasse ?? '',
                  note: gara.note ?? existing.note ?? '',
                  updatedBy: String(gara.updatedBy).trim().slice(0, 160),
                  updatedAt: nowIso,
                }
              : {
                  ...gara,
                  atleti: Array.isArray(gara.atleti) ? gara.atleti.slice(0, 25) : [],
                  visibile: gara.visibile !== false,
                  updatedBy: isExternalReferee
                    ? String(gara.updatedBy).trim().slice(0, 160)
                    : actorLabel,
                  updatedAt: nowIso,
                };
          store.olimpiadiGare = upsertByKey(store.olimpiadiGare, 'id', cleanGara);
          break;
        }

        case 'deleteGaraOlimpiadi': {
          if (
            (!rights.isStaff && !rights.arbitroTornei.includes('Olimpiadi')) ||
            !isSafeId(payload.id)
          ) {
            res.status(403).json({ ok: false, error: 'Permessi insufficienti per eliminare gara Olimpiadi.' });
            return;
          }
          store.olimpiadiGare = store.olimpiadiGare.filter((g) => g.id !== payload.id);
          break;
        }

        case 'saveAttivita': {
          const item = (payload.item ?? {}) as Record<string, unknown>;
          if (!rights.isStaff || !isSafeId(item.id)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può modificare il calendario.' });
            return;
          }
          store.attivita = upsertByKey(store.attivita, 'id', {
            ...item,
            updatedBy: actorLabel,
            updatedAt: nowIso,
          });
          break;
        }

        case 'deleteAttivita': {
          if (!rights.isStaff || !isSafeId(payload.id)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può eliminare attività.' });
            return;
          }
          store.attivita = store.attivita.filter((a) => a.id !== payload.id);
          break;
        }

        case 'saveConvocazione': {
          const item = (payload.item ?? {}) as Record<string, unknown>;
          if (!rights.isStaff || !isSafeId(item.id)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può modificare convocazioni.' });
            return;
          }
          store.convocazioni = upsertByKey(store.convocazioni, 'id', {
            ...item,
            updatedBy: actorLabel,
            updatedAt: nowIso,
          });
          break;
        }

        case 'deleteConvocazione': {
          if (!rights.isStaff || !isSafeId(payload.id)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può eliminare convocazioni.' });
            return;
          }
          store.convocazioni = store.convocazioni.filter((c) => c.id !== payload.id);
          break;
        }

        case 'saveSquadra': {
          const item = (payload.item ?? {}) as Record<string, unknown>;
          if (!rights.isStaff || !isSafeId(item.id)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può gestire le squadre.' });
            return;
          }
          store.squadre = upsertByKey(store.squadre, 'id', {
            ...item,
            updatedBy: actorLabel,
            updatedAt: nowIso,
          });
          break;
        }

        case 'deleteSquadra': {
          if (!rights.isStaff || !isSafeId(payload.id)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può eliminare le squadre.' });
            return;
          }
          store.squadre = store.squadre.filter((s) => s.id !== payload.id);
          break;
        }

        case 'updateUser': {
          if (!rights.isStaff || !isSafeId(payload.uid)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può aggiornare utenti.' });
            return;
          }
          const target = store.users.find((u) => u.uid === payload.uid);
          if (!target) {
            res.status(404).json({ ok: false, error: 'Utente non trovato.' });
            return;
          }
          const updates = (payload.updates ?? {}) as Record<string, unknown>;
          const targetEmail = String(target.email ?? '').toLowerCase();
          const safeUpdates = SUPER_ADMIN_EMAILS.has(targetEmail)
            ? { ...updates, isStaff: true, arbitroTornei: [], role: target.role }
            : updates;
          store.users = upsertByKey(store.users, 'uid', {
            ...target,
            ...safeUpdates,
            updatedAt: nowIso,
          });
          break;
        }

        case 'deleteUser': {
          if (!rights.isStaff || !isSafeId(payload.uid)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può eliminare utenti.' });
            return;
          }
          const target = store.users.find((u) => u.uid === payload.uid);
          if (target && SUPER_ADMIN_EMAILS.has(String(target.email ?? '').toLowerCase())) {
            res.status(403).json({ ok: false, error: 'Utente intoccabile protetto.' });
            return;
          }
          store.users = store.users.filter((u) => u.uid !== payload.uid);
          break;
        }

        case 'upsertPreRole': {
          const preRole = (payload.preRole ?? {}) as Record<string, unknown>;
          if (!rights.isStaff || !isSafeEmailKey(preRole.email)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può gestire i pre-ruoli.' });
            return;
          }
          const normEmail = preRole.email.trim().toLowerCase();
          store.preRoles = upsertByKey(store.preRoles, 'email', {
            ...preRole,
            email: normEmail,
            isStaff: SUPER_ADMIN_EMAILS.has(normEmail) ? true : Boolean(preRole.isStaff),
            updatedBy: actorLabel,
            updatedAt: nowIso,
          });
          break;
        }

        case 'deletePreRole': {
          if (!rights.isStaff || !isSafeEmailKey(payload.email)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può rimuovere i pre-ruoli.' });
            return;
          }
          const normEmail = payload.email.trim().toLowerCase();
          if (SUPER_ADMIN_EMAILS.has(normEmail)) {
            res.status(403).json({ ok: false, error: 'Super-admin protetto.' });
            return;
          }
          store.preRoles = store.preRoles.filter(
            (p) => String(p.email ?? '').toLowerCase() !== normEmail
          );
          break;
        }

        case 'saveDocente': {
          const docente = (payload.docente ?? {}) as Record<string, unknown>;
          if (!rights.isStaff || !isSafeId(docente.id)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può gestire la whitelist docenti.' });
            return;
          }
          store.docenti = upsertByKey(store.docenti, 'id', docente);
          break;
        }

        case 'deleteDocente': {
          if (!rights.isStaff || !isSafeId(payload.id)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può eliminare docenti.' });
            return;
          }
          store.docenti = store.docenti.filter((d) => d.id !== payload.id);
          break;
        }

        case 'resolveSegnalazione': {
          if (!rights.isStaff || !isSafeId(payload.id)) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può risolvere segnalazioni.' });
            return;
          }
          store.segnalazioni = store.segnalazioni.map((s) =>
            s.id === payload.id ? { ...s, stato: 'risolta' } : s
          );
          break;
        }

        case 'saveImpostazioni': {
          if (!rights.isStaff) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può modificare le impostazioni.' });
            return;
          }
          const settings = (payload.settings ?? {}) as Record<string, unknown>;
          store.impostazioni = {
            ...store.impostazioni,
            ...settings,
            cineforumDriveUrl: resolveCineforumDriveUrl(settings.cineforumDriveUrl),
            regolamentoPdfUrl: sanitizeExternalUrl(settings.regolamentoPdfUrl),
            updatedBy: actorLabel,
            updatedAt: nowIso,
          };
          break;
        }

        case 'saveLimBroadcast': {
          if (!rights.isSuperAdmin) {
            res.status(403).json({ ok: false, error: 'Solo i Rappresentanti intoccabili possono inviare broadcast LIM.' });
            return;
          }
          const broadcast = (payload.broadcast ?? {}) as Record<string, unknown>;
          store.limBroadcast = {
            ...store.limBroadcast,
            ...broadcast,
            id: 'corrente',
            visibile: true,
            updatedBy: actorLabel,
            updatedAt: nowIso,
          };
          break;
        }

        case 'importBackup': {
          if (!rights.isStaff) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può importare un backup.' });
            return;
          }
          const backup = (payload.backup ?? {}) as Record<string, unknown>;
          if (backup.impostazioni && typeof backup.impostazioni === 'object') {
            const s = backup.impostazioni as Record<string, unknown>;
            store.impostazioni = {
              ...store.impostazioni,
              ...s,
              cineforumDriveUrl: resolveCineforumDriveUrl(s.cineforumDriveUrl),
              updatedBy: actorLabel,
              updatedAt: nowIso,
            };
          }
          if (Array.isArray(backup.tabelloni)) {
            for (const t of backup.tabelloni) {
              if (t && typeof t === 'object' && isSafeId((t as Record<string, unknown>).id)) {
                store.tabelloni = upsertByKey(store.tabelloni, 'id', t as Record<string, unknown>);
              }
            }
          }
          if (Array.isArray(backup.partite)) {
            for (const p of backup.partite) {
              if (p && typeof p === 'object' && isSafeId((p as Record<string, unknown>).id)) {
                store.partite = upsertByKey(store.partite, 'id', p as Record<string, unknown>);
              }
            }
          }
          if (Array.isArray(backup.olimpiadiGare)) {
            for (const g of backup.olimpiadiGare) {
              if (g && typeof g === 'object' && isSafeId((g as Record<string, unknown>).id)) {
                store.olimpiadiGare = upsertByKey(
                  store.olimpiadiGare,
                  'id',
                  g as Record<string, unknown>
                );
              }
            }
          }
          if (Array.isArray(backup.preRoles)) {
            for (const pr of backup.preRoles) {
              if (pr && typeof pr === 'object' && isSafeEmailKey((pr as Record<string, unknown>).email)) {
                store.preRoles = upsertByKey(store.preRoles, 'email', pr as Record<string, unknown>);
              }
            }
          }
          break;
        }

        case 'resetToOfficialSeed': {
          if (!rights.isStaff) {
            res.status(403).json({ ok: false, error: 'Solo lo Staff può riallineare i dati ufficiali.' });
            return;
          }
          const target = typeof payload.scope === 'string' ? payload.scope : 'all';
          if (fs.existsSync(SEED_FILE_PATH)) {
            const seed = JSON.parse(fs.readFileSync(SEED_FILE_PATH, 'utf8')) as Partial<StoreData>;
            if ((target === 'all' || target === 'calendars') && Array.isArray(seed.attivita)) {
              store.attivita = seed.attivita;
            }
            if ((target === 'all' || target === 'distinte') && Array.isArray(seed.squadre)) {
              store.squadre = seed.squadre;
            }
            if ((target === 'all' || target === 'events') && Array.isArray(seed.convocazioni)) {
              store.convocazioni = seed.convocazioni;
            }
            if ((target === 'all' || target === 'events') && Array.isArray(seed.olimpiadiGare)) {
              store.olimpiadiGare = seed.olimpiadiGare;
            }
            if ((target === 'all' || target === 'brackets') && Array.isArray(seed.tabelloni)) {
              store.tabelloni = seed.tabelloni;
            }
            if ((target === 'all' || target === 'brackets') && Array.isArray(seed.partite)) {
              store.partite = seed.partite;
            }
            if ((target === 'all' || target === 'docenti') && Array.isArray(seed.docenti)) {
              store.docenti = seed.docenti;
            }
          }
          break;
        }

        default:
          res.status(400).json({ ok: false, error: `Operazione non supportata: ${op}` });
          return;
      }

      schedulePersistAndBroadcast();
      res.json({ ok: true, revision: store.revision });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: cleanServerErrorMessage(err, 'Errore operazione sul server.'),
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir, { index: 'index.html' }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  server.listen(PORT, HOST, () => {
    console.log(`Server EN-CORE attivo su http://${HOST}:${PORT} (rev ${store.revision})`);
  });
}

startServer().catch((err) => {
  console.error('Avvio server EN-CORE fallito:', err);
  process.exit(1);
});
