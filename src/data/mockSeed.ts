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
import { OFFICIAL_BRACKET_PARTITE, OFFICIAL_TABELLONI } from './officialBracketsSeed';
import { OFFICIAL_CALENDARS_ATTIVITA } from './officialCalendars';
import { OFFICIAL_CONVOCAZIONI, OFFICIAL_OLIMPIADI_GARE } from './officialEventsSeed';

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
    classe: '1C',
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
  cineforumDriveUrl:
    'https://drive.google.com/drive/folders/1EfwH9-OzzN4CNyP3mF-sR1cLDyyxhVlP',
  demoAbilitate: 0,
  updatedBy: 'Staff Lista 1 EN-CORE',
};

export const INITIAL_ATTIVITA_CLASSI: AttivitaClasse[] = OFFICIAL_CALENDARS_ATTIVITA;

export const INITIAL_CONVOCAZIONI: ConvocazioneTorneo[] = OFFICIAL_CONVOCAZIONI;

export const INITIAL_OLIMPIADI_GARE: GaraOlimpiadi[] = OFFICIAL_OLIMPIADI_GARE;

export const INITIAL_PRE_ROLES: PreRole[] = [
  {
    email: 'liseno.giulia@panettipitagora.edu.it',
    isStaff: true,
    arbitroTornei: [],
    forcedRole: 'studente',
    sedeOverride: 'Panetti',
    classeOverride: '4 ITET',
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
  {
    email: 'lobefaro.fabiana@panettipitagora.edu.it',
    isStaff: true,
    arbitroTornei: [],
    forcedRole: 'studente',
    sedeOverride: 'Pitagora',
    classeOverride: '4 ITCA_B',
    updatedBy: 'diliso.danilo@panettipitagora.edu.it',
  },
  {
    email: 'chiapparino.davide@panettipitagora.edu.it',
    isStaff: true,
    arbitroTornei: [],
    forcedRole: 'studente',
    sedeOverride: 'Panetti',
    classeOverride: '4 ITIA_C',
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

export const INITIAL_TABELLONI: TabelloneTorneo[] = OFFICIAL_TABELLONI;

export const INITIAL_PARTITE: PartitaTorneo[] = OFFICIAL_BRACKET_PARTITE;
