import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSI_PANETTI, CLASSI_PITAGORA, FASI_TORNEO } from '../data/schoolData';
import type { ConvocazioneTorneo, PartitaTorneo } from '../types';
import {
  addVolleySet,
  adjustMatchScore,
  adjustVolleySetScore,
  applyAbsoluteScore,
  computeVolleyOverallScore,
  extractSuggestedTeams,
  formatStudentCallupSummary,
  formatTeacherRollCall,
  getActivityLiveState,
  getActivityPastelClass,
  getFieldPresetsForDiscipline,
  groupCallupsBySection,
  groupClassesByYear,
  matchesTeacherSearch,
  MAX_VOLLEY_SETS,
  normalizeVolleySets,
  removeLastVolleySet,
  selectVolleyActiveSet,
  setVolleySetAbsoluteScore,
  substituteStudentInCallups,
  syncVolleyStatusChange,
  validateNonMixedMatchInput,
} from './tournamentUtils';
import { CLASSI_ISTITUTO } from '../data/schoolData';
import {
  INITIAL_CONVOCAZIONI,
  INITIAL_PARTITE,
  INITIAL_SQUADRE,
  INITIAL_TABELLONI,
} from '../data/mockSeed';

test('groupClassesByYear groups all 47 classes into 5 years and filters empty groups per sede', () => {
  const grouped = groupClassesByYear();
  assert.equal(grouped.length, 5);
  assert.equal(grouped[0].classes.length, 11); // 1A..1M
  assert.equal(grouped[1].classes.length, 10); // 2A..2L
  assert.equal(grouped[2].classes.length, 10); // 3*
  assert.equal(grouped[3].classes.length, 8);  // 4*
  assert.equal(grouped[4].classes.length, 8);  // 5*

  const pitagoraGrouped = groupClassesByYear(CLASSI_PITAGORA);
  assert.equal(pitagoraGrouped.reduce((sum, g) => sum + g.classes.length, 0), 12);

  const panettiGrouped = groupClassesByYear(CLASSI_PANETTI);
  assert.equal(panettiGrouped.reduce((sum, g) => sum + g.classes.length, 0), 35);
});

test('roll call, student callup formatters, and groupCallupsBySection handle clausole and sections cleanly', () => {
  const conv: ConvocazioneTorneo = {
    id: 'c1',
    studenteNome: 'Mario Rossi',
    classe: '4 ITIA_A',
    squadraNome: 'Real Panetti',
    disciplina: 'Calcio',
    giorno: 1,
    oraInizio: '10:30',
    oraFine: '11:45',
    campo: 'Campo A',
    visibile: true,
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  };
  assert.equal(
    formatTeacherRollCall(conv),
    'Mario Rossi — torneo di Calcio (10:30–11:45)'
  );
  assert.equal(
    formatStudentCallupSummary(conv),
    'Mario Rossi (4 ITIA_A) — torneo di Calcio · 10:30–11:45 · Campo A'
  );

  const grouped = groupCallupsBySection([
    conv,
    {
      ...conv,
      id: 'c2',
      studenteNome: 'Luca Bianchi',
      oraInizio: '09:30',
      clausola: 'CapoSdO',
      note: 'Servizio piano terra',
    },
    {
      ...conv,
      id: 'c3',
      studenteNome: 'Anna Verdi',
      oraInizio: '08:30',
      clausola: 'Rappresentante di Istituto',
    },
    {
      ...conv,
      id: 'c4',
      studenteNome: 'Paolo Neri',
      oraInizio: '10:15',
      clausola: 'SdO',
    },
  ]);

  assert.equal(grouped.length, 4);
  assert.equal(grouped[0].title, 'Rappresentante di Istituto');
  assert.equal(grouped[1].title, 'CapoSdO');
  assert.equal(grouped[1].items[0].note, 'Servizio piano terra');
  assert.equal(grouped[2].title, 'SdO');
  assert.equal(grouped[3].kind, 'torneo');
  assert.equal(grouped[3].title, 'Calcio · Real Panetti');
});

