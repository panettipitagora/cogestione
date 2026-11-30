import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTeamCallups,
  computeBracketSize,
  detectClassFromText,
  generateEliminationBracket,
  getBracketDocId,
  getRoundLabel,
  parseTeamMembersInput,
  updateBracketNode,
} from './bracketUtils.ts';
import type { SquadraTorneo } from '../types.ts';

function makeTeam(id: string, nome: string, classe: string): SquadraTorneo {
  return {
    id,
    disciplina: 'Calcio',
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
