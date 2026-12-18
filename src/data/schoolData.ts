import type {
  AmbitoConvocazione,
  Disciplina,
  GiornoEvento,
  SedeConvocazioneExtra,
  SedeIstituto,
} from '../types';

export const SCHOOL_DOMAIN = 'panettipitagora.edu.it';
export const SUPER_ADMIN_EMAIL = 'diliso.danilo@panettipitagora.edu.it';

export const SUPER_ADMIN_EMAILS = [
  'diliso.danilo@panettipitagora.edu.it',
  'liseno.giulia@panettipitagora.edu.it',
  'lobefaro.fabiana@panettipitagora.edu.it',
  'chiapparino.davide@panettipitagora.edu.it',
  'naschetti.alessandro@panettipitagora.edu.it',
  'info@flowtarix.com',
] as const;

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (SUPER_ADMIN_EMAILS as readonly string[]).includes(normalized);
}

export const DISCIPLINE: Disciplina[] = [
  'Calcio',
  'Pallavolo',
  'Ping Pong',
  'Scacchi',
  'Olimpiadi',
];

export const SEDI_CONVOCAZIONE_EXTRA: SedeConvocazioneExtra[] = [
  'Scuola Panetti',
  'Scuola Pitagora',
  'Campo Di Cagno Abbrescia',
];

export const AMBITI_CONVOCAZIONE: AmbitoConvocazione[] = [
  ...DISCIPLINE,
  ...SEDI_CONVOCAZIONE_EXTRA,
];

export const BRACKET_DISCIPLINES: Disciplina[] = DISCIPLINE.filter(
  (d) => d !== 'Olimpiadi'
);

export const GIORNI_EVENTO: { value: GiornoEvento; label: string; shortLabel: string; dateHint: string }[] = [
  { value: 1, label: 'Giorno 1', shortLabel: 'Gio 17', dateHint: 'Gio 17 Dic · Cultura & Tornei' },
  { value: 2, label: 'Giorno 2', shortLabel: 'Ven 18', dateHint: 'Ven 18 Dic · Laboratori & Tornei' },
  { value: 3, label: 'Giorno 3', shortLabel: 'Lun 21', dateHint: 'Lun 21 Dic · Attività & Finali' },
];

export const FASI_TORNEO = [
  'Ottavi di Finale',
  'Quarti di Finale',
  'Semifinale',
  'Finale 3°/4° Posto',
  'Finale',
];

export const CLASSI_ISTITUTO: string[] = [
  '1A', '1B', '1C', '1D', '1E', '1F', '1G', '1H', '1I', '1L', '1M',
  '2A', '2B', '2C', '2D', '2E', '2F', '2G', '2H', '2I', '2L',
  '3 ITCA_A', '3 ITCA_B', '3 ITCA_C', '3 ITCM', '3 ITEC', '3 ITET_A', '3 ITET_B', '3 ITIA_A', '3 ITIA_B', '3 ITIA_C',
  '4 ITCA_A', '4 ITCA_B', '4 ITCM', '4 ITEC', '4 ITET', '4 ITIA_A', '4 ITIA_B', '4 ITIA_C',
  '5 ITCA_A', '5 ITCA_B', '5 ITCM', '5 ITEC', '5 ITET', '5 ITIA_A', '5 ITIA_B', '5 ITIA_C',
];

const PITAGORA_BIENNIO_CLASSES = new Set(['1A', '1B', '1M', '2A', '2B']);

export function getSedeForClasse(classe: string): SedeIstituto {
  const clean = classe.trim().toUpperCase();
  if (PITAGORA_BIENNIO_CLASSES.has(clean) || clean.includes('ITCA')) {
    return 'Pitagora';
  }
  return 'Panetti';
}

export function getClassesForSede(sede: SedeIstituto): string[] {
  return CLASSI_ISTITUTO.filter((c) => getSedeForClasse(c) === sede);
}

export const CLASSI_PITAGORA: string[] = getClassesForSede('Pitagora');
export const CLASSI_PANETTI: string[] = getClassesForSede('Panetti');

