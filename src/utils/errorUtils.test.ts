import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatCleanErrorMessage,
  isMissingTableError,
  isQuotaOrRateLimitError,
} from './errorUtils.ts';

test('blocks raw JSON, authInfo payloads, and brackets from leaking to UI', () => {
  const rawPayload = JSON.stringify({
    error: 'Missing or insufficient permissions',
    authInfo: {
      userId: '550e8400-e29b-41d4-a716-446655440000',
      email: 'studente.test@panettipitagora.edu.it',
    },
  });

  const clean = formatCleanErrorMessage(new Error(rawPayload));
  assert.ok(!clean.includes('{'));
  assert.ok(!clean.includes('}'));
  assert.ok(!clean.includes('authInfo'));
  assert.ok(!clean.includes('550e8400'));
  assert.ok(!clean.includes('@panettipitagora.edu.it'));
});

test('redacts embedded UUIDs and emails inside custom messages', () => {
  const msg = formatCleanErrorMessage(
    new Error(
      'Utente 550e8400-e29b-41d4-a716-446655440000 con email mario.rossi@panettipitagora.edu.it non abilitato'
    )
  );
  assert.ok(!msg.includes('550e8400-e29b-41d4-a716-446655440000'));
  assert.ok(!msg.includes('mario.rossi@panettipitagora.edu.it'));
  assert.ok(msg.includes('[id]'));
  assert.ok(msg.includes('[email protetta]'));
});

test('maps Supabase / Postgres RLS, missing table, quota, JWT, and network errors cleanly', () => {
  assert.equal(isMissingTableError({ code: '42P01', message: 'relation "profiles" does not exist' }), true);
  assert.equal(isMissingTableError({ code: 'PGRST205', message: 'Could not find the table' }), true);
  assert.match(
    formatCleanErrorMessage({ code: '42P01', message: 'relation "profiles" does not exist' }),
    /SQL di migrazione/i
  );

  assert.equal(isQuotaOrRateLimitError({ status: 429, message: 'Too many requests' }), true);
  assert.match(
    formatCleanErrorMessage({ code: 'over_request_rate_limit', message: 'Rate limit exceeded' }),
    /Troppe richieste/i
  );

  assert.match(
    formatCleanErrorMessage({ code: '42501', message: 'new row violates row-level security policy' }),
    /Permessi insufficienti/i
  );

  assert.match(
    formatCleanErrorMessage(new Error('JWT expired')),
    /Sessione scaduta/i
  );

  assert.match(
    formatCleanErrorMessage(new TypeError('Failed to fetch')),
    /Connessione di rete non disponibile/i
  );
});
