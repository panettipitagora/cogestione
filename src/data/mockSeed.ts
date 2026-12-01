import type {
  AttivitaClasse,
  ConvocazioneTorneo,
  DemoPresetId,
  GaraOlimpiadi,
  ImpostazioniEvento,
  PartitaTorneo,
  PreRole,
  SegnalazioneDocente,
  SquadraTorneo,
  TabelloneTorneo,
  UserProfile,
} from '../types';
import { OFFICIAL_DISTINTE_SQUADRE } from './distinteSeed';

export const DEMO_USERS_SEED: UserProfile[] = [
  {
    uid: 'demo-staff-danilo',
    email: 'diliso.danilo@panettipitagora.edu.it',
    displayName: 'Danilo Diliso',
    role: 'studente',
    sede: 'Panetti',
    classe: '5 ITIA_A',
    isStaff: true,
    arbitroTornei: [],
  },
  {
    uid: 'demo-studente-4itia',
    email: 'mario.rossi@panettipitagora.edu.it',
    displayName: 'Mario Rossi',
    role: 'studente',
    sede: 'Panetti',
    classe: '4 ITIA_A',
    isStaff: false,
    arbitroTornei: [],
  },
  {
    uid: 'demo-studente-onboarding',
    email: 'nuovo.studente@panettipitagora.edu.it',
    displayName: 'Chiara Verdi',
    role: 'studente',
    sede: '',
    classe: '',
    isStaff: false,
    arbitroTornei: [],
  },
  {
    uid: 'demo-docente-bonatesta',
    email: 'monica.bonatesta@panettipitagora.edu.it',
    displayName: 'Monica Elena Bonatesta',
    role: 'docente',
    sede: 'Panetti',
    classe: '',
    isStaff: false,
    arbitroTornei: [],
  },
  {
    uid: 'demo-arbitro-pallavolo',
    email: 'arbitro.tornei@panettipitagora.edu.it',
    displayName: 'Marco Neri',
    role: 'studente',
    sede: 'Pitagora',
    classe: '5 ITCA_A',
    isStaff: false,
    arbitroTornei: ['Pallavolo', 'Ping Pong'],
  },
];

export const DEMO_PRESET_MAP: Record<DemoPresetId, UserProfile> = {
  studente_attivo: DEMO_USERS_SEED[1],
  studente_onboarding: DEMO_USERS_SEED[2],
  docente: DEMO_USERS_SEED[3],
  arbitro_pallavolo: DEMO_USERS_SEED[4],
  staff_admin: DEMO_USERS_SEED[0],
};

export const INITIAL_IMPOSTAZIONI: ImpostazioniEvento = {
  bannerAttivo: true,
  bannerTitolo: 'Aggiornamento Campi Giorno 1',
  bannerTesto:
    'Le sfide di Pallavolo del mattino si svolgono regolarmente in Palestra Centrale. Presentarsi 10 minuti prima al tavolo arbitri.',
  bannerLivello: 'urgente',
  regolamentoPdfUrl:
    'https://www.panettipitagora.edu.it/documenti/regolamento-tre-giorni-encore.pdf',
  giornoEvento: 1,
  cineforumDriveUrl: 'https://drive.google.com',
  demoAbilitate: 0,
  updatedBy: 'Staff Lista 1 EN-CORE',
};

