import React from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  CALENDAR_COLOR_LEGEND,
  CLASS_DISCIPLINARY_NOTICES,
} from '../data/officialCalendars';

interface ActivityColorLegendProps {
  compact?: boolean;
}

export const ActivityColorLegend: React.FC<ActivityColorLegendProps> = React.memo(
  ({ compact = false }) => (
    <div
      aria-label="Legenda colori calendario"
      className={`flex flex-wrap items-center ${
        compact ? 'gap-x-3 gap-y-1 text-[11px] xl:text-xs' : 'gap-x-3.5 gap-y-1.5 text-[11px]'
      } text-zinc-600`}
    >
      {CALENDAR_COLOR_LEGEND.map((item) => (
        <span key={item.tipo} className="inline-flex items-center gap-1.5 font-medium">
          <span
            aria-hidden="true"
            className={`w-2.5 h-2.5 rounded-sm shrink-0 ${item.swatchClass}`}
          />
          <span>{item.tipo}</span>
        </span>
      ))}
    </div>
  )
);

interface ClassDisciplinaryBannerProps {
  classe?: string | null;
  limMode?: boolean;
}

export const ClassDisciplinaryBanner: React.FC<ClassDisciplinaryBannerProps> = React.memo(
  ({ classe, limMode = false }) => {
    if (!classe) return null;
    const notice = CLASS_DISCIPLINARY_NOTICES[classe.trim().toUpperCase()];
    if (!notice) return null;

    return (
      <div
        role="alert"
        className={`flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 text-red-900 shrink-0 ${
          limMode ? 'px-3.5 py-2.5 text-xs xl:text-sm' : 'px-3.5 py-2.5 text-xs'
        }`}
      >
        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
        <p className="leading-snug font-semibold">
          <span className="font-display font-extrabold uppercase tracking-wide text-red-700 mr-1.5">
            Classe {classe}:
          </span>
          {notice}
        </p>
      </div>
    );
  }
);
