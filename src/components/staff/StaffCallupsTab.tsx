import React, { useDeferredValue, useMemo, useState } from 'react';
import { CalendarClock, Pencil, RefreshCw, Search, Trash2, UserPlus, X } from 'lucide-react';
import { DISCIPLINE, GIORNI_EVENTO, SEDI_CONVOCAZIONE_EXTRA } from '../../data/schoolData';
import type {
  AmbitoConvocazione,
  ClausolaConvocazione,
  ConvocazioneTorneo,
  GiornoEvento,
} from '../../types';
import {
  CLAUSOLE_CONVOCAZIONE,
  formatCallupTimeLabel,
  groupClassesByYear,
  isExtraCallupVenue,
  isSpecialCallupClausola,
  normalizeCallupClausola,
  sortByStartTime,
} from '../../utils/tournamentUtils';

interface StaffCallupsTabProps {
  staffEmail: string;
  convocazioni: ConvocazioneTorneo[];
  onSaveConvocazione: (
    item: Omit<ConvocazioneTorneo, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteConvocazione: (id: string) => Promise<void>;
}

export const StaffCallupsTab: React.FC<StaffCallupsTabProps> = ({
  staffEmail,
  convocazioni,
  onSaveConvocazione,
  onDeleteConvocazione,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [classe, setClasse] = useState('1C');
  const [studenteNome, setStudenteNome] = useState('');
  const [squadraNome, setSquadraNome] = useState('');
  const [disciplina, setDisciplina] = useState<AmbitoConvocazione>('Calcio');
  const [giorno, setGiorno] = useState<GiornoEvento>(1);
  const [tuttoIlGiorno, setTuttoIlGiorno] = useState(false);
  const [oraInizio, setOraInizio] = useState('10:30');
  const [oraFine, setOraFine] = useState('11:45');
  const [campo, setCampo] = useState('');
  const [clausola, setClausola] = useState<ClausolaConvocazione>('Torneo');
  const [note, setNote] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [dayFilter, setDayFilter] = useState<'all' | GiornoEvento>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'roles' | 'tornei'>('all');
  const [displayLimit, setDisplayLimit] = useState(80);
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Quick Substitute Modal State
  const [subTarget, setSubTarget] = useState<ConvocazioneTorneo | null>(null);
  const [subNewName, setSubNewName] = useState('');

  const yearGroups = useMemo(() => groupClassesByYear(), []);
  const venueSelected = isExtraCallupVenue(disciplina);
  const squadraOptional = isSpecialCallupClausola(clausola) || venueSelected;

  const resetForm = () => {
    setEditingId(null);
    setStudenteNome('');
    setSquadraNome('');
    setTuttoIlGiorno(false);
    setCampo(isExtraCallupVenue(disciplina) ? disciplina : '');
    setClausola('Torneo');
    setNote('');
  };

  const handleEdit = (item: ConvocazioneTorneo) => {
    setEditingId(item.id);
    setClasse(item.classe);
    setStudenteNome(item.studenteNome);
    setSquadraNome(item.squadraNome);
    setDisciplina(item.disciplina);
    setGiorno(item.giorno);
    setTuttoIlGiorno(Boolean(item.tuttoIlGiorno));
    setOraInizio(item.oraInizio);
    setOraFine(item.oraFine);
    setCampo(item.campo);
    setClausola(normalizeCallupClausola(item.clausola) || 'Torneo');
    setNote(item.note ?? '');
  };

  const handleAmbitoChange = (next: AmbitoConvocazione) => {
    const prevWasVenue = isExtraCallupVenue(disciplina);
    setDisciplina(next);
    if (isExtraCallupVenue(next)) {
      if (!campo.trim() || prevWasVenue) {
        setCampo(next);
      }
    } else if (prevWasVenue && campo.trim() === disciplina) {
      setCampo('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedSquadra =
      squadraNome.trim() ||
      (isSpecialCallupClausola(clausola) ? clausola : venueSelected ? disciplina : '');
    const resolvedCampo = campo.trim() || (venueSelected ? disciplina : '');
    if (!studenteNome.trim() || !resolvedSquadra || !resolvedCampo || !classe) return;
    const id = editingId ?? `conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await onSaveConvocazione(
      {
        id,
        studenteNome: studenteNome.trim(),
        classe,
        squadraNome: resolvedSquadra,
        disciplina,
        clausola,
        note: note.trim().slice(0, 300),
        giorno,
        tuttoIlGiorno,
        oraInizio: tuttoIlGiorno ? '08:00' : oraInizio,
        oraFine: tuttoIlGiorno ? (giorno === 3 ? '14:20' : '13:30') : oraFine,
        campo: resolvedCampo,
        visibile: true,
        updatedBy: staffEmail,
      },
      !editingId
    );
    resetForm();
  };

  const handleConfirmSubstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subTarget || subNewName.trim().length < 2) return;
    await onSaveConvocazione(
      {
        ...subTarget,
        studenteNome: subNewName.trim(),
        updatedBy: staffEmail,
      },
      false
    );
    setSubTarget(null);
    setSubNewName('');
  };

  const filteredList = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    const list = convocazioni.filter((c) => {
      if (dayFilter !== 'all' && c.giorno !== dayFilter) return false;
      if (roleFilter === 'roles' && !isSpecialCallupClausola(c.clausola)) return false;
      if (roleFilter === 'tornei' && isSpecialCallupClausola(c.clausola)) return false;
      if (!q) return true;
      return `${c.studenteNome} ${c.classe} ${c.squadraNome} ${c.disciplina} ${c.campo} ${c.clausola ?? ''} ${c.note ?? ''}`
        .toLowerCase()
        .includes(q);
    });
    return sortByStartTime(list).sort((a, b) => a.giorno - b.giorno);
  }, [convocazioni, deferredSearchQuery, dayFilter, roleFilter]);

  const visibleList = useMemo(
    () => filteredList.slice(0, displayLimit),
    [filteredList, displayLimit]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Add/Edit Callup Form */}
      <section className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
          <h2 className="font-display text-base font-extrabold text-[#09090B] flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#FF5500]" />
            <span>{editingId ? 'Modifica Convocazione' : 'Nuova Convocazione Torneo'}</span>
          </h2>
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="conv-classe" className="block text-xs font-semibold text-zinc-700 mb-1">
                Classe (47 classi)
              </label>
              <select
                id="conv-classe"
                value={classe}
                onChange={(e) => setClasse(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm font-semibold"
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
              <label htmlFor="conv-disc" className="block text-xs font-semibold text-zinc-700 mb-1">
                Disciplina / Sede
              </label>
              <select
                id="conv-disc"
                value={disciplina}
                onChange={(e) => handleAmbitoChange(e.target.value as AmbitoConvocazione)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm font-semibold"
              >
                <optgroup label="Tornei Sportivi">
                  {DISCIPLINE.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Sedi & Campi">
                  {SEDI_CONVOCAZIONE_EXTRA.map((sede) => (
                    <option key={sede} value={sede}>
                      {sede}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="conv-nome" className="block text-xs font-semibold text-zinc-700 mb-1">
              Nome e Cognome Studente
            </label>
            <input
              id="conv-nome"
              type="text"
              value={studenteNome}
              onChange={(e) => setStudenteNome(e.target.value)}
              placeholder="Es. Mario Rossi"
              required
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="conv-clausola" className="block text-xs font-semibold text-zinc-700 mb-1">
                Clausola / Ruolo
              </label>
              <select
                id="conv-clausola"
                value={clausola || 'Torneo'}
                onChange={(e) => {
                  const nextClausola = e.target.value as ClausolaConvocazione;
                  setClausola(nextClausola);
                  if (isSpecialCallupClausola(nextClausola) && !squadraNome.trim()) {
                    setSquadraNome(nextClausola);
                  }
                }}
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm font-semibold"
              >
                {CLAUSOLE_CONVOCAZIONE.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="conv-squadra" className="block text-xs font-semibold text-zinc-700 mb-1">
                {squadraOptional
                  ? 'Squadra / Sezione (opzionale)'
                  : 'Nome Squadra (legata alla classe)'}
              </label>
              <input
                id="conv-squadra"
                type="text"
                value={squadraNome}
                onChange={(e) => setSquadraNome(e.target.value)}
                placeholder={
                  isSpecialCallupClausola(clausola)
                    ? clausola
                    : venueSelected
                    ? disciplina
                    : 'Es. Real Panetti'
                }
                required={!squadraOptional}
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-700">
                Giorno e Fascia Oraria
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={tuttoIlGiorno}
                onClick={() => setTuttoIlGiorno((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-display font-bold transition-colors cursor-pointer ${
                  tuttoIlGiorno
                    ? 'bg-[#FF5500] border-[#FF5500] text-white'
                    : 'bg-[#F8FAFC] border-zinc-200 text-zinc-700 hover:border-[#FF5500]'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                <span>Tutto il giorno</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className={tuttoIlGiorno ? 'col-span-3 sm:col-span-1' : ''}>
                <label htmlFor="conv-giorno" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Giorno
                </label>
                <select
                  id="conv-giorno"
                  value={giorno}
                  onChange={(e) => setGiorno(Number(e.target.value) as GiornoEvento)}
                  className="w-full px-2.5 py-2 rounded-lg border border-zinc-300 text-sm font-semibold"
                >
                  {GIORNI_EVENTO.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
              {tuttoIlGiorno ? (
                <div className="col-span-3 sm:col-span-2 flex items-end">
                  <div className="w-full px-3 py-2 rounded-lg border border-[#FF5500]/35 bg-[#FFF7F2] text-xs font-display font-bold text-[#FF5500] min-h-[38px] flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 shrink-0" />
                    <span>
                      Valida per l&apos;intera giornata ({giorno === 3 ? '08:00–14:20' : '08:00–13:30'})
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label htmlFor="conv-inizio" className="block text-xs font-semibold text-zinc-700 mb-1">
                      Dalle ore
                    </label>
                    <input
                      id="conv-inizio"
                      type="time"
                      value={oraInizio}
                      onChange={(e) => setOraInizio(e.target.value)}
                      required
                      className="w-full px-2.5 py-2 rounded-lg border border-zinc-300 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="conv-fine" className="block text-xs font-semibold text-zinc-700 mb-1">
                      Alle ore
                    </label>
                    <input
                      id="conv-fine"
                      type="time"
                      value={oraFine}
                      onChange={(e) => setOraFine(e.target.value)}
                      required
                      className="w-full px-2.5 py-2 rounded-lg border border-zinc-300 text-sm font-mono"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="conv-campo" className="block text-xs font-semibold text-zinc-700">
              Campo / Luogo / Postazione
            </label>
            <input
              id="conv-campo"
              type="text"
              value={campo}
              onChange={(e) => setCampo(e.target.value)}
              placeholder="Es. Campo A / Ingresso Principale / Palestra"
              required
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {SEDI_CONVOCAZIONE_EXTRA.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCampo(preset)}
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                    campo.trim().toLowerCase() === preset.toLowerCase()
                      ? 'border-[#FF5500] bg-[#FFF7F2] text-[#FF5500]'
                      : 'border-zinc-200 bg-[#F8FAFC] text-zinc-600 hover:border-zinc-400'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="conv-note" className="block text-xs font-semibold text-zinc-700 mb-1">
              Note convocazione (opzionale)
            </label>
            <input
              id="conv-note"
              type="text"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Es. Presentarsi 10 min prima · Turno mattina"
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-bold text-sm transition-colors cursor-pointer"
          >
            {editingId ? 'Salva Modifiche Convocazione' : 'Inserisci Convocazione'}
          </button>
        </form>
      </section>

      {/* Callups List with Quick Substitute Button */}
      <section className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
        <div className="space-y-3 pb-3 border-b border-zinc-100">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="font-display text-base font-extrabold text-[#09090B]">
              Convocazioni & Sostituzione Rapida ({filteredList.length})
            </h2>
            <div className="relative min-w-[210px]">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="conv-search" className="sr-only">
                Cerca studente o classe
              </label>
              <input
                id="conv-search"
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setDisplayLimit(80);
                }}
                placeholder="Cerca alunno o classe..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-zinc-200 text-xs sm:text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { value: 'all', label: 'Tutti i giorni' },
                  { value: 1, label: 'G1 · 17/12' },
                  { value: 2, label: 'G2 · 18/12' },
                  { value: 3, label: 'G3 · 21/12' },
                ] as const
              ).map((item) => (
                <button
                  key={String(item.value)}
                  type="button"
                  onClick={() => {
                    setDayFilter(item.value);
                    setDisplayLimit(80);
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    dayFilter === item.value
                      ? 'bg-[#09090B] border-[#09090B] text-white'
                      : 'bg-[#F8FAFC] border-zinc-200 text-zinc-600 hover:border-zinc-400'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { value: 'all', label: 'Tutti' },
                  { value: 'roles', label: 'Staff & Ruoli' },
                  { value: 'tornei', label: 'Tornei' },
                ] as const
              ).map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => {
                    setRoleFilter(item.value);
                    setDisplayLimit(80);
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    roleFilter === item.value
                      ? 'bg-[#FF5500] border-[#FF5500] text-white'
                      : 'bg-[#F8FAFC] border-zinc-200 text-zinc-600 hover:border-zinc-400'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="divide-y divide-zinc-100">
          {visibleList.length === 0 ? (
            <div className="py-8 text-center text-xs sm:text-sm text-zinc-500">
              Nessuna convocazione corrisponde ai filtri selezionati.
            </div>
          ) : (
            visibleList.map((conv) => {
              const sameTitle =
                conv.disciplina.trim().toLowerCase() === conv.squadraNome.trim().toLowerCase();
              return (
                <article
                  key={conv.id}
                  className="content-auto-row py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display font-bold text-sm text-[#09090B]">
                        {conv.studenteNome}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#09090B] text-white font-mono text-[11px] font-bold">
                        {conv.classe}
                      </span>
                      {isSpecialCallupClausola(conv.clausola) && (
                        <span className="px-2 py-0.5 rounded bg-[#FFF7F2] border border-[#FF5500]/35 text-[#FF5500] font-display text-[11px] font-extrabold">
                          {conv.clausola}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-[#FF5500]">
                        {sameTitle ? conv.disciplina : `${conv.disciplina} · ${conv.squadraNome}`}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 font-mono tabular-nums">
                      Giorno {conv.giorno} ·{' '}
                      <span className={conv.tuttoIlGiorno ? 'font-bold text-[#FF5500]' : ''}>
                        {formatCallupTimeLabel(conv)}
                      </span>{' '}
                      · {conv.campo}
                    </p>
                    {conv.note && (
                      <p className="text-xs text-zinc-600">{conv.note}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSubTarget(conv);
                        setSubNewName('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF7F2] border border-[#FF5500]/40 text-[#FF5500] hover:bg-[#FF5500] hover:text-white text-xs font-display font-bold transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Sostituisci</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEdit(conv)}
                      aria-label={`Modifica convocazione ${conv.studenteNome}`}
                      className="p-2 rounded-lg text-zinc-500 hover:text-[#09090B] hover:bg-zinc-100 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConvocazione(conv.id)}
                      aria-label={`Elimina convocazione ${conv.studenteNome}`}
                      className="p-2 rounded-lg text-zinc-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {filteredList.length > visibleList.length && (
          <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-3">
            <span className="text-xs text-zinc-500 font-mono tabular-nums">
              Visualizzate {visibleList.length} di {filteredList.length}
            </span>
            <button
              type="button"
              onClick={() => setDisplayLimit((prev) => prev + 120)}
              className="px-3.5 py-1.5 rounded-lg border border-zinc-200 bg-[#F8FAFC] hover:border-[#FF5500] text-xs font-display font-bold text-[#09090B] transition-colors cursor-pointer"
            >
              Mostra altri ({Math.min(120, filteredList.length - visibleList.length)})
            </button>
          </div>
        )}
      </section>

      {/* Quick Substitute Mini-Modal */}
      {subTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sub-modal-title"
        >
          <div className="bg-white border border-zinc-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 id="sub-modal-title" className="font-display text-lg font-extrabold text-[#09090B]">
                Sostituisci Alunno Assente
              </h3>
              <button
                type="button"
                onClick={() => setSubTarget(null)}
                aria-label="Chiudi modale sostituzione"
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#F8FAFC] border border-zinc-200 rounded-xl p-3.5 text-xs space-y-1">
              <p>
                Alunno attuale: <strong className="text-[#09090B]">{subTarget.studenteNome}</strong> ({subTarget.classe})
              </p>
              <p className="text-zinc-600">
                Torneo: <strong>{subTarget.disciplina}</strong> · Squadra: <strong>{subTarget.squadraNome}</strong>
              </p>
              <p className="font-mono text-zinc-500">
                Giorno {subTarget.giorno} · {formatCallupTimeLabel(subTarget)} · {subTarget.campo}
              </p>
            </div>

            <form onSubmit={handleConfirmSubstitution} className="space-y-4">
              <div>
                <label htmlFor="sub-new-name" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Nome e Cognome Sostituto (Classe {subTarget.classe})
                </label>
                <input
                  id="sub-new-name"
                  type="text"
                  value={subNewName}
                  onChange={(e) => setSubNewName(e.target.value)}
                  placeholder="Inserisci compagno della stessa classe"
                  required
                  autoFocus
                  className="w-full px-3 py-2.5 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5500]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSubTarget(null)}
                  className="px-4 py-2 rounded-lg border border-zinc-200 text-sm font-semibold text-zinc-700 cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#FF5500] hover:bg-[#FF7A00] text-white text-sm font-display font-bold cursor-pointer"
                >
                  Conferma Sostituzione
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
