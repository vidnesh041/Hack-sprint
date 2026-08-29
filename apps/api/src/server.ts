import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { config } from './config';
import { authRoutes } from './routes/auth.routes';
import { queueRoutes } from './routes/queue.routes';
import { consultationRoutes } from './routes/consultation.routes';
import { workloadRoutes } from './routes/workload.routes';
import { streamRoutes } from './routes/stream.routes';
import { auditRoutes } from './routes/audit.routes';
import { NotificationService } from './modules/notification/notification.service';

export function buildServer() {
  const fastify = Fastify({
    logger: true,
  });

  // Enable CORS
  fastify.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // Rate Limiting protection
  fastify.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
    allowList: ['127.0.0.1', 'localhost']
  });

  // Global Error Handler conforming to { error: { code, message } }
  fastify.setErrorHandler((error, request, reply) => {
    fastify.log.error(error);
    const statusCode = error.statusCode || 500;
    const code = error.code || 'INTERNAL_SERVER_ERROR';
    const message = statusCode >= 500 && config.nodeEnv === 'production'
      ? 'An unexpected internal error occurred'
      : error.message;

    reply.status(statusCode).send({
      error: {
        code,
        message,
        details: (error as unknown as { validation?: unknown }).validation || undefined
      }
    });
  });

  // Health check
  fastify.get('/health', async () => {
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      service: 'QueueSense API'
    };
  });

  // Register feature routes
  fastify.register(authRoutes);
  fastify.register(queueRoutes);
  fastify.register(consultationRoutes);
  fastify.register(workloadRoutes);
  fastify.register(streamRoutes);
  fastify.register(auditRoutes);

  // Initialize SSE Notification Service bus
  NotificationService.initialize();

  return fastify;
}

// Start server if executed directly
if (require.main === module) {
  const server = buildServer();
  server.listen({ port: config.port, host: '0.0.0.0' }, (err, address) => {
    if (err) {
      server.log.error(err);
      process.exit(1);
    }
    console.log(`🚀 QueueSense API running at ${address}`);
  });
}
