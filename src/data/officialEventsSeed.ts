import type {
  AmbitoConvocazione,
  AtletaOlimpiadi,
  ClausolaConvocazione,
  ConvocazioneTorneo,
  GaraOlimpiadi,
  GiornoEvento,
} from '../types';
import { OFFICIAL_DISTINTE_SQUADRE } from './distinteSeed';
import { getSedeForClasse } from './schoolData';

const UPDATED_BY = 'diliso.danilo@panettipitagora.edu.it';

export const getDefaultEndTimeForDay = (giorno: GiornoEvento): string =>
  giorno === 3 ? '14:20' : '13:30';

const OLIMPIADI_ATHLETES: Omit<AtletaOlimpiadi, 'punteggio' | 'punteggioBase' | 'bonusTecnica'>[] = [
  { id: 'ol_atl_01', nome: 'Christian Lacalamita', classe: '3 ITIA_C' },
  { id: 'ol_atl_02', nome: 'Cristiano Altieri', classe: '4 ITIA_C' },
  { id: 'ol_atl_03', nome: 'Alessio Petaroscia', classe: '5 ITCA_A' },
  { id: 'ol_atl_04', nome: 'Francesco S. Morrone', classe: '4 ITIA_B' },
  { id: 'ol_atl_05', nome: 'Fabrizio Silvestri', classe: '4 ITIA_B' },
  { id: 'ol_atl_06', nome: 'Riccardo Piccinno', classe: '2D' },
  { id: 'ol_atl_07', nome: 'Roberto Ruggieri', classe: '5 ITIA_C' },
  { id: 'ol_atl_08', nome: "Christian D'Alena", classe: '5 ITCM' },
  { id: 'ol_atl_09', nome: 'Artiom Francescopio Traversa', classe: '5 ITCA_B' },
  { id: 'ol_atl_10', nome: 'Nicolò Pontrelli', classe: '5 ITIA_C' },
  { id: 'ol_atl_11', nome: 'Alessandro Fanelli', classe: '1A' },
  { id: 'ol_atl_12', nome: 'Gabriele Castellano', classe: '3 ITIA_C' },
  { id: 'ol_atl_13', nome: 'Andrea Pastore', classe: '2D' },
];

const OLIMPIADI_EXERCISES: {
  id: string;
  titolo: string;
  giorno: GiornoEvento;
  oraInizio: string;
  campo: string;
  note: string;
}[] = [
  {
    id: 'olimp_surgent_test',
    titolo: 'Surgent Test',
    giorno: 1,
    oraInizio: '09:30',
    campo: 'Palestra Centrale (Panetti / Pitagora)',
    note: 'Esercizio individuale (0–25 pt) + Bonus Tecnica (0–25 pt).',
  },
  {
    id: 'olimp_plank',
    titolo: 'Plank',
    giorno: 1,
    oraInizio: '10:30',
    campo: 'Palestra Centrale (Panetti / Pitagora)',
    note: 'Tenuta isocronica (0–25 pt) + Bonus Tecnica (0–25 pt).',
  },
  {
    id: 'olimp_funicella_30s',
    titolo: 'Funicella 30 sec',
    giorno: 2,
    oraInizio: '09:30',
    campo: 'Palestra Centrale (Panetti / Pitagora)',
    note: 'Salti in 30 secondi (0–25 pt) + Bonus Tecnica (0–25 pt).',
  },
  {
    id: 'olimp_piegamenti',
    titolo: 'Piegamenti',
    giorno: 2,
    oraInizio: '10:30',
    campo: 'Palestra Centrale (Panetti / Pitagora)',
    note: 'Ripetizioni tecniche (0–25 pt) + Bonus Tecnica (0–25 pt).',
  },
  {
    id: 'olimp_side_plank',
    titolo: 'Side Plank',
    giorno: 3,
    oraInizio: '09:30',
    campo: 'Palestra Centrale (Panetti / Pitagora)',
    note: 'Tenuta laterale (0–25 pt) + Bonus Tecnica (0–25 pt).',
  },
];

