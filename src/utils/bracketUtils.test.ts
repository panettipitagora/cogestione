import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addBracketNode,
  buildBracketDocId,
  buildLinkedBracketMatchId,
  buildMatchesFromBracket,
  buildTeamCallups,
  computeBracketSize,
  computeRoundRobinStandings,
  detectClassFromText,
  filterTeamsForBracket,
  generateEliminationBracket,
  getBracketDocId,
  getRoundLabel,
  getTeamYearBand,
  parseLinkedBracketMatchId,
  parseTeamMembersInput,
  removeBracketNode,
  sortBracketsOfficial,
  syncBracketFromMatchChange,
  syncMatchesStateForBracket,
  syncMatchesStateForDeletedBracket,
  updateBracketNode,
} from './bracketUtils.ts';
import { OFFICIAL_BRACKET_PARTITE, OFFICIAL_TABELLONI } from '../data/officialBracketsSeed.ts';
import { OFFICIAL_CONVOCAZIONI } from '../data/officialEventsSeed.ts';
import { INITIAL_PRE_ROLES } from '../data/mockSeed.ts';
import {
  buildRoundedElbowPath,
  computeBracketLayout,
  SUBROWS_PER_UNIT,
} from './bracketLayout.ts';
import type { SquadraTorneo } from '../types.ts';

function makeTeam(
  id: string,
  nome: string,
  classe: string,
  disciplina: SquadraTorneo['disciplina'] = 'Calcio'
): SquadraTorneo {
  return {
    id,
    disciplina,
    nomeSquadra: nome,
    classe,
    capitano: `Capitano ${nome}`,
    membri: [`Giocatore 1 ${nome}`, `Giocatore 2 ${nome}`],
    giornoDefault: 1,
    oraInizioDefault: '10:30',
    oraFineDefault: '11:30',
    campoDefault: 'Campo A',
    visibile: true,
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  };
}

test('detectClassFromText identifies exact and compact class names accurately', () => {
  assert.equal(detectClassFromText('Real Panetti 4 ITIA_A'), '4 ITIA_A');
  assert.equal(detectClassFromText('Chimica 4ITCA_B'), '4 ITCA_B');
  assert.equal(detectClassFromText('Team 5itcm Tigers'), '5 ITCM');
  assert.equal(detectClassFromText('Ragazzi 1G'), '1G');
  assert.equal(detectClassFromText('Squadra 2 B'), '2B');
  assert.equal(detectClassFromText('Atletico Senza Classe'), null);
});

test('parseTeamMembersInput deduplicates members, ignores captain, and supports lines/commas', () => {
  const members = parseTeamMembersInput(
    'Mario Rossi\nLuca Bianchi, Andrea Verdi; Luca Bianchi\n  ',
    'Mario Rossi'
  );
  assert.deepEqual(members, ['Luca Bianchi', 'Andrea Verdi']);
});

test('buildTeamCallups detects team class and generates callups for captain and all members', () => {
  const team = makeTeam('t1', 'Real Panetti', '4 ITIA_A');
  const callups = buildTeamCallups(team, 'diliso.danilo@panettipitagora.edu.it');

  assert.equal(callups.length, 3);
  assert.equal(callups[0].studenteNome, 'Capitano Real Panetti');
  assert.equal(callups[0].classe, '4 ITIA_A');
  assert.equal(callups[0].squadraNome, 'Real Panetti');
  assert.equal(callups[1].classe, '4 ITIA_A');
  assert.equal(callups[2].classe, '4 ITIA_A');

  const noCaptainTeam: SquadraTorneo = {
    ...makeTeam('t_1i', 'FC 1I', '1I', 'Calcio'),
    capitano: 'Non presente nel modulo',
    membri: ['Francesco De Tullio', 'Andrea Bruno'],
  };
  const noCaptainCallups = buildTeamCallups(noCaptainTeam, 'staff@panettipitagora.edu.it');
  assert.equal(noCaptainCallups.length, 2);
  assert.equal(
    noCaptainCallups.some((c) => c.studenteNome.toLowerCase().includes('non presente')),
    false
  );
});

test('computeBracketSize and getRoundLabel map team counts cleanly to power-of-2 knockout rounds', () => {
  assert.equal(computeBracketSize(2), 2);
  assert.equal(computeBracketSize(3), 4);
  assert.equal(computeBracketSize(6), 8);
  assert.equal(computeBracketSize(10), 16);
  assert.equal(getRoundLabel(0, 4), 'Ottavi di Finale');
  assert.equal(getRoundLabel(1, 4), 'Quarti di Finale');
  assert.equal(getRoundLabel(2, 4), 'Semifinale');
  assert.equal(getRoundLabel(3, 4), 'Finale');
  assert.equal(getBracketDocId('Ping Pong'), 'ping_pong');
});

