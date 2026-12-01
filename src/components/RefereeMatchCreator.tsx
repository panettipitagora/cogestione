import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calendar,
  Check,
  Clock,
  MapPin,
  Radio,
  Search,
  Users,
} from 'lucide-react';
import { FASI_TORNEO, GIORNI_EVENTO } from '../data/schoolData';
import type {
  AtletaOlimpiadi,
  ConvocazioneTorneo,
  Disciplina,
  GaraOlimpiadi,
  GiornoEvento,
  MatchStatus,
  PartitaTorneo,
  SquadraTorneo,
} from '../types';
import {
  validateAtletaOlimpiadiInput,
  validateGaraOlimpiadiInput,
} from '../utils/olimpiadiUtils';
import {
  extractSuggestedTeams,
  getFieldPresetsForDiscipline,
  groupClassesByYear,
  validateNonMixedMatchInput,
} from '../utils/tournamentUtils';

interface RefereeMatchCreatorProps {
  assignedDisciplines: Disciplina[];
  defaultDay: GiornoEvento;
  partite: PartitaTorneo[];
  convocazioni: ConvocazioneTorneo[];
  squadre?: SquadraTorneo[];
  userEmail: string;
  onCreateMatch: (
    partita: Omit<PartitaTorneo, 'createdAt' | 'updatedAt'>,
    openScoreboardImmediately: boolean
  ) => Promise<void>;
  onCreateGaraOlimpiadi?: (
    gara: Omit<GaraOlimpiadi, 'createdAt' | 'updatedAt'>,
    openLive: boolean
  ) => Promise<void>;
  onCancel: () => void;
}

const TIME_PRESETS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30'];

interface TeamTouchSelectorProps {
  sideLabel: 'Squadra A' | 'Squadra B';
  teamName: string;
  teamClass: string;
  suggestedTeams: Array<{ squadraNome: string; classe: string }>;
  onChangeTeamName: (val: string) => void;
  onSelectClass: (cls: string) => void;
  onSelectSuggestedTeam: (squadraNome: string, cls: string) => void;
}

