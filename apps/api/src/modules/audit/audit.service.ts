import prisma from '../../db/client';
import { Prisma } from '@prisma/client';
import { AuditAction, AuditEventDto, UserRole } from '@queuesense/shared-types';

export class AuditService {
  /**
   * Log an immutable audit event. Supports passing a transaction client
   * so the audit record commits atomically with the state change.
   */
  static async logEvent(
    data: {
      actorId: string;
      actorRole: UserRole | string;
      action: AuditAction | string;
      targetId: string;
      reason: string;
      metadata?: Record<string, unknown>;
    },
    tx?: Prisma.TransactionClient
  ): Promise<AuditEventDto> {
    const client = tx || prisma;
    const metadataJson = data.metadata ? JSON.stringify(data.metadata) : null;

    const event = await client.auditEvent.create({
      data: {
        actorId: data.actorId,
        actorRole: data.actorRole,
        action: data.action,
        targetId: data.targetId,
        reason: data.reason,
        metadataJson,
      }
    });

    return {
      id: event.id,
      actorId: event.actorId,
      actorRole: event.actorRole,
      action: event.action,
      targetId: event.targetId,
      reason: event.reason,
      metadata: event.metadataJson ? JSON.parse(event.metadataJson) : null,
      createdAt: event.createdAt.toISOString()
    };
  }

  /**
   * Query immutable audit events with optional filtering.
   */
  static async getEvents(filters: {
    actorId?: string;
    action?: string;
    targetId?: string;
    limit?: number;
  }): Promise<AuditEventDto[]> {
    const { actorId, action, targetId, limit = 100 } = filters;

    const where: Prisma.AuditEventWhereInput = {};
    if (actorId) where.actorId = actorId;
    if (action) where.action = action;
    if (targetId) where.targetId = targetId;

    const events = await prisma.auditEvent.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 500)
    });

    return events.map(e => ({
      id: e.id,
      actorId: e.actorId,
      actorRole: e.actorRole,
      action: e.action,
      targetId: e.targetId,
      reason: e.reason,
      metadata: e.metadataJson ? JSON.parse(e.metadataJson) : null,
      createdAt: e.createdAt.toISOString()
    }));
  }
}