test('generateEliminationBracket handles non-power-of-2 team count (6 teams -> 8-slot bracket with 2 BYEs auto-advanced)', () => {
  const teams = [
    makeTeam('t1', 'Squadra 1', '1A'),
    makeTeam('t2', 'Squadra 2', '1B'),
    makeTeam('t3', 'Squadra 3', '1G'),
    makeTeam('t4', 'Squadra 4', '2A'),
    makeTeam('t5', 'Squadra 5', '4 ITIA_A'),
    makeTeam('t6', 'Squadra 6', '5 ITCM'),
  ];

  const bracket = generateEliminationBracket('Calcio', teams, {
    shuffle: false,
    updatedBy: 'staff@panettipitagora.edu.it',
  });

  assert.equal(bracket.bracketSize, 8);
  assert.equal(bracket.nodes.length, 7); // 4 Quarti + 2 Semifinali + 1 Finale

  const round0 = bracket.nodes.filter((n) => n.roundIndex === 0);
  const round1 = bracket.nodes.filter((n) => n.roundIndex === 1);
  assert.equal(round0.length, 4);
  assert.equal(round1.length, 2);

  // First 2 matches are paired; matches 3 and 4 have BYE auto-advancing Squadra 3 and Squadra 4 to Semifinal 2
  assert.equal(round0[0].slotA.squadraNome, 'Squadra 1');
  assert.equal(round0[0].slotB.squadraNome, 'Squadra 5');
  assert.equal(round0[1].slotA.squadraNome, 'Squadra 2');
  assert.equal(round0[1].slotB.squadraNome, 'Squadra 6');
  assert.equal(round0[2].slotB.isBye, true);
  assert.equal(round0[2].winnerSlot, 'A');
  assert.equal(round0[3].slotB.isBye, true);
  assert.equal(round0[3].winnerSlot, 'A');

  assert.equal(round1[1].slotA.squadraNome, 'Squadra 3');
  assert.equal(round1[1].slotB.squadraNome, 'Squadra 4');
});

test('updateBracketNode allows editing matchup teams after draw and auto-advances winner into next round', () => {
  const teams = [
    makeTeam('t1', 'Alpha', '4 ITIA_A'),
    makeTeam('t2', 'Beta', '4 ITCA_A'),
    makeTeam('t3', 'Gamma', '5 ITCM'),
    makeTeam('t4', 'Delta', '3 ITIA_A'),
  ];

  let bracket = generateEliminationBracket('Calcio', teams);
  // Swap slotB of r0_m0 from Gamma to Delta (draw adjustment)
  bracket = updateBracketNode(
    bracket,
    'r0_m0',
    {
      slotB: { teamId: 't4', squadraNome: 'Delta', classe: '3 ITIA_A' },
    },
    'arbitro@panettipitagora.edu.it'
  );
  const m0 = bracket.nodes.find((n) => n.id === 'r0_m0')!;
  assert.equal(m0.slotB.squadraNome, 'Delta');

  // Mark Alpha winner 3-1 -> automatically populates Finale slotA
  bracket = updateBracketNode(
    bracket,
    'r0_m0',
    {
      punteggioA: 3,
      punteggioB: 1,
      winnerSlot: 'A',
      stato: 'conclusa',
    },
    'arbitro@panettipitagora.edu.it'
  );
  const finale = bracket.nodes.find((n) => n.roundIndex === 1 && n.matchIndex === 0)!;
  assert.equal(finale.slotA.squadraNome, 'Alpha');
  assert.equal(finale.slotA.classe, '4 ITIA_A');
});

