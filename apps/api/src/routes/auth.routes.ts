import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import prisma from '../db/client';
import { generateToken, authenticateStaff } from '../middleware/rbac';
import { validateBody } from '../middleware/validate';
import { UserRole } from '@queuesense/shared-types';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
  name: z.string().min(2),
  role: z.nativeEnum(UserRole).default(UserRole.DOCTOR),
  departmentId: z.string().optional(),
  specialty: z.string().optional(),
});

const firebaseSyncSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  role: z.nativeEnum(UserRole).default(UserRole.DOCTOR),
  departmentId: z.string().optional(),
  specialty: z.string().optional(),
});

export async function authRoutes(fastify: FastifyInstance) {
  // Direct Email/Password Login
  fastify.post(
    '/auth/login',
    { preHandler: [validateBody(loginSchema)] },
    async (request, reply) => {
      const { email, password } = request.body as z.infer<typeof loginSchema>;

      const user = await prisma.user.findUnique({
        where: { email: email.toLowerCase().trim() },
        include: { doctor: true }
      });

      if (!user) {
        return reply.status(401).send({
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password'
          }
        });
      }

      const isValid = await bcrypt.compare(password, user.passwordHash);
      if (!isValid) {
        return reply.status(401).send({
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password'
          }
        });
      }

      const token = generateToken({
        userId: user.id,
        email: user.email,
        role: user.role as UserRole,
        doctorId: user.doctorId,
        name: user.name
      });

      return reply.send({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role as UserRole,
          doctorId: user.doctorId
        }
      });
    }
  );

  // User Registration (Sign Up)
  fastify.post(
    '/auth/register',
    { preHandler: [validateBody(registerSchema)] },
    async (request, reply) => {
      const { email, password, name, role, departmentId, specialty } = request.body as z.infer<typeof registerSchema>;
      const normalizedEmail = email.toLowerCase().trim();

      const existing = await prisma.user.findUnique({
        where: { email: normalizedEmail }
      });

      if (existing) {
        return reply.status(400).send({
          error: {
            code: 'EMAIL_ALREADY_EXISTS',
            message: 'An account with this email already exists'
          }
        });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      let doctorId: string | undefined = undefined;

      // If user is registering as a DOCTOR, create or link doctor profile
      if (role === UserRole.DOCTOR) {
        const defaultDept = await prisma.department.findFirst();
        const effectiveDeptId = departmentId || defaultDept?.id;

        if (!effectiveDeptId) {
          return reply.status(400).send({
            error: {
              code: 'DEPARTMENT_REQUIRED',
              message: 'A valid department is required for doctor accounts'
            }
          });
        }

        const doctor = await prisma.doctor.create({
          data: {
            name,
            specialty: specialty || 'General Medicine',
            departmentId: effectiveDeptId,
            emaMinutes: 15.0,
          }
        });
        doctorId = doctor.id;
      }

      const user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          name,
          role,
          doctorId,
        }
      });

      const token = generateToken({
        userId: user.id,
        email: user.email,
        role: user.role as UserRole,
        doctorId: user.doctorId,
        name: user.name
      });

      return reply.status(201).send({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role as UserRole,
          doctorId: user.doctorId
        }
      });
    }
  );

  // Firebase Authentication Sync
  fastify.post(
    '/auth/firebase-sync',
    { preHandler: [validateBody(firebaseSyncSchema)] },
    async (request, reply) => {
      const { email, name, role, departmentId, specialty } = request.body as z.infer<typeof firebaseSyncSchema>;
      const normalizedEmail = email.toLowerCase().trim();

      let user = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        include: { doctor: true }
      });

      if (!user) {
        let doctorId: string | undefined = undefined;

        if (role === UserRole.DOCTOR) {
          const defaultDept = await prisma.department.findFirst();
          const effectiveDeptId = departmentId || defaultDept?.id;

          if (effectiveDeptId) {
            const doctor = await prisma.doctor.create({
              data: {
                name,
                specialty: specialty || 'General Medicine',
                departmentId: effectiveDeptId,
                emaMinutes: 15.0,
              }
            });
            doctorId = doctor.id;
          }
        }

        const dummyHash = await bcrypt.hash(`firebase_${Date.now()}`, 10);
        user = await prisma.user.create({
          data: {
            email: normalizedEmail,
            name,
            passwordHash: dummyHash,
            role,
            doctorId,
          },
          include: { doctor: true }
        });
      }

      const token = generateToken({
        userId: user.id,
        email: user.email,
        role: user.role as UserRole,
        doctorId: user.doctorId,
        name: user.name
      });

      return reply.send({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role as UserRole,
          doctorId: user.doctorId
        }
      });
    }
  );

  fastify.get(
    '/auth/me',
    { preHandler: [authenticateStaff] },
    async (request, reply) => {
      const currentUser = request.user!;
      const user = await prisma.user.findUnique({
        where: { id: currentUser.userId },
        include: { doctor: { include: { department: true } } }
      });

      if (!user) {
        return reply.status(404).send({
          error: { code: 'USER_NOT_FOUND', message: 'User not found' }
        });
      }

      return reply.send({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role as UserRole,
          doctorId: user.doctorId,
          doctor: user.doctor
        }
      });
    }
  );
}
