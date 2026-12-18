import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  GitBranch,
  Layers,
  Pencil,
  RefreshCw,
  Search,
  Shuffle,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  DISCIPLINE,
  GIORNI_EVENTO,
  getSedeForClasse,
} from '../../data/schoolData';
import type {
  Disciplina,
  FasciaClassi,
  GaraOlimpiadi,
  GiornoEvento,
  SedeIstituto,
  SquadraTorneo,
  TabelloneTorneo,
} from '../../types';
import {
  buildBracketDocId,
  buildDefaultBracketTitle,
  computeBracketSize,
  detectClassFromText,
  filterTeamsForBracket,
  generateEliminationBracket,
  getBracketDisplayTitle,
  getRoundLabel,
  getTeamYearBand,
  PALLAVOLO_BRACKET_PRESETS,
  parseTeamMembersInput,
} from '../../utils/bracketUtils';
import { groupClassesByYear } from '../../utils/tournamentUtils';
import { OlimpiadiIndividualPanel } from '../OlimpiadiIndividualPanel';
import { TournamentBracketView } from '../TournamentBracketView';

interface StaffTeamsTabProps {
  staffEmail: string;
  squadre: SquadraTorneo[];
  tabelloni: TabelloneTorneo[];
  olimpiadiGare?: GaraOlimpiadi[];
  onSaveSquadra: (
    team: Omit<SquadraTorneo, 'createdAt' | 'updatedAt'>,
    isNew: boolean,
    syncCallups: boolean
  ) => Promise<void>;
  onDeleteSquadra: (id: string) => Promise<void>;
  onSyncTeamCallups: (team: SquadraTorneo) => Promise<void>;
  onSaveTabellone: (
    bracket: Omit<TabelloneTorneo, 'createdAt' | 'updatedAt'>,
    options?: { isStructureReset?: boolean }
  ) => Promise<void>;
  onDeleteTabellone: (id: string) => Promise<void>;
  onSaveGaraOlimpiadi?: (
    gara: Omit<GaraOlimpiadi, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteGaraOlimpiadi?: (id: string) => Promise<void>;
  onSyncDistinte?: () => Promise<number>;
  onSyncBrackets?: () => Promise<number>;
}

export const StaffTeamsTab: React.FC<StaffTeamsTabProps> = ({
  staffEmail,
  squadre,
  tabelloni,
  olimpiadiGare = [],
  onSaveSquadra,
  onDeleteSquadra,
  onSyncTeamCallups,
  onSaveTabellone,
  onDeleteTabellone,
  onSaveGaraOlimpiadi,
  onDeleteGaraOlimpiadi,
  onSyncDistinte,
  onSyncBrackets,
}) => {
  const [selectedDisciplina, setSelectedDisciplina] = useState<Disciplina>('Calcio');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nomeSquadra, setNomeSquadra] = useState('');
  const [classe, setClasse] = useState('4 ITIA_A');
  const [classManuallyChanged, setClassManuallyChanged] = useState(false);
  const [detectedClassBadge, setDetectedClassBadge] = useState<string | null>(null);
  const [capitano, setCapitano] = useState('');
  const [membriText, setMembriText] = useState('');
  const [giornoDefault, setGiornoDefault] = useState<GiornoEvento>(1);
  const [oraInizioDefault, setOraInizioDefault] = useState('10:00');
  const [oraFineDefault, setOraFineDefault] = useState('11:00');
  const [campoDefault, setCampoDefault] = useState('Campo Centrale');
  const [autoSyncCallups, setAutoSyncCallups] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Multi-bracket target configuration (supports Sede + Fascia Classi & multiple brackets per discipline)
  const [bracketSede, setBracketSede] = useState<'' | SedeIstituto>('');
  const [bracketFascia, setBracketFascia] = useState<FasciaClassi>('');
  const [bracketTitle, setBracketTitle] = useState<string>('Tabellone Principale');
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(false);
  const [activeBracketId, setActiveBracketId] = useState<string | null>(null);
  const [confirmDeleteBracketId, setConfirmDeleteBracketId] = useState<string | null>(null);