export const INITIAL_ATTIVITA_CLASSI: AttivitaClasse[] = [
  {
    id: 'att_01',
    giorno: 1,
    oraInizio: '08:30',
    oraFine: '10:00',
    titolo: 'Assemblea di Apertura — Tre Giorni di Cultura e Sport',
    tipoAttivita: 'Assemblea',
    luogo: 'Auditorium Centrale',
    note: 'Presentazione ufficiale Lista 1 EN-CORE, ospiti istituzionali e consegna pass squadra.',
    classi: ['4 ITIA_A', '4 ITIA_B', '4 ITIA_C', '5 ITIA_A', '5 ITIA_B', '5 ITCM'],
    visibile: true,
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
  {
    id: 'att_02',
    giorno: 1,
    oraInizio: '10:15',
    oraFine: '12:00',
    titolo: 'Workshop Cybersecurity & AI Etica nel Quotidiano',
    tipoAttivita: 'Laboratorio',
    luogo: 'Laboratorio Informatica 2',
    note: 'Intervento con ex-studenti dell’indirizzo Informatica e Telecomunicazioni.',
    classi: ['3 ITIA_A', '3 ITIA_B', '4 ITIA_A', '4 ITIA_B', '5 ITIA_A'],
    visibile: true,
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
  {
    id: 'att_03',
    giorno: 1,
    oraInizio: '12:15',
    oraFine: '13:30',
    titolo: 'Cineforum & Dibattito: Sport, Inclusione e Territorio',
    tipoAttivita: 'Cineforum',
    luogo: 'Aula Magna',
    note: 'Proiezione cortometraggio e confronto moderato dai Rappresentanti d’Istituto.',
    classi: ['1A', '1B', '1C', '2A', '2B', '4 ITIA_A'],
    visibile: true,
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
  {
    id: 'att_04',
    giorno: 2,
    oraInizio: '08:45',
    oraFine: '10:45',
    titolo: 'Laboratorio di Robotica & Automazione Sostenibile',
    tipoAttivita: 'Laboratorio',
    luogo: 'Officina Meccatronica B',
    note: 'Dimostrazioni pratiche con prototipi realizzati dalle classi quarte e quinte.',
    classi: ['4 ITIA_A', '4 ITCM', '4 ITEC', '5 ITCM', '5 ITEC'],
    visibile: true,
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
  {
    id: 'att_05',
    giorno: 2,
    oraInizio: '11:00',
    oraFine: '13:00',
    titolo: 'Incontro con l’Autore: Scrittura Contemporanea e Giornalismo',
    tipoAttivita: 'Conferenza',
    luogo: 'Biblioteca d’Istituto',
    note: 'Domande aperte degli studenti e laboratorio di cronaca sportiva.',
    classi: ['1A', '2A', '3 ITCA_A', '4 ITIA_A', '4 ITET'],
    visibile: true,
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
  {
    id: 'att_06',
    giorno: 3,
    oraInizio: '09:00',
    oraFine: '11:00',
    titolo: 'Talk Orientamento Universitario & Startup Giovanili',
    tipoAttivita: 'Orientamento',
    luogo: 'Auditorium Centrale',
    note: 'Testimonianze di imprenditori locali e orientamento post-diploma.',
    classi: ['4 ITIA_A', '4 ITIA_B', '5 ITCA_A', '5 ITIA_A', '5 ITIA_B', '5 ITIA_C'],
    visibile: true,
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
  {
    id: 'att_07',
    giorno: 3,
    oraInizio: '11:30',
    oraFine: '13:30',
    titolo: 'Cerimonia di Premiazione & Chiusura EN-CORE',
    tipoAttivita: 'Premiazione',
    luogo: 'Cortile Centrale / Palestra',
    note: 'Consegna trofei per Calcio, Pallavolo, Ping Pong, Scacchi e Olimpiadi d’Istituto.',
    classi: [
      '1A', '1B', '2A', '2B', '3 ITIA_A', '4 ITIA_A', '4 ITIA_B', '5 ITCA_A', '5 ITCM', '5 ITIA_A',
    ],
    visibile: true,
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
];

export const INITIAL_CONVOCAZIONI: ConvocazioneTorneo[] = [];

export const INITIAL_OLIMPIADI_GARE: GaraOlimpiadi[] = [
  {
    id: 'olimp_01',
    titolo: 'Corsa 100m — Finale Individuale',
    giorno: 1,
    oraInizio: '10:30',
    campo: 'Pista Esterna',
    stato: 'live',
    atleti: [
      { id: 'atl_1', nome: 'Davide Marchetti', classe: '5 ITIA_B', punteggio: 98, misura: '11.42 s' },
      { id: 'atl_2', nome: 'Chiara Bellini', classe: '4 ITIA_A', punteggio: 92, misura: '11.68 s' },
      { id: 'atl_3', nome: 'Lorenzo Testa', classe: '3 ITCA_A', punteggio: 86, misura: '11.95 s' },
    ],
    vincitoreId: '',
    vincitoreNome: '',
    vincitoreClasse: '',
    note: 'Batteria finale individuale — vince il miglior punteggio singolo.',
    visibile: true,
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
  {
    id: 'olimp_02',
    titolo: 'Salto in Lungo Individuale',
    giorno: 2,
    oraInizio: '09:45',
    campo: 'Pedana Cortile Centrale',
    stato: 'conclusa',
    atleti: [
      { id: 'atl_4', nome: 'Matteo Vitale', classe: '4 ITIA_B', punteggio: 100, misura: '5.84 m' },
      { id: 'atl_5', nome: 'Elena Pace', classe: '2B', punteggio: 88, misura: '5.41 m' },
      { id: 'atl_6', nome: 'Andrea Serra', classe: '5 ITCM', punteggio: 82, misura: '5.22 m' },
    ],
    vincitoreId: 'atl_4',
    vincitoreNome: 'Matteo Vitale',
    vincitoreClasse: '4 ITIA_B',
    note: 'Tre salti per ogni studente — vittoria individuale.',
    visibile: true,
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
];

export const INITIAL_PRE_ROLES: PreRole[] = [
  {
    email: 'liseno.giulia@panettipitagora.edu.it',
    isStaff: true,
    arbitroTornei: [],
    forcedRole: 'studente',
    sedeOverride: 'Pitagora',
    classeOverride: '5 ITCA_A',
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
  {
    email: 'lobefaro.fabiana@panettipitagora.edu.it',
    isStaff: true,
    arbitroTornei: [],
    forcedRole: 'studente',
    sedeOverride: 'Panetti',
    classeOverride: '5 ITET',
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
  {
    email: 'chiapparino.davide@panettipitagora.edu.it',
    isStaff: true,
    arbitroTornei: [],
    forcedRole: 'studente',
    sedeOverride: 'Panetti',
    classeOverride: '5 ITIA_A',
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
];

export const INITIAL_SEGNALAZIONI: SegnalazioneDocente[] = [
  {
    id: 'seg_01',
    uid: 'demo-docente-pending',
    email: 'f.avellis@panettipitagora.edu.it',
    displayName: 'Francesco Avellis',
    note: 'Account istituzionale con iniziale puntata anziché nome completo.',
    stato: 'aperta',
    createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
  },
];

export const INITIAL_SQUADRE: SquadraTorneo[] = OFFICIAL_DISTINTE_SQUADRE;

export const INITIAL_TABELLONI: TabelloneTorneo[] = [];

export const INITIAL_PARTITE: PartitaTorneo[] = [];
