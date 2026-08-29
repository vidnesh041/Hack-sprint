import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useSSE } from '../../hooks/useSSE';
import { PriorityBadge } from '../../components/PriorityBadge';
import { StatusBadge } from '../../components/StatusBadge';
import { ConnectionStatus } from '../../components/ConnectionStatus';
import { DoctorQueueResponse, Priority } from '@queuesense/shared-types';
import {
  Play,
  CheckCircle,
  Bell,
  UserX,
  Clock,
  Activity,
  Users,
  Flame,
  Zap,
  PhoneCall,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
  AlertCircle
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

export const DoctorDashboard: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeSeconds, setActiveSeconds] = useState<number>(0);

  // Use doctor's mapped doctorId or fallback to Dr. Sarah for preview
  const doctorId = user?.doctorId || 'clf01cardiologydr1';

  const queryKey = ['doctorQueue', doctorId];

  const { data, isLoading, refetch } = useQuery<DoctorQueueResponse>({
    queryKey,
    queryFn: async () => {
      // If user is a doctor without explicit doctorId in token, load first doctor
      try {
        return await api.getDoctorQueue(doctorId);
      } catch {
        const workloads = await api.getDoctorWorkloads();
        const firstDoc = workloads.workloads[0];
        return await api.getDoctorQueue(firstDoc.doctorId);
      }
    },
    refetchInterval: 10000,
  });

  const effectiveDoctorId = data?.doctor.id || doctorId;

  // SSE Stream for Doctor
  const { isConnected } = useSSE<{ data: DoctorQueueResponse }>({
    url: effectiveDoctorId ? `/stream/doctors/${effectiveDoctorId}/queue` : null,
    enabled: Boolean(effectiveDoctorId),
    onMessage: (payload) => {
      if (payload.data) {
        queryClient.setQueryData(queryKey, payload.data);
      }
    },
    onReconnect: () => {
      refetch();
    },
  });

  // Active consultation duration ticker
  useEffect(() => {
    if (!data?.currentConsultation) {
      setActiveSeconds(0);
      return;
    }

    const startTs = new Date(data.currentConsultation.consultationStartedAt).getTime();
    const updateTicker = () => {
      const elapsed = Math.max(0, Math.floor((Date.now() - startTs) / 1000));
      setActiveSeconds(elapsed);
    };

    updateTicker();
    const interval = setInterval(updateTicker, 1000);
    return () => clearInterval(interval);
  }, [data?.currentConsultation]);

  // Mutations
  const startMutation = useMutation({
    mutationFn: (queueEntryId: string) => api.startConsultation(queueEntryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const endMutation = useMutation({
    mutationFn: (queueEntryId: string) => api.endConsultation(queueEntryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const callMutation = useMutation({
    mutationFn: (queueEntryId: string) => api.callPatient(queueEntryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const confirmNoShowMutation = useMutation({
    mutationFn: ({ queueEntryId, reason }: { queueEntryId: string; reason?: string }) =>
      api.confirmNoShow(queueEntryId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  if (isLoading || !data) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-brand-500/20 border-t-brand-400 rounded-full animate-spin mx-auto" />
          <p className="text-slate-400 text-sm">Loading clinical console...</p>
        </div>
      </div>
    );
  }

  const { doctor, currentConsultation, waitingQueue, completedTodayCount, noShowTodayCount, stats } = data;

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Mock historical trend curve for chart
  const paceHistoryData = [
    { name: '09:00', pace: 16 },
    { name: '10:00', pace: 14 },
    { name: '11:00', pace: 19 },
    { name: '11:30', pace: stats.currentEmaMinutes },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black text-white tracking-tight">{doctor.name}</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-brand-500/10 text-brand-300 border border-brand-500/20">
              {doctor.specialty}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 font-mono">
            {doctor.departmentName} Department • Channel ID: {doctor.id}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <ConnectionStatus isConnected={isConnected} />
          <button
            onClick={() => refetch()}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 transition-colors"
          >
            Force Sync
          </button>
        </div>
      </div>

      {/* Top Clinical Velocity Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl glass-panel border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>EMA PACE VELOCITY</span>
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-white">
            {stats.currentEmaMinutes.toFixed(1)}{' '}
            <span className="text-sm font-normal text-slate-400">min/pt</span>
          </div>
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <span>Dept Target: {stats.departmentDefaultMinutes} min</span>
            {stats.currentEmaMinutes > stats.departmentDefaultMinutes ? (
              <TrendingUp className="w-3 h-3 text-amber-400" />
            ) : (
              <TrendingDown className="w-3 h-3 text-emerald-400" />
            )}
          </div>
        </div>

        <div className="p-5 rounded-2xl glass-panel border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>WAITING BACKLOG</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-black text-white">
            {waitingQueue.length}{' '}
            <span className="text-sm font-normal text-slate-400">patients</span>
          </div>
          <div className="text-[11px] text-slate-400">
            Est. ~{stats.totalBacklogMinutes} min queue duration
          </div>
        </div>

        <div className="p-5 rounded-2xl glass-panel border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>SEEN TODAY</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400">
            {completedTodayCount}{' '}
            <span className="text-sm font-normal text-slate-400">completed</span>
          </div>
          <div className="text-[11px] text-slate-400">
            Pace calculated from finished visits
          </div>
        </div>

        <div className="p-5 rounded-2xl glass-panel border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>NO-SHOW RATE</span>
            <UserX className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-black text-rose-300">
            {noShowTodayCount}{' '}
            <span className="text-sm font-normal text-slate-400">slots reclaimed</span>
          </div>
          <div className="text-[11px] text-slate-400">
            Human-confirmed slot recoveries
          </div>
        </div>
      </div>

      {/* In-Progress Consultation Card */}
      <div className="p-6 rounded-3xl glass-panel-glow border-brand-500/40 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-500/20 border border-brand-500/40 flex items-center justify-center">
              <Activity className="w-5 h-5 text-brand-400 animate-pulse" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase text-brand-400 font-bold tracking-wider">
                Current Consultation Channel
              </div>
              <div className="text-lg font-bold text-white">
                {currentConsultation ? currentConsultation.patientName : 'No Active Consultation'}
              </div>
            </div>
          </div>

          {currentConsultation && (
            <div className="flex items-center gap-3">
              <PriorityBadge priority={currentConsultation.priority} size="md" />
              <div className="px-4 py-2 rounded-xl bg-slate-950/80 border border-brand-500/30 font-mono text-xl font-extrabold text-brand-300">
                {formatTimer(activeSeconds)}
              </div>
            </div>
          )}
        </div>

        {currentConsultation ? (
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1 text-sm text-slate-300">
              <div>
                Patient Contact:{' '}
                <span className="font-mono text-slate-400">{currentConsultation.patientPhone || 'N/A'}</span>
              </div>
              <div className="text-xs text-slate-400">
                Started at:{' '}
                {new Date(currentConsultation.consultationStartedAt).toLocaleTimeString()} (Authoritative Server Timestamp)
              </div>
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto">
              <button
                onClick={() => endMutation.mutate(currentConsultation.id)}
                disabled={endMutation.isPending}
                className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-brand-500 to-emerald-600 hover:from-brand-400 hover:to-emerald-500 text-slate-950 font-extrabold text-sm shadow-[0_0_20px_rgba(16,185,129,0.4)] transition-all disabled:opacity-50"
              >
                <CheckCircle className="w-4 h-4" />
                {endMutation.isPending ? 'Closing...' : 'Complete Consultation & Recalibrate'}
              </button>
            </div>
          </div>
        ) : (
          <div className="py-6 text-center space-y-4">
            <p className="text-slate-400 text-sm">
              Your consultation room is currently open. Click below or select the next waiting patient to begin.
            </p>
            {waitingQueue.length > 0 && (
              <button
                onClick={() => startMutation.mutate(waitingQueue[0].id)}
                disabled={startMutation.isPending}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-500 hover:bg-brand-400 text-slate-950 font-extrabold text-sm shadow-[0_0_20px_rgba(16,185,129,0.3)] transition-all disabled:opacity-50"
              >
                <Play className="w-4 h-4" />
                Call Next: {waitingQueue[0].patientName} ({waitingQueue[0].priority})
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Content Grid: Live Waiting Queue + Real-Time Pace Visualizer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Waiting Queue List (2 cols) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
              <Users className="w-5 h-5 text-brand-400" />
              Live Waiting Room ({waitingQueue.length})
            </h2>
            <span className="text-xs font-mono text-slate-400">
              Priority Sorted (EMERGENCY → URGENT → ROUTINE)
            </span>
          </div>

          {waitingQueue.length === 0 ? (
            <div className="p-8 text-center glass-panel rounded-2xl border-slate-800 text-slate-400 text-sm space-y-2">
              <CheckCircle2 className="w-8 h-8 text-brand-400 mx-auto opacity-60" />
              <div>Queue is all clear. No patients currently waiting.</div>
            </div>
          ) : (
            <div className="space-y-3">
              {waitingQueue.map((entry) => (
                <div
                  key={entry.id}
                  className={`p-4 rounded-2xl glass-panel glass-card-hover border transition-all ${
                    entry.priority === Priority.EMERGENCY
                      ? 'border-red-500/40 bg-red-950/20'
                      : entry.priority === Priority.URGENT
                      ? 'border-amber-500/30 bg-amber-950/10'
                      : 'border-slate-800/80 bg-slate-900/60'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-slate-800 font-mono font-bold text-xs flex items-center justify-center text-slate-200 shrink-0">
                        #{entry.position}
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white text-sm">{entry.patientName}</span>
                          <PriorityBadge priority={entry.priority} size="sm" />
                          {entry.softFlaggedAt && (
                            <span className="text-[10px] px-2 py-0.5 rounded-md bg-rose-950 text-rose-300 border border-rose-500/30 font-mono">
                              Grace Period Expired
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 flex items-center gap-3 font-mono">
                          <span>Est. Wait: {entry.etaWindow?.formattedRange || '~15 min'}</span>
                          <span>•</span>
                          <span>Joined: {new Date(entry.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        onClick={() => callMutation.mutate(entry.id)}
                        disabled={callMutation.isPending}
                        title="Call patient"
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs transition-colors"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => {
                          const reason = prompt('Confirm no-show reason (optional):', 'Patient did not respond when called');
                          if (reason !== null) {
                            confirmNoShowMutation.mutate({ queueEntryId: entry.id, reason });
                          }
                        }}
                        disabled={confirmNoShowMutation.isPending}
                        title="Confirm No-Show"
                        className="p-2 rounded-xl bg-rose-950/50 hover:bg-rose-900 text-rose-300 border border-rose-800/40 text-xs transition-colors"
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => startMutation.mutate(entry.id)}
                        disabled={startMutation.isPending || Boolean(currentConsultation)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-500 hover:bg-brand-400 disabled:bg-slate-800 text-slate-950 disabled:text-slate-500 font-bold text-xs transition-all"
                      >
                        <Play className="w-3 h-3" />
                        Start
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Dynamic Velocity & Velocity Tracker (1 col) */}
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <Zap className="w-5 h-5 text-brand-400" />
            Velocity Curve
          </h2>

          <div className="p-5 rounded-2xl glass-panel border-slate-800/80 space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-mono text-slate-400 uppercase">EMA Math Model</div>
              <p className="text-xs text-slate-300">
                <code className="text-brand-300 font-mono">new_avg = 0.3×last + 0.7×old</code>
              </p>
              <p className="text-[11px] text-slate-400">
                Self-tunes after every concluded consultation to eliminate wait-time drifts.
              </p>
            </div>

            <div className="h-44 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={paceHistoryData}>
                  <defs>
                    <linearGradient id="velocityGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="name" stroke="#64748b" fontSize={10} tickLine={false} />
                  <YAxis stroke="#64748b" fontSize={10} tickLine={false} unit="m" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      fontSize: '11px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="pace"
                    stroke="#10b981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#velocityGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
