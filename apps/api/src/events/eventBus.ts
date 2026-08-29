import { EventEmitter } from 'events';

class QueueSenseEventBus extends EventEmitter {
  constructor() {
    super();
    // Allow ample listeners for concurrent SSE clients
    this.setMaxListeners(200);
  }
}

export const eventBus = new QueueSenseEventBus();

export const EventTypes = {
  QUEUE_UPDATED: 'queue:updated',
  CONSULTATION_STARTED: 'consultation:started',
  CONSULTATION_ENDED: 'consultation:ended',
  PRIORITY_CHANGED: 'priority:changed',
  PATIENT_TRANSFERRED: 'patient:transferred',
  NO_SHOW_SOFT_FLAGGED: 'noshow:soft_flagged',
  NO_SHOW_CONFIRMED: 'noshow:confirmed',
} as const;
