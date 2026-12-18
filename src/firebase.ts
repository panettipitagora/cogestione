/**
 * MODULO FIREBASE DISATTIVATO
 * La piattaforma utilizza ora Supabase (@supabase/supabase-js) e il server live interno.
 * Nessuna chiamata attiva a Firebase Auth o Firestore viene eseguita.
 */
export const isFirebaseConfigured = false;
export const ACTIVE_FIRESTORE_DB_ID = 'supabase';
export const PREVIOUS_FIRESTORE_DB_ID = '';
export const googleOAuthClientId = '';
export const auth = null;
export const db = null;
export const googleProvider = null;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function getPreviousDb(): null {
  return null;
}

export async function signInWithDirectGoogleOAuth(): Promise<never> {
  throw new Error('Autenticazione Firebase disattivata: usa l’accesso Supabase.');
}

export function handleFirestoreError(
  _error: unknown,
  _operationType: OperationType,
  _path: string | null
): never {
  throw new Error('Servizio database non disponibile. Riprova tra qualche istante.');
}

export async function testConnection(): Promise<boolean> {
  return false;
}
