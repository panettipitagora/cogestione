import React, { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Clock,
  Crown,
  MapPin,
  Minus,
  Pencil,
  Plus,
  PlusCircle,
  Radio,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { GIORNI_EVENTO } from '../data/schoolData';
import type {
  AtletaOlimpiadi,
  GaraOlimpiadi,
  GiornoEvento,
  MatchStatus,
} from '../types';
import {
  adjustAtletaPunti,
  resolveOlimpiadiWinner,
  sortAtletiClassifica,
  validateAtletaOlimpiadiInput,
  validateGaraOlimpiadiInput,
} from '../utils/olimpiadiUtils';
import { groupClassesByYear } from '../utils/tournamentUtils';

interface OlimpiadiIndividualPanelProps {
  gare: GaraOlimpiadi[];
  userEmail: string;
  canEditStructure: boolean;
  canScore: boolean;
  defaultDay?: GiornoEvento;
  onSaveGara: (
    gara: Omit<GaraOlimpiadi, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteGara: (id: string) => Promise<void>;
}

export const OlimpiadiIndividualPanel: React.FC<OlimpiadiIndividualPanelProps> = ({
  gare,
  userEmail,
  canEditStructure,
  canScore,
  defaultDay = 1,
  onSaveGara,
  onDeleteGara,
}) => {
  const yearGroups = useMemo(() => groupClassesByYear(), []);

  // Create/Edit race form state
  const [editingGaraId, setEditingGaraId] = useState<string | null>(null);
  const [titolo, setTitolo] = useState('');
  const [giorno, setGiorno] = useState<GiornoEvento>(defaultDay);
  const [oraInizio, setOraInizio] = useState('09:30');
  const [campo, setCampo] = useState('Pista Esterna');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Per-race add individual athlete state
  const [addingAtletaGaraId, setAddingAtletaGaraId] = useState<string | null>(null);
  const [atletaNome, setAtletaNome] = useState('');
  const [atletaClasse, setAtletaClasse] = useState('4 ITIA_A');
  const [atletaMisura, setAtletaMisura] = useState('');
  const [atletaError, setAtletaError] = useState<string | null>(null);

  const [confirmDeleteGaraId, setConfirmDeleteGaraId] = useState<string | null>(null);

  const sortedGare = useMemo(() => {
    const rank = (s: MatchStatus) => (s === 'live' ? 0 : s === 'in_programma' ? 1 : 2);
    return [...gare].sort((a, b) => {
      if (rank(a.stato) !== rank(b.stato)) return rank(a.stato) - rank(b.stato);
      if (a.giorno !== b.giorno) return a.giorno - b.giorno;
      return a.oraInizio.localeCompare(b.oraInizio);
    });
  }, [gare]);

  const resetRaceForm = () => {
    setEditingGaraId(null);
    setTitolo('');
    setGiorno(defaultDay);
    setOraInizio('09:30');
    setCampo('Pista Esterna');
    setNote('');
    setFormError(null);
  };

  const startEditGara = (gara: GaraOlimpiadi) => {
    setEditingGaraId(gara.id);
    setTitolo(gara.titolo);
    setGiorno(gara.giorno);
    setOraInizio(gara.oraInizio);
    setCampo(gara.campo);
    setNote(gara.note ?? '');
    setFormError(null);
  };

  const handleSaveRaceForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateGaraOlimpiadiInput({ titolo, giorno, oraInizio, campo });
    if (!check.valid) {
      setFormError(check.error);
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      const existing = editingGaraId
        ? gare.find((g) => g.id === editingGaraId) ?? null
        : null;
      const id =
        editingGaraId ??
        `olimp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await onSaveGara(
        {
          id,
          titolo: titolo.trim(),
          giorno,
          oraInizio,
          campo: campo.trim(),
          stato: existing?.stato ?? 'in_programma',
          atleti: existing?.atleti ?? [],
          vincitoreId: existing?.vincitoreId ?? '',
          vincitoreNome: existing?.vincitoreNome ?? '',
          vincitoreClasse: existing?.vincitoreClasse ?? '',
          note: note.trim(),
          visibile: true,
          updatedBy: userEmail,
        },
        !editingGaraId
      );
      resetRaceForm();
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (gara: GaraOlimpiadi, stato: MatchStatus) => {
    await onSaveGara(
      {
        ...gara,
        stato,
        updatedBy: userEmail,
      },
      false
    );
  };

  const handleAtletaDelta = async (
    gara: GaraOlimpiadi,
    atletaId: string,
    delta: number
  ) => {
    const nextAtleti = adjustAtletaPunti(gara.atleti, atletaId, delta);
    await onSaveGara(
      {
        ...gara,
        atleti: nextAtleti,
        updatedBy: userEmail,
      },
      false
    );
  };

  const handleProclaimWinner = async (gara: GaraOlimpiadi, atletaId: string) => {
    const isAlreadyWinner = gara.vincitoreId === atletaId;
    const winner = isAlreadyWinner
      ? resolveOlimpiadiWinner(gara.atleti, '')
      : resolveOlimpiadiWinner(gara.atleti, atletaId);
    await onSaveGara(
      {
        ...gara,
        ...winner,
        stato: isAlreadyWinner ? gara.stato : 'conclusa',
        updatedBy: userEmail,
      },
      false
    );
  };

  const handleAddAthlete = async (e: React.FormEvent, gara: GaraOlimpiadi) => {
    e.preventDefault();
    const check = validateAtletaOlimpiadiInput(atletaNome, atletaClasse);
    if (!check.valid) {
      setAtletaError(check.error);
      return;
    }
    if (gara.atleti.length >= 25) {
      setAtletaError('Limite massimo di 25 partecipanti per singola gara raggiunto.');
      return;
    }
    setAtletaError(null);
    const newAtleta: AtletaOlimpiadi = {
      id: `atl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      nome: atletaNome.trim(),
      classe: atletaClasse,
      punteggio: 0,
      misura: atletaMisura.trim(),
    };
    await onSaveGara(
      {
        ...gara,
        atleti: [...gara.atleti, newAtleta],
        updatedBy: userEmail,
      },
      false
    );
    setAtletaNome('');
    setAtletaMisura('');
    setAddingAtletaGaraId(null);
  };

  const handleRemoveAthlete = async (gara: GaraOlimpiadi, atletaId: string) => {
    const nextAtleti = gara.atleti.filter((a) => a.id !== atletaId);
    const clearedWinner =
      gara.vincitoreId === atletaId
        ? { vincitoreId: '', vincitoreNome: '', vincitoreClasse: '' }
        : {
            vincitoreId: gara.vincitoreId ?? '',
            vincitoreNome: gara.vincitoreNome,
            vincitoreClasse: gara.vincitoreClasse,
          };
    await onSaveGara(
      {
        ...gara,
        atleti: nextAtleti,
        ...clearedWinner,
        updatedBy: userEmail,
      },
      false
    );
  };

  return (
    <div className="space-y-6">
      {/* Olimpiadi Individual Rules Callout */}
      <section className="bg-[#09090B] text-white rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-[#FF7A00]">
            <Award className="w-4 h-4" />
            <span>Olimpiadi · Competizione Individuale (Senza Tabellone)</span>
          </div>
          <h3 className="font-display text-lg sm:text-xl font-extrabold">
            Classifiche &amp; Vincitori a Persona ({sortedGare.length} gare)
          </h3>
          <p className="text-xs sm:text-sm text-zinc-300 max-w-2xl">
            Per le Olimpiadi non esiste tabellone a squadre: ogni studente gareggia singolarmente e viene proclamato un vincitore individuale visibile in tempo reale.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {canEditStructure && (
          <section className="lg:col-span-4 bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
              <h4 className="font-display text-base font-extrabold text-[#09090B] flex items-center gap-2">
                <PlusCircle className="w-4 h-4 text-[#FF5500]" />
                <span>
                  {editingGaraId ? 'Modifica Gara Individuale' : 'Nuova Gara Olimpiadi'}
                </span>
              </h4>
              {editingGaraId && (
                <button
                  type="button"
                  onClick={resetRaceForm}
                  className="text-xs font-semibold text-zinc-500 hover:text-[#09090B] cursor-pointer"
                >
                  Annulla
                </button>
              )}
            </div>

            <form onSubmit={handleSaveRaceForm} className="space-y-3.5">
              <div>
                <label
                  htmlFor="olimp-titolo"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Nome Gara Individuale *
                </label>
                <input
                  id="olimp-titolo"
                  type="text"
                  value={titolo}
                  onChange={(e) => setTitolo(e.target.value)}
                  placeholder="Es. Corsa 100m, Salto in Lungo, Lancio del Peso"
                  required
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-zinc-300 text-sm text-[#09090B] focus:outline-none focus:border-[#FF5500]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="olimp-giorno"
                    className="block text-xs font-semibold text-zinc-700 mb-1"
                  >
                    Giorno
                  </label>
                  <select
                    id="olimp-giorno"
                    value={giorno}
                    onChange={(e) =>
                      setGiorno(Number(e.target.value) as GiornoEvento)
                    }
                    className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-zinc-300 text-sm font-semibold"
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
                    htmlFor="olimp-ora"
                    className="block text-xs font-semibold text-zinc-700 mb-1"
                  >
                    Orario
                  </label>
                  <input
                    id="olimp-ora"
                    type="time"
                    value={oraInizio}
                    onChange={(e) => setOraInizio(e.target.value)}
                    required
                    className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-zinc-300 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="olimp-campo"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Campo / Pista *
                </label>
                <input
                  id="olimp-campo"
                  type="text"
                  value={campo}
                  onChange={(e) => setCampo(e.target.value)}
                  placeholder="Es. Pista Esterna / Cortile Centrale"
                  required
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-zinc-300 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="olimp-note"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Regole / Note (opzionale)
                </label>
                <input
                  id="olimp-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Es. Vince il miglior tempo individuale"
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-zinc-300 text-sm"
                />
              </div>

              {formError && (
                <p role="alert" className="text-xs font-semibold text-red-600">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[46px] py-2.5 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] disabled:opacity-50 text-white font-display font-bold text-sm transition-colors cursor-pointer"
              >
                {saving
                  ? 'Salvataggio...'
                  : editingGaraId
                  ? 'Salva Modifiche Gara'
                  : 'Crea Gara Individuale'}
              </button>
            </form>
          </section>
        )}

        <section
          className={`${canEditStructure ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-4`}
        >
          {sortedGare.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-8 text-center space-y-2">
              <Award className="w-8 h-8 text-zinc-300 mx-auto" />
              <p className="font-display font-bold text-base text-[#09090B]">
                Nessuna gara individuale Olimpiadi inserita
              </p>
              <p className="text-sm text-zinc-500">
                Crea una gara individuale per aggiungere gli studenti partecipanti e proclamare il vincitore singolo.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {sortedGare.map((gara) => {
                const isLive = gara.stato === 'live';
                const sortedAthletes = sortAtletiClassifica(gara.atleti);

                return (
                  <article
                    key={gara.id}
                    className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
                      isLive
                        ? 'surface-active-orange border-[#FF5500]'
                        : 'bg-white border-zinc-200'
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-zinc-100">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-display font-extrabold text-xs uppercase tracking-wider text-[#FF5500]">
                            Olimpiadi · A Persona
                          </span>
                          <span className="font-mono text-xs text-zinc-500 inline-flex items-center gap-1 tabular-nums">
                            <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                            G{gara.giorno}
                          </span>
                          <span className="font-mono text-xs text-zinc-500 inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-zinc-400" />
                            {gara.oraInizio}
                          </span>
                          <span className="text-xs text-zinc-500 inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                            {gara.campo}
                          </span>
                        </div>
                        <h4 className="font-display text-base sm:text-lg font-extrabold text-[#09090B]">
                          {gara.titolo}
                        </h4>
                        {gara.note && (
                          <p className="text-xs text-zinc-500">{gara.note}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {canEditStructure && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditGara(gara)}
                              aria-label={`Modifica gara ${gara.titolo}`}
                              className="min-h-[40px] min-w-[40px] rounded-xl text-zinc-500 hover:text-[#09090B] hover:bg-zinc-100 flex items-center justify-center cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {confirmDeleteGaraId === gara.id ? (
                              <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteGara(gara.id);
                                    setConfirmDeleteGaraId(null);
                                  }}
                                  className="text-xs font-bold text-red-600 cursor-pointer"
                                >
                                  Conferma
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteGaraId(null)}
                                  className="text-xs text-zinc-600 cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteGaraId(gara.id)}
                                aria-label={`Elimina gara ${gara.titolo}`}
                                className="min-h-[40px] min-w-[40px] rounded-xl text-zinc-500 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {/* 3-State Segmented Status Control (Big Touch Buttons) */}
                    {canScore && (
                      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-zinc-100">
                        {(['in_programma', 'live', 'conclusa'] as MatchStatus[]).map(
                          (st) => {
                            const active = gara.stato === st;
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => handleStatusChange(gara, st)}
                                className={`min-h-[44px] rounded-lg text-xs font-display font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                                  active
                                    ? st === 'live'
                                      ? 'bg-[#FF5500] text-white'
                                      : 'bg-[#09090B] text-white'
                                    : 'text-zinc-600 hover:text-[#09090B]'
                                }`}
                              >
                                {st === 'live' && active && (
                                  <Radio className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>
                                  {st === 'in_programma'
                                    ? 'Attesa'
                                    : st === 'live'
                                    ? 'LIVE'
                                    : 'Conclusa'}
                                </span>
                              </button>
                            );
                          }
                        )}
                      </div>
                    )}

                    {/* Proclaimed Individual Winner Banner */}
                    {gara.vincitoreNome && (
                      <div className="rounded-xl bg-[#09090B] text-white px-4 py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Crown className="w-5 h-5 text-[#FF7A00] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] font-display font-bold uppercase tracking-wider text-[#FF7A00]">
                              Vincitore Individuale (1° Posto)
                            </p>
                            <p className="font-display font-extrabold text-sm sm:text-base truncate">
                              {gara.vincitoreNome}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#FF5500] text-white shrink-0">
                          {gara.vincitoreClasse}
                        </span>
                      </div>
                    )}

                    {/* Individual Athletes Leaderboard & Scoring */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-display font-bold uppercase tracking-wider text-zinc-600 inline-flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#FF5500]" />
                          <span>Partecipanti ({sortedAthletes.length})</span>
                        </span>
                        {canScore && (
                          <button
                            type="button"
                            onClick={() => {
                              setAtletaError(null);
                              setAddingAtletaGaraId((prev) =>
                                prev === gara.id ? null : gara.id
                              );
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF7F2] border border-[#FF5500]/35 text-[#FF5500] hover:bg-[#FF5500] hover:text-white text-xs font-display font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>+ Aggiungi Persona</span>
                          </button>
                        )}
                      </div>

                      {addingAtletaGaraId === gara.id && canScore && (
                        <form
                          onSubmit={(e) => handleAddAthlete(e, gara)}
                          className="bg-[#F8FAFC] border border-zinc-200 rounded-xl p-3.5 space-y-2.5"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={atletaNome}
                              onChange={(e) => setAtletaNome(e.target.value)}
                              placeholder="Nome e Cognome *"
                              aria-label="Nome studente atleta"
                              required
                              className="min-h-[42px] px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-sm"
                            />
                            <select
                              value={atletaClasse}
                              onChange={(e) => setAtletaClasse(e.target.value)}
                              aria-label="Classe studente atleta"
                              className="min-h-[42px] px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white text-sm font-semibold"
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
                              value={atletaMisura}
                              onChange={(e) => setAtletaMisura(e.target.value)}
                              placeholder="Tempo/Misura (es. 11.4s)"
                              aria-label="Tempo o misura atleta"
                              className="min-h-[42px] px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-sm"
                            />
                          </div>
                          {atletaError && (
                            <p role="alert" className="text-xs font-semibold text-red-600">
                              {atletaError}
                            </p>
                          )}
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setAddingAtletaGaraId(null)}
                              className="min-h-[38px] px-3 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-600 cursor-pointer"
                            >
                              Annulla
                            </button>
                            <button
                              type="submit"
                              className="min-h-[38px] px-4 rounded-lg bg-[#09090B] text-white text-xs font-display font-bold cursor-pointer"
                            >
                              Aggiungi Partecipante
                            </button>
                          </div>
                        </form>
                      )}

                      {sortedAthletes.length === 0 ? (
                        <p className="text-xs text-zinc-500 py-3">
                          Nessun partecipante registrato: aggiungi almeno un atleta individuale.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {sortedAthletes.map((atleta, idx) => {
                            const isWinner = gara.vincitoreId === atleta.id;
                            return (
                              <div
                                key={atleta.id}
                                className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                                  isWinner
                                    ? 'bg-[#FFF7F2] border-[#FF5500]'
                                    : 'bg-[#F8FAFC] border-zinc-200'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span
                                    className={`w-7 h-7 rounded-lg font-mono text-xs font-extrabold flex items-center justify-center shrink-0 ${
                                      isWinner
                                        ? 'bg-[#FF5500] text-white'
                                        : 'bg-[#09090B] text-white'
                                    }`}
                                  >
                                    {idx + 1}°
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-display font-extrabold text-sm text-[#09090B] truncate">
                                        {atleta.nome}
                                      </span>
                                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-zinc-200 text-[#FF5500]">
                                        {atleta.classe}
                                      </span>
                                      {atleta.misura && (
                                        <span className="font-mono text-[11px] text-zinc-600">
                                          {atleta.misura}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  <span className="font-mono text-base font-extrabold text-[#09090B] tabular-nums px-2">
                                    {atleta.punteggio} pt
                                  </span>

                                  {canScore && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleAtletaDelta(gara, atleta.id, -1)
                                        }
                                        disabled={atleta.punteggio <= 0}
                                        aria-label={`Diminuisci punteggio ${atleta.nome}`}
                                        className="min-h-[44px] min-w-[44px] rounded-xl border border-zinc-300 bg-white hover:bg-zinc-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                                      >
                                        <Minus className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleAtletaDelta(gara, atleta.id, 1)
                                        }
                                        aria-label={`Aumenta punteggio ${atleta.nome}`}
                                        className="min-h-[44px] px-3.5 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-extrabold text-sm inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Plus className="w-4 h-4" />
                                        <span>1</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleProclaimWinner(gara, atleta.id)
                                        }
                                        className={`min-h-[44px] px-3 rounded-xl border text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                                          isWinner
                                            ? 'bg-[#09090B] border-[#09090B] text-white'
                                            : 'bg-white border-zinc-300 text-[#09090B] hover:border-[#FF5500]'
                                        }`}
                                      >
                                        <Crown className="w-3.5 h-3.5 text-[#FF7A00]" />
                                        <span>{isWinner ? 'Vincitore' : 'Proclama 1°'}</span>
                                      </button>
                                      {canEditStructure && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleRemoveAthlete(gara, atleta.id)
                                          }
                                          aria-label={`Rimuovi partecipante ${atleta.nome}`}
                                          className="min-h-[44px] min-w-[40px] rounded-xl text-zinc-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