test('Pallavolo teams partition cleanly across Panetti/Pitagora and 1-3 vs 4-5 year bands', () => {
  assert.equal(getTeamYearBand('1G'), '1-3');
  assert.equal(getTeamYearBand('2B'), '1-3');
  assert.equal(getTeamYearBand('3 ITCA_A'), '1-3');
  assert.equal(getTeamYearBand('4 ITIA_A'), '4-5');
  assert.equal(getTeamYearBand('5 ITCA_B'), '4-5');

  const volleyTeams = [
    makeTeam('p1', 'Panetti 1G', '1G', 'Pallavolo'),
    makeTeam('p2', 'Panetti 3A', '3 ITIA_A', 'Pallavolo'),
    makeTeam('p3', 'Panetti 4A', '4 ITIA_A', 'Pallavolo'),
    makeTeam('p4', 'Panetti 5C', '5 ITIA_C', 'Pallavolo'),
    makeTeam('q1', 'Pitagora 1A', '1A', 'Pallavolo'),
    makeTeam('q2', 'Pitagora 3B', '3 ITCA_B', 'Pallavolo'),
    makeTeam('q3', 'Pitagora 4A', '4 ITCA_A', 'Pallavolo'),
    makeTeam('q4', 'Pitagora 5A', '5 ITCA_A', 'Pallavolo'),
  ];

  assert.deepEqual(
    filterTeamsForBracket(volleyTeams, 'Pallavolo', { sede: 'Panetti', fascia: '1-3' }).map((t) => t.id),
    ['p1', 'p2']
  );
  assert.deepEqual(
    filterTeamsForBracket(volleyTeams, 'Pallavolo', { sede: 'Panetti', fascia: '4-5' }).map((t) => t.id),
    ['p3', 'p4']
  );
  assert.deepEqual(
    filterTeamsForBracket(volleyTeams, 'Pallavolo', { sede: 'Pitagora', fascia: '1-3' }).map((t) => t.id),
    ['q1', 'q2']
  );
  assert.deepEqual(
    filterTeamsForBracket(volleyTeams, 'Pallavolo', { sede: 'Pitagora', fascia: '4-5' }).map((t) => t.id),
    ['q3', 'q4']
  );

  assert.equal(
    buildBracketDocId('Pallavolo', { sede: 'Panetti', fascia: '1-3' }),
    'pallavolo_panetti_1_3'
  );
  assert.equal(
    buildBracketDocId('Pallavolo', { sede: 'Pitagora', fascia: '4-5' }),
    'pallavolo_pitagora_4_5'
  );
  assert.equal(
    buildBracketDocId('Calcio', { titolo: 'Coppa Triennio Extra' }),
    'calcio_coppa_triennio_extra'
  );
});

test('removeBracketNode removes individual block, clears stale downstream winner, and returns null when empty', () => {
  const teams = [
    makeTeam('t1', 'Alpha', '4 ITIA_A'),
    makeTeam('t2', 'Beta', '4 ITIA_B'),
    makeTeam('t3', 'Gamma', '5 ITCM'),
    makeTeam('t4', 'Delta', '3 ITIA_A'),
  ];

  let bracket = generateEliminationBracket('Calcio', teams);
  bracket = updateBracketNode(
    bracket,
    'r0_m0',
    { punteggioA: 2, punteggioB: 0, winnerSlot: 'A', stato: 'conclusa' },
    'diliso.danilo@panettipitagora.edu.it'
  );

  const afterRemove = removeBracketNode(
    bracket,
    'r0_m0',
    'diliso.danilo@panettipitagora.edu.it'
  );
  assert.ok(afterRemove);
  assert.equal(afterRemove.nodes.length, 2);
  assert.equal(afterRemove.nodes.some((n) => n.id === 'r0_m0'), false);

  const finale = afterRemove.nodes.find((n) => n.id === 'r1_m0')!;
  assert.equal(finale.slotA.squadraNome, 'Da definire');

  // Removing remaining two nodes yields null so caller deletes the bracket document
  const afterSecond = removeBracketNode(afterRemove, 'r0_m1', 'staff');
  assert.ok(afterSecond);
  const afterLast = removeBracketNode(afterSecond, 'r1_m0', 'staff');
  assert.equal(afterLast, null);
});

test('buildMatchesFromBracket and syncMatchesStateForBracket emit only playable nodes and keep Olimpiadi empty', () => {
  const teams = [
    makeTeam('t1', 'Alpha', '4 ITIA_A', 'Pallavolo'),
    makeTeam('t2', 'Beta', '4 ITIA_B', 'Pallavolo'),
    makeTeam('t3', 'Gamma', '5 ITCM', 'Pallavolo'),
    makeTeam('t4', 'Delta', '3 ITIA_A', 'Pallavolo'),
  ];
  const bracket = generateEliminationBracket('Pallavolo', teams, {
    id: 'pallavolo_panetti_4_5',
    titolo: 'Panetti · Quarte e Quinte',
    sede: 'Panetti',
    fascia: '4-5',
  });

  // Only the 2 Semifinali are playable; Finale has Da definire slots
  const synced = syncMatchesStateForBracket(bracket, []);
  assert.equal(synced.upserts.length, 2);
  assert.equal(synced.deleteIds.length, 0);
  assert.equal(synced.nextPartite.length, 2);
  assert.equal(synced.nextPartite[0].id, buildLinkedBracketMatchId('pallavolo_panetti_4_5', 'r0_m0'));
  assert.equal(synced.nextPartite[0].tabelloneTitolo, 'Panetti · Quarte e Quinte');

  const parsed = parseLinkedBracketMatchId(synced.nextPartite[0].id);
  assert.deepEqual(parsed, { sanitizedBracketId: 'pallavolo_panetti_4_5', nodeId: 'r0_m0' });

  // Olimpiadi never builds bracket matches
  const olimpiadiBracket = { ...bracket, disciplina: 'Olimpiadi' as const };
  assert.equal(buildMatchesFromBracket(olimpiadiBracket).length, 0);
});