export const DOCENTI_RAW: string[] = [
  'ABUNDO CLAUDIA', 'ADAMO GIOVANNA', 'ADDABBO ROBERTA', 'ALTAMURA LUIGI', 'ALTAMURA MARIA',
  'AMMIRATI SIMONA', 'ANGELASTRO TIZIANA', 'ATTOLINI DANIELA', 'AVELLIS FRANCESCO', 'BALSAMO EMILIANO',
  'BARLETTA MARCO', 'BASILE SAVERIO', 'BAVARO ILARIA', 'BELLUCCI BARBARA', 'BIANCO GIACOMO',
  'BIANCONI FLAVIA', 'BILUCAGLIA GABRIELLA', 'BOARETTO FABIO', 'BOLOGNESE CHIARA', 'BONATESTA MONICA ELENA',
  'BONOMO MICHELA', 'BORRELLI ALBERTO', 'CANTALICE GABRIELLA', 'CANTORE ANNA GIOIA', 'CARELLA MICHELE',
  'CARNIMEO ALESSANDRO', 'CARPENTIERI ROSA', 'CARVANI BIBIANA', 'CATALDO UMBERTO', 'CATANEO ROBERTA',
  'CAZZOLLA MARIAPIA', 'CELESTRE MARIA', 'CENTRELLI BARBARA', 'CHIOLA GRAZIA', 'CHIRONI ANNALISA',
  'CICOLELLA OLINDA', 'CICOLELLA PAOLA', 'CIRACI TIZIANA', 'COI PARIDE', 'COLONNA CLARA',
  'COLUCCI MODESTA', 'CONTE MARIA ELENA', 'CONVERTINI ISABELLA', 'CUCONATO FRANCESCA MATILDE', 'CURCI ANTONIO',
  'DAMASCO CLAUDIO', 'DE BENEDICTIS GIOVANNI', 'DE GAETANO ALESSANDRA', 'DE GIGLIO CARMELA', 'DE LUISI CARMELA',
  'DE MARZO PAOLA', 'DE MURO FERDINANDO I.A.', 'DECEMBRINO DANIELA', "DELL'AQUILA ROBERTO", 'DELLE FOGLIE ANGELANTONIO',
  'DENORA MARCO', 'DI LILLO ANTONELLA', 'DI RUTIGLIANO MATTEO', 'DILONARDO GRAZIA', 'DIVELLA DIEGO GIUSEPPE',
  'EPIFANIA GIOVANNA', 'FALCICCHIO ANTONIA', 'FASULO LORENZO', 'FIORIELLO MICHELE', 'FLACE MARTINA ANNA',
  'GABRIELE ANNARITA', 'GENCO VITO', 'GIACOVAZZO ANNA', 'GIANGUALANO FRANCESCO', 'GIGLIO GIACINTO',
  'GIORGIO ADRIANA', 'GIORGIO ALFONSO', 'GIUDICE TIZIANA', 'GIULIANI MARIA TERESA', 'GLORIOSO ROSA',
  'GUERRA MARIA GRAZIA', 'INGROSSO DOMENICA', 'INTONTI ROSARIA ANNALISA', 'LA MANTIA VITO', 'LAMACCHIA FRANCESCO',
  'LAMANNA LUISA', 'LAPRESA MICHELE', 'LEOPARDI VITO', 'LEUZZI PATRIZIA', 'LIVORTI LUCIA',
  'LO STORTO LOREDANA', 'LOCONSOLE ANNAMARIA', 'LORUSSO MADDALENA', 'LOSCHIAVO VERA', 'MACCHIA MARICA',
  'MAGALETTI ANTONIO', 'MAGRINO VALERIA', 'MAGRONE VITA', 'MANCINI MARIA TERESA', 'MANCO STEFANIA',
  'MANFREDI MARINA D.', 'MARCHESE LUCIA', 'MARINELLI MARIA', 'MARINO LAZZARO', 'MARUCCIO CLAUDIO',
  'MASSARI ELENA', 'MASTRANDREA GIUSEPPE', 'MATARRESE SILVIA', 'MERCURIO ANTONIO', 'MIZZI LEONARDO',
  'MONGELLI ANTONIO', 'MONNO RITA', 'MONTALTO GIUSEPPINA', 'MONTERISI STEFANO', 'MORAMARCO ANTONIO',
  'MORO GRAZIANA', 'MURA LUCIA', 'NITTI EMMANUELE', 'NOVIELLO ANNAMARIA', 'OCCHINEGRO VALENTINA',
  'PAGANO ANGELO', 'PALUMBO RAFFAELE', 'PANTALEO MARIANNA', 'PANZARINO GIACOMINA', 'PARADISO ANTONIA',
  'PASCAZIO ANNA MARIA GRAZIA', 'PASIMENI RAIMONDO', 'PEDONE ADRIANA', 'PEDONE MICHELA', 'PELLECCHIA DAVIDE',
  'PELLICANI GUIDO', 'PIARULLI ANTONIO', 'PICCOLO ANNA', 'PIRAINO LUCA F.A.', 'PIRRO GIANFRANCO',
  'POLISENO VINCENZO', 'PRIVITERA PAOLO', 'PULITO ANTONELLA', 'PUTIGNANO ANDREINA VALERIA', 'QUARANTA DORA',
  'RANIERI LUCIANA', 'RASPATELLI MARIA', 'RESTA TERESA', 'RICCI GEMMA', 'RICCI MARIO',
  'RICCIARDI STEFANO', 'RIGANTI ALESSIA', 'ROMITA PIERLUIGI', 'ROMITO GIOVANNA R.M.', 'ROMITO GIOVANNI',
  'RONDINELLI GAIA G.', 'RUBINO SOFIA', 'SACCHETTI DOMENICO', 'SALVATORE NADIA', 'SANNICANDRO PATRIZIA',
  'SANTOSTASI SERGIO', 'SAVINO ANNA', 'SCALIOTI ANTONIO MARIA', 'SCANNI DANIELA', 'SCARCIGLIA MAURIZIO',
  'SCIALPI FABRIZIO', 'SIMONE LISIENA', 'SOLDO AGATA', 'SPADONE ANDREA', 'SPIZZICO MARIA',
  'STALLONE SAVERIO', 'STEFANI GIUSEPPE', 'SUMMO LETIZIA', 'TAMPORRA PAOLA', 'TANDOI GIUSEPPE',
  'TANGORRA LOREDANA', 'TATULLI VINCENZO', 'TORTORELLI ANTONIO', 'TOSCANO ANTONELLA', 'TRAVERSA ROSSELLA',
  'TRIGGIANI EMANUELE', 'VILELLA LUCIA',
];

export const ADMIN_WHATSAPP_URL = 'https://wa.me/393276162394';

export const RAPPRESENTANTI_ISTITUTO = [
  {
    name: 'Danilo Diliso',
    role: "Rappresentante d'Istituto",
    email: 'diliso.danilo@panettipitagora.edu.it',
  },
  {
    name: 'Giulia Liseno',
    role: "Rappresentante d'Istituto",
    email: 'liseno.giulia@panettipitagora.edu.it',
  },
  {
    name: 'Fabiana Lobefaro',
    role: "Rappresentante d'Istituto",
    email: 'lobefaro.fabiana@panettipitagora.edu.it',
  },
  {
    name: 'Davide Chiapparino',
    role: "Rappresentante d'Istituto",
    email: 'chiapparino.davide@panettipitagora.edu.it',
  },
];