test('getActivityLiveState identifies in_corso, in_programma, and conclusa', () => {
  assert.equal(getActivityLiveState('10:30', '11:45', '09:00'), 'in_programma');
  assert.equal(getActivityLiveState('10:30', '11:45', '11:00'), 'in_corso');
  assert.equal(getActivityLiveState('10:30', '11:45', '12:15'), 'conclusa');
});

test('validateNonMixedMatchInput enforces valid classes for both teams', () => {
  const invalid = validateNonMixedMatchInput({
    disciplina: 'Pallavolo',
    giorno: 1,
    fase: 'Ottavi di Finale',
    oraInizio: '10:00',
    campo: 'Palestra Centrale',
    squadraA: 'Dream Team 4A',
    classeA: '',
    squadraB: 'Lions 5C',
    classeB: '5 ITIA_C',
  });
  assert.equal(invalid.valid, false);

  const valid = validateNonMixedMatchInput({
    disciplina: 'Pallavolo',
    giorno: 1,
    fase: 'Ottavi di Finale',
    oraInizio: '10:00',
    campo: 'Palestra Centrale',
    squadraA: 'Dream Team 4A',
    classeA: '4 ITIA_A',
    squadraB: 'Lions 5C',
    classeB: '5 ITIA_C',
  });
  assert.equal(valid.valid, true);
});

test('substituteStudentInCallups replaces student name while preserving team, class, and schedule', () => {
  const initial: ConvocazioneTorneo[] = [
    {
      id: 'c1',
      studenteNome: 'Mario Rossi',
      classe: '4 ITIA_A',
      squadraNome: 'Real Panetti',
      disciplina: 'Calcio',
      giorno: 1,
      oraInizio: '10:30',
      oraFine: '11:45',
      campo: 'Campo A',
      visibile: true,
      updatedBy: 'staff@panettipitagora.edu.it',
    },
  ];
  const updated = substituteStudentInCallups(
    initial,
    'c1',
    'Luca Bianchi',
    'diliso.danilo@panettipitagora.edu.it'
  );
  assert.equal(updated[0].studenteNome, 'Luca Bianchi');
  assert.equal(updated[0].classe, '4 ITIA_A');
  assert.equal(updated[0].squadraNome, 'Real Panetti');
  assert.equal(updated[0].oraInizio, '10:30');
  assert.equal(updated[0].campo, 'Campo A');
});

test('adjustMatchScore increments and never drops below 0', () => {
  const match: PartitaTorneo = {
    id: 'm1',
    disciplina: 'Calcio',
    giorno: 1,
    fase: 'Ottavi di Finale',
    oraInizio: '10:00',
    campo: 'Campo A',
    squadraA: 'Real Panetti',
    classeA: '4 ITIA_A',
    squadraB: 'Atletico Pitagora',
    classeB: '5 ITCM',
    punteggioA: 0,
    punteggioB: 2,
    stato: 'live',
    visibile: true,
    updatedBy: 'arbitro@panettipitagora.edu.it',
  };
  assert.equal(adjustMatchScore(match, 'A', -1).punteggioA, 0);
  assert.equal(adjustMatchScore(match, 'A', 1).punteggioA, 1);
  assert.equal(adjustMatchScore(match, 'B', 1).punteggioB, 3);
});

