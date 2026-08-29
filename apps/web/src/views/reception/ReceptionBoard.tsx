import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { PriorityBadge } from '../../components/PriorityBadge';
import { DoctorWorkloadScoreDto, Priority } from '@queuesense/shared-types';
import {
  Users,
  UserPlus,
  ArrowRightLeft,
  AlertTriangle,
  Activity,
  Building2,
  CheckCircle2,
  Sparkles,
  Search,
  Flame,
  Clock,
  ShieldCheck,
  X
} from 'lucide-react';

export const ReceptionBoard: React.FC = () => {
  const queryClient = useQueryClient();
  const [isWalkInOpen, setIsWalkInOpen] = useState(false);
  const [triageEntry, setTriageEntry] = useState<{ id: string; patientName: string; currentPriority: Priority; doctorId: string } | null>(null);
  const [transferEntry, setTransferEntry] = useState<{ id: string; patientName: string; currentDoctorId: string } | null>(null);

  // Form states
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInDept, setWalkInDept] = useState('');
  const [walkInPriority, setWalkInPriority] = useState<Priority>(Priority.ROUTINE);
  const [newPatientUrl, setNewPatientUrl] = useState<string | null>(null);

  // Triage state
  const [triagePriority, setTriagePriority] = useState<Priority>(Priority.URGENT);
  const [triageReason, setTriageReason] = useState('');

  // Transfer state
  const [transferTargetDoctorId, setTransferTargetDoctorId] = useState('');
  const [transferReason, setTransferReason] = useState('');

  // Load workloads
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['doctorWorkloads'],
    queryFn: () => api.getDoctorWorkloads(),
    refetchInterval: 10000,
  });

  // Intake Suggestion Query for Walk-In modal
  const { data: suggestionData } = useQuery({
    queryKey: ['intakeSuggestion', walkInDept],
    queryFn: () => api.suggestIntakeDoctor(walkInDept),
    enabled: Boolean(walkInDept),
  });

  // Selected doctor queue for inspection in reception board
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(null);
  const { data: selectedDoctorQueue } = useQuery({
    queryKey: ['doctorQueue', selectedDoctorId],
    queryFn: () => api.getDoctorQueue(selectedDoctorId!),
    enabled: Boolean(selectedDoctorId),
  });

  // Mutations
  const walkInMutation = useMutation({
    mutationFn: (payload: { name: string; phone?: string; departmentId: string; priority?: Priority }) =>
      api.registerWalkIn(payload),
    onSuccess: (res) => {
      setNewPatientUrl(res.patientUrl);
      queryClient.invalidateQueries({ queryKey: ['doctorWorkloads'] });
      if (selectedDoctorId) {
        queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
      }
    },
  });

  const priorityMutation = useMutation({
    mutationFn: ({ queueEntryId, priority, reason }: { queueEntryId: string; priority: Priority; reason: string }) =>
      api.changePriority(queueEntryId, priority, reason),
    onSuccess: () => {
      setTriageEntry(null);
      setTriageReason('');
      queryClient.invalidateQueries({ queryKey: ['doctorWorkloads'] });
      if (selectedDoctorId) {
        queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
      }
    },
  });

  const transferMutation = useMutation({
    mutationFn: ({ queueEntryId, targetDoctorId, reason }: { queueEntryId: string; targetDoctorId: string; reason: string }) =>
      api.transferPatient(queueEntryId, targetDoctorId, reason),
    onSuccess: () => {
      setTransferEntry(null);
      setTransferReason('');
      queryClient.invalidateQueries({ queryKey: ['doctorWorkloads'] });
      if (selectedDoctorId) {
        queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
      }
    },
  });

  if (isLoading || !data) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-brand-500/20 border-t-brand-400 rounded-full animate-spin mx-auto" />
          <p className="text-slate-400 text-sm">Loading clinic-wide overview...</p>
        </div>
      </div>
    );
  }

  const { workloads, departments } = data;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black text-white tracking-tight">Reception Triage & Workload Hub</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Multi-Channel Live
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time outpatient load distribution, smart walk-in intake, triage escalations, and cross-doctor transfers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setIsWalkInOpen(true);
              setNewPatientUrl(null);
              setWalkInDept(departments[0]?.id || '');
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-brand-500 to-emerald-600 hover:from-brand-400 hover:to-emerald-500 text-slate-950 font-extrabold text-xs shadow-[0_0_20px_rgba(16,185,129,0.3)] transition-all"
          >
            <UserPlus className="w-4 h-4" />
            New Walk-In Registration
          </button>
        </div>
      </div>

      {/* Cross-Doctor Workload Matrix */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <Activity className="w-5 h-5 text-brand-400" />
            Physician Workload & Velocity Matrix
          </h2>
          <span className="text-xs font-mono text-slate-400">
            Auto-scored via: w1×queue + w2×pred_time + w3×current + w4×priority
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {workloads.map((doc) => {
            const isSelected = selectedDoctorId === doc.doctorId;
            return (
              <div
                key={doc.doctorId}
                onClick={() => setSelectedDoctorId(isSelected ? null : doc.doctorId)}
                className={`p-5 rounded-2xl glass-panel glass-card-hover border cursor-pointer transition-all ${
                  isSelected
                    ? 'border-brand-500/60 bg-slate-900/90 shadow-[0_0_25px_rgba(16,185,129,0.15)]'
                    : 'border-slate-800/80 bg-slate-900/60'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="space-y-0.5">
                    <div className="font-bold text-white text-base">{doc.doctorName}</div>
                    <div className="text-xs text-slate-400 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-slate-500" />
                      {doc.departmentName}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Load Score</div>
                    <div className="text-lg font-mono font-black text-brand-400">
                      {doc.loadScore}
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800/80 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/60">
                    <div className="text-[10px] text-slate-400 font-mono">WAITING</div>
                    <div className="font-bold text-white mt-0.5">{doc.queueCount}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/60">
                    <div className="text-[10px] text-slate-400 font-mono">PACE</div>
                    <div className="font-bold text-brand-300 mt-0.5">{doc.emaMinutes.toFixed(1)}m</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/60">
                    <div className="text-[10px] text-slate-400 font-mono">BACKLOG</div>
                    <div className="font-bold text-slate-200 mt-0.5">{doc.totalPredictedDurationMinutes}m</div>
                  </div>
                </div>

                {doc.hasActiveConsultation && (
                  <div className="mt-3 text-[11px] text-emerald-400 flex items-center gap-1.5 font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                    <span>In room with patient (~{doc.remainingCurrentMinutes}m remaining)</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Doctor Detailed Queue Inspection Panel */}
      {selectedDoctorQueue && (
        <div className="p-6 rounded-3xl glass-panel-glow border-slate-800 space-y-5 animate-fadeIn">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center font-bold text-brand-400">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">{selectedDoctorQueue.doctor.name}'s Active Queue</h3>
                <p className="text-xs text-slate-400">
                  {selectedDoctorQueue.waitingQueue.length} waiting • Manage triage priorities or transfer patients
                </p>
              </div>
            </div>

            <button
              onClick={() => setSelectedDoctorId(null)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3">
            {selectedDoctorQueue.waitingQueue.map((entry) => (
              <div
                key={entry.id}
                className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-lg bg-slate-800 text-xs font-mono font-bold flex items-center justify-center text-slate-300">
                    #{entry.position}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white text-sm">{entry.patientName}</span>
                      <PriorityBadge priority={entry.priority} size="sm" />
                    </div>
                    <div className="text-xs text-slate-400 font-mono">
                      Wait Window: {entry.etaWindow?.formattedRange || '~15 min'} • Phone: {entry.patientPhone || 'N/A'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      setTriageEntry({
                        id: entry.id,
                        patientName: entry.patientName,
                        currentPriority: entry.priority,
                        doctorId: entry.doctorId,
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-medium transition-colors flex items-center gap-1.5"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Escalate / Triage
                  </button>

                  <button
                    onClick={() =>
                      setTransferEntry({
                        id: entry.id,
                        patientName: entry.patientName,
                        currentDoctorId: entry.doctorId,
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 border border-blue-500/30 text-xs font-medium transition-colors flex items-center gap-1.5"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    Transfer
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Walk-In Registration Modal */}
      {isWalkInOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-lg w-full rounded-3xl glass-panel-glow border-slate-700 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-brand-400" />
                Register Walk-In Patient
              </h3>
              <button
                onClick={() => setIsWalkInOpen(false)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {newPatientUrl ? (
              <div className="p-5 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                <h4 className="font-bold text-white text-base">Patient Successfully Queued!</h4>
                <p className="text-xs text-slate-300">
                  Share this mobile tracking link with the patient or scan from their phone:
                </p>
                <a
                  href={newPatientUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block p-3 rounded-xl bg-slate-950 font-mono text-xs text-brand-300 border border-brand-500/30 break-all"
                >
                  {window.location.origin}{newPatientUrl}
                </a>
                <div>
                  <button
                    onClick={() => {
                      setIsWalkInOpen(false);
                      setNewPatientUrl(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-brand-500 text-slate-950 font-bold text-xs"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  walkInMutation.mutate({
                    name: walkInName,
                    phone: walkInPhone,
                    departmentId: walkInDept,
                    priority: walkInPriority,
                  });
                }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <label className="text-xs font-mono text-slate-300">Patient Full Name</label>
                  <input
                    type="text"
                    required
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder="e.g. John Doe"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-brand-400 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-mono text-slate-300">Phone (Optional for SMS / Link)</label>
                  <input
                    type="text"
                    value={walkInPhone}
                    onChange={(e) => setWalkInPhone(e.target.value)}
                    placeholder="+1 555-0199"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-brand-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-mono text-slate-300">Department</label>
                    <select
                      value={walkInDept}
                      onChange={(e) => setWalkInDept(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-brand-400 focus:outline-none"
                    >
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-mono text-slate-300">Initial Priority Tier</label>
                    <select
                      value={walkInPriority}
                      onChange={(e) => setWalkInPriority(e.target.value as Priority)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-brand-400 focus:outline-none"
                    >
                      <option value={Priority.ROUTINE}>ROUTINE (Standard)</option>
                      <option value={Priority.URGENT}>URGENT (Semi-Urgent)</option>
                      <option value={Priority.EMERGENCY}>EMERGENCY (Preempts)</option>
                    </select>
                  </div>
                </div>

                {/* Smart Intake Recommendation Display */}
                {suggestionData?.suggestedDoctor && (
                  <div className="p-3.5 rounded-2xl bg-brand-950/40 border border-brand-500/30 text-xs space-y-1">
                    <div className="text-brand-300 font-bold flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-brand-400" />
                      Smart Intake Suggestion
                    </div>
                    <div className="text-slate-300">
                      Auto-routing to{' '}
                      <span className="font-bold text-white">{suggestionData.suggestedDoctor.doctorName}</span>{' '}
                      (Least loaded with score {suggestionData.suggestedDoctor.loadScore})
                    </div>
                  </div>
                )}

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsWalkInOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={walkInMutation.isPending}
                    className="px-6 py-2 rounded-xl bg-brand-500 hover:bg-brand-400 text-slate-950 font-bold text-xs transition-all disabled:opacity-50"
                  >
                    {walkInMutation.isPending ? 'Queuing...' : 'Generate Token & Queue'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Priority Triage Modal */}
      {triageEntry && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-3xl glass-panel-glow border-slate-700 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
                Escalate Priority Tier
              </h3>
              <button
                onClick={() => setTriageEntry(null)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Escalating priority for <span className="font-bold text-white">{triageEntry.patientName}</span>. Every change produces an immutable audit record.
            </p>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-mono text-slate-300">Target Priority Tier</label>
                <select
                  value={triagePriority}
                  onChange={(e) => setTriagePriority(e.target.value as Priority)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-brand-400 focus:outline-none"
                >
                  <option value={Priority.ROUTINE}>ROUTINE</option>
                  <option value={Priority.URGENT}>URGENT</option>
                  <option value={Priority.EMERGENCY}>EMERGENCY (Safe insertion after active visit)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-mono text-slate-300">
                  Mandatory Clinical Reason (Audit Requirement)
                </label>
                <textarea
                  required
                  value={triageReason}
                  onChange={(e) => setTriageReason(e.target.value)}
                  placeholder="e.g. Acute pain, shortness of breath, sudden arrhythmia"
                  rows={3}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-brand-400 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTriageEntry(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (triageReason.trim().length < 3) {
                      alert('Please provide a reason with at least 3 characters');
                      return;
                    }
                    priorityMutation.mutate({
                      queueEntryId: triageEntry.id,
                      priority: triagePriority,
                      reason: triageReason,
                    });
                  }}
                  disabled={priorityMutation.isPending || triageReason.trim().length < 3}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-all disabled:opacity-50"
                >
                  {priorityMutation.isPending ? 'Logging...' : 'Confirm & Log Audit'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Patient Transfer Modal */}
      {transferEntry && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-3xl glass-panel-glow border-slate-700 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-blue-400" />
                Transfer Patient Between Physicians
              </h3>
              <button
                onClick={() => setTransferEntry(null)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Transfer <span className="font-bold text-white">{transferEntry.patientName}</span> to another doctor to balance clinic velocity. Both queues will be updated atomically.
            </p>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-mono text-slate-300">Target Physician</label>
                <select
                  value={transferTargetDoctorId}
                  onChange={(e) => setTransferTargetDoctorId(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-brand-400 focus:outline-none"
                >
                  <option value="">Select target doctor...</option>
                  {workloads
                    .filter((w) => w.doctorId !== transferEntry.currentDoctorId)
                    .map((w) => (
                      <option key={w.doctorId} value={w.doctorId}>
                        {w.doctorName} ({w.departmentName} • Score {w.loadScore})
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-mono text-slate-300">Transfer Reason</label>
                <textarea
                  required
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  placeholder="e.g. Balancing workload to less loaded doctor in department"
                  rows={3}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-brand-400 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTransferEntry(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (!transferTargetDoctorId || transferReason.trim().length < 3) {
                      alert('Please select a target doctor and provide a reason');
                      return;
                    }
                    transferMutation.mutate({
                      queueEntryId: transferEntry.id,
                      targetDoctorId: transferTargetDoctorId,
                      reason: transferReason,
                    });
                  }}
                  disabled={transferMutation.isPending || !transferTargetDoctorId || transferReason.trim().length < 3}
                  className="px-5 py-2 rounded-xl bg-blue-500 hover:bg-blue-400 text-slate-950 font-bold text-xs transition-all disabled:opacity-50"
                >
                  {transferMutation.isPending ? 'Transferring...' : 'Execute Transfer'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
