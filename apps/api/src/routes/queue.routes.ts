import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { QueueService } from '../modules/queue/queue.service';
import { WorkloadService } from '../modules/workload/workload.service';
import { authenticatePatient, authenticateStaff, requireRole } from '../middleware/rbac';
import { validateBody, validateParams } from '../middleware/validate';
import { Priority, UserRole } from '@queuesense/shared-types';
import prisma from '../db/client';
import { eventBus, EventTypes } from '../events/eventBus';

const tokenParamSchema = z.object({
  token: z.string().min(1)
});

const doctorIdParamSchema = z.object({
  id: z.string().min(1)
});

const queueEntryIdParamSchema = z.object({
  id: z.string().min(1)
});

const changePrioritySchema = z.object({
  priority: z.nativeEnum(Priority),
  reason: z.string().min(3, 'Reason must be at least 3 characters long')
});

const confirmNoShowSchema = z.object({
  reason: z.string().optional()
});

const transferPatientSchema = z.object({
  targetDoctorId: z.string().min(1),
  reason: z.string().min(3, 'Reason must be at least 3 characters long')
});

const walkInSchema = z.object({
  name: z.string().min(2),
  phone: z.string().optional(),
  departmentId: z.string().min(1),
  doctorId: z.string().optional(),
  priority: z.nativeEnum(Priority).default(Priority.ROUTINE)
});

