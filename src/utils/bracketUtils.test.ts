import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addBracketNode,
  buildBracketDocId,
  buildLinkedBracketMatchId,
  buildMatchesFromBracket,
  buildTeamCallups,
  computeBracketSize,
  detectClassFromText,
  filterTeamsForBracket,
  generateEliminationBracket,
  getBracketDocId,
  getRoundLabel,
  getTeamYearBand,
  parseLinkedBracketMatchId,
  parseTeamMembersInput,
  removeBracketNode,
  syncBracketFromMatchChange,
  syncMatchesStateForBracket,
  syncMatchesStateForDeletedBracket,
  updateBracketNode,
} from './bracketUtils.ts';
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