test('syncBracketFromMatchChange concludes semis in Partite, unlocks Finale into Partite, and cleans up on reopen or delete', () => {
  const teams = [
    makeTeam('t1', 'Alpha', '4 ITIA_A', 'Calcio'),
    makeTeam('t2', 'Beta', '4 ITIA_B', 'Calcio'),
    makeTeam('t3', 'Gamma', '5 ITCM', 'Calcio'),
    makeTeam('t4', 'Delta', '3 ITIA_A', 'Calcio'),
  ];
  const initialBracket = generateEliminationBracket('Calcio', teams, { id: 'calcio' });
  let partite = syncMatchesStateForBracket(initialBracket, []).nextPartite;
  assert.equal(partite.length, 2);

  // Referee finishes semi 1: Alpha 3 - 1 Gamma
  const semi1 = {
    ...partite[0],
    punteggioA: 3,
    punteggioB: 1,
    stato: 'conclusa' as const,
    updatedBy: 'arbitro@panettipitagora.edu.it',
  };
  let nextBracket = syncBracketFromMatchChange(semi1, [initialBracket])!;
  assert.equal(nextBracket.nodes.find((n) => n.id === 'r0_m0')?.winnerSlot, 'A');
  assert.equal(nextBracket.nodes.find((n) => n.id === 'r1_m0')?.slotA.squadraNome, 'Alpha');

  // Referee finishes semi 2: Beta 2 - 0 Delta -> Finale now has both teams & unlocks in Partite!
  const semi2 = {
    ...partite[1],
    punteggioA: 2,
    punteggioB: 0,
    stato: 'conclusa' as const,
    updatedBy: 'arbitro@panettipitagora.edu.it',
  };
  nextBracket = syncBracketFromMatchChange(semi2, [nextBracket])!;
  const syncAfterSemis = syncMatchesStateForBracket(nextBracket, [semi1, semi2]);
  partite = syncAfterSemis.nextPartite;
  assert.equal(partite.length, 3);
  const finaleMatch = partite.find((p) => p.tabelloneNodeId === 'r1_m0');
  assert.ok(finaleMatch);
  assert.equal(finaleMatch.squadraA, 'Alpha');
  assert.equal(finaleMatch.squadraB, 'Beta');

  // Reopen semi 2 to live -> clears winnerSlot & deletes unlocked Finale from Partite
  const reopenedSemi2 = { ...semi2, stato: 'live' as const };
  nextBracket = syncBracketFromMatchChange(reopenedSemi2, [nextBracket])!;
  const syncAfterReopen = syncMatchesStateForBracket(
    nextBracket,
    partite.map((p) => (p.id === reopenedSemi2.id ? reopenedSemi2 : p))
  );
  assert.equal(syncAfterReopen.deleteIds.length, 1);
  assert.equal(syncAfterReopen.deleteIds[0], finaleMatch.id);
  assert.equal(syncAfterReopen.nextPartite.length, 2);

  // Deleting entire bracket removes all remaining linked matches
  const afterDelete = syncMatchesStateForDeletedBracket('calcio', syncAfterReopen.nextPartite);
  assert.equal(afterDelete.deleteIds.length, 2);
  assert.equal(afterDelete.nextPartite.length, 0);
});