test('getActivityPastelClass returns subtle pastel tint when type is set and deterministic fallback', () => {
  assert.equal(getActivityPastelClass(''), '');
  assert.equal(getActivityPastelClass(undefined), '');
  assert.match(getActivityPastelClass('Laboratorio'), /^bg-.*-50\//);
  assert.equal(getActivityPastelClass('Custom Tipo X'), getActivityPastelClass('custom tipo x'));
});

test('matchesTeacherSearch handles spaced compound surnames, accents, and email aliases', () => {
  const teacher = {
    rawName: "DELL'AQUILA MARIA NICOLÒ",
    displayName: "Maria Nicolò Dell'Aquila",
    aliases: ['maria.dellaquila@panettipitagora.edu.it'],
  };
  assert.equal(matchesTeacherSearch(teacher, 'dellaquila'), true);
  assert.equal(matchesTeacherSearch(teacher, "dell'aquila"), true);
  assert.equal(matchesTeacherSearch(teacher, 'nicolo'), true);
  assert.equal(matchesTeacherSearch(teacher, 'maria.dellaquila@'), true);
  assert.equal(matchesTeacherSearch(teacher, 'inesistente'), false);
});

import {
  isDemoModeEnabled,
  resolveActiveEventDay,
  resolveStatoEvento,
  sanitizeExternalUrl,
} from './eventConfigUtils';

test('resolveStatoEvento and resolveActiveEventDay handle states 0 through 4 accurately', () => {
  assert.equal(resolveStatoEvento(0), 0);
  assert.equal(resolveStatoEvento(1), 1);
  assert.equal(resolveStatoEvento(2), 2);
  assert.equal(resolveStatoEvento(3), 3);
  assert.equal(resolveStatoEvento(4), 4);
  assert.equal(resolveStatoEvento('3'), 3);
  assert.equal(resolveStatoEvento(99), 1);

  assert.equal(resolveActiveEventDay(0), 1);
  assert.equal(resolveActiveEventDay(1), 1);
  assert.equal(resolveActiveEventDay(2), 2);
  assert.equal(resolveActiveEventDay(3), 3);
  assert.equal(resolveActiveEventDay(4), 1);
});

test('isDemoModeEnabled and sanitizeExternalUrl validate Firebase flags safely', () => {
  assert.equal(isDemoModeEnabled(1), true);
  assert.equal(isDemoModeEnabled('1'), true);
  assert.equal(isDemoModeEnabled(0), false);
  assert.equal(isDemoModeEnabled(undefined), false);

  assert.equal(
    sanitizeExternalUrl('https://drive.google.com/drive/folders/abc'),
    'https://drive.google.com/drive/folders/abc'
  );
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl(''), '');
});

test('getFieldPresetsForDiscipline merges defaults with existing match venues cleanly', () => {
  const matches: PartitaTorneo[] = [
    {
      id: 'm_v1',
      disciplina: 'Pallavolo',
      giorno: 1,
      fase: 'Ottavi di Finale',
      oraInizio: '10:00',
      campo: 'Tensostruttura Nord',
      squadraA: 'A',
      classeA: '1A',
      squadraB: 'B',
      classeB: '1B',
      punteggioA: 0,
      punteggioB: 0,
      stato: 'in_programma',
      visibile: true,
      updatedBy: 'arbitro@panettipitagora.edu.it',
    },
    {
      id: 'm_v2',
      disciplina: 'Pallavolo',
      giorno: 1,
      fase: 'Ottavi di Finale',
      oraInizio: '10:30',
      campo: 'palestra centrale',
      squadraA: 'C',
      classeA: '2A',
      squadraB: 'D',
      classeB: '2B',
      punteggioA: 0,
      punteggioB: 0,
      stato: 'in_programma',
      visibile: true,
      updatedBy: 'arbitro@panettipitagora.edu.it',
    },
  ];
  const presets = getFieldPresetsForDiscipline('Pallavolo', matches);
  assert.equal(presets.includes('Palestra Centrale'), true);
  assert.equal(presets.includes('Tensostruttura Nord'), true);
  assert.equal(
    presets.filter((p) => p.toLowerCase() === 'palestra centrale').length,
    1
  );
});

