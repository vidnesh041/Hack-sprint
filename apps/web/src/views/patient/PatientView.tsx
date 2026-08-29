import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useSSE } from '../../hooks/useSSE';
import { PriorityBadge } from '../../components/PriorityBadge';
import { StatusBadge } from '../../components/StatusBadge';
import { ConnectionStatus } from '../../components/ConnectionStatus';
import { PatientQueueResponse, Priority } from '@queuesense/shared-types';
import {
  Clock,
  User,
  Stethoscope,
  AlertTriangle,
  CheckCircle2,
  Activity,
  ArrowRight,
  ShieldCheck,
  Building2,
  Sparkles
} from 'lucide-react';

export const PatientView: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const queryClient = useQueryClient();
  const [delayAlert, setDelayAlert] = useState<{ message: string; timestamp: Date } | null>(null);

  const queryKey = ['patientQueue', token];

  const { data, isLoading, error, refetch } = useQuery<PatientQueueResponse>({
    queryKey,
    queryFn: () => api.getPatientQueue(token!),
    enabled: Boolean(token),
    refetchInterval: 15000, // Background polling backup
  });

  // Real-time SSE Stream
  const sseUrl = token ? `/stream/patients/${token}` : null;
  const { isConnected } = useSSE<{
    data: PatientQueueResponse;
    significantChange?: boolean;
    alertMessage?: string | null;
  }>({
    url: sseUrl,
    enabled: Boolean(token),
    onMessage: (eventPayload) => {
      if (eventPayload.data) {
        queryClient.setQueryData(queryKey, eventPayload.data);
      }
      if (eventPayload.alertMessage) {
        setDelayAlert({
          message: eventPayload.alertMessage,
          timestamp: new Date(),
        });
      }
    },
    onReconnect: () => {
      refetch();
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-brand-500/20 border-t-brand-400 rounded-full animate-spin mx-auto" />
          <p className="text-slate-400 text-sm font-medium">Connecting to live queue stream...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-md mx-auto my-12 p-6 glass-panel rounded-2xl border-red-500/20 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-white">Queue Link Not Found</h2>
        <p className="text-slate-400 text-sm">
          The queue access token provided is invalid or has expired. Please contact the clinic reception desk.
        </p>
        <div className="pt-2">
          <Link
            to="/patient/demo_beatrice_p2"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-400 text-slate-950 font-bold text-xs transition-all"
          >
            Load Demo Patient
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  const { patient, queueEntry, doctor, waitEstimate } = data;
  const isBeingSeen = waitEstimate.etaWindow.isBeingSeen;
  const isDoneOrEmpty = !queueEntry || queueEntry.status === 'DONE';

  return (
    <div className="max-w-md mx-auto px-4 py-6 space-y-5">
      {/* Top Header & SSE Live Status */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Outpatient Live Tracker
          </div>
          <h1 className="text-xl font-extrabold text-white tracking-tight">
            Hello, {patient.name.split(' ')[0]}
          </h1>
        </div>
        <ConnectionStatus isConnected={isConnected} />
      </div>

      {/* Thresholded Delay Alert Banner */}
      {delayAlert && (
        <div className="p-3.5 rounded-xl bg-amber-950/70 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2.5 animate-bounce-short">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-amber-300">Live Queue Pace Notice</div>
            <div>{delayAlert.message}</div>
          </div>
        </div>
      )}

      {/* Main Wait Time Range Card */}
      <div className={`p-6 rounded-3xl relative overflow-hidden transition-all duration-300 ${
        isBeingSeen
          ? 'glass-panel-glow border-brand-500/40 bg-gradient-to-b from-brand-950/40 to-slate-900/90'
          : 'glass-panel border-slate-800 bg-slate-900/80 shadow-2xl'
      }`}>
        <div className="absolute top-0 right-0 p-4 opacity-10">
          <Activity className="w-28 h-28 text-brand-400" />
        </div>

        <div className="relative space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-medium text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-brand-400" />
              Dynamic Wait Estimation
            </span>
            {queueEntry && <PriorityBadge priority={queueEntry.priority} size="sm" />}
          </div>

          <div className="space-y-1">
            {isBeingSeen ? (
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-500/20 text-brand-300 text-xs font-bold border border-brand-500/30 animate-pulse">
                  <Activity className="w-3.5 h-3.5" />
                  Currently with Physician
                </div>
                <div className="text-3xl font-extrabold text-white tracking-tight">
                  Consultation In Progress
                </div>
              </div>
            ) : isDoneOrEmpty ? (
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800 text-slate-300 text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-brand-400" />
                  Visit Complete
                </div>
                <div className="text-2xl font-bold text-slate-200">
                  Thank You
                </div>
              </div>
            ) : (
              <div>
                <div className="text-4xl font-extrabold text-white tracking-tight">
                  {waitEstimate.etaWindow.formattedRange}
                </div>
                <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-brand-400" />
                  Self-correcting prediction based on live doctor velocity
                </p>
              </div>
            )}
          </div>

          {/* Progress Indicators */}
          {queueEntry && !isDoneOrEmpty && (
            <div className="pt-3 border-t border-slate-800/80 grid grid-cols-2 gap-3 text-center">
              <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80">
                <div className="text-[10px] uppercase font-mono text-slate-400">Position In Line</div>
                <div className="text-xl font-extrabold text-brand-400">
                  #{queueEntry.position}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80">
                <div className="text-[10px] uppercase font-mono text-slate-400">Patients Ahead</div>
                <div className="text-xl font-extrabold text-slate-200">
                  {waitEstimate.patientsAheadCount}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Doctor & Department Channel Card */}
      {doctor && (
        <div className="p-5 rounded-2xl glass-panel border-slate-800/80 space-y-3">
          <div className="text-xs font-mono font-medium text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Stethoscope className="w-3.5 h-3.5 text-brand-400" />
            Assigned Service Channel
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <div className="font-bold text-white text-base">{doctor.name}</div>
              <div className="text-xs text-slate-400 flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-slate-500" />
                {doctor.departmentName}
              </div>
            </div>

            <div className="text-right">
              <div className="text-[10px] font-mono text-slate-400 uppercase">Current Velocity</div>
              <div className="text-xs font-mono font-bold text-brand-300">
                ~{doctor.currentPaceEmaMinutes} min / patient
              </div>
            </div>
          </div>

          {waitEstimate.doctorCurrentlySeeingPatient && !isBeingSeen && (
            <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-[11px] text-slate-300 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-brand-400 animate-ping" />
              <span>Doctor is currently attending to another patient in the room</span>
            </div>
          )}
        </div>
      )}

      {/* What to expect & Trust details */}
      <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/50 space-y-2 text-xs text-slate-400">
        <div className="font-semibold text-slate-300 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-brand-400" />
          Honest Queue Guarantee
        </div>
        <p>
          Unlike rigid 15-minute static appointment slots, QueueSense tracks live clinical paces. Your wait window continuously recalibrates if complex procedures, emergencies, or early completions occur.
        </p>
      </div>

      {/* Quick switcher for testing demo patients */}
      <div className="pt-2 text-center text-xs text-slate-500 space-y-1">
        <div>Switch patient view demo:</div>
        <div className="flex justify-center gap-2 font-mono text-[11px]">
          <Link to="/patient/demo_arthur_p1" className="text-brand-400 hover:underline">Arthur (#0 In-Prog)</Link>
          <span>•</span>
          <Link to="/patient/demo_beatrice_p2" className="text-brand-400 hover:underline">Beatrice (#1 Urgent)</Link>
          <span>•</span>
          <Link to="/patient/demo_charles_p3" className="text-brand-400 hover:underline">Charles (#2 Routine)</Link>
        </div>
      </div>
    </div>
  );
};