test('addBracketNode appends new blocks to a round and syncs playable matchups to Partite', () => {
  const teams = [
    makeTeam('t1', 'Alpha', '4 ITIA_A', 'Calcio'),
    makeTeam('t2', 'Beta', '4 ITIA_B', 'Calcio'),
    makeTeam('t3', 'Gamma', '5 ITCM', 'Calcio'),
    makeTeam('t4', 'Delta', '3 ITIA_A', 'Calcio'),
  ];
  let bracket = generateEliminationBracket('Calcio', teams, { id: 'calcio' });
  assert.equal(bracket.nodes.length, 3);

  bracket = addBracketNode(
    bracket,
    {
      roundIndex: 0,
      slotA: { teamId: 't1', squadraNome: 'Alpha', classe: '4 ITIA_A' },
      slotB: { teamId: 't2', squadraNome: 'Beta', classe: '4 ITIA_B' },
      giorno: 2,
      oraInizio: '11:30',
      campo: 'Campo B',
      fase: 'Spareggio',
    },
    'staff@panettipitagora.edu.it'
  );

  assert.equal(bracket.nodes.length, 4);
  const added = bracket.nodes.find((n) => n.id === 'r0_m2');
  assert.ok(added);
  assert.equal(added.fase, 'Spareggio');
  assert.equal(added.oraInizio, '11:30');

  const synced = syncMatchesStateForBracket(bracket, []);
  assert.equal(synced.nextPartite.length, 3);
  assert.ok(synced.nextPartite.some((m) => m.tabelloneNodeId === 'r0_m2'));
});

test('OFFICIAL_TABELLONI contains all 11 official brackets in deterministic order with valid playable matches', () => {
  assert.equal(OFFICIAL_TABELLONI.length, 11);

  const reversed = [...OFFICIAL_TABELLONI].reverse();
  const sorted = sortBracketsOfficial(reversed);
  assert.deepEqual(
    sorted.map((b) => b.id),
    [
      'calcio_1_cat',
      'calcio_2_cat',
      'pallavolo_panetti_1_3',
      'pallavolo_panetti_4_5',
      'pallavolo_pitagora_1_3',
      'pallavolo_pitagora_4_5',
      'pingpong_panetti_1_3',
      'pingpong_panetti_4_5',
      'pingpong_pitagora_unica',
      'scacchi_panetti_unica',
      'scacchi_pitagora_unica',
    ]
  );

  for (const b of OFFICIAL_TABELLONI) {
    assert.ok(b.nodes.length >= 1 && b.nodes.length <= 63);
  }
  assert.ok(OFFICIAL_BRACKET_PARTITE.length > 0);
  assert.ok(OFFICIAL_BRACKET_PARTITE.every((m) => m.id.startsWith('br_') && m.tabelloneId));
});

test('asymmetric nextNodeId/nextSlotSide routing propagates winners accurately across Calcio 1 Cat, Scacchi Panetti, and Ping Pong', () => {
  const calcio1 = OFFICIAL_TABELLONI.find((b) => b.id === 'calcio_1_cat')!;
  const updatedCalcio = updateBracketNode(
    calcio1,
    'r0_m4',
    { punteggioA: 2, punteggioB: 1, winnerSlot: 'A', stato: 'conclusa' },
    'arbitro@panettipitagora.edu.it'
  );
  const calcioTarget = updatedCalcio.nodes.find((n) => n.id === 'r1_m4')!;
  assert.equal(calcioTarget.slotA.classe, '2L');

  const scacchiPanetti = OFFICIAL_TABELLONI.find((b) => b.id === 'scacchi_panetti_unica')!;
  // r0_m6 skips Ottavi and routes directly into Quarti r2_m1 slotB
  const updatedScacchi = updateBracketNode(
    scacchiPanetti,
    'r0_m6',
    { punteggioA: 1, punteggioB: 0, winnerSlot: 'A', stato: 'conclusa' },
    'arbitro@panettipitagora.edu.it'
  );
  const scacchiTarget = updatedScacchi.nodes.find((n) => n.id === 'r2_m1')!;
  assert.equal(scacchiTarget.slotB.squadraNome, 'Andrea Loporcaro');

  const pp13 = OFFICIAL_TABELLONI.find((b) => b.id === 'pingpong_panetti_1_3')!;
  // r1_m6 skips Quarti and routes directly to Semifinale r3_m1 slotB
  const seededPp13 = updateBracketNode(
    pp13,
    'r0_m12',
    { punteggioA: 2, punteggioB: 0, winnerSlot: 'A', stato: 'conclusa' },
    'arbitro@panettipitagora.edu.it'
  );
  const updatedPp13 = updateBracketNode(
    seededPp13,
    'r1_m6',
    { punteggioA: 2, punteggioB: 1, winnerSlot: 'A', stato: 'conclusa' },
    'arbitro@panettipitagora.edu.it'
  );
  const pp13Semi = updatedPp13.nodes.find((n) => n.id === 'r3_m1')!;
  assert.equal(pp13Semi.slotB.squadraNome, 'Bilal El Bahlouli');

  const pp45 = OFFICIAL_TABELLONI.find((b) => b.id === 'pingpong_panetti_4_5')!;
  // r0_m5 skips Ottavi and routes directly to Quarti r2_m1 slotB
  const updatedPp45 = updateBracketNode(
    pp45,
    'r0_m5',
    { punteggioA: 2, punteggioB: 0, winnerSlot: 'A', stato: 'conclusa' },
    'arbitro@panettipitagora.edu.it'
  );
  const pp45Quarti = updatedPp45.nodes.find((n) => n.id === 'r2_m1')!;
  assert.equal(pp45Quarti.slotB.squadraNome, 'Alessandro Flacco');
});

