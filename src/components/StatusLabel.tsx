import { Ban, CheckCircle2, Clock, FastForward, Volume2 } from 'lucide-react';
import type { TokenStatus } from '../types';

const STATUS_CONFIG: Record<
  TokenStatus,
  {
    label: string;
    textClass: string;
    icon: typeof Clock;
  }
> = {
  waiting: {
    label: 'Waiting',
    textClass: 'text-[#92400E]',
    icon: Clock,
  },
  serving: {
    label: 'Serving now',
    textClass: 'text-[#065F46]',
    icon: Volume2,
  },
  completed: {
    label: 'Completed',
    textClass: 'text-[#3730A3]',
    icon: CheckCircle2,
  },
  skipped: {
    label: 'Skipped',
    textClass: 'text-[#9A3412]',
    icon: FastForward,
  },
  cancelled: {
    label: 'Cancelled',
    textClass: 'text-[#991B1B]',
    icon: Ban,
  },
};

export function StatusLabel({ status, className = '' }: { status: TokenStatus; className?: string }) {
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap ${cfg.textClass} ${className}`}>
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      {cfg.label}
    </span>
  );
}
