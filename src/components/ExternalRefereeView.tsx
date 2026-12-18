import React, { useMemo, useState } from 'react';
import { ArrowRight, Gavel, Home, ShieldAlert, UserCheck } from 'lucide-react';
import { DISCIPLINE } from '../data/schoolData';
import type {
  ConvocazioneTorneo,
  GaraOlimpiadi,
  GiornoEvento,
  PartitaTorneo,
  SquadraTorneo,
  TabelloneTorneo,
  UserProfile,
} from '../types';
import { normalizeBasePath } from '../utils/limRouteUtils';
import { BrandLogo } from './BrandLogo';
import { Footer } from './Footer';
import { RefereeConsole } from './RefereeConsole';

const STORAGE_KEY = 'encore_external_referee_name';

function readStoredRefereeName(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function writeStoredRefereeName(name: string): void {
  try {
    if (name) {
      window.localStorage.setItem(STORAGE_KEY, name);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

interface ExternalRefereeViewProps {
  partite: PartitaTorneo[];
  convocazioni: ConvocazioneTorneo[];
  squadre: SquadraTorneo[];
  tabelloni: TabelloneTorneo[];
  olimpiadiGare: GaraOlimpiadi[];
  defaultDay: GiornoEvento;
  onSavePartita: (
    partita: Omit<PartitaTorneo, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeletePartita: (id: string) => Promise<void>;
  onSaveTabellone: (
    bracket: Omit<TabelloneTorneo, 'createdAt' | 'updatedAt'>,
    options?: { isStructureReset?: boolean }
  ) => Promise<void>;
  onSaveGaraOlimpiadi: (
    gara: Omit<GaraOlimpiadi, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteGaraOlimpiadi: (id: string) => Promise<void>;
}

export const ExternalRefereeView: React.FC<ExternalRefereeViewProps> = ({
  partite,
  convocazioni,
  squadre,
  tabelloni,
  olimpiadiGare,
  defaultDay,
  onSavePartita,
  onDeletePartita,
  onSaveTabellone,
  onSaveGaraOlimpiadi,
  onDeleteGaraOlimpiadi,
}) => {
  const initialName = useMemo(() => readStoredRefereeName().trim(), []);
  const [confirmedName, setConfirmedName] = useState<string>(() =>
    initialName.length >= 2 ? initialName : ''
  );
  const [draftName, setDraftName] = useState<string>(() => initialName);
  const [nameError, setNameError] = useState<string | null>(null);

  const portalHomePath = normalizeBasePath(import.meta.env.BASE_URL);

  const syntheticUser = useMemo<UserProfile>(
    () => ({
      uid: 'external_referee',
      email: `Arbitro esterno: ${confirmedName.slice(0, 140)}`,
      displayName: confirmedName,
      role: 'studente',
      sede: '',
      classe: '',
      isStaff: false,
      arbitroTornei: [...DISCIPLINE],
    }),
    [confirmedName]
  );

  const handleConfirmName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 2) {
      setNameError('Inserisci almeno 2 caratteri (Nome e Cognome) per accedere alla console.');
      return;
    }
    if (cleaned.length > 80) {
      setNameError('Il nome può contenere al massimo 80 caratteri.');
      return;
    }
    setNameError(null);
    writeStoredRefereeName(cleaned);
    setDraftName(cleaned);
    setConfirmedName(cleaned);
  };

  const handleChangeReferee = () => {
    writeStoredRefereeName('');
    setConfirmedName('');
    setNameError(null);
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F8FAFC]">
      <header className="bg-white border-b border-zinc-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 min-h-16 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <BrandLogo />
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#09090B] text-white font-mono text-[11px] font-bold shrink-0">
              <Gavel className="w-3.5 h-3.5 text-[#FF5500]" />
              <span>/staff/arbitri</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
            {confirmedName && (
              <button
                type="button"
                onClick={handleChangeReferee}
                className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-[11px] sm:text-xs font-display font-bold text-[#09090B] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#FF5500]" />
                <span>Cambia Arbitro</span>
              </button>
            )}
            <a
              href={portalHomePath}
              className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-[11px] sm:text-xs font-display font-bold text-[#09090B] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Home className="w-3.5 h-3.5 text-zinc-600" />
              <span>Portale</span>
              <span className="hidden sm:inline">Principale</span>
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {!confirmedName ? (
          <div className="max-w-lg mx-auto py-6 sm:py-10">
            <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="hero-encore-gradient p-6 text-white space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-display font-bold uppercase tracking-widest text-[#FF7A00]">
                  <Gavel className="w-4 h-4 shrink-0" />
                  <span>Portale Arbitri Esterni · Accesso Rapido</span>
                </div>
                <h1 className="font-display text-2xl font-extrabold tracking-tight">
                  Console Arbitri Esterni
                </h1>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  Area dedicata ad arbitri esterni, studenti e collaboratori senza account istituzionale{' '}
                  <span className="font-mono text-[#FF7A00]">@panettipitagora.edu.it</span>.
                </p>
              </div>

              <form onSubmit={handleConfirmName} className="p-6 space-y-4">
                <div>
                  <label
                    htmlFor="external-referee-name"
                    className="block text-xs font-display font-bold uppercase tracking-wider text-zinc-700 mb-1.5"
                  >
                    Nome e Cognome Arbitro *
                  </label>
                  <input
                    id="external-referee-name"
                    type="text"
                    value={draftName}
                    onChange={(e) => {
                      setDraftName(e.target.value);
                      if (nameError) setNameError(null);
                    }}
                    placeholder="Es. Marco Rossi (Arbitro Esterno)"
                    autoFocus
                    className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-zinc-300 text-sm font-medium text-[#09090B] focus:outline-none focus:border-[#FF5500]"
                  />
                </div>

                {nameError && (
                  <div
                    role="alert"
                    className="bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 flex items-start gap-2 text-xs font-semibold text-red-700"
                  >
                    <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{nameError}</span>
                  </div>
                )}

                <p className="text-xs text-zinc-500 leading-relaxed">
                  Il tuo nominativo viene salvato sul dispositivo per firmare gli aggiornamenti live di punteggi, set, tabelloni e Olimpiadi.
                </p>

                <button
                  type="submit"
                  className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#FF5500] hover:bg-[#FF7A00] text-white font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Entra in Console Arbitro</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </section>
          </div>
        ) : (
          <RefereeConsole
            user={syntheticUser}
            isExternalReferee
            partite={partite}
            convocazioni={convocazioni}
            squadre={squadre}
            tabelloni={tabelloni}
            olimpiadiGare={olimpiadiGare}
            defaultDay={defaultDay}
            onSavePartita={onSavePartita}
            onDeletePartita={onDeletePartita}
            onSaveTabellone={onSaveTabellone}
            onSaveGaraOlimpiadi={onSaveGaraOlimpiadi}
            onDeleteGaraOlimpiadi={onDeleteGaraOlimpiadi}
          />
        )}
      </main>

      <Footer showAdminContact={false} />
    </div>
  );
};
