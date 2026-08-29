import React from 'react';
import { Priority } from '@queuesense/shared-types';
import { AlertCircle, AlertTriangle, Clock } from 'lucide-react';

interface PriorityBadgeProps {
  priority: Priority | string;
  size?: 'sm' | 'md' | 'lg';
}

export const PriorityBadge: React.FC<PriorityBadgeProps> = ({ priority, size = 'md' }) => {
  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5 font-medium',
    lg: 'text-sm px-3 py-1.5 gap-2 font-semibold',
  }[size];

  if (priority === Priority.EMERGENCY) {
    return (
      <span
        className={`inline-flex items-center rounded-full bg-red-950/80 text-red-400 border border-red-500/30 shadow-[0_0_12px_rgba(239,68,68,0.25)] animate-pulse ${sizeClasses}`}
      >
        <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
        <span>EMERGENCY</span>
      </span>
    );
  }

  if (priority === Priority.URGENT) {
    return (
      <span
        className={`inline-flex items-center rounded-full bg-amber-950/70 text-amber-300 border border-amber-500/30 ${sizeClasses}`}
      >
        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span>URGENT</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-full bg-blue-950/60 text-blue-300 border border-blue-500/20 ${sizeClasses}`}
    >
      <Clock className="w-3.5 h-3.5 text-blue-400 shrink-0" />
      <span>ROUTINE</span>
    </span>
  );
};
