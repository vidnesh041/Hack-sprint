import { FastifyInstance } from 'fastify';
import { AuditService } from '../modules/audit/audit.service';
import { requireRole } from '../middleware/rbac';
import { UserRole } from '@queuesense/shared-types';

export async function auditRoutes(fastify: FastifyInstance) {
  // Filterable immutable audit log viewer (Admin / Staff)
  fastify.get(
    '/audit/events',
    {
      preHandler: [
        requireRole([UserRole.ADMIN, UserRole.RECEPTION])
      ]
    },
    async (request, reply) => {
      try {
        const query = request.query as {
          actorId?: string;
          action?: string;
          targetId?: string;
          limit?: string;
        };

        const events = await AuditService.getEvents({
          actorId: query.actorId,
          action: query.action,
          targetId: query.targetId,
          limit: query.limit ? parseInt(query.limit, 10) : 100
        });

        return reply.send({ events });
      } catch (err: unknown) {
        const error = err as Error;
        return reply.status(500).send({
          error: { code: 'AUDIT_FETCH_FAILED', message: error.message }
        });
      }
    }
  );
}
