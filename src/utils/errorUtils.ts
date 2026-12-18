const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

export function isQuotaOrRateLimitError(error: unknown): boolean {
  const code = String((error as { code?: unknown })?.code ?? '').toLowerCase();
  const status = Number((error as { status?: unknown })?.status ?? 0);
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error ?? '').toLowerCase();

  return (
    status === 429 ||
    code === '429' ||
    code === 'over_request_rate_limit' ||
    code === 'resource-exhausted' ||
    code === 'resource_exhausted' ||
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('quota')
  );
}

export function isMissingTableError(error: unknown): boolean {
  const code = String((error as { code?: unknown })?.code ?? '').toUpperCase();
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

/**
 * Formats any Auth, Database, or Network error into a concise, safe Italian UI string.
 * Guarantees zero raw JSON payloads, zero authInfo dumps, zero UIDs, and zero raw emails.
 */
export function formatCleanErrorMessage(
  error: unknown,
  fallback = 'Operazione non riuscita. Riprova tra qualche istante.'
): string {
  const rawCode = String((error as { code?: unknown })?.code ?? '').toLowerCase();
  const rawMsg =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : typeof error === 'string'
      ? error
      : '';

  const lower = rawMsg.toLowerCase();

  if (!rawMsg.trim() && !rawCode) {
    return fallback;
  }

  if (
    rawMsg.trim().startsWith('{') ||
    rawMsg.trim().startsWith('[') ||
    lower.includes('authinfo') ||
    lower.includes('"userid"') ||
    lower.includes('"providerinfo"')
  ) {
    return 'Errore di comunicazione con il database. Verifica i permessi e riprova.';
  }

  if (isQuotaOrRateLimitError(error)) {
    return 'Troppe richieste in questo momento: usa i dati salvati in cache o riprova tra poco.';
  }

  if (isMissingTableError(error)) {
    return 'Tabelle Supabase non ancora inizializzate: esegui lo script SQL di migrazione nel progetto Supabase.';
  }

  if (
    rawCode === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied') ||
    lower.includes('insufficient') ||
    lower.includes('unauthorized') ||
    lower.includes('forbidden')
  ) {
    return 'Permessi insufficienti per completare questa operazione.';
  }

  if (
    lower.includes('jwt expired') ||
    lower.includes('invalid jwt') ||
    lower.includes('session not found') ||
    lower.includes('refresh_token')
  ) {
    return 'Sessione scaduta: effettua nuovamente l’accesso con Google.';
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed')
  ) {
    return 'Connessione di rete non disponibile: controlla Internet e riprova.';
  }

  if (lower.includes('popup_closed') || lower.includes('popup-closed-by-user')) {
    return 'Finestra di accesso chiusa prima del completamento.';
  }

  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return 'Accesso Google non ancora abilitato su Supabase Authentication.';
  }

  // Strip emails and UUIDs if returning any custom validation message
  const sanitized = rawMsg
    .replace(EMAIL_RE, '[email protetta]')
    .replace(UUID_RE, '[id]')
    .replace(/[\r\n]+/g, ' ')
    .trim();

  if (!sanitized || sanitized.includes('{') || sanitized.includes('}')) {
    return fallback;
  }

  return sanitized.length > 180 ? `${sanitized.slice(0, 177)}...` : sanitized;
}
