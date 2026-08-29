import prisma from '../../db/client';
import { QueueStatus, AuditAction, UserRole } from '@queuesense/shared-types';
import { PredictionService } from '../prediction/prediction.service';
import { AuditService } from '../audit/audit.service';
import { eventBus, EventTypes } from '../../events/eventBus';

export class ConsultationService {
  /**
   * Start a consultation for a queue entry. Server stamps authoritative startedAt.
   */
  static async startConsultation(
    queueEntryId: string,
    doctorId: string,
    actor: { id: string; role: UserRole; name: string }
  ) {
    const result = await prisma.$transaction(async (tx) => {
      // Check doctor doesn't already have another in-progress consultation
      const existingInProgress = await tx.queueEntry.findFirst({
        where: {
          doctorId,
          status: QueueStatus.IN_PROGRESS,
          id: { not: queueEntryId }
        }
      });

      if (existingInProgress) {
        throw new Error('Doctor already has an active consultation in progress. End it before starting a new one.');
      }

      const queueEntry = await tx.queueEntry.findUnique({
        where: { id: queueEntryId },
        include: { patient: true }
      });

      if (!queueEntry) {
        throw new Error('Queue entry not found');
      }

      if (queueEntry.doctorId !== doctorId && actor.role !== UserRole.ADMIN) {
        throw new Error('You can only start consultations for your own assigned patients');
      }

      if (queueEntry.status !== QueueStatus.WAITING) {
        throw new Error(`Cannot start consultation. Current status is: ${queueEntry.status}`);
      }

      const now = new Date();

      // Update queue entry
      const updatedEntry = await tx.queueEntry.update({
        where: { id: queueEntryId },
        data: {
          status: QueueStatus.IN_PROGRESS,
          calledAt: queueEntry.calledAt || now
        }
      });

      // Create consultation record with server timestamp
      const consultation = await tx.consultation.create({
        data: {
          queueEntryId,
          doctorId,
          startedAt: now
        }
      });

      // Audit log
      await AuditService.logEvent(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: AuditAction.CONSULTATION_STARTED,
          targetId: queueEntryId,
          reason: 'Doctor called patient into consultation room',
          metadata: {
            patientId: queueEntry.patientId,
            doctorId,
            consultationId: consultation.id,
            startedAt: now.toISOString()
          }
        },
        tx
      );

      return { updatedEntry, consultation };
    });

    eventBus.emit(EventTypes.CONSULTATION_STARTED, {
      consultationId: result.consultation.id,
      doctorId,
      queueEntryId
    });

    eventBus.emit(EventTypes.QUEUE_UPDATED, {
      doctorId,
      reason: 'Consultation started'
    });

    return result;
  }

  /**
   * End a consultation. Server stamps authoritative endedAt, computes duration,
   * updates doctor's EMA pace, and marks queue entry as DONE.
   */
  static async endConsultation(
    queueEntryId: string,
    doctorId: string,
    actor: { id: string; role: UserRole; name: string }
  ) {
    const result = await prisma.$transaction(async (tx) => {
      const queueEntry = await tx.queueEntry.findUnique({
        where: { id: queueEntryId },
        include: {
          doctor: true,
          consultations: {
            where: { endedAt: null },
            orderBy: { startedAt: 'desc' },
            take: 1
          }
        }
      });

      if (!queueEntry) {
        throw new Error('Queue entry not found');
      }

      if (queueEntry.status !== QueueStatus.IN_PROGRESS) {
        throw new Error(`Cannot end consultation. Status is: ${queueEntry.status}`);
      }

      const activeConsultation = queueEntry.consultations[0];
      if (!activeConsultation) {
        throw new Error('No active in-progress consultation found for this queue entry');
      }

      const now = new Date();
      const durationSeconds = Math.max(1, Math.floor((now.getTime() - activeConsultation.startedAt.getTime()) / 1000));
      const durationMinutes = Math.max(1, Math.round(durationSeconds / 60));

      // Close consultation record
      const updatedConsultation = await tx.consultation.update({
        where: { id: activeConsultation.id },
        data: {
          endedAt: now,
          durationSeconds
        }
      });

      // Update doctor's EMA
      const oldEma = queueEntry.doctor.emaMinutes;
      const newEma = PredictionService.calculateNewEma(oldEma, durationMinutes);

      const updatedDoctor = await tx.doctor.update({
        where: { id: doctorId },
        data: {
          emaMinutes: newEma
        }
      });

      // Mark queue entry DONE
      const updatedEntry = await tx.queueEntry.update({
        where: { id: queueEntryId },
        data: {
          status: QueueStatus.DONE
        }
      });

      // Log audit event
      await AuditService.logEvent(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: AuditAction.CONSULTATION_ENDED,
          targetId: queueEntryId,
          reason: 'Doctor concluded consultation',
          metadata: {
            durationSeconds,
            durationMinutes,
            oldEmaMinutes: oldEma,
            newEmaMinutes: newEma,
            doctorId
          }
        },
        tx
      );

      return {
        updatedEntry,
        updatedConsultation,
        durationSeconds,
        durationMinutes,
        oldEma,
        newEma,
        doctorId
      };
    });

    eventBus.emit(EventTypes.CONSULTATION_ENDED, {
      consultationId: result.updatedConsultation.id,
      doctorId: result.doctorId,
      queueEntryId,
      durationSeconds: result.durationSeconds,
      newEmaMinutes: result.newEma
    });

    eventBus.emit(EventTypes.QUEUE_UPDATED, {
      doctorId: result.doctorId,
      reason: `Consultation ended (duration: ${result.durationMinutes} min, new EMA: ${result.newEma} min)`
    });

    return result;
  }
}
