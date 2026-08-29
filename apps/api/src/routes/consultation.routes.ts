import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ConsultationService } from '../modules/consultation/consultation.service';
import { requireRole } from '../middleware/rbac';
import { validateParams } from '../middleware/validate';
import { UserRole } from '@queuesense/shared-types';

const queueEntryIdParamSchema = z.object({
  queueEntryId: z.string().min(1)
});

export async function consultationRoutes(fastify: FastifyInstance) {
  // Start consultation
  fastify.post(
    '/consultations/:queueEntryId/start',
    {
      preHandler: [
        validateParams(queueEntryIdParamSchema),
        requireRole([UserRole.DOCTOR, UserRole.ADMIN])
      ]
    },
    async (request, reply) => {
      try {
        const { queueEntryId } = request.params as { queueEntryId: string };
        const user = request.user!;

        if (!user.doctorId && user.role !== UserRole.ADMIN) {
          return reply.status(403).send({
            error: { code: 'DOCTOR_PROFILE_MISSING', message: 'User is not mapped to a doctor profile' }
          });
        }

        const doctorId = user.doctorId!;

        const result = await ConsultationService.startConsultation(
          queueEntryId,
          doctorId,
          { id: user.userId, role: user.role, name: user.name }
        );

        return reply.send({
          success: true,
          queueEntry: result.updatedEntry,
          consultation: result.consultation
        });
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(400).send({
          error: { code: 'START_CONSULTATION_FAILED', message: error.message }
        });
      }
    }
  );

  // End consultation
  fastify.post(
    '/consultations/:queueEntryId/end',
    {
      preHandler: [
        validateParams(queueEntryIdParamSchema),
        requireRole([UserRole.DOCTOR, UserRole.ADMIN])
      ]
    },
    async (request, reply) => {
      try {
        const { queueEntryId } = request.params as { queueEntryId: string };
        const user = request.user!;

        if (!user.doctorId && user.role !== UserRole.ADMIN) {
          return reply.status(403).send({
            error: { code: 'DOCTOR_PROFILE_MISSING', message: 'User is not mapped to a doctor profile' }
          });
        }

        const doctorId = user.doctorId!;

        const result = await ConsultationService.endConsultation(
          queueEntryId,
          doctorId,
          { id: user.userId, role: user.role, name: user.name }
        );

        return reply.send({
          success: true,
          queueEntry: result.updatedEntry,
          consultation: result.updatedConsultation,
          durationSeconds: result.durationSeconds,
          durationMinutes: result.durationMinutes,
          oldEmaMinutes: result.oldEma,
          newEmaMinutes: result.newEma
        });
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(400).send({
          error: { code: 'END_CONSULTATION_FAILED', message: error.message }
        });
      }
    }
  );
}
