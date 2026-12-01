import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Database,
  FileText,
  Film,
  FlaskConical,
  Megaphone,
  Search,
  Volume2,
  XCircle,
} from 'lucide-react';
import { CLASSI_ISTITUTO, isSuperAdminEmail } from '../../data/schoolData';
import type {
  ImpostazioniEvento,
  LimBroadcast,
  LimBroadcastTarget,
  StatoEvento,
} from '../../types';
import { isDemoModeEnabled, resolveStatoEvento } from '../../utils/eventConfigUtils';
import { playAirplaneSeatbeltChime } from '../../utils/limAudio';
import {
  DEFAULT_LIM_BROADCAST,
  formatLimBroadcastTargetLabel,
} from '../../utils/limBroadcastUtils';

interface StaffSettingsTabProps {
  staffEmail: string;
  impostazioni: ImpostazioniEvento;
  limBroadcast?: LimBroadcast;
  onSaveImpostazioni: (settings: ImpostazioniEvento) => Promise<void>;
  onSendLimBroadcast?: (broadcast: LimBroadcast) => Promise<void>;
  isDemoMode: boolean;
  onSyncSeedToFirestore?: () => Promise<number>;
  onSyncDistinteToFirestore?: () => Promise<number>;
}

const STATO_OPTIONS: { value: StatoEvento; label: string; desc: string }[] = [
  { value: 0, label: '0 · Stay Tuned', desc: 'Schermata attesa con 3 puntini' },
  { value: 1, label: '1 · Giorno 1', desc: 'Apertura Cultura & Ottavi di Finale' },
  { value: 2, label: '2 · Giorno 2', desc: 'Laboratori & Eliminazione Diretta' },
  { value: 3, label: '3 · Giorno 3', desc: 'Assemblea Finale & Finalissime' },
  { value: 4, label: '4 · Assemblea Today', desc: 'Da domani partono le vacanze' },
];