export async function queueRoutes(fastify: FastifyInstance) {
  // Patient queue view (public with token link)
  fastify.get(
    '/queue/patient/:token',
    { preHandler: [validateParams(tokenParamSchema), authenticatePatient] },
    async (request, reply) => {
      try {
        const { token } = request.params as { token: string };
        const data = await QueueService.getPatientQueueByToken(token);
        return reply.send(data);
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(404).send({
          error: { code: 'PATIENT_QUEUE_NOT_FOUND', message: error.message }
        });
      }
    }
  );

  // Doctor queue view (authenticated doctor/staff)
  fastify.get(
    '/queue/doctors/:id',
    {
      preHandler: [
        validateParams(doctorIdParamSchema),
        requireRole([UserRole.DOCTOR, UserRole.RECEPTION, UserRole.ADMIN])
      ]
    },
    async (request, reply) => {
      try {
        const { id } = request.params as { id: string };
        const data = await QueueService.getDoctorQueue(id);
        return reply.send(data);
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(404).send({
          error: { code: 'DOCTOR_QUEUE_NOT_FOUND', message: error.message }
        });
      }
    }
  );

  // Change priority tier (authenticated staff/doctor, reason mandatory)
  fastify.post(
    '/queue/:id/priority',
    {
      preHandler: [
        validateParams(queueEntryIdParamSchema),
        validateBody(changePrioritySchema),
        requireRole([UserRole.RECEPTION, UserRole.ADMIN, UserRole.DOCTOR])
      ]
    },
    async (request, reply) => {
      try {
        const { id } = request.params as { id: string };
        const { priority, reason } = request.body as z.infer<typeof changePrioritySchema>;
        const user = request.user!;

        const updated = await QueueService.changePriority(id, priority, reason, {
          id: user.userId,
          role: user.role,
          name: user.name
        });

        return reply.send({ success: true, queueEntry: updated });
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(400).send({
          error: { code: 'PRIORITY_UPDATE_FAILED', message: error.message }
        });
      }
    }
  );

  // Call patient (mark calledAt)
  fastify.post(
    '/queue/:id/call',
    {
      preHandler: [
        validateParams(queueEntryIdParamSchema),
        requireRole([UserRole.DOCTOR, UserRole.RECEPTION, UserRole.ADMIN])
      ]
    },
    async (request, reply) => {
      try {
        const { id } = request.params as { id: string };
        const entry = await QueueService.callPatient(id);
        return reply.send({ success: true, queueEntry: entry });
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(400).send({
          error: { code: 'CALL_PATIENT_FAILED', message: error.message }
        });
      }
    }
  );

  // Soft flag no-show
  fastify.post(
    '/queue/:id/no-show/soft-flag',
    {
      preHandler: [
        validateParams(queueEntryIdParamSchema),
        requireRole([UserRole.DOCTOR, UserRole.RECEPTION, UserRole.ADMIN])
      ]
    },
    async (request, reply) => {
      try {
        const { id } = request.params as { id: string };
        const entry = await QueueService.softFlagNoShow(id);
        return reply.send({ success: true, queueEntry: entry });
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(400).send({
          error: { code: 'SOFT_FLAG_FAILED', message: error.message }
        });
      }
    }
  );

  // Confirm no-show (reclaims slot, human-in-the-loop)
  fastify.post(
    '/queue/:id/no-show/confirm',
    {
      preHandler: [
        validateParams(queueEntryIdParamSchema),
        validateBody(confirmNoShowSchema),
        requireRole([UserRole.DOCTOR, UserRole.RECEPTION, UserRole.ADMIN])
      ]
    },
    async (request, reply) => {
      try {
        const { id } = request.params as { id: string };
        const { reason } = request.body as z.infer<typeof confirmNoShowSchema>;
        const user = request.user!;

        const updated = await QueueService.confirmNoShow(
          id,
          reason || 'No-show confirmed by staff/doctor',
          { id: user.userId, role: user.role, name: user.name }
        );

        return reply.send({ success: true, queueEntry: updated });
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(400).send({
          error: { code: 'NO_SHOW_CONFIRM_FAILED', message: error.message }
        });
      }
    }
  );

  // Transfer patient to another doctor (staff-authorized)
  fastify.post(
    '/queue/:id/transfer',
    {
      preHandler: [
        validateParams(queueEntryIdParamSchema),
        validateBody(transferPatientSchema),
        requireRole([UserRole.RECEPTION, UserRole.ADMIN])
      ]
    },
    async (request, reply) => {
      try {
        const { id } = request.params as { id: string };
        const { targetDoctorId, reason } = request.body as z.infer<typeof transferPatientSchema>;
        const user = request.user!;

        const updated = await WorkloadService.transferPatient(
          id,
          targetDoctorId,
          reason,
          { id: user.userId, role: user.role, name: user.name }
        );

        return reply.send({ success: true, queueEntry: updated });
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(400).send({
          error: { code: 'TRANSFER_FAILED', message: error.message }
        });
      }
    }
  );

  // Walk-in intake registration
  fastify.post(
    '/queue/walk-in',
    {
      preHandler: [
        validateBody(walkInSchema),
        requireRole([UserRole.RECEPTION, UserRole.ADMIN])
      ]
    },
    async (request, reply) => {
      try {
        const { name, phone, departmentId, doctorId, priority } = request.body as z.infer<typeof walkInSchema>;

        let assignedDoctorId = doctorId;

        // Auto-assign to least loaded compatible doctor if doctorId not specified
        if (!assignedDoctorId) {
          const suggestion = await WorkloadService.suggestIntakeDoctor(departmentId);
          if (!suggestion.suggestedDoctor) {
            return reply.status(400).send({
              error: { code: 'NO_DOCTORS_AVAILABLE', message: 'No doctors found in this department' }
            });
          }
          assignedDoctorId = suggestion.suggestedDoctor.doctorId;
        }

        // Generate unique patient token
        const token = `qs_${Math.random().toString(36).substring(2, 10)}_${Date.now().toString(36)}`;

        const patient = await prisma.patient.create({
          data: {
            name,
            phone,
            token
          }
        });

        const queueEntry = await prisma.queueEntry.create({
          data: {
            patientId: patient.id,
            doctorId: assignedDoctorId,
            priority,
            status: 'WAITING'
          },
          include: { doctor: true, patient: true }
        });

        eventBus.emit(EventTypes.QUEUE_UPDATED, {
          doctorId: assignedDoctorId,
          reason: `New walk-in patient added (${priority})`
        });

        return reply.status(201).send({
          success: true,
          patient,
          queueEntry,
          patientUrl: `/patient/${token}`
        });
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(400).send({
          error: { code: 'WALK_IN_REGISTRATION_FAILED', message: error.message }
        });
      }
    }
  );
}
