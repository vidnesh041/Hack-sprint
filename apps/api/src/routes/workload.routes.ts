import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { WorkloadService } from '../modules/workload/workload.service';
import { requireRole } from '../middleware/rbac';
import { validateParams } from '../middleware/validate';
import { UserRole } from '@queuesense/shared-types';
import prisma from '../db/client';

const departmentIdSchema = z.object({
  departmentId: z.string().optional()
});

export async function workloadRoutes(fastify: FastifyInstance) {
  // Get load scores for all doctors (staff/doctor)
  fastify.get(
    '/workload/doctors',
    {
      preHandler: [
        requireRole([UserRole.RECEPTION, UserRole.ADMIN, UserRole.DOCTOR])
      ]
    },
    async (request, reply) => {
      try {
        const workloads = await WorkloadService.getAllDoctorWorkloads();
        const departments = await prisma.department.findMany({
          include: { doctors: true }
        });

        return reply.send({
          workloads,
          departments
        });
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(500).send({
          error: { code: 'WORKLOAD_FETCH_FAILED', message: error.message }
        });
      }
    }
  );

  // Suggest intake doctor for new walk-in (staff)
  fastify.get(
    '/workload/suggest',
    {
      preHandler: [
        requireRole([UserRole.RECEPTION, UserRole.ADMIN])
      ]
    },
    async (request, reply) => {
      try {
        const query = request.query as { departmentId?: string };
        const departmentId = query.departmentId || '';
        const suggestion = await WorkloadService.suggestIntakeDoctor(departmentId);
        return reply.send(suggestion);
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(500).send({
          error: { code: 'SUGGESTION_FAILED', message: error.message }
        });
      }
    }
  );
}