test('extractSuggestedTeams deduplicates registered teams and past match teams for discipline', () => {
  const matches: PartitaTorneo[] = [
    {
      id: 'm_t1',
      disciplina: 'Pallavolo',
      giorno: 1,
      fase: 'Ottavi di Finale',
      oraInizio: '10:00',
      campo: 'Palestra Centrale',
      squadraA: 'Volley 4A',
      classeA: '4 ITIA_A',
      squadraB: 'Schiacciatori 5C',
      classeB: '5 ITIA_C',
      punteggioA: 1,
      punteggioB: 0,
      stato: 'live',
      visibile: true,
      updatedBy: 'arbitro@panettipitagora.edu.it',
    },
  ];
  const callups: ConvocazioneTorneo[] = [
    {
      id: 'c_t1',
      studenteNome: 'Sofia Pellegrini',
      classe: '4 ITIA_A',
      squadraNome: 'Volley 4A',
      disciplina: 'Pallavolo',
      giorno: 1,
      oraInizio: '11:15',
      oraFine: '12:30',
      campo: 'Palestra Centrale',
      visibile: true,
      updatedBy: 'staff@panettipitagora.edu.it',
    },
    {
      id: 'c_t2',
      studenteNome: 'Mario Rossi',
      classe: '4 ITIA_A',
      squadraNome: 'Real Panetti',
      disciplina: 'Calcio',
      giorno: 1,
      oraInizio: '10:30',
      oraFine: '11:45',
      campo: 'Campo A',
      visibile: true,
      updatedBy: 'staff@panettipitagora.edu.it',
    },
  ];

  const volleyTeams = extractSuggestedTeams('Pallavolo', matches, callups);
  assert.equal(volleyTeams.length, 2);
  assert.deepEqual(
    volleyTeams.map((t) => `${t.squadraNome}|${t.classe}`),
    ['Volley 4A|4 ITIA_A', 'Schiacciatori 5C|5 ITIA_C']
  );
});

test('applyAbsoluteScore sets non-negative integer scores', () => {
  const match: PartitaTorneo = {
    id: 'm_abs',
    disciplina: 'Ping Pong',
    giorno: 1,
    fase: 'Finale',
    oraInizio: '12:00',
    campo: 'Tavolo 1',
    squadraA: 'A',
    classeA: '1G',
    squadraB: 'B',
    classeB: '2B',
    punteggioA: 4,
    punteggioB: 7,
    stato: 'live',
    visibile: true,
    updatedBy: 'arbitro@panettipitagora.edu.it',
  };
  assert.equal(applyAbsoluteScore(match, 'A', 11.8).punteggioA, 11);
  assert.equal(applyAbsoluteScore(match, 'B', -3).punteggioB, 0);
});

test('FASI_TORNEO starts from Ottavi di Finale and excludes group stages (Girone A-D)', () => {
  assert.equal(FASI_TORNEO[0], 'Ottavi di Finale');
  assert.equal(
    FASI_TORNEO.some((fase) => fase.toLowerCase().includes('girone')),
    false
  );
  assert.deepEqual(FASI_TORNEO, [
    'Ottavi di Finale',
    'Quarti di Finale',
    'Semifinale',
    'Finale 3°/4° Posto',
    'Finale',
  ]);
});

