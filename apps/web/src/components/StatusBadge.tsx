import React from 'react';
import { QueueStatus } from '@queuesense/shared-types';
import { Activity, Clock, CheckCircle2, UserX } from 'lucide-react';

interface StatusBadgeProps {
  status: QueueStatus | string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  switch (status) {
    case QueueStatus.IN_PROGRESS:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.2)] animate-pulse">
          <Activity className="w-3.5 h-3.5 text-emerald-400" />
          <span>IN CONSULTATION</span>
        </span>
      );
    case QueueStatus.WAITING:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700">
          <Clock className="w-3.5 h-3.5 text-slate-400" />
          <span>WAITING</span>
        </span>
      );
    case QueueStatus.DONE:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-900 text-slate-400 border border-slate-800">
          <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
          <span>COMPLETED</span>
        </span>
      );
    case QueueStatus.NO_SHOW:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-950/50 text-rose-300 border border-rose-800/30">
          <UserX className="w-3.5 h-3.5 text-rose-400" />
          <span>NO-SHOW</span>
        </span>
      );
    default:
      return <span>{status}</span>;
  }
};
