import prisma from '../../db/client';
import { QueueStatus, Priority, UserRole, AuditAction, DoctorWorkloadScoreDto } from '@queuesense/shared-types';
import { config } from '../../config';
import { PredictionService } from '../prediction/prediction.service';
import { AuditService } from '../audit/audit.service';
import { eventBus, EventTypes } from '../../events/eventBus';

export class WorkloadService {
  /**
   * Calculate load score for a doctor using configurable weights:
   * load_score = w1*(queue count) + w2*(total predicted duration) + w3*(remaining current) + w4*(priority bonus)
   */
  static calculateLoadScore(params: {
    queueCount: number;
    totalPredictedDurationMinutes: number;
    remainingCurrentMinutes: number;
    urgentCount: number;
    emergencyCount: number;
  }): number {
    const { w1_queueCount, w2_totalPredictedDuration, w3_remainingCurrent, w4_priorityBonus } = config.workloadWeights;

    const priorityBonus = (params.urgentCount * 2) + (params.emergencyCount * 5);

    const score = (w1_queueCount * params.queueCount)
                + (w2_totalPredictedDuration * params.totalPredictedDurationMinutes)
                + (w3_remainingCurrent * params.remainingCurrentMinutes)
                + (w4_priorityBonus * priorityBonus);

    return Math.round(score * 10) / 10;
  }

  /**
   * Get workload statistics and load scores for all active doctors across departments.
   */
  static async getAllDoctorWorkloads(): Promise<DoctorWorkloadScoreDto[]> {
    const doctors = await prisma.doctor.findMany({
      include: {
        department: true,
        queueEntries: {
          where: {
            status: { in: [QueueStatus.WAITING, QueueStatus.IN_PROGRESS] }
          },
          include: {
            consultations: {
              where: { endedAt: null },
              take: 1
            }
          }
        }
      }
    });

    const now = new Date();

    return doctors.map(doctor => {
      const activeEntry = doctor.queueEntries.find(e => e.status === QueueStatus.IN_PROGRESS);
      const waitingEntries = doctor.queueEntries.filter(e => e.status === QueueStatus.WAITING);

      const activeConsultation = activeEntry?.consultations[0];
      const { remainingMinutes } = activeConsultation
        ? PredictionService.calculateRemainingCurrentMinutes(activeConsultation.startedAt, doctor.emaMinutes, now)
        : { remainingMinutes: 0 };

      const queueCount = waitingEntries.length;
      const totalPredictedDuration = queueCount * Math.round(doctor.emaMinutes);

      const urgentCount = waitingEntries.filter(e => e.priority === Priority.URGENT).length;
      const emergencyCount = waitingEntries.filter(e => e.priority === Priority.EMERGENCY).length;
      const priorityBonus = (urgentCount * 2) + (emergencyCount * 5);

      const loadScore = this.calculateLoadScore({
        queueCount,
        totalPredictedDurationMinutes: totalPredictedDuration,
        remainingCurrentMinutes: remainingMinutes,
        urgentCount,
        emergencyCount
      });

      return {
        doctorId: doctor.id,
        doctorName: doctor.name,
        departmentId: doctor.departmentId,
        departmentName: doctor.department.name,
        emaMinutes: doctor.emaMinutes,
        queueCount,
        totalPredictedDurationMinutes: totalPredictedDuration,
        hasActiveConsultation: Boolean(activeEntry),
        remainingCurrentMinutes: remainingMinutes,
        priorityBonus,
        loadScore
      };
    });
  }

  /**
   * Suggest the best doctor for a new walk-in patient in a given department (lowest load score).
   */
  static async suggestIntakeDoctor(departmentId: string) {
    const allWorkloads = await this.getAllDoctorWorkloads();
    const compatible = allWorkloads.filter(w => w.departmentId === departmentId);

    if (compatible.length === 0) {
      // Fallback to all if specific department has no doctors
      const sorted = [...allWorkloads].sort((a, b) => a.loadScore - b.loadScore);
      return {
        suggestedDoctor: sorted[0] || null,
        allCompatibleDoctors: sorted
      };
    }

    const sorted = [...compatible].sort((a, b) => a.loadScore - b.loadScore);
    return {
      suggestedDoctor: sorted[0],
      allCompatibleDoctors: sorted
    };
  }

  /**
   * Transfer a patient from their current doctor to another compatible doctor.
   * Atomically updates both queues and records an audit event.
   */
  static async transferPatient(
    queueEntryId: string,
    targetDoctorId: string,
    reason: string,
    actor: { id: string; role: UserRole; name: string }
  ) {
    if (!reason || reason.trim().length === 0) {
      throw new Error('Reason is required to transfer a patient');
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
        throw new Error(`Cannot transfer patient with status: ${entry.status}. Only WAITING patients can be transferred.`);
      }

      const targetDoctor = await tx.doctor.findUnique({
        where: { id: targetDoctorId },
        include: { department: true }
      });

      if (!targetDoctor) {
        throw new Error('Target doctor not found');
      }

      if (entry.doctorId === targetDoctorId) {
        throw new Error('Patient is already assigned to this doctor');
      }

      const sourceDoctorId = entry.doctorId;
      const sourceDoctorName = entry.doctor.name;

      // Update patient's queue entry to point to target doctor
      const updatedEntry = await tx.queueEntry.update({
        where: { id: queueEntryId },
        data: {
          doctorId: targetDoctorId
        }
      });

      // Audit log in same transaction
      await AuditService.logEvent(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: AuditAction.PATIENT_TRANSFERRED,
          targetId: queueEntryId,
          reason,
          metadata: {
            patientId: entry.patientId,
            patientName: entry.patient.name,
            sourceDoctorId,
            sourceDoctorName,
            targetDoctorId,
            targetDoctorName: targetDoctor.name
          }
        },
        tx
      );

      return {
        updatedEntry,
        sourceDoctorId,
        targetDoctorId,
        patientName: entry.patient.name
      };
    });

    eventBus.emit(EventTypes.PATIENT_TRANSFERRED, {
      queueEntryId,
      fromDoctorId: result.sourceDoctorId,
      toDoctorId: result.targetDoctorId,
      reason
    });

    eventBus.emit(EventTypes.QUEUE_UPDATED, {
      doctorId: result.sourceDoctorId,
      reason: `Patient ${result.patientName} transferred out`
    });

    eventBus.emit(EventTypes.QUEUE_UPDATED, {
      doctorId: result.targetDoctorId,
      reason: `Patient ${result.patientName} transferred in`
    });

    return result.updatedEntry;
  }
}
