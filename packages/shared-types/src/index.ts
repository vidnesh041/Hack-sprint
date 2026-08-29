// Shared Enums
export enum Priority {
  ROUTINE = 'ROUTINE',
  URGENT = 'URGENT',
  EMERGENCY = 'EMERGENCY'
}

export enum QueueStatus {
  WAITING = 'WAITING',
  IN_PROGRESS = 'IN_PROGRESS',
  DONE = 'DONE',
  NO_SHOW = 'NO_SHOW'
}

export enum UserRole {
  DOCTOR = 'DOCTOR',
  RECEPTION = 'RECEPTION',
  ADMIN = 'ADMIN'
}

export enum AuditAction {
  PRIORITY_CHANGED = 'PRIORITY_CHANGED',
  PATIENT_TRANSFERRED = 'PATIENT_TRANSFERRED',
  NO_SHOW_SOFT_FLAGGED = 'NO_SHOW_SOFT_FLAGGED',
  NO_SHOW_CONFIRMED = 'NO_SHOW_CONFIRMED',
  CONSULTATION_STARTED = 'CONSULTATION_STARTED',
  CONSULTATION_ENDED = 'CONSULTATION_ENDED',
  QUEUE_ENTRY_CREATED = 'QUEUE_ENTRY_CREATED'
}

// Data Transfer Objects & Domain Models

export interface UserDto {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  doctorId?: string | null;
}

export interface DepartmentDto {
  id: string;
  name: string;
  defaultConsultationMinutes: number;
}

export interface DoctorDto {
  id: string;
  name: string;
  specialty?: string;
  departmentId: string;
  departmentName?: string;
  emaMinutes: number;
  updatedAt: string;
}

export interface PatientDto {
  id: string;
  name: string;
  phone?: string | null;
  token: string;
  createdAt: string;
}

export interface QueueEntryDto {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone?: string | null;
  patientToken?: string;
  doctorId: string;
  doctorName?: string;
  priority: Priority;
  status: QueueStatus;
  position: number;
  softFlaggedAt?: string | null;
  calledAt?: string | null;
  createdAt: string;
  etaWindow?: EtaWindowDto;
  predictedWaitMinutes?: number;
}

export interface EtaWindowDto {
  minMinutes: number;
  maxMinutes: number;
  formattedRange: string; // e.g. "25–35 min"
  isBeingSeen: boolean;
}

export interface ConsultationDto {
  id: string;
  queueEntryId: string;
  doctorId: string;
  startedAt: string;
  endedAt?: string | null;
  durationSeconds?: number | null;
}

export interface AuditEventDto {
  id: string;
  actorId: string;
  actorRole: UserRole | string;
  actorName?: string;
  action: AuditAction | string;
  targetId: string;
  targetType?: string;
  reason: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

// API Payloads & Responses

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: UserDto;
}

export interface PatientQueueResponse {
  patient: {
    id: string;
    name: string;
    token: string;
  };
  queueEntry: {
    id: string;
    priority: Priority;
    status: QueueStatus;
    position: number; // 1-indexed among waiting patients
    softFlaggedAt?: string | null;
  };
  doctor: {
    id: string;
    name: string;
    departmentName: string;
    currentPaceEmaMinutes: number;
  };
  waitEstimate: {
    etaMinutes: number;
    etaWindow: EtaWindowDto;
    patientsAheadCount: number;
    doctorCurrentlySeeingPatient: boolean;
    currentConsultationElapsedSeconds?: number;
  };
  serverTimestamp: string;
}

export interface DoctorQueueResponse {
  doctor: DoctorDto;
  currentConsultation: (QueueEntryDto & { consultationStartedAt: string; elapsedSeconds: number }) | null;
  waitingQueue: QueueEntryDto[];
  completedTodayCount: number;
  noShowTodayCount: number;
  stats: {
    currentEmaMinutes: number;
    departmentDefaultMinutes: number;
    totalBacklogMinutes: number;
  };
}

export interface ChangePriorityRequest {
  priority: Priority;
  reason: string;
}

export interface ConfirmNoShowRequest {
  reason?: string;
}

export interface TransferPatientRequest {
  targetDoctorId: string;
  reason: string;
}

export interface DoctorWorkloadScoreDto {
  doctorId: string;
  doctorName: string;
  departmentId: string;
  departmentName: string;
  emaMinutes: number;
  queueCount: number;
  totalPredictedDurationMinutes: number;
  hasActiveConsultation: boolean;
  remainingCurrentMinutes: number;
  priorityBonus: number;
  loadScore: number;
}

export interface IntakeSuggestionResponse {
  suggestedDoctor: DoctorWorkloadScoreDto;
  allCompatibleDoctors: DoctorWorkloadScoreDto[];
}

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
