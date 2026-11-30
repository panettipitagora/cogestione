import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustAtletaPunti,
  getAutoLeaderWinner,
  resolveOlimpiadiWinner,
  sortAtletiClassifica,
  validateAtletaOlimpiadiInput,
  validateGaraOlimpiadiInput,
} from './olimpiadiUtils.ts';
import type { AtletaOlimpiadi } from '../types.ts';

const SAMPLE_ATHLETES: AtletaOlimpiadi[] = [
  { id: 'a1', nome: 'Giulia Conti', classe: '4 ITIA_A', punteggio: 12, misura: '4.85 m' },
  { id: 'a2', nome: 'Davide Marchetti', classe: '5 ITIA_B', punteggio: 18, misura: '5.10 m' },
  { id: 'a3', nome: 'Alessandro Neri', classe: '3 ITCA_A', punteggio: 12, misura: '4.80 m' },
];

test('sortAtletiClassifica orders individuals descending by points then alphabetically', () => {
  const sorted = sortAtletiClassifica(SAMPLE_ATHLETES);
  assert.deepEqual(
    sorted.map((a) => a.id),
    ['a2', 'a3', 'a1']
  );
});

test('adjustAtletaPunti increments/decrements single athlete points safely without negative values', () => {
  const raised = adjustAtletaPunti(SAMPLE_ATHLETES, 'a1', 7);
  assert.equal(raised.find((a) => a.id === 'a1')?.punteggio, 19);

  const clamped = adjustAtletaPunti(raised, 'a3', -50);
  assert.equal(clamped.find((a) => a.id === 'a3')?.punteggio, 0);
});

test('resolveOlimpiadiWinner and getAutoLeaderWinner determine single-person winner cleanly', () => {
  const leader = getAutoLeaderWinner(SAMPLE_ATHLETES);
  assert.deepEqual(leader, {
    vincitoreId: 'a2',
    vincitoreNome: 'Davide Marchetti',
    vincitoreClasse: '5 ITIA_B',
  });

  // Tied top score returns null so referee explicitly picks winner or breaks tie
  const tied = adjustAtletaPunti(SAMPLE_ATHLETES, 'a1', 6);
  assert.equal(getAutoLeaderWinner(tied), null);

  const manual = resolveOlimpiadiWinner(tied, 'a1');
  assert.deepEqual(manual, {
    vincitoreId: 'a1',
    vincitoreNome: 'Giulia Conti',
    vincitoreClasse: '4 ITIA_A',
  });

  assert.deepEqual(resolveOlimpiadiWinner(tied, ''), {
    vincitoreId: '',
    vincitoreNome: '',
    vincitoreClasse: '',
  });
});

test('Olimpiadi validators reject invalid inputs and accept valid individual athlete entries', () => {
  assert.equal(
    validateGaraOlimpiadiInput({
      titolo: 'A',
      giorno: 1,
      oraInizio: '09:30',
      campo: 'Pista Esterna',
    }).valid,
    false
  );
  assert.equal(
    validateGaraOlimpiadiInput({
      titolo: 'Corsa 100m',
      giorno: 3,
      oraInizio: '09:30',
      campo: 'Pista Esterna',
    }).valid,
    true
  );
  assert.equal(validateAtletaOlimpiadiInput('M', '4 ITIA_A').valid, false);
  assert.equal(validateAtletaOlimpiadiInput('Marco Rossi', 'CLASSE_FAKE').valid, false);
  assert.equal(validateAtletaOlimpiadiInput('Marco Rossi', '4 ITIA_A').valid, true);
});
