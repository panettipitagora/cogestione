import React, { useEffect } from 'react';
import { MessageCircle } from 'lucide-react';
import { ADMIN_WHATSAPP_URL, RAPPRESENTANTI_ISTITUTO } from '../data/schoolData';
import { FlowtarixBrand } from './FlowtarixBrand';

interface FooterProps {
  showAdminContact?: boolean;
}

export const Footer: React.FC<FooterProps> = ({ showAdminContact = false }) => {
  const base = import.meta.env.BASE_URL ?? '/';
  const logoUrl = `${base}flowtarix-logo.svg`;

  // Keyframes glow animato (iniettato una sola volta nel <head>)
  useEffect(() => {
    const id = 'flowtarix-footer-style';
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = `
      @keyframes ft-glow-track {
        0% { transform: translateX(-100%); }
        100% { transform: translateX(100%); }
      }
      .ft-glow-track {
        position: absolute;
        inset: 0;
        background: linear-gradient(90deg, transparent 0%, rgba(14, 165, 233, 0.05) 50%, transparent 100%);
        animation: ft-glow-track 5s linear infinite;
      }
    `;
    document.head.appendChild(style);
  }, []);

  return (
    <footer className="bg-[#09090B] text-zinc-300 border-t border-zinc-800 mt-auto pb-safe">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="pb-5 border-b border-zinc-800 space-y-1.5">
          <p className="font-display text-sm sm:text-base font-extrabold tracking-tight text-white flex items-center gap-1">
            Lista 1 EN-CORE <span className="text-[#FF5500]">•</span>
            <img
              src={`${import.meta.env.BASE_URL}flowtarix-logo.svg`}
              alt="Flowtarix"
              title="Flowtarix — Alessandro Naschetti"
              aria-label="Flowtarix"
              className="h-5 sm:h-6 w-auto shrink-0"
            />
            <span className="text-[#FF5500]">•</span> Panetti Pitagora — Tre Giorni di Cultura e Sport
          </p>
          <p className="text-xs text-zinc-400">
            Pagina non costruita da personale scolastico, ma interamente proprietaria e gestita dai Rappresentanti d&apos;Istituto.
          </p>
        </div>

        <div className="pt-5">
          <p className="text-[11px] font-display font-bold uppercase tracking-wider text-zinc-400 mb-3">
            Rappresentanti d&apos;Istituto
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {RAPPRESENTANTI_ISTITUTO.map((rep) => (
              <div
                key={rep.email}
                className="bg-[#18181B] border border-zinc-800 rounded-lg px-3.5 py-2.5 flex flex-col gap-0.5"
              >
                <span className="font-semibold text-white">{rep.name}</span>
                <a
                  href={`mailto:${rep.email}`}
                  className="text-zinc-400 hover:text-[#FF7A00] transition-colors truncate"
                >
                  {rep.email}
                </a>
              </div>
            ))}
          </div>
        </div>

        {/* Sezione Flowtarix dedicata e animata */}
        <section className="w-full mt-12 pt-6 pb-8 border-t border-zinc-800/40 relative overflow-hidden group">
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[#1e40af]/15 via-transparent to-transparent"></div>
          <div className="ft-glow-track"></div>
          <div className="relative z-10 flex flex-col items-center justify-center gap-2 px-4 sm:px-6 lg:px-8">
            <img
              src={logoUrl}
              alt="Flowtarix"
              title="Flowtarix — Alessandro Naschetti"
              aria-label="Flowtarix"
              className="h-10 sm:h-12 w-auto shrink-0 transition-transform duration-500 ease-out group-hover:scale-110"
            />
            <div className="flex flex-col items-center gap-1">
              <span className="text-[12px] sm:text-xs font-display font-bold tracking-tight text-white">Flowtarix</span>
              <span className="text-[11px] sm:text-xs font-medium text-zinc-400">Sviluppo · Alessandro Naschetti</span>
              <a
                href="mailto:info@flowtarix.com"
                className="text-[#FF7A00] hover:text-[#FF5500] transition-colors underline underline-offset-2 hover:no-underline"
              >
                info@flowtarix.com
              </a>
            </div>
          </div>
        </section>

        {showAdminContact && (
          <div className="pt-5 mt-5 border-t border-zinc-800/80 flex justify-center sm:justify-start">
            <a
              href={ADMIN_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181B] hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold text-zinc-200 hover:text-white transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#FF5500]" />
              <span>Contatta l&apos;Admin</span>
            </a>
          </div>
        )}
      </div>
    </footer>
  );
};
