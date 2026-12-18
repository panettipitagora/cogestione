import React, { useState } from 'react';

interface FlowtarixBrandProps {
  variant?: 'compact' | 'wide';
  className?: string;
}

/**
 * Componente riutilizzabile per il brand Flowtarix.
 * Mostra il vero logo grafico (file immagine in public/) con testo "Flowtarix".
 * Catena di caricamento: .jpg → .png → .svg → vettoriale inline (ultimo fallback,
 * mai una lettera "F" finta).
 * Usa import.meta.env.BASE_URL così funziona sia in locale (http://localhost:3000)
 * sia su GitHub Pages (/cogestione/).
 */
export const FlowtarixBrand: React.FC<FlowtarixBrandProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const [src, setSrc] = useState<string>(`${import.meta.env.BASE_URL ?? '/'}flowtarix-logo.jpg`);
  const [tried, setTried] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState(false);

  const base = import.meta.env.BASE_URL ?? '/';
  const jpgUrl = `${base}flowtarix-logo.jpg`;
  const pngUrl = `${base}flowtarix-logo.png`;
  const svgUrl = `${base}flowtarix-logo.svg`;

  const handleError = () => {
    if (!tried.has(pngUrl)) {
      setTried((prev) => new Set([...prev, pngUrl]));
      setSrc(pngUrl);
    } else if (!tried.has(svgUrl)) {
      setTried((prev) => new Set([...prev, svgUrl]));
      setSrc(svgUrl);
    } else {
      setFailed(true);
    }
  };

  const isCompact = variant === 'compact';

  if (failed) {
    // Ultimo fallback: vero logo vettoriale Flowtarix (mai una lettera "F" finta)
    return (
      <div
        className={`inline-flex items-center gap-1.5 sm:gap-2 rounded-lg bg-zinc-900/60 border border-zinc-800 px-2.5 sm:px-3 py-1.5 sm:py-2 text-zinc-200 ${className}`}
      >
        <svg
          width={isCompact ? 24 : 32}
          height={isCompact ? 24 : 32}
          viewBox="0 0 200 150"
          aria-hidden="true"
          className="shrink-0"
        >
          <defs>
            <linearGradient id="ftGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#3b82f6" />
              <stop offset="55%" stopColor="#0ea5e9" />
              <stop offset="100%" stopColor="#1e40af" />
            </linearGradient>
          </defs>
          <path d="M 22 26 L 172 26 L 172 49 L 76 49 L 76 34 L 148 34 L 148 49 L 22 49 Z" fill="url(#ftGrad)" />
          <path d="M 22 68 L 128 68 L 128 91 L 76 91 Z" fill="url(#ftGrad)" />
          <path d="M 22 110 L 86 110 L 86 134 L 22 134 Z" fill="url(#ftGrad)" />
        </svg>
        <span className="text-[10px] sm:text-xs font-display font-bold text-zinc-200 leading-tight">
          Flowtarix
        </span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 sm:gap-2.5 rounded-lg bg-zinc-900/50 border border-zinc-800 px-2.5 sm:px-3 py-1.5 sm:py-2 text-zinc-200 shadow-sm ${className}`}
    >
      <div className="shrink-0 flex items-center justify-center" style={{ minWidth: isCompact ? '28px' : '36px', minHeight: isCompact ? '28px' : '36px' }}>
        <img
          src={src}
          alt="Flowtarix Logo"
          onError={handleError}
          className="w-auto h-full object-contain"
        />
      </div>
      <span className={`text-[11px] sm:text-xs font-display font-bold leading-tight ${isCompact ? 'text-zinc-200' : 'text-zinc-100'}`}>
        Flowtarix
      </span>
    </div>
  );
};
