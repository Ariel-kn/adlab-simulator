import { AlertTriangle, CheckCircle2, Clock, Flame, PauseCircle } from 'lucide-react';
import { LearningStatus } from '../types/simulator';

interface StatusBadgeProps {
  status: LearningStatus | 'Fatigue créative' | 'Connecté' | 'Non connecté' | 'Indexed' | string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  if (status === 'Actif' || status === 'Connecté' || status === 'Indexed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#059669] dark:text-emerald-400 bg-[#ECFDF5] dark:bg-emerald-950/45 border border-[#A7F3D0] dark:border-emerald-800/60 px-2 py-0.5 rounded-md whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{status === 'Indexed' ? 'Indexée' : status}</span>
      </span>
    );
  }

  if (status === 'Apprentissage') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] dark:text-blue-400 bg-[#EFF6FF] dark:bg-blue-950/45 border border-[#BFDBFE] dark:border-blue-800/60 px-2 py-0.5 rounded-md whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Apprentissage</span>
      </span>
    );
  }

  if (status === 'Apprentissage limité') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309] dark:text-amber-300 bg-[#FFFBEB] dark:bg-amber-950/45 border border-[#FDE68A] dark:border-amber-800/60 px-2 py-0.5 rounded-md whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>Apprentissage limité</span>
      </span>
    );
  }

  if (status === 'Fatigue créative') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400 bg-[#FEF2F2] dark:bg-red-950/45 border border-[#FECACA] dark:border-red-800/60 px-2 py-0.5 rounded-md whitespace-nowrap">
        <Flame className="w-3.5 h-3.5 shrink-0" />
        <span>Fatigue créative</span>
      </span>
    );
  }

  if (status === 'En pause') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md whitespace-nowrap">
        <PauseCircle className="w-3.5 h-3.5 shrink-0" />
        <span>En pause</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309] dark:text-amber-300 bg-[#FFFBEB] dark:bg-amber-950/45 border border-[#FDE68A] dark:border-amber-800/60 px-2 py-0.5 rounded-md whitespace-nowrap">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}