  // Roster filters for browsing 184 Distinte entries cleanly
  const [teamSearch, setTeamSearch] = useState('');
  const deferredTeamSearch = useDeferredValue(teamSearch);
  const [teamSedeFilter, setTeamSedeFilter] = useState<'' | SedeIstituto>('');
  const [teamBandFilter, setTeamBandFilter] = useState<FasciaClassi>('');
  const [syncingDistinte, setSyncingDistinte] = useState(false);
  const [syncingBrackets, setSyncingBrackets] = useState(false);

  const yearGroups = useMemo(() => groupClassesByYear(), []);

  const disciplineTeams = useMemo(
    () =>
      squadre
        .filter((s) => s.disciplina === selectedDisciplina)
        .sort((a, b) => a.nomeSquadra.localeCompare(b.nomeSquadra)),
    [squadre, selectedDisciplina]
  );

  const filteredDisciplineTeams = useMemo(() => {
    const q = deferredTeamSearch.trim().toLowerCase();
    return disciplineTeams.filter((team) => {
      if (teamSedeFilter && getSedeForClasse(team.classe) !== teamSedeFilter) {
        return false;
      }
      if (teamBandFilter && getTeamYearBand(team.classe) !== teamBandFilter) {
        return false;
      }
      if (!q) return true;
      return (
        team.nomeSquadra.toLowerCase().includes(q) ||
        team.classe.toLowerCase().includes(q) ||
        team.capitano.toLowerCase().includes(q) ||
        team.membri.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [disciplineTeams, deferredTeamSearch, teamSedeFilter, teamBandFilter]);

  const disciplineBrackets = useMemo(
    () => tabelloni.filter((t) => t.disciplina === selectedDisciplina),
    [tabelloni, selectedDisciplina]
  );

  const eligibleTeams = useMemo(
    () =>
      filterTeamsForBracket(squadre, selectedDisciplina, {
        sede: bracketSede,
        fascia: bracketFascia,
      }),
    [squadre, selectedDisciplina, bracketSede, bracketFascia]
  );

  const parsedMembers = useMemo(
    () => parseTeamMembersInput(membriText, capitano),
    [membriText, capitano]
  );

  const totalRosterCount = useMemo(() => {
    const cap = capitano.trim() ? 1 : 0;
    return cap + parsedMembers.length;
  }, [capitano, parsedMembers]);

  const bracketStats = useMemo(() => {
    const count = eligibleTeams.length;
    const size = computeBracketSize(count);
    const totalRounds = Math.max(1, Math.log2(size));
    const startPhase = getRoundLabel(0, totalRounds);
    const byes = Math.max(0, size - count);
    return { count, size, startPhase, byes };
  }, [eligibleTeams.length]);

  const selectDisciplinaWithDefaults = (d: Disciplina) => {
    setSelectedDisciplina(d);
    setFeedbackMsg(null);
    setConfirmDeleteBracketId(null);
    setTitleManuallyEdited(false);

    if (d === 'Pallavolo') {
      const firstPreset = PALLAVOLO_BRACKET_PRESETS[0];
      setBracketSede(firstPreset.sede);
      setBracketFascia(firstPreset.fascia);
      setBracketTitle(firstPreset.titolo);
      setActiveBracketId(firstPreset.id);
    } else {
      setBracketSede('');
      setBracketFascia('');
      setBracketTitle('Tabellone Principale');
      setActiveBracketId(null);
    }
  };

  const applyFilterChange = (
    nextSede: '' | SedeIstituto,
    nextFascia: FasciaClassi
  ) => {
    setBracketSede(nextSede);
    setBracketFascia(nextFascia);
    if (!titleManuallyEdited) {
      setBracketTitle(
        buildDefaultBracketTitle(selectedDisciplina, nextSede, nextFascia)
      );
    }
    const matchingExisting = tabelloni.find(
      (t) =>
        t.disciplina === selectedDisciplina &&
        (t.sede ?? '') === nextSede &&
        (t.fascia ?? '') === nextFascia
    );
    if (matchingExisting) {
      setActiveBracketId(matchingExisting.id);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setNomeSquadra('');
    setClassManuallyChanged(false);
    setDetectedClassBadge(null);
    setCapitano('');
    setMembriText('');
  };

  const handleTeamNameChange = (value: string) => {
    setNomeSquadra(value);
    const detected = detectClassFromText(value);
    setDetectedClassBadge(detected);
    if (detected && !classManuallyChanged) {
      setClasse(detected);
    }
  };

  const handleEditTeam = (team: SquadraTorneo) => {
    setSelectedDisciplina(team.disciplina);
    setEditingId(team.id);
    setNomeSquadra(team.nomeSquadra);
    setClasse(team.classe);
    setClassManuallyChanged(true);
    setDetectedClassBadge(detectClassFromText(team.nomeSquadra));
    setCapitano(team.capitano);
    setMembriText(team.membri.join('\n'));
    setGiornoDefault(team.giornoDefault);
    setOraInizioDefault(team.oraInizioDefault);
    setOraFineDefault(team.oraFineDefault);
    setCampoDefault(team.campoDefault);
    const isUnscheduled =
      team.oraInizioDefault === '00:00' && team.oraFineDefault === '00:00';
    setAutoSyncCallups(!isUnscheduled && Boolean(team.convocazioniGenerate));
    setFeedbackMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nomeSquadra.trim() || !capitano.trim() || !classe || !campoDefault.trim()) {
      return;
    }

    setSubmitting(true);
    setFeedbackMsg(null);
    try {
      const id =
        editingId ?? `sq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const payload: Omit<SquadraTorneo, 'createdAt' | 'updatedAt'> = {
        id,
        disciplina: selectedDisciplina,
        nomeSquadra: nomeSquadra.trim(),
        classe,
        capitano: capitano.trim(),
        membri: parsedMembers,
        giornoDefault,
        oraInizioDefault,
        oraFineDefault,
        campoDefault: campoDefault.trim(),
        convocazioniGenerate: autoSyncCallups,
        visibile: true,
        updatedBy: staffEmail,
      };
      await onSaveSquadra(payload, !editingId, autoSyncCallups);
      setFeedbackMsg(
        autoSyncCallups
          ? `Squadra "${payload.nomeSquadra}" (${payload.classe}) salvata con ${totalRosterCount} convocazioni aggiornate.`
          : `Squadra "${payload.nomeSquadra}" (${payload.classe}) salvata.`
      );
      resetForm();
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateBracket = async (shuffle: boolean) => {
    if (selectedDisciplina === 'Olimpiadi' || eligibleTeams.length === 0) return;
    setGenerating(true);
    setFeedbackMsg(null);
    try {
      const cleanTitle =
        bracketTitle.trim() ||
        buildDefaultBracketTitle(selectedDisciplina, bracketSede, bracketFascia);
      const targetId = buildBracketDocId(selectedDisciplina, {
        sede: bracketSede,
        fascia: bracketFascia,
        titolo: cleanTitle,
      });
      const bracket = generateEliminationBracket(selectedDisciplina, eligibleTeams, {
        id: targetId,
        titolo: cleanTitle,
        sede: bracketSede,
        fascia: bracketFascia,
        shuffle,
        updatedBy: staffEmail,
      });
      await onSaveTabellone(bracket, { isStructureReset: true });
      setActiveBracketId(bracket.id);
      setFeedbackMsg(
        shuffle
          ? `Sorteggio casuale completato: "${cleanTitle}" (${bracket.bracketSize} slot · ${bracketStats.startPhase}) pubblicato.`
          : `Tabellone "${cleanTitle}" (${bracket.bracketSize} slot · ${bracketStats.startPhase}) generato in ordine.`
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Discipline Filter Header */}
      <section className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[#09090B]">
              Squadre Iscritte &amp; Tabelloni Eliminazione Diretta
            </h2>
            <p className="text-xs text-zinc-500">
              Inserisci squadra, classe, capitano e membri per generare automaticamente le convocazioni e creare uno o più tabelloni divisi per sede e fascia classi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span className="font-mono text-xs text-zinc-500 tabular-nums">
              {squadre.length} squadre totali · {tabelloni.length} tabelloni
            </span>
            {onSyncDistinte && (
              <button
                type="button"
                disabled={syncingDistinte}
                onClick={async () => {
                  setSyncingDistinte(true);
                  setFeedbackMsg(null);
                  try {
                    const count = await onSyncDistinte();
                    setFeedbackMsg(
                      count > 0
                        ? `Sincronizzate ${count} iscrizioni delle Distinte Ufficiali 2026 (Calcio, Pallavolo, Ping Pong, Scacchi).`
                        : 'Tutte le 184 iscrizioni delle Distinte Ufficiali 2026 sono già presenti.'
                    );
                  } finally {
                    setSyncingDistinte(false);
                  }
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#09090B] hover:bg-[#18181B] disabled:opacity-50 text-white text-xs font-display font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-[#FF7A00]" />
                <span>{syncingDistinte ? 'Importazione...' : 'Importa Distinte 2026 (184)'}</span>
              </button>
            )}
            {onSyncBrackets && (
              <button
                type="button"
                disabled={syncingBrackets}
                onClick={async () => {
                  setSyncingBrackets(true);
                  setFeedbackMsg(null);
                  try {
                    const count = await onSyncBrackets();
                    setFeedbackMsg(
                      `Sincronizzati gli 11 Tabelloni Ufficiali 2026 e le relative partite (${count} record).`
                    );
                  } finally {
                    setSyncingBrackets(false);
                  }
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] disabled:opacity-50 text-white text-xs font-display font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>{syncingBrackets ? 'Importazione...' : 'Importa 11 Tabelloni Ufficiali 2026'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {DISCIPLINE.map((d) => {
            const count = squadre.filter((s) => s.disciplina === d).length;
            const bracketsCount = tabelloni.filter((t) => t.disciplina === d).length;
            const active = selectedDisciplina === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => selectDisciplinaWithDefaults(d)}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-display font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#09090B] text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                <span>{d}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-[#FF7A00]' : 'text-zinc-500'
                  }`}
                >
                  {d === 'Olimpiadi'
                    ? `${olimpiadiGare.length} gare · persona`
                    : `${count} sq${bracketsCount > 1 ? ` · ${bracketsCount} tab` : ''}`}
                </span>
              </button>
            );
          })}
        </div>

        {feedbackMsg && (
          <div className="rounded-xl bg-[#FFF7F2] border border-[#FF5500]/30 px-4 py-2.5 text-xs font-semibold text-[#09090B] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#FF5500] shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
        )}
      </section>

      {selectedDisciplina === 'Olimpiadi' ? (
        onSaveGaraOlimpiadi && onDeleteGaraOlimpiadi ? (
          <OlimpiadiIndividualPanel
            gare={olimpiadiGare}
            userEmail={staffEmail}
            canEditStructure
            canScore
            defaultDay={giornoDefault}
            onSaveGara={onSaveGaraOlimpiadi}
            onDeleteGara={onDeleteGaraOlimpiadi}
          />
        ) : null
      ) : (
        <>

      {/* Form + Teams List Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Team Entry Form */}
        <section className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
            <h3 className="font-display text-base font-extrabold text-[#09090B] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#FF5500]" />
              <span>
                {editingId
                  ? `Modifica Squadra (${selectedDisciplina})`
                  : `Nuova Squadra ${selectedDisciplina}`}
              </span>
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                Annulla
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="team-nome-input"
                className="block text-xs font-semibold text-zinc-700 mb-1"
              >
                Nome Squadra *
              </label>
              <input
                id="team-nome-input"
                type="text"
                value={nomeSquadra}
                onChange={(e) => handleTeamNameChange(e.target.value)}
                placeholder="Es. Lupi 4 ITIA_A o Atletico 1G"
                required
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-zinc-300 text-sm text-[#09090B] focus:outline-none focus:border-[#FF5500]"
              />
              {detectedClassBadge && (
                <p className="text-[11px] font-semibold text-[#FF5500] mt-1">
                  Classe rilevata: {detectedClassBadge} ({getSedeForClasse(detectedClassBadge)} ·{' '}
                  {getTeamYearBand(detectedClassBadge) === '1-3' ? '1ª-2ª-3ª' : '4ª-5ª'})
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="team-classe-select"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Classe Rilevata / Assegnata *
                </label>
                <select
                  id="team-classe-select"
                  value={classe}
                  onChange={(e) => {
                    setClasse(e.target.value);
                    setClassManuallyChanged(true);
                  }}
                  required
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-zinc-300 text-sm font-semibold text-[#09090B]"
                >
                  {yearGroups.map((g) => (
                    <optgroup key={g.year} label={g.label}>
                      {g.classes.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="team-capitano-input"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Capitano *
                </label>
                <input
                  id="team-capitano-input"
                  type="text"
                  value={capitano}
                  onChange={(e) => setCapitano(e.target.value)}
                  placeholder="Es. Marco Bellini"
                  required
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-zinc-300 text-sm text-[#09090B]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="team-membri-textarea"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Membri Squadra (uno per riga o separati da virgola)
                </label>
                <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {totalRosterCount} giocatori
                </span>
              </div>
              <textarea
                id="team-membri-textarea"
                rows={4}
                value={membriText}
                onChange={(e) => setMembriText(e.target.value)}
                placeholder={'Luca Neri\nDavide Conti\nMatteo Greco'}
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm text-[#09090B] focus:outline-none focus:border-[#FF5500]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label
                  htmlFor="team-giorno"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Giorno
                </label>
                <select
                  id="team-giorno"
                  value={giornoDefault}
                  onChange={(e) =>
                    setGiornoDefault(Number(e.target.value) as GiornoEvento)
                  }
                  className="w-full min-h-[40px] px-2 py-1.5 rounded-lg border border-zinc-300 text-xs font-semibold"
                >
                  {GIORNI_EVENTO.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="team-inizio"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Dalle
                </label>
                <input
                  id="team-inizio"
                  type="time"
                  value={oraInizioDefault}
                  onChange={(e) => setOraInizioDefault(e.target.value)}
                  className="w-full min-h-[40px] px-2 py-1.5 rounded-lg border border-zinc-300 text-xs font-mono"
                />
              </div>
              <div>
                <label
                  htmlFor="team-fine"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Alle
                </label>
                <input
                  id="team-fine"
                  type="time"
                  value={oraFineDefault}
                  onChange={(e) => setOraFineDefault(e.target.value)}
                  className="w-full min-h-[40px] px-2 py-1.5 rounded-lg border border-zinc-300 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="team-campo"
                className="block text-xs font-semibold text-zinc-700 mb-1"
              >
                Campo Predefinito Convocazioni *
              </label>
              <input
                id="team-campo"
                type="text"
                value={campoDefault}
                onChange={(e) => setCampoDefault(e.target.value)}
                placeholder="Es. Campo Centrale Panetti"
                required
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-zinc-300 text-sm"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F8FAFC] border border-zinc-200 text-xs text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoSyncCallups}
                onChange={(e) => setAutoSyncCallups(e.target.checked)}
                className="mt-0.5 accent-[#FF5500]"
              />
              <span>
                Inserisci e aggiorna automaticamente le{' '}
                <strong className="text-[#09090B]">Convocazioni Tornei</strong> per
                capitano e tutti i membri sulla classe <strong>{classe}</strong>
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] py-2.5 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] disabled:opacity-50 text-white font-display font-bold text-sm transition-colors cursor-pointer"
            >
              {submitting
                ? 'Salvataggio...'
                : editingId
                ? 'Aggiorna Squadra & Convocazioni'
                : 'Registra Squadra & Inserisci Convocazioni'}
            </button>
          </form>
        </section>

        {/* Right: Registered Teams Roster */}
        <section className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-zinc-100">
            <h3 className="font-display text-base font-extrabold text-[#09090B] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#FF5500]" />
              <span>
                Squadre {selectedDisciplina} ({filteredDisciplineTeams.length}
                {filteredDisciplineTeams.length !== disciplineTeams.length
                  ? ` / ${disciplineTeams.length}`
                  : ''}
                )
              </span>
            </h3>
            <span className="text-xs font-mono text-zinc-500 tabular-nums">
              {disciplineBrackets.length}{' '}
              {disciplineBrackets.length === 1 ? 'tabellone attivo' : 'tabelloni attivi'}
            </span>
          </div>

          {disciplineTeams.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="relative sm:col-span-6">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={teamSearch}
                  onChange={(e) => setTeamSearch(e.target.value)}
                  placeholder="Cerca squadra, classe o giocatore..."
                  aria-label="Cerca squadra nel roster"
                  className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-lg border border-zinc-300 text-xs text-[#09090B] focus:outline-none focus:border-[#FF5500]"
                />
              </div>
              <select
                aria-label="Filtra squadre per sede"
                value={teamSedeFilter}
                onChange={(e) => setTeamSedeFilter(e.target.value as '' | SedeIstituto)}
                className="sm:col-span-3 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs font-semibold text-[#09090B]"
              >
                <option value="">Tutte le sedi</option>
                <option value="Panetti">Panetti</option>
                <option value="Pitagora">Pitagora</option>
              </select>
              <select
                aria-label="Filtra squadre per fascia"
                value={teamBandFilter}
                onChange={(e) => setTeamBandFilter(e.target.value as FasciaClassi)}
                className="sm:col-span-3 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs font-semibold text-[#09090B]"
              >
                <option value="">Tutte le classi</option>
                <option value="1-3">1ª–3ª</option>
                <option value="4-5">4ª–5ª</option>
              </select>
            </div>
          )}

          {disciplineTeams.length === 0 ? (
            <div className="py-10 text-center text-sm text-zinc-500">
              Nessuna squadra ancora registrata per {selectedDisciplina}. Compila il modulo qui accanto per iniziare.
            </div>
          ) : filteredDisciplineTeams.length === 0 ? (
            <div className="py-10 text-center text-sm text-zinc-500">
              Nessuna squadra trovata per i filtri selezionati.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 max-h-[680px] overflow-y-auto pr-1">
              {filteredDisciplineTeams.map((team) => {
                const teamSede = getSedeForClasse(team.classe);
                const teamBand = getTeamYearBand(team.classe);
                const isUnscheduled =
                  team.oraInizioDefault === '00:00' && team.oraFineDefault === '00:00';
                return (
                  <article
                    key={team.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-display font-extrabold text-sm text-[#09090B]">
                          {team.nomeSquadra}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#09090B] text-white font-mono text-[11px] font-bold">
                          {team.classe}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-zinc-200 text-zinc-700 font-mono text-[11px] font-semibold">
                          {teamSede} · {teamBand === '1-3' ? '1ª-3ª' : '4ª-5ª'}
                        </span>
                        <span className="text-xs font-mono text-zinc-500 tabular-nums">
                          {team.disciplina === 'Ping Pong' || team.disciplina === 'Scacchi'
                            ? `${1 + team.membri.length} ${
                                team.membri.length === 0 ? 'partecipante' : 'partecipanti'
                              }`
                            : `${1 + team.membri.length} giocatori`}
                        </span>
                      </div>

                      <p className="text-xs text-zinc-700">
                        <strong className="text-[#FF5500]">
                          {team.disciplina === 'Ping Pong' || team.disciplina === 'Scacchi'
                            ? 'Iscritto:'
                            : 'Capitano:'}
                        </strong>{' '}
                        {team.capitano}
                        {team.membri.length > 0 && (
                          <span className="text-zinc-500">
                            {' '}
                            · Membri: {team.membri.join(', ')}
                          </span>
                        )}
                      </p>

                      {isUnscheduled ? (
                        <p className="text-[11px] font-mono text-zinc-400">
                          Orario convocazioni: da impostare successivamente
                        </p>
                      ) : (
                        <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
                          Convocazioni: Giorno {team.giornoDefault} ·{' '}
                          {team.oraInizioDefault}–{team.oraFineDefault} ·{' '}
                          {team.campoDefault}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isUnscheduled}
                        onClick={async () => {
                          await onSyncTeamCallups(team);
                          setFeedbackMsg(
                            `Convocazioni sincronizzate per "${team.nomeSquadra}" (${team.classe}).`
                          );
                        }}
                        title={
                          isUnscheduled
                            ? "Modifica la squadra per impostare l'orario prima di generare le convocazioni"
                            : 'Rigenera convocazioni per capitano e membri'
                        }
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#FFF7F2] border border-[#FF5500]/35 text-[#FF5500] hover:bg-[#FF5500] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed text-xs font-display font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Convoca</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditTeam(team)}
                        aria-label={`Modifica squadra ${team.nomeSquadra}`}
                        className="p-2 rounded-lg text-zinc-500 hover:text-[#09090B] hover:bg-zinc-100 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSquadra(team.id)}
                        aria-label={`Elimina squadra ${team.nomeSquadra}`}
                        className="p-2 rounded-lg text-zinc-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Multi-Bracket Generator & Division Configurator (Staff Only) */}
      <section className="bg-[#09090B] text-white rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-[#FF7A00]">
              <GitBranch className="w-4 h-4" />
              <span>Generatore Multi-Tabellone ad Eliminazione Diretta</span>
            </div>
            <p className="font-display text-base sm:text-lg font-extrabold">
              {selectedDisciplina} · {bracketTitle || 'Tabellone Principale'}
            </p>
            <p className="text-xs text-zinc-300">
              {bracketStats.count} squadre idonee → Tabellone a {bracketStats.size} ·{' '}
              {bracketStats.startPhase} → Finale
              {bracketStats.byes > 0 ? ` (${bracketStats.byes} BYE automatici)` : ''}. Solo lo Staff può creare o eliminare blocchi e tabelloni.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={generating || eligibleTeams.length === 0}
              onClick={() => handleGenerateBracket(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 border border-white/20 text-white font-display font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <GitBranch className="w-4 h-4 text-[#FF7A00]" />
              <span>Genera in Ordine</span>
            </button>
            <button
              type="button"
              disabled={generating || eligibleTeams.length === 0}
              onClick={() => handleGenerateBracket(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] disabled:opacity-40 text-white font-display font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Shuffle className="w-4 h-4" />
              <span>Sorteggio Casuale &amp; Genera</span>
            </button>
          </div>
        </div>

        {/* 1-Tap Pallavolo Division Presets (Panetti / Pitagora × 1ª-3ª vs 4ª-5ª) */}
        {selectedDisciplina === 'Pallavolo' && (
          <div className="space-y-2 pt-2 border-t border-white/10">
            <p className="text-[11px] font-display font-bold uppercase tracking-wider text-zinc-400">
              Divisioni Ufficiali Pallavolo (Sede + Classi)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {PALLAVOLO_BRACKET_PRESETS.map((preset) => {
                const isSelected =
                  bracketSede === preset.sede && bracketFascia === preset.fascia;
                const matchingCount = filterTeamsForBracket(squadre, 'Pallavolo', {
                  sede: preset.sede,
                  fascia: preset.fascia,
                }).length;
                const alreadyCreated = tabelloni.some((t) => t.id === preset.id);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setBracketSede(preset.sede);
                      setBracketFascia(preset.fascia);
                      setBracketTitle(preset.titolo);
                      setTitleManuallyEdited(false);
                      if (alreadyCreated) {
                        setActiveBracketId(preset.id);
                      }
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#FF5500] border-[#FF5500] text-white'
                        : 'bg-white/5 border-white/15 text-zinc-200 hover:border-[#FF7A00]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-extrabold">
                        {preset.shortLabel}
                      </span>
                      <span className="font-mono text-[10px] opacity-85">
                        {matchingCount} sq
                      </span>
                    </div>
                    <p className="text-[11px] mt-0.5 opacity-80">
                      {alreadyCreated ? 'Tabellone attivo' : 'Da generare'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* General Division & Custom Sub-Bracket Builder for Any Discipline */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/10">
          <div>
            <label
              htmlFor="bracket-sede-filter"
              className="block text-[11px] font-display font-bold uppercase tracking-wider text-zinc-400 mb-1"
            >
              Filtro Sede
            </label>
            <select
              id="bracket-sede-filter"
              value={bracketSede}
              onChange={(e) =>
                applyFilterChange(e.target.value as '' | SedeIstituto, bracketFascia)
              }
              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/20 text-xs font-semibold text-white"
            >
              <option value="">Tutte le sedi (Panetti + Pitagora)</option>
              <option value="Panetti">Solo Sede Panetti</option>
              <option value="Pitagora">Solo Sede Pitagora</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="bracket-fascia-filter"
              className="block text-[11px] font-display font-bold uppercase tracking-wider text-zinc-400 mb-1"
            >
              Filtro Classi
            </label>
            <select
              id="bracket-fascia-filter"
              value={bracketFascia}
              onChange={(e) =>
                applyFilterChange(bracketSede, e.target.value as FasciaClassi)
              }
              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/20 text-xs font-semibold text-white"
            >
              <option value="">Tutte le classi (1ª–5ª)</option>
              <option value="1-3">Prime, Seconde e Terze (1ª · 2ª · 3ª)</option>
              <option value="4-5">Quarte e Quinte (4ª · 5ª)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="bracket-title-input"
              className="block text-[11px] font-display font-bold uppercase tracking-wider text-zinc-400 mb-1"
            >
              Nome / Titolo Tabellone
            </label>
            <input
              id="bracket-title-input"
              type="text"
              value={bracketTitle}
              onChange={(e) => {
                setBracketTitle(e.target.value);
                setTitleManuallyEdited(true);
              }}
              placeholder="Es. Panetti · Prime, Seconde e Terze"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/20 text-xs font-semibold text-white placeholder:text-zinc-500"
            />
          </div>
        </div>

        {/* Existing Brackets Quick Manager for Selected Discipline */}
        {disciplineBrackets.length > 0 && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <div className="flex items-center gap-2 text-[11px] font-display font-bold uppercase tracking-wider text-zinc-400">
              <Layers className="w-3.5 h-3.5 text-[#FF7A00]" />
              <span>
                Tabelloni Pubblicati {selectedDisciplina} ({disciplineBrackets.length})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {disciplineBrackets.map((b) => {
                const focused = activeBracketId === b.id;
                const confirming = confirmDeleteBracketId === b.id;
                return (
                  <div
                    key={b.id}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${
                      focused
                        ? 'bg-white text-[#09090B] border-white'
                        : 'bg-white/5 text-zinc-200 border-white/15'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveBracketId(b.id)}
                      className="font-display font-bold cursor-pointer"
                    >
                      {getBracketDisplayTitle(b)} ({b.nodes.length} bl.)
                    </button>
                    {confirming ? (
                      <div className="inline-flex items-center gap-1 pl-1 border-l border-red-300">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteTabellone(b.id);
                            setConfirmDeleteBracketId(null);
                            if (activeBracketId === b.id) setActiveBracketId(null);
                          }}
                          className="text-[11px] font-bold text-red-600 cursor-pointer"
                        >
                          Conferma
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteBracketId(null)}
                          className="text-[11px] text-zinc-500 cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteBracketId(b.id)}
                        aria-label={`Elimina intero tabellone ${getBracketDisplayTitle(b)}`}
                        title="Elimina intero tabellone"
                        className="p-0.5 rounded text-zinc-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Interactive Pyramid Bracket Preview & Staff-Only Block Delete */}
      <TournamentBracketView
        tabelloni={tabelloni}
        squadre={squadre}
        canEditForDiscipline={() => true}
        canResetBracket
        canDeleteBlocks
        userEmail={staffEmail}
        onSaveTabellone={onSaveTabellone}
        onDeleteTabellone={onDeleteTabellone}
        initialDisciplina={selectedDisciplina}
        allowedDisciplines={[selectedDisciplina]}
        controlledBracketId={activeBracketId}
        onSelectBracketId={setActiveBracketId}
      />
        </>
      )}
    </div>
  );
};
