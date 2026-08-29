import { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { UserRole } from '@queuesense/shared-types';
import prisma from '../db/client';

export interface AuthJwtPayload {
  userId: string;
  email: string;
  role: UserRole;
  doctorId?: string | null;
  name: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthJwtPayload;
    patient?: {
      id: string;
      name: string;
      token: string;
    };
  }
}

export function generateToken(payload: AuthJwtPayload): string {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: '12h' });
}

export function verifyJwtToken(token: string): AuthJwtPayload {
  return jwt.verify(token, config.jwtSecret) as AuthJwtPayload;
}

export async function authenticateStaff(request: FastifyRequest, reply: FastifyReply) {
  try {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.status(401).send({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Missing or malformed Authorization header with Bearer token'
        }
      });
    }

    const token = authHeader.substring(7);
    const decoded = verifyJwtToken(token);
    request.user = decoded;
  } catch {
    return reply.status(401).send({
      error: {
        code: 'INVALID_TOKEN',
        message: 'The provided access token is invalid or expired'
      }
    });
  }
}

export function requireRole(allowedRoles: UserRole[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    await authenticateStaff(request, reply);
    if (reply.sent) return;

    if (!request.user || !allowedRoles.includes(request.user.role)) {
      return reply.status(403).send({
        error: {
          code: 'FORBIDDEN',
          message: `Access denied. Requires one of roles: ${allowedRoles.join(', ')}`
        }
      });
    }
  };
}

export async function authenticatePatient(request: FastifyRequest, reply: FastifyReply) {
  const params = request.params as { token?: string };
  const token = params.token || (request.headers['x-patient-token'] as string);

  if (!token) {
    return reply.status(401).send({
      error: {
        code: 'UNAUTHORIZED_PATIENT',
        message: 'Patient access token is required'
      }
    });
  }

  const patient = await prisma.patient.findUnique({
    where: { token }
  });

  if (!patient) {
    return reply.status(401).send({
      error: {
        code: 'INVALID_PATIENT_TOKEN',
        message: 'Patient not found or invalid token link'
      }
    });
  }

  request.patient = {
    id: patient.id,
    name: patient.name,
    token: patient.token
  };
}
