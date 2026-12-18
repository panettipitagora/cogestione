import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustAtletaPunti,
  computeOlimpiadiOverallStandings,
  getAutoLeaderWinner,
  MAX_OLIMPIADI_EXERCISE_POINTS,
  resolveOlimpiadiWinner,
  sanitizeGaraOlimpiadiPayload,
  setAtletaExerciseScore,
  sortAtletiClassifica,
  validateAtletaOlimpiadiInput,
  validateGaraOlimpiadiInput,
} from './olimpiadiUtils.ts';
import type { AtletaOlimpiadi, GaraOlimpiadi } from '../types.ts';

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

test('setAtletaExerciseScore enforces 0-25 base + 0-25 bonus tecnica bounds and cumulative standings', () => {
  assert.equal(MAX_OLIMPIADI_EXERCISE_POINTS, 25);

  const updated = setAtletaExerciseScore(SAMPLE_ATHLETES, 'a1', 30, 12.7);
  const g = updated.find((a) => a.id === 'a1');
  assert.equal(g?.punteggioBase, 25);
  assert.equal(g?.bonusTecnica, 12);
  assert.equal(g?.punteggio, 37);

  const gara1: GaraOlimpiadi = sanitizeGaraOlimpiadiPayload({
    id: 'g1',
    titolo: 'Surgent Test',
    giorno: 1,
    oraInizio: '09:30',
    campo: 'Palestra',
    stato: 'live',
    atleti: [
      { id: '1', nome: 'Christian Lacalamita', classe: '3 ITIA_C', punteggio: 0, punteggioBase: 22, bonusTecnica: 5 },
      { id: '2', nome: 'Cristiano Altieri', classe: '4 ITIA_C', punteggio: 0, punteggioBase: 25, bonusTecnica: 8 },
    ],
    vincitoreNome: '',
    vincitoreClasse: '',
    visibile: true,
    updatedBy: 'Arbitro esterno: Marco',
  });
  assert.equal(gara1.atleti[0].punteggio, 27);
  assert.equal(gara1.atleti[1].punteggio, 33);

  const gara2: GaraOlimpiadi = {
    ...gara1,
    id: 'g2',
    titolo: 'Plank',
    atleti: [
      { id: '1', nome: 'Christian Lacalamita', classe: '3 ITIA_C', punteggio: 30, punteggioBase: 20, bonusTecnica: 10 },
      { id: '2', nome: 'Cristiano Altieri', classe: '4 ITIA_C', punteggio: 18, punteggioBase: 15, bonusTecnica: 3 },
    ],
  };

  const overall = computeOlimpiadiOverallStandings([gara1, gara2]);
  assert.equal(overall.length, 2);
  assert.equal(overall[0].nome, 'Christian Lacalamita');
  assert.equal(overall[0].totalePunti, 57);
  assert.equal(overall[0].totaleBase, 42);
  assert.equal(overall[0].totaleBonus, 15);
  assert.equal(overall[1].nome, 'Cristiano Altieri');
  assert.equal(overall[1].totalePunti, 51);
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
