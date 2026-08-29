import {
  LoginRequest,
  LoginResponse,
  PatientQueueResponse,
  DoctorQueueResponse,
  DoctorWorkloadScoreDto,
  AuditEventDto,
  Priority,
  IntakeSuggestionResponse,
  UserRole
} from '@queuesense/shared-types';

const API_BASE = '/api';

function getAuthHeader(): Record<string, string> {
  const token = localStorage.getItem('queuesense_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = {
    'Content-Type': 'application/json',
    ...getAuthHeader(),
    ...(options.headers || {}),
  };

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });
  } catch (netErr: unknown) {
    throw new Error('Could not connect to QueueSense API server. Please verify the backend is running.');
  }

  const text = await response.text();
  let data: any = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: { message: text } };
    }
  }

  if (!response.ok) {
    const errorMsg = data?.error?.message || `Request failed with status ${response.status}`;
    const err = new Error(errorMsg);
    (err as unknown as { code?: string }).code = data?.error?.code;
    throw err;
  }

  return data as T;
}

export const api = {
  // Auth
  login: (credentials: LoginRequest) =>
    request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),

  register: (payload: {
    email: string;
    password: string;
    name: string;
    role: UserRole;
    departmentId?: string;
    specialty?: string;
  }) =>
    request<LoginResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  firebaseSync: (payload: {
    email: string;
    name: string;
    role?: UserRole;
    departmentId?: string;
    specialty?: string;
  }) =>
    request<LoginResponse>('/auth/firebase-sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => request<{ user: LoginResponse['user'] }>('/auth/me'),

  // Patient
  getPatientQueue: (token: string) =>
    request<PatientQueueResponse>(`/queue/patient/${token}`),

  // Doctor
  getDoctorQueue: (doctorId: string) =>
    request<DoctorQueueResponse>(`/queue/doctors/${doctorId}`),

  startConsultation: (queueEntryId: string) =>
    request<{ success: boolean; queueEntry: unknown; consultation: unknown }>(
      `/consultations/${queueEntryId}/start`,
      { method: 'POST' }
    ),

  endConsultation: (queueEntryId: string) =>
    request<{
      success: boolean;
      durationMinutes: number;
      oldEmaMinutes: number;
      newEmaMinutes: number;
    }>(`/consultations/${queueEntryId}/end`, { method: 'POST' }),

  callPatient: (queueEntryId: string) =>
    request<{ success: boolean; queueEntry: unknown }>(
      `/queue/${queueEntryId}/call`,
      { method: 'POST' }
    ),

  softFlagNoShow: (queueEntryId: string) =>
    request<{ success: boolean; queueEntry: unknown }>(
      `/queue/${queueEntryId}/no-show/soft-flag`,
      { method: 'POST' }
    ),

  confirmNoShow: (queueEntryId: string, reason?: string) =>
    request<{ success: boolean; queueEntry: unknown }>(
      `/queue/${queueEntryId}/no-show/confirm`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    ),

  // Reception / Staff
  changePriority: (queueEntryId: string, priority: Priority, reason: string) =>
    request<{ success: boolean; queueEntry: unknown }>(
      `/queue/${queueEntryId}/priority`,
      {
        method: 'POST',
        body: JSON.stringify({ priority, reason }),
      }
    ),

  transferPatient: (queueEntryId: string, targetDoctorId: string, reason: string) =>
    request<{ success: boolean; queueEntry: unknown }>(
      `/queue/${queueEntryId}/transfer`,
      {
        method: 'POST',
        body: JSON.stringify({ targetDoctorId, reason }),
      }
    ),

  getDoctorWorkloads: () =>
    request<{
      workloads: DoctorWorkloadScoreDto[];
      departments: Array<{ id: string; name: string; defaultConsultationMinutes: number }>;
    }>('/workload/doctors'),

  suggestIntakeDoctor: (departmentId?: string) =>
    request<IntakeSuggestionResponse>(
      `/workload/suggest${departmentId ? `?departmentId=${departmentId}` : ''}`
    ),

  registerWalkIn: (payload: {
    name: string;
    phone?: string;
    departmentId: string;
    doctorId?: string;
    priority?: Priority;
  }) =>
    request<{
      success: boolean;
      patient: { id: string; name: string; token: string };
      patientUrl: string;
    }>('/queue/walk-in', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Audit
  getAuditEvents: (filters: { actorId?: string; action?: string; targetId?: string; limit?: number } = {}) => {
    const params = new URLSearchParams();
    if (filters.actorId) params.append('actorId', filters.actorId);
    if (filters.action) params.append('action', filters.action);
    if (filters.targetId) params.append('targetId', filters.targetId);
    if (filters.limit) params.append('limit', String(filters.limit));
    return request<{ events: AuditEventDto[] }>(`/audit/events?${params.toString()}`);
  },
};
