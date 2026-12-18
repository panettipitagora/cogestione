export type Disciplina =
  | 'Calcio'
  | 'Pallavolo'
  | 'Ping Pong'
  | 'Scacchi'
  | 'Olimpiadi';

export type SedeConvocazioneExtra =
  | 'Scuola Panetti'
  | 'Scuola Pitagora'
  | 'Campo Di Cagno Abbrescia';

export type AmbitoConvocazione = Disciplina | SedeConvocazioneExtra;

export type UserRole = 'studente' | 'docente';

export type MatchStatus = 'in_programma' | 'live' | 'conclusa';

export type SedeIstituto = 'Panetti' | 'Pitagora';

export type GiornoEvento = 1 | 2 | 3;

export type StatoEvento = 0 | 1 | 2 | 3 | 4;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  sede?: '' | SedeIstituto;
  classe: string;
  isStaff: boolean;
  arbitroTornei: Disciplina[];
  createdAt?: string;
  updatedAt?: string;
}

export interface PreRole {
  email: string;
  isStaff: boolean;
  arbitroTornei: Disciplina[];
  forcedRole?: '' | UserRole;
  sedeOverride?: '' | SedeIstituto;
  classeOverride?: string;
  updatedBy: string;
  updatedAt?: string;
}

export interface DocenteRecord {
  id: string;
  rawName: string;
  displayName: string;
  aliases: string[];
  active: boolean;
  createdAt?: string;
}

export interface AttivitaClasse {
  id: string;
  giorno: GiornoEvento;
  oraInizio: string;
  oraFine: string;
  titolo: string;
  tipoAttivita?: string;
  colore?: string;
  luogo: string;
  note?: string;
  classi: string[];
  visibile: boolean;
  updatedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type ClausolaConvocazione =
  | ''
  | 'Torneo'
  | 'Rappresentante di Istituto'
  | 'Gestore'
  | 'Arbitro'
  | 'CapoSdO'
  | 'SdO';

export interface ConvocazioneTorneo {
  id: string;
  studenteNome: string;
  classe: string;
  squadraNome: string;
  disciplina: AmbitoConvocazione;
  clausola?: ClausolaConvocazione;
  note?: string;
  giorno: GiornoEvento;
  oraInizio: string;
  oraFine: string;
  tuttoIlGiorno?: boolean;
  campo: string;
  visibile: boolean;
  updatedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface VolleySetScore {
  a: number;
  b: number;
}

export interface PartitaTorneo {
  id: string;
  disciplina: Disciplina;
  giorno: GiornoEvento;
  fase: string;
  oraInizio: string;
  campo: string;
  squadraA: string;
  classeA: string;
  squadraB: string;
  classeB: string;
  punteggioA: number;
  punteggioB: number;
  sets?: VolleySetScore[];
  setCorrente?: number;
  stato: MatchStatus;
  note?: string;
  tabelloneId?: string;
  tabelloneNodeId?: string;
  tabelloneTitolo?: string;
  visibile: boolean;
  updatedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AtletaOlimpiadi {
  id: string;
  nome: string;
  classe: string;
  punteggio: number;
  punteggioBase?: number;
  bonusTecnica?: number;
  misura?: string;
}

export interface GaraOlimpiadi {
  id: string;
  titolo: string;
  giorno: GiornoEvento;
  oraInizio: string;
  campo: string;
  stato: MatchStatus;
  atleti: AtletaOlimpiadi[];
  vincitoreId?: string;
  vincitoreNome: string;
  vincitoreClasse: string;
  note?: string;
  visibile: boolean;
  updatedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ImpostazioniEvento {
  bannerAttivo: boolean;
  bannerTitolo: string;
  bannerTesto: string;
  bannerLivello: 'info' | 'urgente';
  regolamentoPdfUrl: string;
  giornoEvento?: StatoEvento;
  cineforumDriveUrl?: string;
  demoAbilitate?: 0 | 1;
  updatedBy: string;
  updatedAt?: string;
}

export interface SegnalazioneDocente {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  note: string;
  stato: 'aperta' | 'risolta';
  createdAt?: string;
}

export interface SquadraTorneo {
  id: string;
  disciplina: Disciplina;
  nomeSquadra: string;
  classe: string;
  capitano: string;
  membri: string[];
  giornoDefault: GiornoEvento;
  oraInizioDefault: string;
  oraFineDefault: string;
  campoDefault: string;
  convocazioniGenerate?: boolean;
  visibile: boolean;
  updatedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BracketSlot {
  teamId?: string;
  squadraNome: string;
  classe: string;
  isBye?: boolean;
}

export interface BracketMatchNode {
  id: string;
  roundIndex: number;
  matchIndex: number;
  fase: string;
  slotA: BracketSlot;
  slotB: BracketSlot;
  punteggioA: number;
  punteggioB: number;
  winnerSlot?: '' | 'A' | 'B' | 'DRAW';
  nextNodeId?: string;
  nextSlotSide?: 'slotA' | 'slotB';
  stato: MatchStatus;
  giorno?: GiornoEvento;
  oraInizio?: string;
  campo?: string;
}

export type FasciaClassi = '' | '1-3' | '4-5';

export interface TabelloneTorneo {
  id: string;
  disciplina: Disciplina;
  titolo?: string;
  sede?: '' | SedeIstituto;
  fascia?: FasciaClassi;
  formato?: 'eliminazione' | 'girone';
  roundRobinMode?: '' | 'pallavolo' | 'scacchi';
  totalTeams: number;
  bracketSize: number;
  nodes: BracketMatchNode[];
  visibile: boolean;
  updatedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type LimBroadcastTarget =
  | 'all'
  | 'classi'
  | 'laboratori'
  | 'specific_classes';

export interface LimBroadcast {
  id: string;
  targetScope: LimBroadcastTarget;
  targetClasses: string[];
  suonoNonce: number;
  urgenzaAttiva: boolean;
  urgenzaTitolo: string;
  urgenzaTesto: string;
  visibile: boolean;
  updatedBy: string;
  updatedAt?: string;
}

export type ActiveView =
  | 'dashboard'
  | 'arbitro'
  | 'staff';

export type DemoPresetId =
  | 'studente_onboarding'
  | 'studente_attivo'
  | 'docente'
  | 'arbitro_pallavolo'
  | 'staff_admin';