export const StaffSettingsTab: React.FC<StaffSettingsTabProps> = ({
  staffEmail,
  impostazioni,
  limBroadcast = DEFAULT_LIM_BROADCAST,
  onSaveImpostazioni,
  onSendLimBroadcast,
  isDemoMode,
  onSyncSeedToFirestore,
  onSyncDistinteToFirestore,
}) => {
  const isUntouchable = isSuperAdminEmail(staffEmail);
  const [giornoEvento, setGiornoEvento] = useState<StatoEvento>(() =>
    resolveStatoEvento(impostazioni.giornoEvento)
  );
  const [cineforumDriveUrl, setCineforumDriveUrl] = useState(
    impostazioni.cineforumDriveUrl ?? ''
  );
  const [demoAbilitate, setDemoAbilitate] = useState<0 | 1>(() =>
    isDemoModeEnabled(impostazioni.demoAbilitate) ? 1 : 0
  );
  const [bannerAttivo, setBannerAttivo] = useState(impostazioni.bannerAttivo);
  const [bannerTitolo, setBannerTitolo] = useState(impostazioni.bannerTitolo);
  const [bannerTesto, setBannerTesto] = useState(impostazioni.bannerTesto);
  const [bannerLivello, setBannerLivello] = useState<'info' | 'urgente'>(
    impostazioni.bannerLivello
  );
  const [regolamentoPdfUrl, setRegolamentoPdfUrl] = useState(
    impostazioni.regolamentoPdfUrl
  );
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  // Untouchables-only LIM Audio Chime & Giant Emergency Broadcast State
  const [broadcastScope, setBroadcastScope] = useState<LimBroadcastTarget>(
    limBroadcast.targetScope
  );
  const [broadcastClasses, setBroadcastClasses] = useState<string[]>(
    limBroadcast.targetClasses
  );
  const [classFilterText, setClassFilterText] = useState('');
  const deferredClassFilter = useDeferredValue(classFilterText);
  const [urgenzaTitolo, setUrgenzaTitolo] = useState(
    limBroadcast.urgenzaTitolo || 'AVVISO URGENTE'
  );
  const [urgenzaTesto, setUrgenzaTesto] = useState(limBroadcast.urgenzaTesto);
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastFeedback, setBroadcastFeedback] = useState<string | null>(null);

  const filteredAllClasses = useMemo(() => {
    const q = deferredClassFilter.trim().toLowerCase();
    if (!q) return CLASSI_ISTITUTO;
    return CLASSI_ISTITUTO.filter((c) => c.toLowerCase().includes(q));
  }, [deferredClassFilter]);

  const toggleBroadcastClass = (cls: string) => {
    setBroadcastClasses((prev) =>
      prev.includes(cls) ? prev.filter((item) => item !== cls) : [...prev, cls]
    );
  };

  const handleDispatchChimeOnly = async () => {
    if (!isUntouchable || !onSendLimBroadcast) return;
    if (broadcastScope === 'specific_classes' && broadcastClasses.length === 0) {
      setBroadcastFeedback('Seleziona almeno una classe prima di inviare il suono.');
      return;
    }
    setBroadcastSending(true);
    setBroadcastFeedback(null);
    try {
      const nextPayload: LimBroadcast = {
        id: 'corrente',
        targetScope: broadcastScope,
        targetClasses: broadcastScope === 'specific_classes' ? broadcastClasses : [],
        suonoNonce: Date.now(),
        urgenzaAttiva: limBroadcast.urgenzaAttiva,
        urgenzaTitolo: limBroadcast.urgenzaTitolo,
        urgenzaTesto: limBroadcast.urgenzaTesto,
        visibile: true,
        updatedBy: staffEmail,
      };
      await onSendLimBroadcast(nextPayload);
      setBroadcastFeedback(
        `Suono dolce (cintura aereo) inviato a: ${formatLimBroadcastTargetLabel(nextPayload)}.`
      );
    } finally {
      setBroadcastSending(false);
    }
  };

  const handleActivateUrgentLim = async () => {
    if (!isUntouchable || !onSendLimBroadcast) return;
    if (broadcastScope === 'specific_classes' && broadcastClasses.length === 0) {
      setBroadcastFeedback('Seleziona almeno una classe destinataria.');
      return;
    }
    if (!urgenzaTesto.trim()) {
      setBroadcastFeedback('Scrivi il testo dell’avviso urgente prima di inviarlo alle LIM.');
      return;
    }
    setBroadcastSending(true);
    setBroadcastFeedback(null);
    try {
      const nextPayload: LimBroadcast = {
        id: 'corrente',
        targetScope: broadcastScope,
        targetClasses: broadcastScope === 'specific_classes' ? broadcastClasses : [],
        suonoNonce: Date.now(),
        urgenzaAttiva: true,
        urgenzaTitolo: (urgenzaTitolo.trim() || 'AVVISO URGENTE').slice(0, 120),
        urgenzaTesto: urgenzaTesto.trim().slice(0, 400),
        visibile: true,
        updatedBy: staffEmail,
      };
      await onSendLimBroadcast(nextPayload);
      setBroadcastFeedback(
        `Suono + Avviso Gigante attivati su: ${formatLimBroadcastTargetLabel(nextPayload)}.`
      );
    } finally {
      setBroadcastSending(false);
    }
  };

  const handleDeactivateUrgentLim = async () => {
    if (!isUntouchable || !onSendLimBroadcast) return;
    setBroadcastSending(true);
    setBroadcastFeedback(null);
    try {
      await onSendLimBroadcast({
        ...limBroadcast,
        id: 'corrente',
        urgenzaAttiva: false,
        visibile: true,
        updatedBy: staffEmail,
      });
      setBroadcastFeedback('Avviso gigante disattivato su tutte le LIM.');
    } finally {
      setBroadcastSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveImpostazioni({
      bannerAttivo,
      bannerTitolo: bannerTitolo.trim(),
      bannerTesto: bannerTesto.trim(),
      bannerLivello,
      regolamentoPdfUrl: regolamentoPdfUrl.trim(),
      giornoEvento,
      cineforumDriveUrl: cineforumDriveUrl.trim(),
      demoAbilitate,
      updatedBy: staffEmail ? 'Staff Lista 1 EN-CORE' : 'Staff Lista 1 EN-CORE',
    });
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 3000);
  };

  const handleSeedClick = async () => {
    if (!onSyncSeedToFirestore) return;
    const count = await onSyncSeedToFirestore();
    setSyncResult(
      count > 0
        ? `Sincronizzazione completata: ${count} record ufficiali caricati su Firestore.`
        : 'Il database Firestore contiene già i dati ufficiali.'
    );
  };

  const handleDistinteClick = async () => {
    if (!onSyncDistinteToFirestore) return;
    const count = await onSyncDistinteToFirestore();
    setSyncResult(
      count > 0
        ? `Distinte 2026 importate: ${count} squadre caricate su Firestore (senza tabelloni né orari).`
        : 'Tutte le 84 squadre delle Distinte 2026 sono già presenti su Firestore.'
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="pb-3 border-b border-zinc-100">
          <h2 className="font-display text-lg font-extrabold text-[#09090B] flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#FF5500]" />
            <span>Stato Evento Firebase, Cineforum &amp; Avvisi</span>
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Tutti i parametri in <span className="font-mono">impostazioni/evento</span> sono sincronizzati in tempo reale anche sulla pagina pubblica.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Firebase Event Day / State Controller (0..4) */}
          <div className="space-y-2.5">
            <label className="text-xs font-display font-bold uppercase tracking-wider text-zinc-700 flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-[#FF5500]" />
              <span>Giorno / Stato Piattaforma (<span className="font-mono">giornoEvento: 0–4</span>)</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {STATO_OPTIONS.map((opt) => {
                const active = giornoEvento === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setGiornoEvento(opt.value)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'surface-active-orange border-[#FF5500] ring-1 ring-[#FF5500]'
                        : 'bg-[#F8FAFC] border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    <p className={`font-display font-extrabold text-xs ${active ? 'text-[#FF5500]' : 'text-[#09090B]'}`}>
                      {opt.label}
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cineforum Google Drive Link (Public, No Login) */}
          <div className="pt-2 border-t border-zinc-100">
            <label htmlFor="set-cineforum" className="text-xs font-semibold text-zinc-700 mb-1 flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5 text-[#FF5500]" />
              <span>Link Google Drive — Cineforum in Classe (<span className="font-mono">cineforumDriveUrl</span>)</span>
            </label>
            <input
              id="set-cineforum"
              type="url"
              value={cineforumDriveUrl}
              onChange={(e) => setCineforumDriveUrl(e.target.value)}
              placeholder="https://drive.google.com/drive/folders/..."
              className="w-full px-3 py-2.5 rounded-lg border border-zinc-300 text-sm font-mono"
            />
          </div>

          {/* Demo Mode Toggle (0 | 1) */}
          <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl border border-zinc-200 bg-[#F8FAFC]">
            <div className="space-y-0.5">
              <p className="text-sm font-display font-bold text-[#09090B] flex items-center gap-1.5">
                <FlaskConical className="w-4 h-4 text-[#FF5500]" />
                <span>Prove Modalità Demo (<span className="font-mono text-xs">demoAbilitate</span>)</span>
              </p>
              <p className="text-xs text-zinc-500">
                <span className="font-mono">0</span> = disattivate · <span className="font-mono">1</span> = quadrati di test ruoli visibili in home.
              </p>
            </div>
            <div className="flex items-center gap-1 bg-white border border-zinc-200 rounded-lg p-1 shrink-0">
              <button
                type="button"
                onClick={() => setDemoAbilitate(0)}
                className={`px-3 py-1.5 rounded-md text-xs font-mono font-bold cursor-pointer ${
                  demoAbilitate === 0 ? 'bg-[#09090B] text-white' : 'text-zinc-600'
                }`}
              >
                0 (OFF)
              </button>
              <button
                type="button"
                onClick={() => setDemoAbilitate(1)}
                className={`px-3 py-1.5 rounded-md text-xs font-mono font-bold cursor-pointer ${
                  demoAbilitate === 1 ? 'bg-[#FF5500] text-white' : 'text-zinc-600'
                }`}
              >
                1 (ON)
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between p-3.5 rounded-xl border border-zinc-200 bg-[#F8FAFC] cursor-pointer">
            <div>
              <p className="text-sm font-display font-bold text-[#09090B]">
                Mostra Banner Avviso Globale
              </p>
              <p className="text-xs text-zinc-500">
                Attiva o disattiva la barra di comunicazione in tempo reale.
              </p>
            </div>
            <input
              type="checkbox"
              checked={bannerAttivo}
              onChange={(e) => setBannerAttivo(e.target.checked)}
              className="w-5 h-5 accent-[#FF5500]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="set-titolo" className="block text-xs font-semibold text-zinc-700 mb-1">
                Titolo Avviso
              </label>
              <input
                id="set-titolo"
                type="text"
                value={bannerTitolo}
                onChange={(e) => setBannerTitolo(e.target.value)}
                placeholder="Es. Aggiornamento Campi"
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="set-livello" className="block text-xs font-semibold text-zinc-700 mb-1">
                Urgenza
              </label>
              <select
                id="set-livello"
                value={bannerLivello}
                onChange={(e) => setBannerLivello(e.target.value as 'info' | 'urgente')}
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm font-semibold"
              >
                <option value="urgente">Urgente (Arancio/Nero)</option>
                <option value="info">Informativo</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="set-testo" className="block text-xs font-semibold text-zinc-700 mb-1">
              Testo Comunicazione
            </label>
            <textarea
              id="set-testo"
              rows={3}
              value={bannerTesto}
              onChange={(e) => setBannerTesto(e.target.value)}
              placeholder="Scrivi l'avviso per studenti e docenti..."
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm"
            />
          </div>

          <div className="pt-2 border-t border-zinc-100">
            <label htmlFor="set-pdf" className="text-xs font-semibold text-zinc-700 mb-1 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#FF5500]" />
              <span>URL Diretto PDF Ufficiale Regolamenti</span>
            </label>
            <input
              id="set-pdf"
              type="url"
              value={regolamentoPdfUrl}
              onChange={(e) => setRegolamentoPdfUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm font-mono"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {savedFeedback ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                Impostazioni pubblicate
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-bold text-sm transition-colors cursor-pointer"
            >
              Salva e Pubblica Impostazioni
            </button>
          </div>
        </form>
      </section>

      <div className="lg:col-span-5 space-y-6">
        {isUntouchable && onSendLimBroadcast && (
          <section className="bg-[#09090B] text-white border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="pb-3 border-b border-white/10 space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-display font-extrabold uppercase tracking-wider text-[#FF7A00]">
                <BellRing className="w-4 h-4" />
                <span>Campanella &amp; Urgenze LIM · Solo Intoccabili</span>
              </div>
              <p className="text-xs text-zinc-300">
                Invia un dolce suono stile cabina aereo o un avviso gigante a tutto schermo alle aule <span className="font-mono text-[#FF7A00]">/staff</span> e ai laboratori.
              </p>
            </div>

            {limBroadcast.urgenzaAttiva && (
              <div className="rounded-xl bg-[#FF5500] text-white p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display font-extrabold text-xs uppercase tracking-wider">
                    Avviso Gigante Attivo Ora
                  </p>
                  <p className="text-xs truncate">
                    {limBroadcast.urgenzaTitolo}: {limBroadcast.urgenzaTesto}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={broadcastSending}
                  onClick={handleDeactivateUrgentLim}
                  className="px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-900 text-white text-xs font-display font-bold shrink-0 cursor-pointer"
                >
                  Disattiva
                </button>
              </div>
            )}

            {/* Target Scope Selection */}
            <div className="space-y-2">
              <span className="block text-[11px] font-display font-bold uppercase tracking-wider text-zinc-400">
                Destinatari LIM (/staff)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'all', label: 'Tutte (Aule + Lab)' },
                    { id: 'classi', label: 'Solo Aule (/staff)' },
                    { id: 'laboratori', label: 'Solo Laboratori' },
                    { id: 'specific_classes', label: 'Classi Specifiche' },
                  ] as const
                ).map((opt) => {
                  const active = broadcastScope === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBroadcastScope(opt.id)}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-display font-bold text-left cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#FF5500] border-[#FF5500] text-white'
                          : 'bg-white/5 border-white/15 text-zinc-200 hover:border-[#FF7A00]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Specific Class Selector (Only when specific_classes selected) */}
            {broadcastScope === 'specific_classes' && (
              <div className="bg-white/5 border border-white/10 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-zinc-300">
                    {broadcastClasses.length} classi selezionate
                  </span>
                  {broadcastClasses.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBroadcastClasses([])}
                      className="text-[11px] font-semibold text-[#FF7A00] hover:underline cursor-pointer"
                    >
                      Azzera selezione
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={classFilterText}
                    onChange={(e) => setClassFilterText(e.target.value)}
                    placeholder="Filtra classe (es. 1G, 4 ITIA)..."
                    aria-label="Filtra classi destinatarie LIM"
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-zinc-900 border border-white/15 text-xs text-white placeholder:text-zinc-500"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {filteredAllClasses.map((cls) => {
                    const selected = broadcastClasses.includes(cls);
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => toggleBroadcastClass(cls)}
                        className={`px-2 py-1 rounded-md font-mono text-[11px] font-bold cursor-pointer ${
                          selected
                            ? 'bg-[#FF5500] text-white'
                            : 'bg-zinc-900 border border-white/15 text-zinc-300 hover:border-[#FF7A00]'
                        }`}
                      >
                        {cls}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Gentle Airplane Seatbelt Chime Controls */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={broadcastSending}
                onClick={handleDispatchChimeOnly}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-white text-[#09090B] hover:bg-zinc-200 disabled:opacity-50 font-display font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-[#FF5500]" />
                <span>Invia Suono Dolce (Aereo)</span>
              </button>
              <button
                type="button"
                onClick={() => void playAirplaneSeatbeltChime()}
                title="Ascolta anteprima sul tuo dispositivo"
                className="min-h-[44px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-zinc-200 cursor-pointer"
              >
                Prova qui
              </button>
            </div>

            {/* Giant Urgent LIM Alert Form */}
            <div className="pt-3 border-t border-white/10 space-y-2.5">
              <p className="text-[11px] font-display font-bold uppercase tracking-wider text-[#FF7A00] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Avviso Gigante a Schermo Intero (Emergenza)</span>
              </p>
              <input
                type="text"
                maxLength={120}
                value={urgenzaTitolo}
                onChange={(e) => setUrgenzaTitolo(e.target.value)}
                placeholder="Titolo avviso urgente (es. AVVISO URGENTE)"
                aria-label="Titolo avviso urgente LIM"
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/15 text-xs font-display font-bold text-white placeholder:text-zinc-500"
              />
              <textarea
                rows={2}
                maxLength={400}
                value={urgenzaTesto}
                onChange={(e) => setUrgenzaTesto(e.target.value)}
                placeholder="Messaggio grandissimo che coprirà le LIM selezionate..."
                aria-label="Testo avviso urgente LIM"
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/15 text-xs text-white placeholder:text-zinc-500"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={broadcastSending}
                  onClick={handleActivateUrgentLim}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] disabled:opacity-50 text-white font-display font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>Suona + Attiva Avviso Gigante</span>
                </button>
                {limBroadcast.urgenzaAttiva && (
                  <button
                    type="button"
                    disabled={broadcastSending}
                    onClick={handleDeactivateUrgentLim}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-display font-bold text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Chiudi</span>
                  </button>
                )}
              </div>
            </div>

            {broadcastFeedback && (
              <p className="text-xs font-medium text-emerald-300 bg-emerald-950/60 border border-emerald-700/50 rounded-lg p-2.5">
                {broadcastFeedback}
              </p>
            )}
          </section>
        )}

      <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
        <div className="pb-3 border-b border-zinc-100">
          <h2 className="font-display text-base font-extrabold text-[#09090B] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#FF5500]" />
            <span>Inizializzazione Database Firestore</span>
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Sincronizza la lista ufficiale dei 172 Docenti e il calendario base sul progetto Firebase collegato.
          </p>
        </div>

        <div className="bg-[#F8FAFC] border border-zinc-200 rounded-xl p-4 space-y-1.5 text-xs text-zinc-600">
          <p className="font-display font-bold text-[#09090B]">
            Campi modificabili anche da Console Firebase:
          </p>
          <p>
            Collezione <span className="font-mono text-[#FF5500]">impostazioni</span> → Documento <span className="font-mono text-[#FF5500]">evento</span>:
          </p>
          <ul className="list-disc pl-4 space-y-0.5 font-mono text-[11px]">
            <li>giornoEvento: 0 | 1 | 2 | 3 | 4</li>
            <li>cineforumDriveUrl: &quot;https://drive.google.com/...&quot;</li>
            <li>demoAbilitate: 0 | 1</li>
          </ul>
        </div>

        {isDemoMode ? (
          <p className="text-sm text-zinc-600 bg-[#F8FAFC] border border-zinc-200 rounded-xl p-4">
            Stai utilizzando la <strong>Modalità Demo</strong> locale. Accedi con Google per sincronizzare i dati direttamente su Cloud Firestore.
          </p>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleSeedClick}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-[#18181B] text-white font-display font-bold text-sm transition-colors cursor-pointer"
            >
              Sincronizza 172 Docenti &amp; Dati Iniziali su Firestore
            </button>
            {onSyncDistinteToFirestore && (
              <button
                type="button"
                onClick={handleDistinteClick}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-bold text-sm transition-colors cursor-pointer"
              >
                Importa solo Distinte 2026 (Calcio &amp; Pallavolo · 84 squadre)
              </button>
            )}
            {syncResult && (
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                {syncResult}
              </p>
            )}
          </div>
        )}
      </section>
      </div>
    </div>
  );
};