export const OFFICIAL_OLIMPIADI_GARE: GaraOlimpiadi[] = OLIMPIADI_EXERCISES.map((ex) => ({
  id: ex.id,
  titolo: ex.titolo,
  giorno: ex.giorno,
  oraInizio: ex.oraInizio,
  campo: ex.campo,
  stato: 'in_programma',
  atleti: OLIMPIADI_ATHLETES.map((atl) => ({
    ...atl,
    punteggio: 0,
    punteggioBase: 0,
    bonusTecnica: 0,
    misura: '',
  })),
  vincitoreId: '',
  vincitoreNome: '',
  vincitoreClasse: '',
  note: ex.note,
  visibile: true,
  updatedBy: UPDATED_BY,
}));

interface CallupDef {
  studenteNome: string;
  classe: string;
  squadraNome: string;
  disciplina: AmbitoConvocazione;
  clausola: ClausolaConvocazione;
  campo: string;
  note: string;
  days: GiornoEvento[];
  tuttoIlGiorno: boolean;
  oraInizio?: string;
  oraFine?: string;
}

function slugifyId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const CALLUP_DEFS: CallupDef[] = [
  // ================= PALLAVOLO SEDE PANETTI (17, 18, 21/12 tutto il giorno) =================
  ...[
    { nome: 'Davide Chiapparino', classe: '4 ITIA_C' },
    { nome: 'Francesco Busco', classe: '5 ITIA_C' },
    { nome: 'Federico Piccinno', classe: '5 ITIA_C' },
    { nome: 'Francesco Morrone', classe: '4 ITIA_B' },
    { nome: 'Marco Lucchese', classe: '2C' },
  ].map(
    (s): CallupDef => ({
      studenteNome: s.nome,
      classe: s.classe,
      squadraNome: 'Arbitri Pallavolo Panetti',
      disciplina: 'Pallavolo',
      clausola: 'Arbitro',
      campo: 'Palestra Panetti',
      note: 'Arbitro Torneo di Pallavolo — Sede Panetti',
      days: [1, 2, 3],
      tuttoIlGiorno: true,
    })
  ),
  ...[
    { nome: 'Pietro Mastromarco', classe: '4 ITIA_C' },
    { nome: 'Fabrizio Silvestri', classe: '4 ITIA_B' },
    { nome: 'Flavio Rana', classe: '4 ITIA_C' },
  ].map(
    (s): CallupDef => ({
      studenteNome: s.nome,
      classe: s.classe,
      squadraNome: 'Guardalinee Pallavolo Panetti',
      disciplina: 'Pallavolo',
      clausola: 'Arbitro',
      campo: 'Palestra Panetti',
      note: 'Guardalinee Torneo di Pallavolo — Sede Panetti (turnazione arbitrale)',
      days: [1, 2, 3],
      tuttoIlGiorno: true,
    })
  ),
  ...[
    { nome: 'Michele Dilettuso', classe: '1H' },
    { nome: 'Pasquale Epifania', classe: '4 ITIA_B' },
  ].map(
    (s): CallupDef => ({
      studenteNome: s.nome,
      classe: s.classe,
      squadraNome: 'DJ & Musica Panetti',
      disciplina: 'Scuola Panetti',
      clausola: 'Gestore',
      campo: 'Sede Panetti',
      note: 'DJ — Addetto Musica Pallavolo Sede Panetti',
      days: [1, 2, 3],
      tuttoIlGiorno: true,
    })
  ),
  {
    studenteNome: 'Michelangelo Patano',
    classe: '5 ITIA_C',
    squadraNome: 'Fotografo Panetti',
    disciplina: 'Scuola Panetti',
    clausola: 'Gestore',
    campo: 'Sede Panetti',
    note: 'Fotografo ufficiale — Sede Panetti',
    days: [1, 2, 3],
    tuttoIlGiorno: true,
  },

  // ================= PALLAVOLO SEDE PITAGORA (17, 18, 21/12 tutto il giorno) =================
  ...[
    { nome: 'Nicole De Mola', classe: '4 ITCA_A' },
    { nome: 'Flavio Lavopa', classe: '4 ITCA_B' },
    { nome: 'Francesco Damato', classe: '5 ITCA_A' },
    { nome: 'Francesco Mondelli', classe: '5 ITCA_A' },
  ].map(
    (s): CallupDef => ({
      studenteNome: s.nome,
      classe: s.classe,
      squadraNome: 'Arbitri Pallavolo Pitagora',
      disciplina: 'Pallavolo',
      clausola: 'Arbitro',
      campo: 'Palestra Pitagora',
      note: 'Arbitro Torneo di Pallavolo — Sede Pitagora',
      days: [1, 2, 3],
      tuttoIlGiorno: true,
    })
  ),
  ...[
    { nome: 'Francesco Natale', classe: '2B' },
    { nome: 'Giorgia Caricola', classe: '3 ITCA_A' },
    { nome: 'Greta Fanelli', classe: '4 ITCA_A' },
  ].map(
    (s): CallupDef => ({
      studenteNome: s.nome,
      classe: s.classe,
      squadraNome: 'Guardalinee Pallavolo Pitagora',
      disciplina: 'Pallavolo',
      clausola: 'Arbitro',
      campo: 'Palestra Pitagora',
      note: 'Guardalinee Torneo di Pallavolo — Sede Pitagora (turnazione arbitrale)',
      days: [1, 2, 3],
      tuttoIlGiorno: true,
    })
  ),
  ...[
    { nome: 'Isabella Pacucci', classe: '4 ITCA_A' },
    { nome: 'Elena Palumbo', classe: '4 ITCA_B' },
  ].map(
    (s): CallupDef => ({
      studenteNome: s.nome,
      classe: s.classe,
      squadraNome: 'Fotografi Pitagora',
      disciplina: 'Scuola Pitagora',
      clausola: 'Gestore',
      campo: 'Sede Pitagora',
      note: 'Fotografo ufficiale — Sede Pitagora',
      days: [1, 2, 3],
      tuttoIlGiorno: true,
    })
  ),

  // ================= CALCIO (solo 17 e 18/12 — esterni esclusi) =================
  {
    studenteNome: 'Alessandro Carone',
    classe: '5 ITIA_C',
    squadraNome: 'Arbitro Calcio',
    disciplina: 'Calcio',
    clausola: 'Arbitro',
    campo: 'Campo Di Cagno Abbrescia',
    note: 'Arbitro Torneo di Calcio — Prima e Seconda Categoria (17–18/12)',
    days: [1, 2],
    tuttoIlGiorno: true,
  },

  // ================= PING PONG ARBITRI (17, 18, 21/12 tutto il giorno) =================
  ...[
    { nome: 'Matteo Montesano', classe: '3 ITIA_C' },
    { nome: 'Gabriele Petti', classe: '3 ITIA_C' },
  ].map(
    (s): CallupDef => ({
      studenteNome: s.nome,
      classe: s.classe,
      squadraNome: 'Arbitri Ping Pong Panetti',
      disciplina: 'Ping Pong',
      clausola: 'Arbitro',
      campo: 'Sede Panetti',
      note: 'Arbitro Torneo di Ping Pong — Sede Panetti',
      days: [1, 2, 3],
      tuttoIlGiorno: true,
    })
  ),
  {
    studenteNome: 'Nicola Latilla',
    classe: '4 ITCA_A',
    squadraNome: 'Arbitro Ping Pong Pitagora',
    disciplina: 'Ping Pong',
    clausola: 'Arbitro',
    campo: 'Sede Pitagora',
    note: 'Arbitro Torneo di Ping Pong — Sede Pitagora',
    days: [1, 2, 3],
    tuttoIlGiorno: true,
  },

  // ================= SCACCHI GESTORI (17, 18, 21/12 tutto il giorno) =================
  ...[
    { nome: 'Gianfranco Carone', classe: '2E' },
    { nome: 'Davide Mitarotonda', classe: '2E' },
  ].map(
    (s): CallupDef => ({
      studenteNome: s.nome,
      classe: s.classe,
      squadraNome: 'Gestori Scacchi Panetti',
      disciplina: 'Scacchi',
      clausola: 'Gestore',
      campo: 'Sede Panetti',
      note: 'Gestore Torneo di Scacchi — Sede Panetti',
      days: [1, 2, 3],
      tuttoIlGiorno: true,
    })
  ),
  {
    studenteNome: 'Gabriele Petroni',
    classe: '1M',
    squadraNome: 'Gestore Scacchi Pitagora',
    disciplina: 'Scacchi',
    clausola: 'Gestore',
    campo: 'Sede Pitagora',
    note: 'Gestore Torneo di Scacchi — Sede Pitagora',
    days: [1, 2, 3],
    tuttoIlGiorno: true,
  },

  // ================= OLIMPIADI GIUDICI (17, 18, 21/12 tutto il giorno) =================
  ...[
    { nome: 'Emanuele Scaramuzzi', classe: '4 ITIA_C' },
    { nome: 'Mattia Minerva', classe: '2H' },
  ].map(
    (s): CallupDef => ({
      studenteNome: s.nome,
      classe: s.classe,
      squadraNome: 'Giudici Olimpiadi Panetti',
      disciplina: 'Olimpiadi',
      clausola: 'Arbitro',
      campo: 'Sede Panetti',
      note: 'Giudice Olimpiadi di Scienze Motorie — Sede Panetti',
      days: [1, 2, 3],
      tuttoIlGiorno: true,
    })
  ),
  {
    studenteNome: 'Nicola Latilla',
    classe: '4 ITCA_A',
    squadraNome: 'Giudice Olimpiadi Pitagora',
    disciplina: 'Olimpiadi',
    clausola: 'Arbitro',
    campo: 'Sede Pitagora',
    note: 'Giudice Olimpiadi di Scienze Motorie — Sede Pitagora',
    days: [1, 2, 3],
    tuttoIlGiorno: true,
  },

  // ================= CINEFORUM IN CLASSE GESTORI (17, 18, 21/12 tutto il giorno) =================
  ...[
    { nome: 'Francesco Iacobbe', classe: '2H' },
    { nome: 'Gabriele Maffei', classe: '4 ITIA_B' },
  ].map(
    (s): CallupDef => ({
      studenteNome: s.nome,
      classe: s.classe,
      squadraNome: 'Gestori Cineforum in Classe Panetti',
      disciplina: 'Scuola Panetti',
      clausola: 'Gestore',
      campo: 'Cineforum in Classe · Sede Panetti',
      note: 'Gestore Cineforum in Classe — Supporto collegamento film in classe (Sede Panetti)',
      days: [1, 2, 3],
      tuttoIlGiorno: true,
    })
  ),
  {
    studenteNome: 'Marco Murolo',
    classe: '2B',
    squadraNome: 'Gestore Cineforum in Classe Pitagora',
    disciplina: 'Scuola Pitagora',
    clausola: 'Gestore',
    campo: 'Cineforum in Classe · Sede Pitagora',
    note: 'Gestore Cineforum in Classe — Supporto collegamento film in classe (Sede Pitagora)',
    days: [1, 2, 3],
    tuttoIlGiorno: true,
  },

  // ================= SERVIZIO D'ORDINE & RAPPRESENTANTI DI CAGNO (17 e 18/12) =================
  {
    studenteNome: 'Pietro Sassanelli',
    classe: '4 ITET',
    squadraNome: "Servizio d'Ordine Di Cagno",
    disciplina: 'Campo Di Cagno Abbrescia',
    clausola: 'CapoSdO',
    campo: 'Campo Di Cagno Abbrescia',
    note: "Capo S.d.O. — Campo Di Cagno Abbrescia (17–18/12)",
    days: [1, 2],
    tuttoIlGiorno: true,
  },
  {
    studenteNome: 'Ignazio Pontrelli',
    classe: '5 ITET',
    squadraNome: "Servizio d'Ordine Di Cagno",
    disciplina: 'Campo Di Cagno Abbrescia',
    clausola: 'SdO',
    campo: 'Campo Di Cagno Abbrescia',
    note: "S.d.O. — Campo Di Cagno Abbrescia (solo 17/12)",
    days: [1],
    tuttoIlGiorno: true,
  },
  {
    studenteNome: 'Biagio Bavaro',
    classe: '5 ITET',
    squadraNome: "Servizio d'Ordine Di Cagno",
    disciplina: 'Campo Di Cagno Abbrescia',
    clausola: 'SdO',
    campo: 'Campo Di Cagno Abbrescia',
    note: "S.d.O. — Campo Di Cagno Abbrescia (solo 17/12)",
    days: [1],
    tuttoIlGiorno: true,
  },
  ...[
    { nome: 'Antonio Bellè', classe: '4 ITET' },
    { nome: 'Michele Stragapede', classe: '4 ITET' },
    { nome: 'Francesco De Renzio', classe: '2L' },
    { nome: 'Luca Serini', classe: '2H' },
    { nome: 'Vito Tricarico', classe: '3 ITET_A' },
    { nome: 'Mirko Carone', classe: '3 ITET_A' },
    { nome: 'Pietro Pezzarossa', classe: '2C' },
    { nome: 'Giuseppe Caputo', classe: '3 ITIA_C' },
    { nome: 'Gabriele Catacchio', classe: '3 ITET_A' },
    { nome: 'Francesco Calia', classe: '3 ITIA_A' },
  ].map(
    (s): CallupDef => ({
      studenteNome: s.nome,
      classe: s.classe,
      squadraNome: "Servizio d'Ordine Di Cagno",
      disciplina: 'Campo Di Cagno Abbrescia',
      clausola: 'SdO',
      campo: 'Campo Di Cagno Abbrescia',
      note: "Servizio d'Ordine — Campo Di Cagno Abbrescia (17–18/12)",
      days: [1, 2],
      tuttoIlGiorno: true,
    })
  ),
  {
    studenteNome: 'Giulia Liseno',
    classe: '4 ITET',
    squadraNome: "Rappresentante d'Istituto",
    disciplina: 'Campo Di Cagno Abbrescia',
    clausola: 'Rappresentante di Istituto',
    campo: 'Campo Di Cagno Abbrescia',
    note: "Rappresentante d'Istituto al Campo Di Cagno Abbrescia (solo 17/12)",
    days: [1],
    tuttoIlGiorno: true,
  },
  {
    studenteNome: 'Danilo Diliso',
    classe: '4 ITIA_B',
    squadraNome: "Rappresentante d'Istituto",
    disciplina: 'Campo Di Cagno Abbrescia',
    clausola: 'Rappresentante di Istituto',
    campo: 'Campo Di Cagno Abbrescia',
    note: "Rappresentante d'Istituto al Campo Di Cagno Abbrescia (solo 18/12)",
    days: [2],
    tuttoIlGiorno: true,
  },
  {
    studenteNome: 'Davide Chiapparino',
    classe: '4 ITIA_C',
    squadraNome: "Rappresentante d'Istituto",
    disciplina: 'Scuola Panetti',
    clausola: 'Rappresentante di Istituto',
    campo: 'Sede Panetti',
    note: "Rappresentante d'Istituto — Sede Panetti (17–18–21/12)",
    days: [1, 2, 3],
    tuttoIlGiorno: true,
  },
  {
    studenteNome: 'Fabiana Lobefaro',
    classe: '4 ITCA_B',
    squadraNome: "Rappresentante d'Istituto",
    disciplina: 'Scuola Pitagora',
    clausola: 'Rappresentante di Istituto',
    campo: 'Sede Pitagora',
    note: "Rappresentante d'Istituto — Sede Pitagora (17–18–21/12)",
    days: [1, 2, 3],
    tuttoIlGiorno: true,
  },

  // ================= NEXGEN AI - CERNOBBIO (tutte le 6 Quarte Panetti) =================
  ...(
    [
      { classe: '4 ITCM', giorno: 1 as GiornoEvento, tuttoIlGiorno: false, oraInizio: '09:50', oraFine: '10:50' },
      { classe: '4 ITEC', giorno: 3 as GiornoEvento, tuttoIlGiorno: true, oraInizio: '08:00', oraFine: '14:20' },
      { classe: '4 ITET', giorno: 3 as GiornoEvento, tuttoIlGiorno: true, oraInizio: '08:00', oraFine: '14:20' },
      { classe: '4 ITIA_A', giorno: 3 as GiornoEvento, tuttoIlGiorno: true, oraInizio: '08:00', oraFine: '14:20' },
      { classe: '4 ITIA_B', giorno: 3 as GiornoEvento, tuttoIlGiorno: true, oraInizio: '08:00', oraFine: '14:20' },
      { classe: '4 ITIA_C', giorno: 3 as GiornoEvento, tuttoIlGiorno: true, oraInizio: '08:00', oraFine: '14:20' },
    ] as const
  ).flatMap((slot) =>
    ['Stefania Lazzo', 'Ashlyn Abanico', 'Mauro Tangari'].map(
      (nome): CallupDef => ({
        studenteNome: nome,
        classe: slot.classe,
        squadraNome: 'Nexgen AI - Cernobbio',
        disciplina: 'Scuola Panetti',
        clausola: 'Gestore',
        campo: `Aula ${slot.classe} · Sede Panetti`,
        note: `Relatore gruppo Nexgen AI - Cernobbio (presentazione nelle Quarte Panetti · ${slot.classe})`,
        days: [slot.giorno],
        tuttoIlGiorno: slot.tuttoIlGiorno,
        oraInizio: slot.oraInizio,
        oraFine: slot.oraFine,
      })
    )
  ),
];

function normStudentKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function studentTokenPairs(value: string): string[] {
  const tokens = normStudentKey(value).split(' ').filter(Boolean);
  if (tokens.length === 0) return [];
  if (tokens.length === 1) return [tokens[0]];
  const firstLast = `${tokens[0]} ${tokens[tokens.length - 1]}`;
  const lastFirst = `${tokens[tokens.length - 1]} ${tokens[0]}`;
  return firstLast === lastFirst ? [firstLast] : [firstLast, lastFirst];
}

function isPrimaCategoriaClasse(classe: string): boolean {
  return /^[123]/.test(classe.trim());
}

const CALCIO_DAY_BY_CLASS_KEY = new Map<string, GiornoEvento>();
const CALCIO_DAY_BY_GLOBAL_NAME = new Map<string, GiornoEvento>();

for (const team of OFFICIAL_DISTINTE_SQUADRE) {
  if (team.disciplina !== 'Calcio') continue;
  const calcioDay: GiornoEvento = isPrimaCategoriaClasse(team.classe) ? 2 : 1;
  const classUpper = team.classe.trim().toUpperCase();
  for (const rawName of [team.capitano, ...team.membri]) {
    const clean = rawName.trim();
    const low = clean.toLowerCase();
    if (clean.length < 2 || low === 'non presente nel modulo' || low === 'da definire') continue;
    const norm = normStudentKey(clean);
    CALCIO_DAY_BY_CLASS_KEY.set(`${classUpper}::${norm}`, calcioDay);
    CALCIO_DAY_BY_GLOBAL_NAME.set(norm, calcioDay);
    for (const pair of studentTokenPairs(clean)) {
      CALCIO_DAY_BY_CLASS_KEY.set(`${classUpper}::${pair}`, calcioDay);
    }
  }
}