test('computeRoundRobinStandings calculates Pallavolo Pitagora 4-5 (3/2/1/0 pts) and Scacchi Pitagora (2/1/0 pts with DRAW)', () => {
  let volleyGirone = OFFICIAL_TABELLONI.find((b) => b.id === 'pallavolo_pitagora_4_5')!;
  // Match 0: 4 ITCA_A vs 4 ITCA_B -> 2-0 (3 pts to 4 ITCA_A, 0 pts to 4 ITCA_B)
  volleyGirone = updateBracketNode(
    volleyGirone,
    'r0_m0',
    { punteggioA: 2, punteggioB: 0, winnerSlot: 'A', stato: 'conclusa' },
    'arbitro@panettipitagora.edu.it'
  );
  // Match 1: 5 ITCA_A vs 5 ITCA_B -> 2-1 tie-break (2 pts to 5 ITCA_A, 1 pt to 5 ITCA_B)
  volleyGirone = updateBracketNode(
    volleyGirone,
    'r0_m1',
    { punteggioA: 2, punteggioB: 1, winnerSlot: 'A', stato: 'conclusa' },
    'arbitro@panettipitagora.edu.it'
  );

  const volleyStandings = computeRoundRobinStandings(volleyGirone);
  assert.equal(volleyStandings.mode, 'pallavolo');
  assert.equal(volleyStandings.rows.length, 4);
  assert.equal(volleyStandings.rows[0].classe, '4 ITCA_A');
  assert.equal(volleyStandings.rows[0].punti, 3);
  assert.equal(volleyStandings.rows[1].classe, '5 ITCA_A');
  assert.equal(volleyStandings.rows[1].punti, 2);
  assert.equal(volleyStandings.rows[2].classe, '5 ITCA_B');
  assert.equal(volleyStandings.rows[2].punti, 1);
  assert.equal(volleyStandings.rows[3].classe, '4 ITCA_B');
  assert.equal(volleyStandings.rows[3].punti, 0);

  // Scacchi Pitagora girone: verify DRAW propagation via syncBracketFromMatchChange
  const scacchiGirone = OFFICIAL_TABELLONI.find((b) => b.id === 'scacchi_pitagora_unica')!;
  const scacchiMatches = buildMatchesFromBracket(scacchiGirone, []);
  const drawMatch = {
    ...scacchiMatches[0],
    punteggioA: 0,
    punteggioB: 0,
    stato: 'conclusa' as const,
    updatedBy: 'arbitro@panettipitagora.edu.it',
  };
  let updatedScacchiGirone = syncBracketFromMatchChange(drawMatch, [scacchiGirone])!;
  assert.equal(updatedScacchiGirone.nodes[0].winnerSlot, 'DRAW');

  // Match 1: player A wins 1-0 -> 2 pts
  updatedScacchiGirone = updateBracketNode(
    updatedScacchiGirone,
    'r0_m1',
    { punteggioA: 1, punteggioB: 0, winnerSlot: 'A', stato: 'conclusa' },
    'arbitro@panettipitagora.edu.it'
  );
  const scacchiStandings = computeRoundRobinStandings(updatedScacchiGirone);
  assert.equal(scacchiStandings.mode, 'scacchi');
  assert.equal(scacchiStandings.rows[0].punti, 2);
  assert.equal(scacchiStandings.rows[0].pv, 1);
  const drawRow = scacchiStandings.rows.find((r) => r.squadraNome === scacchiMatches[0].squadraA)!;
  assert.equal(drawRow.pn, 1);
  assert.equal(drawRow.punti, 1);
});

