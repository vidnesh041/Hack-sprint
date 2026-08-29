import { FastifyRequest, FastifyReply } from 'fastify';
import { ZodSchema, ZodError } from 'zod';

export function validateBody(schema: ZodSchema) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      request.body = schema.parse(request.body);
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.status(400).send({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request body failed validation',
            details: err.errors
          }
        });
      }
      return reply.status(400).send({
        error: {
          code: 'BAD_REQUEST',
          message: 'Invalid request payload'
        }
      });
    }
  };
}

export function validateParams(schema: ZodSchema) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      request.params = schema.parse(request.params);
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_PARAMETERS',
            message: 'URL parameters failed validation',
            details: err.errors
          }
        });
      }
      return reply.status(400).send({
        error: {
          code: 'BAD_REQUEST',
          message: 'Invalid parameters'
        }
      });
    }
  };
}