export function getCalcioDayForStudent(classe: string, nome: string): GiornoEvento | null {
  const classUpper = classe.trim().toUpperCase();
  const norm = normStudentKey(nome);
  const direct = CALCIO_DAY_BY_CLASS_KEY.get(`${classUpper}::${norm}`);
  if (direct) return direct;
  for (const pair of studentTokenPairs(nome)) {
    const byPair = CALCIO_DAY_BY_CLASS_KEY.get(`${classUpper}::${pair}`);
    if (byPair) return byPair;
  }
  // Fallback per casi con classe trascritta diversa in distinta (es. Sante Ruggiero 3 ITCA_A vs 4 ITCA_A Calcio)
  return CALCIO_DAY_BY_GLOBAL_NAME.get(norm) ?? null;
}

function buildAllParticipantTournamentCallups(): ConvocazioneTorneo[] {
  const result: ConvocazioneTorneo[] = [];
  const seenIds = new Set<string>();

  const pushCallup = (conv: ConvocazioneTorneo) => {
    if (seenIds.has(conv.id)) return;
    seenIds.add(conv.id);
    result.push(conv);
  };

  for (const team of OFFICIAL_DISTINTE_SQUADRE) {
    const isCalcio = team.disciplina === 'Calcio';
    const isPallavolo = team.disciplina === 'Pallavolo';
    const isPingPong = team.disciplina === 'Ping Pong';
    const isTeamSport = isCalcio || isPallavolo;
    const isCat1 = isPrimaCategoriaClasse(team.classe);
    const sede = getSedeForClasse(team.classe);
    const squadraLabel = isTeamSport ? team.nomeSquadra : team.disciplina;

    const seenPlayers = new Set<string>();
    const roster: { nome: string; isCaptain: boolean }[] = [];

    const addPlayer = (rawName: string, isCaptain: boolean) => {
      const clean = rawName.trim().slice(0, 120);
      const low = clean.toLowerCase();
      if (clean.length < 2 || low === 'non presente nel modulo' || low === 'da definire') {
        return;
      }
      if (seenPlayers.has(low)) return;
      seenPlayers.add(low);
      roster.push({ nome: clean, isCaptain });
    };

    addPlayer(team.capitano, isTeamSport);
    for (const member of team.membri) {
      addPlayer(member, false);
    }

    for (const player of roster) {
      const calcioDay = getCalcioDayForStudent(team.classe, player.nome);
      let candidateDays: GiornoEvento[];

      if (isCalcio) {
        // I Categoria (1ª-2ª-3ª) gioca il 18/12 (Giorno 2); II Categoria (4ª-5ª) gioca il 17/12 (Giorno 1). Tutto il giorno fuori sede.
        candidateDays = [isCat1 ? 2 : 1];
      } else if (isPallavolo) {
        // I Categoria Pallavolo: Giorno 1 + Giorno 3 (mai G2); II Categoria Pallavolo: Giorno 2 + Giorno 3 (mai G1).
        candidateDays = isCat1 ? [1, 3] : [2, 3];
      } else if (isPingPong && sede === 'Panetti') {
        // Ping Pong Panetti segue i tabelloni di categoria: I Cat G1+G3, II Cat G2+G3
        candidateDays = isCat1 ? [1, 3] : [2, 3];
      } else {
        // Ping Pong Pitagora (Cat. Unica) e Scacchi possono svolgersi su G1, G2, G3
        candidateDays = [1, 2, 3];
      }

      // Chi sta al Calcio sta fuori sede tutto il giorno: nessun'altra convocazione torneo nel proprio giorno di Calcio
      const finalDays = isCalcio
        ? candidateDays
        : candidateDays.filter((d) => d !== calcioDay);

      for (const giorno of finalDays) {
        let note = player.isCaptain ? 'Capitano' : '';
        if (!isCalcio && isPallavolo && giorno === 3) {
          const isPitagoraGirone = sede === 'Pitagora' && !isCat1;
          const phaseLabel = isPitagoraGirone ? 'Girone · Ultimo turno' : 'Fasi finali (solo qualificate)';
          note = player.isCaptain ? `Capitano · ${phaseLabel}` : phaseLabel;
        }

        pushCallup({
          id: `conv_torneo_${slugifyId(team.disciplina)}_${slugifyId(team.classe)}_${slugifyId(player.nome)}_g${giorno}`,
          studenteNome: player.nome,
          classe: team.classe,
          squadraNome: squadraLabel,
          disciplina: team.disciplina,
          clausola: 'Torneo',
          note,
          giorno,
          oraInizio: isCalcio ? '08:00' : team.oraInizioDefault || '08:00',
          oraFine: getDefaultEndTimeForDay(giorno),
          tuttoIlGiorno: isCalcio,
          campo: isCalcio ? 'Campo Di Cagno Abbrescia' : team.campoDefault,
          visibile: true,
          updatedBy: UPDATED_BY,
        });
      }
    }
  }

  // Aggiunta partecipante Scacchi presente in tabellone ufficiale (2C: Calcio Giorno 2 -> Scacchi solo G1 e G3)
  const cutrignelliCalcioDay = getCalcioDayForStudent('2C', 'Alessandro Cutrignelli');
  for (const giorno of ([1, 2, 3] as const).filter((d) => d !== cutrignelliCalcioDay)) {
    pushCallup({
      id: `conv_torneo_scacchi_2c_alessandro_cutrignelli_g${giorno}`,
      studenteNome: 'Alessandro Cutrignelli',
      classe: '2C',
      squadraNome: 'Scacchi',
      disciplina: 'Scacchi',
      clausola: 'Torneo',
      note: '',
      giorno,
      oraInizio: '08:00',
      oraFine: getDefaultEndTimeForDay(giorno),
      tuttoIlGiorno: false,
      campo: 'Sede Panetti',
      visibile: true,
      updatedBy: UPDATED_BY,
    });
  }

  // Atleti partecipanti alle Olimpiadi di Scienze Motorie (esclusi nel giorno in cui sono convocati al Calcio)
  const olimpiadiSlots: {
    giorno: GiornoEvento;
    oraInizio: string;
    oraFine: string;
    note: string;
  }[] = [
    { giorno: 1, oraInizio: '09:30', oraFine: '11:30', note: 'Surgent Test · Plank' },
    { giorno: 2, oraInizio: '09:30', oraFine: '11:30', note: 'Funicella 30 sec · Piegamenti' },
    { giorno: 3, oraInizio: '09:30', oraFine: '10:30', note: 'Side Plank' },
  ];

  for (const atl of OLIMPIADI_ATHLETES) {
    const sede = getSedeForClasse(atl.classe);
    const campo = sede === 'Pitagora' ? 'Palestra Pitagora' : 'Palestra Panetti';
    const calcioDay = getCalcioDayForStudent(atl.classe, atl.nome);
    for (const slot of olimpiadiSlots) {
      if (slot.giorno === calcioDay) continue;
      pushCallup({
        id: `conv_torneo_olimpiadi_${slugifyId(atl.classe)}_${slugifyId(atl.nome)}_g${slot.giorno}`,
        studenteNome: atl.nome,
        classe: atl.classe,
        squadraNome: 'Olimpiadi',
        disciplina: 'Olimpiadi',
        clausola: 'Torneo',
        note: slot.note,
        giorno: slot.giorno,
        oraInizio: slot.oraInizio,
        oraFine: slot.oraFine,
        tuttoIlGiorno: false,
        campo,
        visibile: true,
        updatedBy: UPDATED_BY,
      });
    }
  }

  return result;
}

const ROLE_CONVOCAZIONI: ConvocazioneTorneo[] = CALLUP_DEFS.flatMap((def) =>
  def.days.map((giorno) => ({
    id: `conv_${slugifyId(def.disciplina)}_${slugifyId(def.classe)}_${slugifyId(def.studenteNome)}_g${giorno}`,
    studenteNome: def.studenteNome,
    classe: def.classe,
    squadraNome: def.squadraNome,
    disciplina: def.disciplina,
    clausola: def.clausola,
    note: def.note,
    giorno,
    oraInizio: def.tuttoIlGiorno ? '08:00' : def.oraInizio || '08:00',
    oraFine: def.tuttoIlGiorno
      ? getDefaultEndTimeForDay(giorno)
      : def.oraFine || getDefaultEndTimeForDay(giorno),
    tuttoIlGiorno: def.tuttoIlGiorno,
    campo: def.campo,
    visibile: true,
    updatedBy: UPDATED_BY,
  }))
);

export const OFFICIAL_CONVOCAZIONI: ConvocazioneTorneo[] = [
  ...ROLE_CONVOCAZIONI,
  ...buildAllParticipantTournamentCallups(),
];
