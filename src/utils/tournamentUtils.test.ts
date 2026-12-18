import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMBITI_CONVOCAZIONE,
  CLASSI_ISTITUTO,
  CLASSI_PANETTI,
  CLASSI_PITAGORA,
  FASI_TORNEO,
  SEDI_CONVOCAZIONE_EXTRA,
} from '../data/schoolData';
import {
  ACTIVITY_DESCRIPTIONS,
  CLASS_DISCIPLINARY_NOTICES,
  getActivityDescription,
  OFFICIAL_CALENDAR_CLASSES,
  OFFICIAL_CALENDARS_ATTIVITA,
  WEEK_EXTRA_DAYS,
} from '../data/officialCalendars';
import { OFFICIAL_DISTINTE_SQUADRE } from '../data/distinteSeed';
import { OFFICIAL_BRACKET_PARTITE, OFFICIAL_TABELLONI } from '../data/officialBracketsSeed';
import { OFFICIAL_CONVOCAZIONI, OFFICIAL_OLIMPIADI_GARE } from '../data/officialEventsSeed';
import type { ConvocazioneTorneo, PartitaTorneo } from '../types';
import {
  addVolleySet,
  adjustMatchScore,
  adjustVolleySetScore,
  applyAbsoluteScore,
  computeVolleyOverallScore,
  extractSuggestedTeams,
  formatCallupTimeLabel,
  formatStudentCallupSummary,
  formatTeacherRollCall,
  getActivityColorMeta,
  getActivityLiveState,
  getActivityPastelClass,
  getCallupLiveState,
  getFieldPresetsForDiscipline,
  groupCallupsBySection,
  groupClassesByYear,
  isExtraCallupVenue,
  isValidHexColor,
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
import {
  INITIAL_CONVOCAZIONI,
  INITIAL_IMPOSTAZIONI,
  INITIAL_OLIMPIADI_GARE,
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
  DEFAULT_CINEFORUM_DRIVE_URL,
  isDemoModeEnabled,
  normalizeImpostazioniEvento,
  resolveActiveEventDay,
  resolveCineforumDriveUrl,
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

test('isDemoModeEnabled, sanitizeExternalUrl, and Cineforum Drive URL fallback work reliably', () => {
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

  const expectedFolder =
    'https://drive.google.com/drive/folders/1EfwH9-OzzN4CNyP3mF-sR1cLDyyxhVlP';
  assert.equal(DEFAULT_CINEFORUM_DRIVE_URL, expectedFolder);
  assert.equal(INITIAL_IMPOSTAZIONI.cineforumDriveUrl, expectedFolder);
  assert.equal(resolveCineforumDriveUrl(''), expectedFolder);
  assert.equal(resolveCineforumDriveUrl('https://drive.google.com'), expectedFolder);
  assert.equal(
    resolveCineforumDriveUrl('https://drive.google.com/drive/folders/custom123'),
    'https://drive.google.com/drive/folders/custom123'
  );
  assert.equal(
    normalizeImpostazioniEvento(
      { cineforumDriveUrl: 'https://drive.google.com' },
      INITIAL_IMPOSTAZIONI
    ).cineforumDriveUrl,
    expectedFolder
  );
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

test('Official 2026 Distinte & Events seed loads all 184 registrations, 5 Olimpiadi races, and official callups', () => {
  const pallavoloTeams = INITIAL_SQUADRE.filter((s) => s.disciplina === 'Pallavolo');
  const calcioTeams = INITIAL_SQUADRE.filter((s) => s.disciplina === 'Calcio');
  const pingPongEntries = INITIAL_SQUADRE.filter((s) => s.disciplina === 'Ping Pong');
  const scacchiEntries = INITIAL_SQUADRE.filter((s) => s.disciplina === 'Scacchi');

  assert.equal(pallavoloTeams.length, 44);
  assert.equal(calcioTeams.length, 40);
  assert.equal(pingPongEntries.length, 71);
  assert.equal(scacchiEntries.length, 29);
  assert.equal(INITIAL_SQUADRE.length, 184);
  assert.equal(OFFICIAL_DISTINTE_SQUADRE.length, 184);
  assert.equal(INITIAL_TABELLONI.length, OFFICIAL_TABELLONI.length);
  assert.equal(INITIAL_TABELLONI.length, 11);
  assert.equal(INITIAL_PARTITE.length, OFFICIAL_BRACKET_PARTITE.length);
  assert.ok(INITIAL_PARTITE.length > 0);

  // 1I disciplinary excluded from Calcio; 5 ITCM kept as "5 ITCM"
  assert.equal(calcioTeams.some((t) => t.classe === '1I'), false);
  const calcio5Itcm = calcioTeams.find((t) => t.classe === '5 ITCM');
  assert.ok(calcio5Itcm, 'Squadra Calcio 5 ITCM mancante');
  assert.equal(calcio5Itcm.nomeSquadra, '5 ITCM');

  // Fantasy team names preserved in Pallavolo (e.g., 1C, 1F, 1M, 4 ITIA_B, 5 ITCA_B)
  for (const cls of ['1C', '1F', '1M', '4 ITIA_B', '5 ITCA_B']) {
    const pvTeam = pallavoloTeams.find((t) => t.classe === cls);
    assert.ok(pvTeam, `Squadra Pallavolo ${cls} mancante`);
    assert.notEqual(pvTeam.nomeSquadra, cls);
    assert.ok(pvTeam.capitano.trim().length >= 2);
  }

  for (const team of INITIAL_SQUADRE) {
    assert.ok(CLASSI_ISTITUTO.includes(team.classe), `Classe non valida: ${team.classe}`);
    assert.ok(team.nomeSquadra.length >= 1 && team.nomeSquadra.length <= 80);
    assert.ok(team.capitano.length >= 2 && team.capitano.length <= 120);
    assert.ok(team.membri.length <= 25);
    assert.equal(team.oraInizioDefault, '08:00');
    assert.equal(team.oraFineDefault, '13:30');
    assert.equal(team.convocazioniGenerate, false);
  }

  // 5 Olimpiadi exercises x 13 athletes
  assert.equal(INITIAL_OLIMPIADI_GARE.length, 5);
  assert.equal(OFFICIAL_OLIMPIADI_GARE.length, 5);
  for (const gara of OFFICIAL_OLIMPIADI_GARE) {
    assert.equal(gara.atleti.length, 13);
    assert.ok(gara.titolo.length >= 2 && gara.titolo.length <= 100);
    assert.ok([1, 2, 3].includes(gara.giorno));
  }

  // Official callups: present, no non-student externals, Nextgen AI + Stefania Lazzo across all 4e Panetti,
  // Calcio callups limited to days 1 and 2, in-school roles present on day 3 (21/12).
  assert.ok(INITIAL_CONVOCAZIONI.length > 0);
  assert.equal(INITIAL_CONVOCAZIONI.length, OFFICIAL_CONVOCAZIONI.length);

  const nonStudentFragments = ['tatulli', 'spedicato', 'labriola', 'abruzzese', 'capruzzi'];
  for (const conv of OFFICIAL_CONVOCAZIONI) {
    const lowerName = conv.studenteNome.toLowerCase();
    for (const frag of nonStudentFragments) {
      assert.equal(lowerName.includes(frag), false, `Esterno non studente trovato: ${conv.studenteNome}`);
    }
    if (conv.disciplina === 'Calcio') {
      assert.ok(conv.giorno === 1 || conv.giorno === 2, `Calcio convocazione su giorno ${conv.giorno}`);
    }
  }

  const panettiQuarte = ['4 ITCM', '4 ITEC', '4 ITET', '4 ITIA_A', '4 ITIA_B', '4 ITIA_C'];
  for (const cls of panettiQuarte) {
    assert.ok(
      OFFICIAL_CONVOCAZIONI.some(
        (c) => c.classe === cls && c.studenteNome.toLowerCase().includes('stefania lazzo')
      ),
      `Manca convocazione Stefania Lazzo per ${cls}`
    );
    assert.ok(
      OFFICIAL_CONVOCAZIONI.some(
        (c) =>
          c.classe === cls &&
          (c.note?.toLowerCase().includes('nexgen') ||
            c.squadraNome.toLowerCase().includes('nexgen'))
      ),
      `Manca nota/gruppo Nexgen AI per ${cls}`
    );
  }
  assert.ok(OFFICIAL_CONVOCAZIONI.some((c) => c.giorno === 3));
  assert.ok(
    OFFICIAL_OLIMPIADI_GARE.some((g) => g.atleti.some((a) => a.classe === '5 ITCM'))
  );
});

test('Extra callup venues and Tutto il giorno helpers format, classify, and group cleanly', () => {
  for (const venue of ['Scuola Panetti', 'Scuola Pitagora', 'Campo Di Cagno Abbrescia'] as const) {
    assert.equal(SEDI_CONVOCAZIONE_EXTRA.includes(venue), true);
    assert.equal(AMBITI_CONVOCAZIONE.includes(venue), true);
    assert.equal(isExtraCallupVenue(venue), true);
  }
  assert.equal(isExtraCallupVenue('Calcio'), false);

  const timedCallup: ConvocazioneTorneo = {
    id: 'c_timed',
    studenteNome: 'Marco Neri',
    classe: '1C',
    squadraNome: 'Campo Di Cagno Abbrescia',
    disciplina: 'Campo Di Cagno Abbrescia',
    giorno: 1,
    oraInizio: '10:30',
    oraFine: '12:00',
    tuttoIlGiorno: false,
    campo: 'Campo Di Cagno Abbrescia',
    visibile: true,
    updatedBy: 'staff@panettipitagora.edu.it',
  };
  const allDayCallup: ConvocazioneTorneo = {
    id: 'c_allday',
    studenteNome: 'Luca Bianchi',
    classe: '1C',
    squadraNome: 'Campo Di Cagno Abbrescia',
    disciplina: 'Campo Di Cagno Abbrescia',
    giorno: 1,
    oraInizio: '08:00',
    oraFine: '13:30',
    tuttoIlGiorno: true,
    campo: 'Campo Di Cagno Abbrescia',
    visibile: true,
    updatedBy: 'staff@panettipitagora.edu.it',
  };

  assert.equal(formatCallupTimeLabel(allDayCallup), 'Tutto il giorno');
  assert.equal(formatCallupTimeLabel(timedCallup), '10:30–12:00');
  assert.equal(getCallupLiveState(allDayCallup, '13:55'), 'in_corso');
  assert.equal(getCallupLiveState(timedCallup, '13:55'), 'conclusa');

  const sections = groupCallupsBySection([timedCallup, allDayCallup]);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].title, 'Campo Di Cagno Abbrescia');
  assert.equal(sections[0].isVenue, true);
  assert.equal(sections[0].items[0].id, 'c_allday');
});

test('getActivityColorMeta resolves explicit hex presets and category keyword fallbacks', () => {
  assert.equal(getActivityColorMeta('Attività', '#DBEAFE').cardClass, 'cal-cell-blue');
  assert.equal(getActivityColorMeta('Cineforum').hex, '#BAE6FD');
  assert.equal(getActivityColorMeta('Educazione Civica').cardClass, 'cal-cell-magenta');
  assert.equal(getActivityColorMeta('FSL / incontri').cardClass, 'cal-cell-orange');
  assert.equal(getActivityColorMeta('Aule Tematiche').cardClass, 'cal-cell-green');
  assert.equal(getActivityColorMeta('Educazione Fisica').cardClass, 'cal-cell-slate');
  assert.equal(getActivityColorMeta('Simulazioni Invalsi').cardClass, 'cal-cell-red');
  assert.equal(getActivityColorMeta('').cardClass, 'cal-cell-slate');
});

test('OFFICIAL_CALENDARS_ATTIVITA contains clean data for all 47 classes, activity descriptions, and rules-safe field bounds', () => {
  assert.equal(OFFICIAL_CALENDAR_CLASSES.length, 47);
  assert.ok(OFFICIAL_CALENDARS_ATTIVITA.length > 400);

  const hhmm = /^[0-2][0-9]:[0-5][0-9]$/;
  const seenIds = new Set<string>();
  const classesSeen = new Set<string>();
  for (const act of OFFICIAL_CALENDARS_ATTIVITA) {
    assert.equal(seenIds.has(act.id), false, `ID duplicato: ${act.id}`);
    seenIds.add(act.id);
    assert.ok([1, 2, 3].includes(act.giorno), `giorno non valido: ${act.id}`);
    assert.ok(hhmm.test(act.oraInizio), `oraInizio non valida: ${act.id} ${act.oraInizio}`);
    assert.ok(hhmm.test(act.oraFine), `oraFine non valida: ${act.id} ${act.oraFine}`);
    assert.ok(act.titolo.length >= 2 && act.titolo.length <= 160, `titolo fuori limiti: ${act.id}`);
    assert.ok(act.luogo.length >= 1 && act.luogo.length <= 120, `luogo fuori limiti: ${act.id}`);
    assert.ok(!act.note || act.note.length <= 400, `note fuori limiti: ${act.id}`);
    assert.ok(isValidHexColor(act.colore), `colore non valido: ${act.id} ${act.colore}`);
    assert.ok(act.classi.length > 0 && act.classi.length <= 47, `classi fuori limiti: ${act.id}`);

    const blob = `${act.titolo} ${act.note ?? ''}`.toLowerCase();
    assert.equal(blob.includes('da definire'), false, `Trovato 'Da definire' in ${act.id}`);
    assert.equal(
      blob.includes('manca elettrotecnica'),
      false,
      `Trovato 'Manca elettrotecnica' in ${act.id}`
    );

    for (const c of act.classi) classesSeen.add(c);
  }

  for (const cls of CLASSI_ISTITUTO) {
    assert.ok(classesSeen.has(cls), `Calendario mancante per ${cls}`);
  }

  // "- prof Tatulli" clean entries on 3 ITCA_A and 3 ITCA_B
  assert.ok(
    OFFICIAL_CALENDARS_ATTIVITA.some(
      (a) =>
        a.classi.includes('3 ITCA_A') &&
        `${a.titolo} ${a.note ?? ''}`.toLowerCase().includes('tatulli')
    )
  );
  assert.ok(
    OFFICIAL_CALENDARS_ATTIVITA.some(
      (a) =>
        a.classi.includes('3 ITCA_B') &&
        `${a.titolo} ${a.note ?? ''}`.toLowerCase().includes('tatulli')
    )
  );

  // Disciplinary notice strictly for 1I only
  assert.ok(Boolean(CLASS_DISCIPLINARY_NOTICES['1I']));
  assert.equal(Boolean(CLASS_DISCIPLINARY_NOTICES['1L']), false);

  const legalita2C = OFFICIAL_CALENDARS_ATTIVITA.find(
    (a) => a.classi.includes('2C') && a.titolo.toLowerCase().includes('legalit')
  );
  assert.ok(legalita2C, 'Attività legalità per 2C mancante');
  assert.equal(legalita2C.oraInizio, '08:50');
  assert.equal(legalita2C.oraFine, '11:50');
  assert.equal(legalita2C.note, '09:30–11:30');

  // Activity end times: Days 1 & 2 cap at 13:30, Day 3 caps at 14:20
  for (const act of OFFICIAL_CALENDARS_ATTIVITA) {
    const maxEnd = act.giorno === 3 ? '14:20' : '13:30';
    assert.ok(
      act.oraFine <= maxEnd,
      `Orario fine ${act.oraFine} oltre ${maxEnd} su giorno ${act.giorno} per ${act.id}`
    );
  }

  // Spot checks on updated calendars from TreGiorniDiCultura&Sport-Calendari.pdf
  assert.ok(
    OFFICIAL_CALENDARS_ATTIVITA.some(
      (a) =>
        a.classi.includes('1E') &&
        a.giorno === 2 &&
        a.oraInizio === '08:50' &&
        a.titolo.toLowerCase().includes('black mirror')
    )
  );
  assert.ok(
    OFFICIAL_CALENDARS_ATTIVITA.some(
      (a) =>
        a.classi.includes('2C') &&
        a.giorno === 2 &&
        a.oraInizio === '08:50' &&
        a.titolo.toLowerCase().includes('ti mangio il cuore')
    )
  );
  assert.ok(
    OFFICIAL_CALENDARS_ATTIVITA.some(
      (a) =>
        a.classi.includes('3 ITCM') &&
        a.giorno === 1 &&
        a.titolo.toLowerCase().includes('educazione al rispetto')
    )
  );
  assert.equal(
    OFFICIAL_CALENDARS_ATTIVITA.some(
      (a) => a.classi.includes('3 ITCM') && a.titolo.toLowerCase().includes('aido')
    ),
    false
  );
  assert.ok(
    OFFICIAL_CALENDARS_ATTIVITA.some(
      (a) =>
        a.classi.includes('4 ITCA_A') &&
        a.giorno === 3 &&
        a.oraInizio === '12:40' &&
        a.titolo.includes('Il Mercato e la Moneta')
    )
  );
  assert.ok(
    OFFICIAL_CALENDARS_ATTIVITA.some(
      (a) =>
        a.classi.includes('5 ITCA_B') &&
        a.giorno === 1 &&
        a.titolo.includes('Formedil-Bari') &&
        a.oraFine === '13:30'
    )
  );

  // Activity rule descriptions and extra week days
  assert.ok(getActivityDescription('Taboo')?.descrizione.includes('35'));
  assert.ok(getActivityDescription('10 Bit')?.descrizione.includes('200'));
  assert.ok(getActivityDescription('Film "The Truman Show"', 'Cineforum'));
  assert.ok(WEEK_EXTRA_DAYS.mercoledi16.panetti.length > 0);
  assert.ok(WEEK_EXTRA_DAYS.martedi22.pitagora.length > 0);
});

test('All OFFICIAL_CONVOCAZIONI pass Firestore security rules field and enum bounds', () => {
  const validClausole = new Set([
    '',
    'Torneo',
    'Rappresentante di Istituto',
    'Gestore',
    'Arbitro',
    'CapoSdO',
    'SdO',
  ]);
  const hhmm = /^[0-2][0-9]:[0-5][0-9]$/;
  const seenIds = new Set<string>();

  for (const c of OFFICIAL_CONVOCAZIONI) {
    assert.equal(seenIds.has(c.id), false, `Conv ID duplicato: ${c.id}`);
    seenIds.add(c.id);
    assert.ok(/^[a-zA-Z0-9_-]{1,128}$/.test(c.id), `Conv ID non valido: ${c.id}`);
    assert.ok(c.studenteNome.length >= 2 && c.studenteNome.length <= 120);
    assert.ok(c.classe.length >= 2 && c.classe.length <= 20);
    assert.ok(c.squadraNome.length >= 1 && c.squadraNome.length <= 80);
    assert.ok(AMBITI_CONVOCAZIONE.includes(c.disciplina));
    assert.ok(validClausole.has(c.clausola ?? ''));
    assert.ok(!c.note || c.note.length <= 300);
    assert.ok([1, 2, 3].includes(c.giorno));
    assert.ok(hhmm.test(c.oraInizio));
    assert.ok(hhmm.test(c.oraFine));
    const maxEnd = c.giorno === 3 ? '14:20' : '13:30';
    assert.ok(
      c.oraFine <= maxEnd,
      `Convocazione ${c.id} (G${c.giorno}) oltre ${maxEnd}: ${c.oraFine}`
    );
    assert.ok(c.campo.length >= 1 && c.campo.length <= 100);
  }
});

test('Cineforum wording uses Cineforum in Classe without Aula Magna references', () => {
  const cineSpec = ACTIVITY_DESCRIPTIONS.cineforum;
  assert.ok(cineSpec, 'Descrizione Cineforum mancante');
  assert.equal(cineSpec.titolo, 'Cineforum in Classe');
  assert.equal(cineSpec.descrizione.toLowerCase().includes('aula magna'), false);
  assert.equal(cineSpec.descrizione.toLowerCase().includes('cineforum in classe'), true);

  const byHelper = getActivityDescription('Film "The Truman Show"', 'Cineforum');
  assert.equal(byHelper?.titolo, 'Cineforum in Classe');

  const cineGestori = OFFICIAL_CONVOCAZIONI.filter(
    (c) =>
      c.clausola === 'Gestore' &&
      ['Francesco Iacobbe', 'Gabriele Maffei', 'Marco Murolo'].includes(c.studenteNome)
  );
  assert.equal(cineGestori.length, 9); // 3 gestori x 3 giorni
  for (const g of cineGestori) {
    const blob = `${g.squadraNome} ${g.campo} ${g.note ?? ''}`.toLowerCase();
    assert.equal(blob.includes('aula magna'), false, `Aula Magna residua in ${g.id}`);
    assert.equal(blob.includes('cineforum in classe'), true, `Manca Cineforum in Classe in ${g.id}`);
  }
});

test('OFFICIAL_CONVOCAZIONI enforces category days, all-day Calcio, and Soccer-day exclusivity for all tournaments', async () => {
  const { getCalcioDayForStudent } = await import('../data/officialEventsSeed');
  const tournamentCallups = OFFICIAL_CONVOCAZIONI.filter((c) => c.clausola === 'Torneo');
  assert.ok(tournamentCallups.length > 1000);

  const byKey = new Map<string, (typeof tournamentCallups)[number]>();
  for (const c of tournamentCallups) {
    byKey.set(`${c.disciplina}|${c.classe}|${c.studenteNome.trim().toLowerCase()}|${c.giorno}`, c);
  }

  // 1. Nessuna sovrapposizione torneo nello stesso giorno di Calcio (fuori sede tutto il giorno)
  for (const c of tournamentCallups) {
    const calcioDay = getCalcioDayForStudent(c.classe, c.studenteNome);
    if (c.disciplina === 'Calcio') {
      const expectedCalcioDay = /^[123]/.test(c.classe) ? 2 : 1;
      assert.equal(c.giorno, expectedCalcioDay, `Calcio giorno errato per ${c.studenteNome} (${c.classe})`);
      assert.equal(c.tuttoIlGiorno, true, `Calcio deve essere tuttoIlGiorno per ${c.studenteNome}`);
      assert.equal(c.campo, 'Campo Di Cagno Abbrescia');
    } else if (calcioDay !== null) {
      assert.notEqual(
        c.giorno,
        calcioDay,
        `Conflitto Calcio per ${c.studenteNome} (${c.classe}): convocato a ${c.disciplina} nel giorno ${c.giorno} di Calcio`
      );
    }
  }

  // 2. Verifica distinte e regole di categoria
  for (const team of OFFICIAL_DISTINTE_SQUADRE) {
    const isCat1 = /^[123]/.test(team.classe);
    const sede = team.campoDefault.includes('Pitagora') ? 'Pitagora' : 'Panetti';
    let candidateDays: number[];
    if (team.disciplina === 'Calcio') {
      candidateDays = [isCat1 ? 2 : 1];
    } else if (team.disciplina === 'Pallavolo') {
      candidateDays = isCat1 ? [1, 3] : [2, 3];
    } else if (team.disciplina === 'Ping Pong' && sede === 'Panetti') {
      candidateDays = isCat1 ? [1, 3] : [2, 3];
    } else {
      candidateDays = [1, 2, 3];
    }

    const candidates = [team.capitano, ...team.membri];
    for (const rawName of candidates) {
      const clean = rawName.trim().slice(0, 120);
      const low = clean.toLowerCase();
      if (clean.length < 2 || low === 'non presente nel modulo' || low === 'da definire') continue;
      const calcioDay = getCalcioDayForStudent(team.classe, clean);
      const expectedDays =
        team.disciplina === 'Calcio'
          ? candidateDays
          : candidateDays.filter((d) => d !== calcioDay);

      for (const day of expectedDays) {
        assert.equal(
          byKey.has(`${team.disciplina}|${team.classe}|${low}|${day}`),
          true,
          `Convocazione torneo mancante: ${clean} (${team.classe} - ${team.disciplina} G${day})`
        );
      }
      for (const day of [1, 2, 3]) {
        if (!expectedDays.includes(day)) {
          assert.equal(
            byKey.has(`${team.disciplina}|${team.classe}|${low}|${day}`),
            false,
            `Convocazione indesiderata: ${clean} (${team.classe} - ${team.disciplina} G${day})`
          );
        }
      }
    }
  }

  // 3. Casi specifici verificati (Scacchi Cutrignelli 2C = Calcio G2; Olimpiadi Francesco S. Morrone 4 ITIA_B = Calcio G1)
  assert.deepEqual(
    tournamentCallups
      .filter((c) => c.disciplina === 'Scacchi' && c.studenteNome === 'Alessandro Cutrignelli')
      .map((c) => c.giorno),
    [1, 3]
  );
  assert.deepEqual(
    tournamentCallups
      .filter((c) => c.disciplina === 'Olimpiadi' && c.studenteNome === 'Francesco S. Morrone')
      .map((c) => c.giorno),
    [2, 3]
  );
  assert.deepEqual(
    tournamentCallups
      .filter((c) => c.disciplina === 'Olimpiadi' && c.studenteNome === 'Riccardo Piccinno')
      .map((c) => c.giorno),
    [1, 3]
  );
  assert.deepEqual(
    tournamentCallups
      .filter((c) => c.disciplina === 'Olimpiadi' && c.studenteNome === 'Cristiano Altieri')
      .map((c) => c.giorno),
    [1, 2, 3]
  );

  // 4. Personale / Staff preservato intatto
  assert.ok(OFFICIAL_CONVOCAZIONI.some((c) => c.clausola === 'Rappresentante di Istituto' && c.studenteNome === 'Danilo Diliso' && c.giorno === 2));
  assert.ok(OFFICIAL_CONVOCAZIONI.some((c) => c.clausola === 'CapoSdO' && c.studenteNome === 'Pietro Sassanelli'));
  assert.ok(OFFICIAL_CONVOCAZIONI.some((c) => c.clausola === 'Arbitro' && c.studenteNome === 'Alessandro Carone'));

  // Individual sports in a class group cleanly into a single section per sport
  const sections1C = groupCallupsBySection(
    OFFICIAL_CONVOCAZIONI.filter((c) => c.classe === '1C' && c.giorno === 1 && c.clausola === 'Torneo')
  );
  const pingPongSections1C = sections1C.filter((s) => s.disciplina === 'Ping Pong');
  assert.ok(pingPongSections1C.length <= 1);
});


