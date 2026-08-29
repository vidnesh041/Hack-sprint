import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { ShieldCheck, Search, Filter, RefreshCw, Calendar, User, Tag } from 'lucide-react';
import { AuditAction } from '@queuesense/shared-types';

export const AuditView: React.FC = () => {
  const [actionFilter, setActionFilter] = useState<string>('');
  const [searchFilter, setSearchFilter] = useState<string>('');

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['auditEvents', actionFilter],
    queryFn: () => api.getAuditEvents({ action: actionFilter || undefined, limit: 100 }),
    refetchInterval: 15000,
  });

  const events = data?.events || [];

  const filteredEvents = events.filter((e) => {
    if (!searchFilter) return true;
    const q = searchFilter.toLowerCase();
    return (
      e.reason.toLowerCase().includes(q) ||
      e.action.toLowerCase().includes(q) ||
      e.actorRole.toLowerCase().includes(q) ||
      e.targetId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-brand-400" />
              Immutable Clinical Audit Log
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-brand-500/10 text-brand-300 border border-brand-500/20">
              Tamper-Proof
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Every clinical priority change, emergency insertion, patient transfer, and no-show confirmation is recorded synchronously.
          </p>
        </div>

        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh Log
        </button>
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-2xl glass-panel border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Search reasons, actors, IDs..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-brand-400 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-brand-400 focus:outline-none"
          >
            <option value="">All Actions</option>
            <option value={AuditAction.PRIORITY_CHANGED}>PRIORITY_CHANGED</option>
            <option value={AuditAction.PATIENT_TRANSFERRED}>PATIENT_TRANSFERRED</option>
            <option value={AuditAction.NO_SHOW_CONFIRMED}>NO_SHOW_CONFIRMED</option>
            <option value={AuditAction.CONSULTATION_STARTED}>CONSULTATION_STARTED</option>
            <option value={AuditAction.CONSULTATION_ENDED}>CONSULTATION_ENDED</option>
          </select>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="rounded-2xl glass-panel border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-900/80 text-slate-400 uppercase font-mono text-[10px] border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Timestamp (UTC)</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Target ID</th>
                <th className="py-3 px-4">Mandatory Reason</th>
                <th className="py-3 px-4">Context Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Loading audit events...
                  </td>
                </tr>
              ) : filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No matching audit records found.
                  </td>
                </tr>
              ) : (
                filteredEvents.map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-900/40 transition-colors">
                    <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                      {new Date(evt.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-200 border border-slate-700">
                        {evt.actorRole}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-brand-400 font-bold">{evt.action}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-400 text-[11px] truncate max-w-[120px]">
                      {evt.targetId}
                    </td>
                    <td className="py-3 px-4 font-sans text-slate-200 text-xs max-w-xs">
                      {evt.reason}
                    </td>
                    <td className="py-3 px-4 text-[10px] text-slate-400 truncate max-w-[160px]">
                      {evt.metadata ? JSON.stringify(evt.metadata) : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