test('representative pre-roles and callups plus Nexgen AI Day 3 all-day callups match school directives', () => {
  const lisenoPre = INITIAL_PRE_ROLES.find((p) => p.email === 'liseno.giulia@panettipitagora.edu.it');
  const lobefaroPre = INITIAL_PRE_ROLES.find((p) => p.email === 'lobefaro.fabiana@panettipitagora.edu.it');
  const chiapparinoPre = INITIAL_PRE_ROLES.find((p) => p.email === 'chiapparino.davide@panettipitagora.edu.it');
  assert.equal(lisenoPre?.sedeOverride, 'Panetti');
  assert.equal(lisenoPre?.classeOverride, '4 ITET');
  assert.equal(lobefaroPre?.sedeOverride, 'Pitagora');
  assert.equal(lobefaroPre?.classeOverride, '4 ITCA_B');
  assert.equal(chiapparinoPre?.sedeOverride, 'Panetti');
  assert.equal(chiapparinoPre?.classeOverride, '4 ITIA_C');

  const dilisoCalls = OFFICIAL_CONVOCAZIONI.filter(
    (c) => c.studenteNome === 'Danilo Diliso' && c.clausola === 'Rappresentante di Istituto'
  );
  assert.deepEqual(
    dilisoCalls.map((c) => c.giorno),
    [2]
  );

  const lisenoCalls = OFFICIAL_CONVOCAZIONI.filter(
    (c) => c.studenteNome === 'Giulia Liseno' && c.clausola === 'Rappresentante di Istituto'
  );
  assert.deepEqual(
    lisenoCalls.map((c) => c.giorno),
    [1]
  );

  const chiapparinoCalls = OFFICIAL_CONVOCAZIONI.filter(
    (c) => c.studenteNome === 'Davide Chiapparino' && c.clausola === 'Rappresentante di Istituto'
  );
  assert.deepEqual(
    chiapparinoCalls.map((c) => c.giorno),
    [1, 2, 3]
  );
  assert.equal(chiapparinoCalls[0]?.disciplina, 'Scuola Panetti');

  const lobefaroCalls = OFFICIAL_CONVOCAZIONI.filter(
    (c) => c.studenteNome === 'Fabiana Lobefaro' && c.clausola === 'Rappresentante di Istituto'
  );
  assert.deepEqual(
    lobefaroCalls.map((c) => c.giorno),
    [1, 2, 3]
  );
  assert.equal(lobefaroCalls[0]?.disciplina, 'Scuola Pitagora');

  const nexgenCalls = OFFICIAL_CONVOCAZIONI.filter((c) => c.squadraNome === 'Nexgen AI - Cernobbio');
  const day3Nexgen = nexgenCalls.filter((c) => c.giorno === 3);
  const day1Nexgen = nexgenCalls.filter((c) => c.giorno === 1);
  assert.equal(day3Nexgen.length, 15); // 5 fourth-year Panetti classes x 3 speakers
  assert.ok(day3Nexgen.every((c) => c.tuttoIlGiorno === true && c.oraInizio === '08:00' && c.oraFine === '14:20'));
  assert.equal(day1Nexgen.length, 3); // 4 ITCM x 3 speakers
  assert.ok(
    day1Nexgen.every(
      (c) => c.classe === '4 ITCM' && c.tuttoIlGiorno === false && c.oraInizio === '09:50' && c.oraFine === '10:50'
    )
  );
});

test('computeBracketLayout aligns all 9 official elimination brackets collision-free and preserves skip-round clearance', () => {
  const eliminationBrackets = OFFICIAL_TABELLONI.filter((b) => b.formato !== 'girone');
  assert.equal(eliminationBrackets.length, 9);

  for (const bracket of eliminationBrackets) {
    const layout = computeBracketLayout(bracket);
    assert.equal(layout.canUseGrid, true, `${bracket.id} must fit in grid classes`);
    assert.ok(
      layout.edges.some((e) => e.targetId === '__CHAMPION__'),
      `${bracket.id} missing Champion edge`
    );

    // Verify no two cards overlap vertically in any round column
    for (const r of layout.roundIndices) {
      const col = layout.nodesByRound[r];
      for (let i = 1; i < col.length; i += 1) {
        const prevRow = layout.startSubRowById[col[i - 1].id];
        const currRow = layout.startSubRowById[col[i].id];
        assert.ok(
          currRow - prevRow >= SUBROWS_PER_UNIT,
          `${bracket.id} overlap in round ${r} between ${col[i - 1].id} (${prevRow}) and ${col[i].id} (${currRow})`
        );
      }
    }
  }

  // Verify skip-round clearance in Scacchi Panetti (r0_m6 -> r2_m1 skips r1)
  const scacchi = OFFICIAL_TABELLONI.find((b) => b.id === 'scacchi_panetti_unica')!;
  const scacchiLayout = computeBracketLayout(scacchi);
  const skipEdge = scacchiLayout.edges.find((e) => e.sourceId === 'r0_m6');
  assert.equal(skipEdge?.targetId, 'r2_m1');
  assert.equal(skipEdge?.targetSlot, 'slotB');
  const r0m6Row = scacchiLayout.startSubRowById['r0_m6'];
  for (const r1Node of scacchiLayout.nodesByRound[1]) {
    assert.ok(
      Math.abs(scacchiLayout.startSubRowById[r1Node.id] - r0m6Row) >= SUBROWS_PER_UNIT,
      `r1 card ${r1Node.id} blocks skip-round line from r0_m6`
    );
  }

  // SVG rounded elbow builder
  assert.equal(buildRoundedElbowPath(10, 50, 30, 50, 50), 'M 10 50 L 50 50');
  const bent = buildRoundedElbowPath(10, 50, 30, 50, 120, 8);
  assert.ok(bent.includes('Q 30 50 30 58') && bent.includes('Q 30 120 38 120'));
});

