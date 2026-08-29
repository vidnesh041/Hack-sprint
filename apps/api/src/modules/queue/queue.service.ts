import prisma from '../../db/client';
import { Priority, QueueStatus, UserRole, AuditAction } from '@queuesense/shared-types';
import { PredictionService } from '../prediction/prediction.service';
import { AuditService } from '../audit/audit.service';
import { eventBus, EventTypes } from '../../events/eventBus';

const PRIORITY_ORDER: Record<string, number> = {
  [Priority.EMERGENCY]: 0,
  [Priority.URGENT]: 1,
  [Priority.ROUTINE]: 2,
};

export class QueueService {
  /**
   * Sort waiting queue entries according to QueueSense rules:
   * 1. Priority tier (EMERGENCY -> URGENT -> ROUTINE)
   * 2. FIFO by createdAt within tier
   */
  static sortWaitingQueue<T extends { priority: string; createdAt: Date }>(entries: T[]): T[] {
    return [...entries].sort((a, b) => {
      const pA = PRIORITY_ORDER[a.priority] ?? 2;
      const pB = PRIORITY_ORDER[b.priority] ?? 2;
      if (pA !== pB) {
        return pA - pB;
      }
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
  }

  /**
   * Fetch active doctor queue with in-progress consultation and sorted waiting entries with dynamic ETAs.
   */
  static async getDoctorQueue(doctorId: string) {
    const doctor = await prisma.doctor.findUnique({
      where: { id: doctorId },
      include: { department: true }
    });

    if (!doctor) {
      throw new Error(`Doctor not found with id: ${doctorId}`);
    }

    // Active in-progress consultation
    const inProgressEntry = await prisma.queueEntry.findFirst({
      where: {
        doctorId,
        status: QueueStatus.IN_PROGRESS
      },
      include: {
        patient: true,
        consultations: {
          where: { endedAt: null },
          orderBy: { startedAt: 'desc' },
          take: 1
        }
      }
    });

    const activeConsultation = inProgressEntry?.consultations[0] || null;
    const now = new Date();

    const { elapsedSeconds, remainingMinutes } = activeConsultation
      ? PredictionService.calculateRemainingCurrentMinutes(activeConsultation.startedAt, doctor.emaMinutes, now)
      : { elapsedSeconds: 0, remainingMinutes: 0 };

    // Fetch waiting queue
    const waitingEntries = await prisma.queueEntry.findMany({
      where: {
        doctorId,
        status: QueueStatus.WAITING
      },
      include: { patient: true }
    });

    const sortedWaiting = this.sortWaitingQueue(waitingEntries);

    // Calculate dynamic ETAs per waiting patient
    const queueWithEtas = sortedWaiting.map((entry, index) => {
      const patientsAheadCount = index; // 0 for the first waiting patient
      const etaMinutes = PredictionService.calculatePatientEta(
        remainingMinutes,
        patientsAheadCount,
        doctor.emaMinutes
      );
      const etaWindow = PredictionService.createEtaWindow(etaMinutes, false);

      return {
        id: entry.id,
        patientId: entry.patientId,
        patientName: entry.patient.name,
        patientPhone: entry.patient.phone,
        patientToken: entry.patient.token,
        doctorId: entry.doctorId,
        doctorName: doctor.name,
        priority: entry.priority as Priority,
        status: entry.status as QueueStatus,
        position: index + 1,
        calledAt: entry.calledAt ? entry.calledAt.toISOString() : null,
        softFlaggedAt: entry.softFlaggedAt ? entry.softFlaggedAt.toISOString() : null,
        createdAt: entry.createdAt.toISOString(),
        predictedWaitMinutes: etaMinutes,
        etaWindow
      };
    });

    // Counts for today
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const completedTodayCount = await prisma.queueEntry.count({
      where: {
        doctorId,
        status: QueueStatus.DONE,
        updatedAt: { gte: startOfDay }
      }
    });

    const noShowTodayCount = await prisma.queueEntry.count({
      where: {
        doctorId,
        status: QueueStatus.NO_SHOW,
        updatedAt: { gte: startOfDay }
      }
    });

    const totalBacklogMinutes = remainingMinutes + (sortedWaiting.length * Math.round(doctor.emaMinutes));

    return {
      doctor: {
        id: doctor.id,
        name: doctor.name,
        specialty: doctor.specialty,
        departmentId: doctor.departmentId,
        departmentName: doctor.department.name,
        emaMinutes: doctor.emaMinutes,
        updatedAt: doctor.updatedAt.toISOString()
      },
      currentConsultation: inProgressEntry ? {
        id: inProgressEntry.id,
        patientId: inProgressEntry.patientId,
        patientName: inProgressEntry.patient.name,
        patientPhone: inProgressEntry.patient.phone,
        patientToken: inProgressEntry.patient.token,
        doctorId: inProgressEntry.doctorId,
        doctorName: doctor.name,
        priority: inProgressEntry.priority as Priority,
        status: inProgressEntry.status as QueueStatus,
        position: 0,
        calledAt: inProgressEntry.calledAt ? inProgressEntry.calledAt.toISOString() : null,
        softFlaggedAt: inProgressEntry.softFlaggedAt ? inProgressEntry.softFlaggedAt.toISOString() : null,
        createdAt: inProgressEntry.createdAt.toISOString(),
        consultationStartedAt: activeConsultation ? activeConsultation.startedAt.toISOString() : inProgressEntry.updatedAt.toISOString(),
        elapsedSeconds,
        etaWindow: PredictionService.createEtaWindow(0, true)
      } : null,
      waitingQueue: queueWithEtas,
      completedTodayCount,
      noShowTodayCount,
      stats: {
        currentEmaMinutes: doctor.emaMinutes,
        departmentDefaultMinutes: doctor.department.defaultConsultationMinutes,
        totalBacklogMinutes
      }
    };
  }

  /**
   * Fetch a patient's personalized queue view via their token.
   */
  static async getPatientQueueByToken(token: string) {
    const patient = await prisma.patient.findUnique({
      where: { token },
      include: {
        queueEntries: {
          where: {
            status: { in: [QueueStatus.WAITING, QueueStatus.IN_PROGRESS] }
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            doctor: {
              include: { department: true }
            }
          }
        }
      }
    });

    if (!patient) {
      throw new Error('Patient not found');
    }

    const currentEntry = patient.queueEntries[0];
    if (!currentEntry) {
      // Check for most recent completed entry or return idle state
      const pastEntry = await prisma.queueEntry.findFirst({
        where: { patientId: patient.id },
        orderBy: { updatedAt: 'desc' },
        include: { doctor: { include: { department: true } } }
      });

      return {
        patient: { id: patient.id, name: patient.name, token: patient.token },
        queueEntry: pastEntry ? {
          id: pastEntry.id,
          priority: pastEntry.priority as Priority,
          status: pastEntry.status as QueueStatus,
          position: 0,
          softFlaggedAt: pastEntry.softFlaggedAt ? pastEntry.softFlaggedAt.toISOString() : null,
        } : null,
        doctor: pastEntry ? {
          id: pastEntry.doctor.id,
          name: pastEntry.doctor.name,
          departmentName: pastEntry.doctor.department.name,
          currentPaceEmaMinutes: pastEntry.doctor.emaMinutes
        } : null,
        waitEstimate: {
          etaMinutes: 0,
          etaWindow: { minMinutes: 0, maxMinutes: 0, formattedRange: 'Completed or not in queue', isBeingSeen: false },
          patientsAheadCount: 0,
          doctorCurrentlySeeingPatient: false
        },
        serverTimestamp: new Date().toISOString()
      };
    }

    const doctor = currentEntry.doctor;

    // Is patient currently being seen?
    if (currentEntry.status === QueueStatus.IN_PROGRESS) {
      const consultation = await prisma.consultation.findFirst({
        where: { queueEntryId: currentEntry.id, endedAt: null },
        orderBy: { startedAt: 'desc' }
      });

      const { elapsedSeconds } = consultation
        ? PredictionService.calculateRemainingCurrentMinutes(consultation.startedAt, doctor.emaMinutes)
        : { elapsedSeconds: 0 };

      return {
        patient: { id: patient.id, name: patient.name, token: patient.token },
        queueEntry: {
          id: currentEntry.id,
          priority: currentEntry.priority as Priority,
          status: QueueStatus.IN_PROGRESS,
          position: 0,
          softFlaggedAt: currentEntry.softFlaggedAt ? currentEntry.softFlaggedAt.toISOString() : null,
        },
        doctor: {
          id: doctor.id,
          name: doctor.name,
          departmentName: doctor.department.name,
          currentPaceEmaMinutes: doctor.emaMinutes
        },
        waitEstimate: {
          etaMinutes: 0,
          etaWindow: PredictionService.createEtaWindow(0, true),
          patientsAheadCount: 0,
          doctorCurrentlySeeingPatient: true,
          currentConsultationElapsedSeconds: elapsedSeconds
        },
        serverTimestamp: new Date().toISOString()
      };
    }

    // Patient is WAITING: calculate position and ahead count
    const allWaiting = await prisma.queueEntry.findMany({
      where: {
        doctorId: doctor.id,
        status: QueueStatus.WAITING
      }
    });

    const sortedWaiting = this.sortWaitingQueue(allWaiting);
    const myIndex = sortedWaiting.findIndex(e => e.id === currentEntry.id);
    const position = myIndex >= 0 ? myIndex + 1 : 1;
    const patientsAheadCount = myIndex >= 0 ? myIndex : 0;

    // In-progress consultation of doctor
    const activeConsultation = await prisma.consultation.findFirst({
      where: {
        doctorId: doctor.id,
        endedAt: null
      },
      orderBy: { startedAt: 'desc' }
    });

    const { remainingMinutes, elapsedSeconds } = activeConsultation
      ? PredictionService.calculateRemainingCurrentMinutes(activeConsultation.startedAt, doctor.emaMinutes)
      : { remainingMinutes: 0, elapsedSeconds: 0 };

    const etaMinutes = PredictionService.calculatePatientEta(remainingMinutes, patientsAheadCount, doctor.emaMinutes);
    const etaWindow = PredictionService.createEtaWindow(etaMinutes, false);

    return {
      patient: { id: patient.id, name: patient.name, token: patient.token },
      queueEntry: {
        id: currentEntry.id,
        priority: currentEntry.priority as Priority,
        status: QueueStatus.WAITING,
        position,
        softFlaggedAt: currentEntry.softFlaggedAt ? currentEntry.softFlaggedAt.toISOString() : null,
      },
      doctor: {
        id: doctor.id,
        name: doctor.name,
        departmentName: doctor.department.name,
        currentPaceEmaMinutes: doctor.emaMinutes
      },
      waitEstimate: {
        etaMinutes,
        etaWindow,
        patientsAheadCount,
        doctorCurrentlySeeingPatient: Boolean(activeConsultation),
        currentConsultationElapsedSeconds: elapsedSeconds
      },
      serverTimestamp: new Date().toISOString()
    };
  }

  /**
   * Change priority tier for a queue entry. Strictly transactional with Audit log.
   */
  static async changePriority(
    queueEntryId: string,
    newPriority: Priority,
    reason: string,
    actor: { id: string; role: UserRole; name: string }
  ) {
    if (!reason || reason.trim().length === 0) {
      throw new Error('Reason is required for priority changes');
    }

    const result = await prisma.$transaction(async (tx) => {
      const entry = await tx.queueEntry.findUnique({
        where: { id: queueEntryId },
        include: { patient: true, doctor: true }
      });

      if (!entry) {
        throw new Error('Queue entry not found');
      }

      if (entry.status !== QueueStatus.WAITING) {
        throw new Error(`Cannot change priority of an entry with status: ${entry.status}`);
      }

      const oldPriority = entry.priority;

      // Update priority
      const updatedEntry = await tx.queueEntry.update({
        where: { id: queueEntryId },
        data: { priority: newPriority }
      });

      // Immutable audit log inside the same transaction
      await AuditService.logEvent(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: AuditAction.PRIORITY_CHANGED,
          targetId: queueEntryId,
          reason,
          metadata: {
            oldPriority,
            newPriority,
            patientId: entry.patientId,
            patientName: entry.patient.name,
            doctorId: entry.doctorId,
            doctorName: entry.doctor.name
          }
        },
        tx
      );

      return { updatedEntry, doctorId: entry.doctorId, oldPriority, newPriority };
    });

    // Emit event for real-time recalculation
    eventBus.emit(EventTypes.PRIORITY_CHANGED, {
      queueEntryId,
      doctorId: result.doctorId,
      oldPriority: result.oldPriority,
      newPriority: result.newPriority,
      reason
    });

    eventBus.emit(EventTypes.QUEUE_UPDATED, {
      doctorId: result.doctorId,
      reason: `Priority updated to ${newPriority}`
    });

    return result.updatedEntry;
  }

  /**
   * Call a waiting patient (sets calledAt timestamp).
   */
  static async callPatient(queueEntryId: string) {
    const entry = await prisma.queueEntry.update({
      where: { id: queueEntryId },
      data: { calledAt: new Date() }
    });

    eventBus.emit(EventTypes.QUEUE_UPDATED, {
      doctorId: entry.doctorId,
      reason: 'Patient called'
    });

    return entry;
  }

  /**
   * Soft flag a patient as potential no-show if grace period elapsed.
   */
  static async softFlagNoShow(queueEntryId: string) {
    const entry = await prisma.queueEntry.update({
      where: { id: queueEntryId },
      data: { softFlaggedAt: new Date() }
    });

    eventBus.emit(EventTypes.NO_SHOW_SOFT_FLAGGED, {
      queueEntryId,
      doctorId: entry.doctorId
    });

    return entry;
  }

  /**
   * Confirm no-show: Human-in-the-loop confirmation reclaims the slot and triggers recalculation.
   */
  static async confirmNoShow(
    queueEntryId: string,
    reason: string = 'Patient did not arrive after grace period',
    actor: { id: string; role: UserRole; name: string }
  ) {
    const result = await prisma.$transaction(async (tx) => {
      const entry = await tx.queueEntry.findUnique({
        where: { id: queueEntryId },
        include: { patient: true, doctor: true }
      });

      if (!entry) {
        throw new Error('Queue entry not found');
      }

      if (entry.status !== QueueStatus.WAITING) {
        throw new Error(`Cannot confirm no-show for patient with status: ${entry.status}`);
      }

      const updated = await tx.queueEntry.update({
        where: { id: queueEntryId },
        data: {
          status: QueueStatus.NO_SHOW
        }
      });

      await AuditService.logEvent(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: AuditAction.NO_SHOW_CONFIRMED,
          targetId: queueEntryId,
          reason,
          metadata: {
            patientId: entry.patientId,
            doctorId: entry.doctorId,
            softFlaggedAt: entry.softFlaggedAt
          }
        },
        tx
      );

      return { updated, doctorId: entry.doctorId };
    });

    eventBus.emit(EventTypes.NO_SHOW_CONFIRMED, {
      queueEntryId,
      doctorId: result.doctorId
    });

    eventBus.emit(EventTypes.QUEUE_UPDATED, {
      doctorId: result.doctorId,
      reason: 'No-show slot reclaimed'
    });

    return result.updated;
  }
}
