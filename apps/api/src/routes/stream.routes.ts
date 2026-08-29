import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { NotificationService } from '../modules/notification/notification.service';
import { validateParams } from '../middleware/validate';

const doctorIdSchema = z.object({
  id: z.string().min(1)
});

const patientTokenSchema = z.object({
  token: z.string().min(1)
});

export async function streamRoutes(fastify: FastifyInstance) {
  // SSE stream for doctor dashboard
  fastify.get(
    '/stream/doctors/:id/queue',
    {
      preHandler: [validateParams(doctorIdSchema)]
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      NotificationService.registerDoctorStream(id, request, reply);
    }
  );

  // SSE stream for patient mobile view
  fastify.get(
    '/stream/patients/:token',
    {
      preHandler: [validateParams(patientTokenSchema)]
    },
    async (request, reply) => {
      const { token } = request.params as { token: string };
      NotificationService.registerPatientStream(token, request, reply);
    }
  );
}