test('OFFICIAL_TABELLONI respect category days and avoid Soccer-day conflicts for all Ping Pong and Scacchi players', async () => {
  const { getCalcioDayForStudent } = await import('../data/officialEventsSeed');

  const byId = new Map(OFFICIAL_TABELLONI.map((b) => [b.id, b]));
  assert.ok(byId.get('calcio_1_cat')!.nodes.every((n) => n.giorno === 2));
  assert.ok(byId.get('calcio_2_cat')!.nodes.every((n) => n.giorno === 1));
  assert.ok(byId.get('pallavolo_panetti_1_3')!.nodes.every((n) => n.giorno !== 2));
  assert.ok(byId.get('pallavolo_pitagora_1_3')!.nodes.every((n) => n.giorno !== 2));
  assert.ok(byId.get('pallavolo_panetti_4_5')!.nodes.every((n) => n.giorno !== 1));
  assert.ok(byId.get('pallavolo_pitagora_4_5')!.nodes.every((n) => n.giorno !== 1));
  assert.ok(byId.get('pingpong_panetti_1_3')!.nodes.every((n) => n.giorno !== 2));
  assert.ok(byId.get('pingpong_panetti_4_5')!.nodes.every((n) => n.giorno !== 1));

  // Nessuna partita di Ping Pong o Scacchi deve coinvolgere uno studente nel suo giorno di Calcio
  for (const br of OFFICIAL_TABELLONI) {
    if (br.disciplina !== 'Ping Pong' && br.disciplina !== 'Scacchi') continue;
    for (const n of br.nodes) {
      for (const slot of [n.slotA, n.slotB]) {
        if (!slot.squadraNome || slot.squadraNome === 'Da definire') continue;
        const calcioDay = getCalcioDayForStudent(slot.classe, slot.squadraNome);
        if (calcioDay !== null) {
          assert.notEqual(
            n.giorno,
            calcioDay,
            `${br.id} ${n.id}: ${slot.squadraNome} (${slot.classe}) gioca al giorno ${n.giorno} ma ha Calcio al giorno ${calcioDay}`
          );
        }
      }
    }
  }

  // Scacchi Pitagora: tutte le 15 coppie uniche, nessuna doppia prenotazione nello stesso slot
  const scacchiPitagora = byId.get('scacchi_pitagora_unica')!;
  assert.equal(scacchiPitagora.nodes.length, 15);
  const pairs = new Set<string>();
  const busyAtSlot = new Set<string>();
  for (const n of scacchiPitagora.nodes) {
    const a = n.slotA.squadraNome;
    const b = n.slotB.squadraNome;
    const pairKey = [a, b].sort().join(' vs ');
    assert.equal(pairs.has(pairKey), false, `Coppia duplicata in Scacchi Pitagora: ${pairKey}`);
    pairs.add(pairKey);

    const keyA = `${n.giorno}|${n.oraInizio}|${a}`;
    const keyB = `${n.giorno}|${n.oraInizio}|${b}`;
    assert.equal(busyAtSlot.has(keyA), false, `Doppia partita nello stesso orario per ${a}`);
    assert.equal(busyAtSlot.has(keyB), false, `Doppia partita nello stesso orario per ${b}`);
    busyAtSlot.add(keyA);
    busyAtSlot.add(keyB);
  }
});