test('Pallavolo multi-set helpers support flexible sets beyond 3 at referee discretion and compute sets won accurately', () => {
  const baseVolley: PartitaTorneo = {
    id: 'v_1',
    disciplina: 'Pallavolo',
    giorno: 1,
    fase: 'Ottavi di Finale',
    oraInizio: '10:00',
    campo: 'Palestra Centrale',
    squadraA: 'Real Volley',
    classeA: '1A',
    squadraB: 'FC 1B',
    classeB: '1B',
    punteggioA: 24,
    punteggioB: 19,
    stato: 'live',
    visibile: true,
    updatedBy: 'staff@panettipitagora.edu.it',
  };

  // Single-set mode keeps set 1 points as top-level score
  const normalized = normalizeVolleySets(baseVolley);
  assert.deepEqual(normalized, { sets: [{ a: 24, b: 19 }], setCorrente: 1 });
  let m = adjustVolleySetScore(baseVolley, 'A', 1);
  assert.equal(m.sets?.[0].a, 25);
  assert.equal(m.punteggioA, 25);
  assert.equal(m.punteggioB, 19);

  // Add Set 2 -> Set 1 completed (1-0 in sets), active set moves to 2 (0-0)
  m = addVolleySet(m);
  assert.equal(m.sets?.length, 2);
  assert.equal(m.setCorrente, 2);
  assert.equal(m.punteggioA, 1);
  assert.equal(m.punteggioB, 0);

  // Set points in Set 2 (18-25)
  m = setVolleySetAbsoluteScore(m, 'A', 18);
  m = setVolleySetAbsoluteScore(m, 'B', 25);
  assert.deepEqual(m.sets, [
    { a: 25, b: 19 },
    { a: 18, b: 25 },
  ]);

  // Add Set 3 and Set 4 freely (referee discretion beyond 3 sets!)
  m = addVolleySet(m);
  assert.equal(m.sets?.length, 3);
  assert.equal(m.setCorrente, 3);
  assert.equal(m.punteggioA, 1);
  assert.equal(m.punteggioB, 1);

  m = setVolleySetAbsoluteScore(m, 'A', 25);
  m = setVolleySetAbsoluteScore(m, 'B', 21);
  m = addVolleySet(m);
  assert.equal(m.sets?.length, 4);
  assert.equal(m.setCorrente, 4);
  assert.equal(m.punteggioA, 2);
  assert.equal(m.punteggioB, 1);

  // Add Set 5 (e.g. best-of-5 final)
  m = setVolleySetAbsoluteScore(m, 'A', 20);
  m = setVolleySetAbsoluteScore(m, 'B', 25);
  m = addVolleySet(m);
  assert.equal(m.sets?.length, 5);
  assert.equal(m.setCorrente, 5);
  assert.equal(m.punteggioA, 2);
  assert.equal(m.punteggioB, 2);

  // Score Set 5 (15-11) and mark Conclusa -> 3-2 overall sets
  m = setVolleySetAbsoluteScore(m, 'A', 15);
  m = setVolleySetAbsoluteScore(m, 'B', 11);
  m = syncVolleyStatusChange(m, 'conclusa');
  assert.equal(m.punteggioA, 3);
  assert.equal(m.punteggioB, 2);
  assert.deepEqual(computeVolleyOverallScore(m.sets!, 'conclusa'), { punteggioA: 3, punteggioB: 2 });

  // Switching to Set 1 and editing keeps other sets intact; negative/99 bounds enforced
  m = selectVolleyActiveSet(m, 1);
  assert.equal(m.setCorrente, 1);
  assert.equal(adjustVolleySetScore(setVolleySetAbsoluteScore(m, 'A', 0), 'A', -5).sets?.[0].a, 0);

  // Removing Set 5 reverts to 4 sets cleanly; cap stays safe at MAX_VOLLEY_SETS (15)
  const afterRemove = removeLastVolleySet(m);
  assert.equal(afterRemove.sets?.length, 4);
  assert.ok(MAX_VOLLEY_SETS >= 15);
});

test('Official 2026 Distinte seed loads all 84 teams without preset brackets, matches, or callups', () => {
  const pallavoloTeams = INITIAL_SQUADRE.filter((s) => s.disciplina === 'Pallavolo');
  const calcioTeams = INITIAL_SQUADRE.filter((s) => s.disciplina === 'Calcio');

  assert.equal(pallavoloTeams.length, 44);
  assert.equal(calcioTeams.length, 40);
  assert.equal(INITIAL_SQUADRE.length, 84);
  assert.equal(INITIAL_TABELLONI.length, 0);
  assert.equal(INITIAL_CONVOCAZIONI.length, 0);
  assert.equal(INITIAL_PARTITE.length, 0);

  for (const team of INITIAL_SQUADRE) {
    assert.ok(CLASSI_ISTITUTO.includes(team.classe), `Classe non valida: ${team.classe}`);
    assert.equal(team.oraInizioDefault, '00:00');
    assert.equal(team.oraFineDefault, '00:00');
    assert.equal(team.convocazioniGenerate, false);
  }
});