const TeamTouchSelector: React.FC<TeamTouchSelectorProps> = ({
  sideLabel,
  teamName,
  teamClass,
  suggestedTeams,
  onChangeTeamName,
  onSelectClass,
  onSelectSuggestedTeam,
}) => {
  const yearGroups = useMemo(() => groupClassesByYear(), []);
  const [selectedYear, setSelectedYear] = useState<number>(4);
  const [classSearch, setClassSearch] = useState('');
  const [teamSearch, setTeamSearch] = useState('');
  const [pickerExpanded, setPickerExpanded] = useState(!teamClass);

  const visibleSuggestedTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    let list = suggestedTeams;
    if (q) {
      list = suggestedTeams.filter(
        (t) =>
          t.squadraNome.toLowerCase().includes(q) ||
          t.classe.toLowerCase().includes(q)
      );
    } else if (teamClass) {
      const sameClass = suggestedTeams.filter((t) => t.classe === teamClass);
      const others = suggestedTeams.filter((t) => t.classe !== teamClass);
      list = [...sameClass, ...others];
    }
    return list.slice(0, q ? 20 : 10);
  }, [suggestedTeams, teamSearch, teamClass]);

  const visibleClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    if (q) {
      return yearGroups
        .flatMap((g) => g.classes)
        .filter((cls) => cls.toLowerCase().includes(q));
    }
    return yearGroups.find((g) => g.year === selectedYear)?.classes ?? [];
  }, [yearGroups, selectedYear, classSearch]);

  return (
    <div className="bg-[#F8FAFC] border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[#FF5500] shrink-0" />
          <h3 className="font-display font-extrabold text-sm sm:text-base text-[#09090B]">
            {sideLabel}
          </h3>
        </div>
        {teamClass ? (
          <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#09090B] text-white">
            {teamClass}
          </span>
        ) : (
          <span className="text-xs font-semibold text-zinc-500">Seleziona classe</span>
        )}
      </div>

      {/* 1-Tap Suggested Teams for this discipline (searchable over all Distinte) */}
      {suggestedTeams.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-display font-bold uppercase tracking-wider text-zinc-500">
              Squadre del torneo ({suggestedTeams.length})
            </p>
            {suggestedTeams.length > 8 && (
              <div className="relative w-40">
                <Search className="w-3 h-3 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={teamSearch}
                  onChange={(e) => setTeamSearch(e.target.value)}
                  placeholder="Filtra squadra o classe..."
                  aria-label={`Filtra squadre ${sideLabel}`}
                  className="w-full min-h-[32px] pl-7 pr-2 rounded-lg border border-zinc-200 bg-white text-xs text-[#09090B] focus:outline-none focus:border-[#FF5500]"
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-0.5">
            {visibleSuggestedTeams.map((item) => {
              const active =
                teamClass === item.classe &&
                teamName.trim().toLowerCase() === item.squadraNome.toLowerCase();
              return (
                <button
                  key={`${item.squadraNome}-${item.classe}`}
                  type="button"
                  onClick={() => {
                    onSelectSuggestedTeam(item.squadraNome, item.classe);
                    setPickerExpanded(false);
                  }}
                  className={`min-h-[38px] px-2.5 py-1 rounded-xl border text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#FF5500] border-[#FF5500] text-white'
                      : 'bg-white border-zinc-200 text-[#09090B] hover:border-[#FF5500]'
                  }`}
                >
                  {item.squadraNome} · <span className="font-mono">{item.classe}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Team / Player Name Input */}
      <div>
        <label className="block text-xs font-semibold text-zinc-700 mb-1">
          Nome Squadra o Atleta *
        </label>
        <input
          type="text"
          value={teamName}
          onChange={(e) => onChangeTeamName(e.target.value)}
          placeholder="Es. Volley 4A (o tocca una classe sotto)"
          required
          className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-white text-base sm:text-sm text-[#09090B] focus:outline-none focus:border-[#FF5500]"
        />
      </div>

      {/* Touch Class Picker Header */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <span className="text-xs font-semibold text-zinc-700">
          Classe ({teamClass || 'nessuna scelta'}) *
        </span>
        <button
          type="button"
          onClick={() => setPickerExpanded((v) => !v)}
          className="min-h-[36px] px-3 rounded-lg border border-zinc-200 bg-white text-xs font-display font-bold text-[#FF5500] hover:bg-[#FFF7F2] cursor-pointer"
        >
          {pickerExpanded ? 'Nascondi classi' : teamClass ? 'Cambia classe' : 'Scegli classe'}
        </button>
      </div>

      {pickerExpanded && (
        <div className="bg-white border border-zinc-200 rounded-xl p-3 space-y-2.5">
          {/* Year tabs + Search */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-zinc-100 flex-1">
              {[1, 2, 3, 4, 5].map((yr) => {
                const active = !classSearch.trim() && selectedYear === yr;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => {
                      setClassSearch('');
                      setSelectedYear(yr);
                    }}
                    className={`min-h-[38px] rounded-lg text-xs font-display font-extrabold transition-colors cursor-pointer ${
                      active ? 'bg-[#09090B] text-white' : 'text-zinc-600 hover:text-[#09090B]'
                    }`}
                  >
                    {yr}°
                  </button>
                );
              })}
            </div>

            <div className="relative sm:w-36">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={classSearch}
                onChange={(e) => setClassSearch(e.target.value)}
                placeholder="Cerca 1G..."
                aria-label={`Cerca classe ${sideLabel}`}
                className="w-full min-h-[40px] pl-8 pr-2.5 rounded-xl border border-zinc-200 bg-[#F8FAFC] text-base sm:text-xs text-[#09090B] focus:outline-none focus:border-[#FF5500]"
              />
            </div>
          </div>

          {/* Tappable Class Chips */}
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
            {visibleClasses.map((cls) => {
              const selected = teamClass === cls;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => {
                    onSelectClass(cls);
                    setPickerExpanded(false);
                  }}
                  className={`min-h-[44px] px-2 py-1.5 rounded-xl border text-xs font-display font-bold transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#FF5500] border-[#FF5500] text-white'
                      : 'bg-[#F8FAFC] border-zinc-200 text-[#09090B] hover:border-[#FF5500]'
                  }`}
                >
                  {cls}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const RefereeMatchCreator: React.FC<RefereeMatchCreatorProps> = ({
  assignedDisciplines,
  defaultDay,
  partite,
  convocazioni,
  squadre = [],
  userEmail,
  onCreateMatch,
  onCreateGaraOlimpiadi,
  onCancel,
}) => {
  const [selectedDisciplina, setSelectedDisciplina] = useState<Disciplina>(
    assignedDisciplines[0] ?? 'Pallavolo'
  );
  const [giorno, setGiorno] = useState<GiornoEvento>(defaultDay);
  const [fase, setFase] = useState<string>(FASI_TORNEO[0]);
  const [oraInizio, setOraInizio] = useState<string>('10:30');
  const [campo, setCampo] = useState<string>(
    () => getFieldPresetsForDiscipline(assignedDisciplines[0] ?? 'Pallavolo', partite)[0] ?? ''
  );
  const [squadraA, setSquadraA] = useState('');
  const [classeA, setClasseA] = useState('');
  const [squadraB, setSquadraB] = useState('');
  const [classeB, setClasseB] = useState('');
  // Individual Olimpiadi race fields
  const [olimpTitolo, setOlimpTitolo] = useState('');
  const [firstAtletaNome, setFirstAtletaNome] = useState('');
  const [firstAtletaClasse, setFirstAtletaClasse] = useState('4 ITIA_A');
  const [firstAtletaMisura, setFirstAtletaMisura] = useState('');

  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submittingMode, setSubmittingMode] = useState<MatchStatus | null>(null);

  const isOlimpiadi = selectedDisciplina === 'Olimpiadi';
  const yearGroups = useMemo(() => groupClassesByYear(), []);

  const fieldPresets = useMemo(
    () => getFieldPresetsForDiscipline(selectedDisciplina, partite),
    [selectedDisciplina, partite]
  );

  const suggestedTeams = useMemo(
    () => extractSuggestedTeams(selectedDisciplina, partite, convocazioni, squadre),
    [selectedDisciplina, partite, convocazioni, squadre]
  );

  const handleDisciplineSwitch = (disc: Disciplina) => {
    setSelectedDisciplina(disc);
    const nextPresets = getFieldPresetsForDiscipline(disc, partite);
    if (nextPresets[0]) {
      setCampo(nextPresets[0]);
    }
  };

  const submitWithStatus = async (initialStatus: 'in_programma' | 'live') => {
    if (isOlimpiadi) {
      if (!onCreateGaraOlimpiadi) {
        setFormError('Creazione gare Olimpiadi non disponibile in questa sessione.');
        return;
      }
      const check = validateGaraOlimpiadiInput({
        titolo: olimpTitolo,
        giorno,
        oraInizio,
        campo,
      });
      if (!check.valid) {
        setFormError(check.error);
        return;
      }

      const atleti: AtletaOlimpiadi[] = [];
      if (firstAtletaNome.trim()) {
        const athCheck = validateAtletaOlimpiadiInput(firstAtletaNome, firstAtletaClasse);
        if (!athCheck.valid) {
          setFormError(athCheck.error);
          return;
        }
        atleti.push({
          id: `atl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          nome: firstAtletaNome.trim(),
          classe: firstAtletaClasse,
          punteggio: 0,
          misura: firstAtletaMisura.trim(),
        });
      }

      setFormError(null);
      setSubmittingMode(initialStatus);
      try {
        const id = `olimp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await onCreateGaraOlimpiadi(
          {
            id,
            titolo: olimpTitolo.trim(),
            giorno,
            oraInizio,
            campo: campo.trim(),
            stato: initialStatus,
            atleti,
            vincitoreId: '',
            vincitoreNome: '',
            vincitoreClasse: '',
            note: note.trim(),
            visibile: true,
            updatedBy: userEmail,
          },
          initialStatus === 'live'
        );
      } finally {
        setSubmittingMode(null);
      }
      return;
    }

    const validation = validateNonMixedMatchInput({
      disciplina: selectedDisciplina,
      giorno,
      fase,
      oraInizio,
      campo,
      squadraA,
      classeA,
      squadraB,
      classeB,
    });

    if (!validation.valid) {
      setFormError(validation.error);
      return;
    }

    setFormError(null);
    setSubmittingMode(initialStatus);
    try {
      const id = `part_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await onCreateMatch(
        {
          id,
          disciplina: selectedDisciplina,
          giorno,
          fase: fase.trim(),
          oraInizio,
          campo: campo.trim(),
          squadraA: squadraA.trim(),
          classeA,
          squadraB: squadraB.trim(),
          classeB,
          punteggioA: 0,
          punteggioB: 0,
          ...(selectedDisciplina === 'Pallavolo'
            ? { sets: [{ a: 0, b: 0 }], setCorrente: 1 as const }
            : {}),
          stato: initialStatus,
          note: note.trim(),
          visibile: true,
          updatedBy: userEmail,
        },
        initialStatus === 'live'
      );
    } finally {
      setSubmittingMode(null);
    }
  };

  return (
    <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-7 space-y-6">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-100">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Torna alle partite"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-zinc-200 bg-[#F8FAFC] hover:bg-zinc-100 flex items-center justify-center text-[#09090B] shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#09090B]">
              Nuovo Incontro
            </h2>
            <p className="text-xs text-zinc-500">
              Tocca le opzioni rapide per creare la partita in pochi secondi
            </p>
          </div>
        </div>
      </div>

      {/* Step 1: Disciplina & Giorno */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <span className="block text-xs font-display font-bold uppercase tracking-wider text-zinc-600">
            1. Disciplina
          </span>
          <div className="flex flex-wrap gap-2">
            {assignedDisciplines.map((d) => {
              const active = selectedDisciplina === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDisciplineSwitch(d)}
                  className={`min-h-[46px] px-4 py-2 rounded-xl font-display font-bold text-sm transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FF5500] text-white'
                      : 'bg-[#F8FAFC] border border-zinc-200 text-[#09090B] hover:border-[#FF5500]'
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-zinc-600">
            <Calendar className="w-3.5 h-3.5 text-[#FF5500]" />
            <span>2. Giorno</span>
          </span>
          <div className="grid grid-cols-3 gap-2">
            {GIORNI_EVENTO.map((g) => {
              const active = giorno === g.value;
              return (
                <button
                  key={g.value}
                  type="button"
                  onClick={() => setGiorno(g.value)}
                  className={`min-h-[46px] px-3 py-2 rounded-xl font-display font-bold text-xs sm:text-sm transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#09090B] text-white'
                      : 'bg-[#F8FAFC] border border-zinc-200 text-[#09090B] hover:border-zinc-400'
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Step 2: Fase Torneo (hidden for Olimpiadi individual races) */}
      {!isOlimpiadi && (
        <div className="space-y-2">
          <span className="block text-xs font-display font-bold uppercase tracking-wider text-zinc-600">
            3. Fase Torneo
          </span>
          <div className="flex flex-wrap gap-2">
            {FASI_TORNEO.map((f) => {
              const active = fase === f;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFase(f)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#09090B] text-white'
                      : 'bg-[#F8FAFC] border border-zinc-200 text-zinc-700 hover:border-[#FF5500]'
                  }`}
                >
                  {f}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 3: Orario & Campo/Tavolo */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label
            htmlFor="ref-ora-input"
            className="inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-zinc-600"
          >
            <Clock className="w-3.5 h-3.5 text-[#FF5500]" />
            <span>4. Orario Inizio</span>
          </label>
          <div className="flex flex-wrap gap-1.5">
            {TIME_PRESETS.map((t) => {
              const active = oraInizio === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setOraInizio(t)}
                  className={`min-h-[40px] px-2.5 py-1.5 rounded-lg font-mono text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#09090B] text-white'
                      : 'bg-[#F8FAFC] border border-zinc-200 text-zinc-700 hover:border-[#FF5500]'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
          <input
            id="ref-ora-input"
            type="time"
            value={oraInizio}
            onChange={(e) => setOraInizio(e.target.value)}
            required
            className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-zinc-300 text-base sm:text-sm font-mono text-[#09090B] focus:outline-none focus:border-[#FF5500]"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="ref-campo-input"
            className="inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-zinc-600"
          >
            <MapPin className="w-3.5 h-3.5 text-[#FF5500]" />
            <span>5. Campo / Tavolo</span>
          </label>
          <div className="flex flex-wrap gap-1.5">
            {fieldPresets.map((preset) => {
              const active = campo.trim().toLowerCase() === preset.toLowerCase();
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCampo(preset)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#09090B] text-white'
                      : 'bg-[#F8FAFC] border border-zinc-200 text-zinc-700 hover:border-[#FF5500]'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
          <input
            id="ref-campo-input"
            type="text"
            value={campo}
            onChange={(e) => setCampo(e.target.value)}
            placeholder="Es. Palestra Centrale / Tavolo 2"
            required
            className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-zinc-300 text-base sm:text-sm text-[#09090B] focus:outline-none focus:border-[#FF5500]"
          />
        </div>
      </div>

      {/* Step 4: Squadra A vs Squadra B OR Individual Olimpiadi Race Setup */}
      {isOlimpiadi ? (
        <div className="bg-[#F8FAFC] border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#FF5500] shrink-0" />
            <div>
              <h3 className="font-display font-extrabold text-sm sm:text-base text-[#09090B]">
                Nuova Gara Olimpiadi Individuale (A Persona)
              </h3>
              <p className="text-xs text-zinc-500">
                Nessun tabellone a squadre: potrai aggiungere tutti i partecipanti e proclamare il vincitore singolo.
              </p>
            </div>
          </div>

          <div>
            <label
              htmlFor="ref-olimp-titolo"
              className="block text-xs font-semibold text-zinc-700 mb-1"
            >
              Nome Gara / Specialità *
            </label>
            <input
              id="ref-olimp-titolo"
              type="text"
              value={olimpTitolo}
              onChange={(e) => setOlimpTitolo(e.target.value)}
              placeholder="Es. Corsa 100m, Salto in Lungo, Lancio del Peso"
              required
              className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-zinc-300 bg-white text-base sm:text-sm text-[#09090B] focus:outline-none focus:border-[#FF5500]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <input
              type="text"
              value={firstAtletaNome}
              onChange={(e) => setFirstAtletaNome(e.target.value)}
              placeholder="Primo partecipante (opzionale)"
              aria-label="Nome primo partecipante"
              className="min-h-[44px] px-3 py-2 rounded-xl border border-zinc-300 bg-white text-sm"
            />
            <select
              value={firstAtletaClasse}
              onChange={(e) => setFirstAtletaClasse(e.target.value)}
              aria-label="Classe primo partecipante"
              className="min-h-[44px] px-2.5 py-2 rounded-xl border border-zinc-300 bg-white text-sm font-semibold"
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
            <input
              type="text"
              value={firstAtletaMisura}
              onChange={(e) => setFirstAtletaMisura(e.target.value)}
              placeholder="Misura/Tempo iniziale"
              aria-label="Misura primo partecipante"
              className="min-h-[44px] px-3 py-2 rounded-xl border border-zinc-300 bg-white text-sm"
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <TeamTouchSelector
            sideLabel="Squadra A"
            teamName={squadraA}
            teamClass={classeA}
            suggestedTeams={suggestedTeams}
            onChangeTeamName={setSquadraA}
            onSelectClass={(cls) => {
              setClasseA(cls);
              if (!squadraA.trim()) {
                setSquadraA(`Team ${cls}`);
              }
            }}
            onSelectSuggestedTeam={(nome, cls) => {
              setSquadraA(nome);
              setClasseA(cls);
            }}
          />

          <TeamTouchSelector
            sideLabel="Squadra B"
            teamName={squadraB}
            teamClass={classeB}
            suggestedTeams={suggestedTeams}
            onChangeTeamName={setSquadraB}
            onSelectClass={(cls) => {
              setClasseB(cls);
              if (!squadraB.trim()) {
                setSquadraB(`Team ${cls}`);
              }
            }}
            onSelectSuggestedTeam={(nome, cls) => {
              setSquadraB(nome);
              setClasseB(cls);
            }}
          />
        </div>
      )}

      {/* Optional Note */}
      <div>
        <label htmlFor="ref-note-input" className="block text-xs font-semibold text-zinc-700 mb-1">
          Note arbitrali (opzionale)
        </label>
        <input
          id="ref-note-input"
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Es. Al meglio dei 3 set"
          className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-zinc-300 text-base sm:text-sm text-[#09090B] focus:outline-none focus:border-[#FF5500]"
        />
      </div>

      {formError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm font-semibold text-red-700"
        >
          {formError}
        </div>
      )}

      {/* Dual Touch Publish CTAs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
        <button
          type="button"
          disabled={submittingMode !== null}
          onClick={() => submitWithStatus('in_programma')}
          className="min-h-[52px] px-5 py-3 rounded-2xl border-2 border-[#09090B] bg-white hover:bg-zinc-50 text-[#09090B] font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Check className="w-4 h-4" />
          <span>{submittingMode === 'in_programma' ? 'Salvataggio...' : 'Salva in Programma'}</span>
        </button>

        <button
          type="button"
          disabled={submittingMode !== null}
          onClick={() => submitWithStatus('live')}
          className="min-h-[52px] px-5 py-3 rounded-2xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Radio className="w-4 h-4" />
          <span>{submittingMode === 'live' ? 'Avvio...' : 'Crea e Inizia LIVE'}</span>
        </button>
      </div>
    </section>
  );
};
