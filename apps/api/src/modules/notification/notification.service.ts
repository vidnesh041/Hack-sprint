import { FastifyReply, FastifyRequest } from 'fastify';
import { eventBus, EventTypes } from '../../events/eventBus';
import { QueueService } from '../queue/queue.service';
import { config } from '../../config';

interface SSEClient {
  id: string;
  reply: FastifyReply;
  type: 'doctor' | 'patient';
  targetId: string; // doctorId or patientToken
  lastEtaMinutes?: number;
}

export class NotificationService {
  private static clients: Map<string, SSEClient> = new Map();

  static initialize() {
    // Listen for queue updates and push SSE to connected doctors & patients
    eventBus.on(EventTypes.QUEUE_UPDATED, async (data: { doctorId: string; reason?: string }) => {
      await this.broadcastDoctorQueue(data.doctorId, data.reason);
      await this.broadcastAffectedPatients(data.doctorId, data.reason);
    });

    eventBus.on(EventTypes.CONSULTATION_STARTED, async (data: { doctorId: string }) => {
      await this.broadcastDoctorQueue(data.doctorId, 'Consultation started');
      await this.broadcastAffectedPatients(data.doctorId, 'Consultation started');
    });

    eventBus.on(EventTypes.CONSULTATION_ENDED, async (data: { doctorId: string; newEmaMinutes: number }) => {
      await this.broadcastDoctorQueue(data.doctorId, `Consultation ended (Pace: ${data.newEmaMinutes} min)`);
      await this.broadcastAffectedPatients(data.doctorId, 'Consultation ended, queue refreshed');
    });

    eventBus.on(EventTypes.PRIORITY_CHANGED, async (data: { doctorId: string; newPriority: string; reason: string }) => {
      await this.broadcastDoctorQueue(data.doctorId, `Priority changed to ${data.newPriority}`);
      await this.broadcastAffectedPatients(data.doctorId, `Emergency / Priority adjustment: ${data.reason}`);
    });
  }

  /**
   * Register an SSE connection for a doctor dashboard.
   */
  static registerDoctorStream(doctorId: string, request: FastifyRequest, reply: FastifyReply) {
    const clientId = `doc_${doctorId}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    });

    // Send initial connection event
    reply.raw.write(`event: connected\ndata: ${JSON.stringify({ clientId, doctorId, timestamp: new Date().toISOString() })}\n\n`);

    const client: SSEClient = {
      id: clientId,
      reply,
      type: 'doctor',
      targetId: doctorId
    };

    this.clients.set(clientId, client);

    // Push initial queue data immediately
    this.sendDoctorQueueData(client).catch(console.error);

    // Heartbeat every 20 seconds
    const heartbeat = setInterval(() => {
      try {
        reply.raw.write(`event: ping\ndata: ${Date.now()}\n\n`);
      } catch {
        clearInterval(heartbeat);
        this.clients.delete(clientId);
      }
    }, 20000);

    request.raw.on('close', () => {
      clearInterval(heartbeat);
      this.clients.delete(clientId);
    });
  }

  /**
   * Register an SSE connection for a patient mobile view.
   */
  static registerPatientStream(token: string, request: FastifyRequest, reply: FastifyReply) {
    const clientId = `pat_${token}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    });

    reply.raw.write(`event: connected\ndata: ${JSON.stringify({ clientId, token, timestamp: new Date().toISOString() })}\n\n`);

    const client: SSEClient = {
      id: clientId,
      reply,
      type: 'patient',
      targetId: token
    };

    this.clients.set(clientId, client);

    // Send initial patient queue data immediately
    this.sendPatientQueueData(client, false).catch(console.error);

    const heartbeat = setInterval(() => {
      try {
        reply.raw.write(`event: ping\ndata: ${Date.now()}\n\n`);
      } catch {
        clearInterval(heartbeat);
        this.clients.delete(clientId);
      }
    }, 20000);

    request.raw.on('close', () => {
      clearInterval(heartbeat);
      this.clients.delete(clientId);
    });
  }

  private static async sendDoctorQueueData(client: SSEClient, reason?: string) {
    try {
      const queueData = await QueueService.getDoctorQueue(client.targetId);
      const payload = {
        data: queueData,
        reason: reason || 'Queue state update',
        timestamp: new Date().toISOString()
      };
      client.reply.raw.write(`event: queue_update\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch (err) {
      console.error(`Error sending doctor SSE data for doctor ${client.targetId}:`, err);
    }
  }

  private static async sendPatientQueueData(client: SSEClient, checkThreshold: boolean = true, reason?: string) {
    try {
      const patientData = await QueueService.getPatientQueueByToken(client.targetId);
      const currentEta = patientData.waitEstimate.etaMinutes;

      let significantChange = false;
      let etaDelta = 0;

      if (client.lastEtaMinutes !== undefined) {
        etaDelta = currentEta - client.lastEtaMinutes;
        // Threshold: delta >= ±5 minutes
        if (Math.abs(etaDelta) >= config.sseAlertThresholdMinutes) {
          significantChange = true;
        }
      }

      client.lastEtaMinutes = currentEta;

      const payload = {
        data: patientData,
        significantChange: checkThreshold ? significantChange : false,
        etaDelta,
        alertMessage: significantChange
          ? (etaDelta > 0 ? `Consultation queue delayed by ~${etaDelta} min due to clinic pace/emergency` : `Queue moving faster by ~${Math.abs(etaDelta)} min`)
          : null,
        reason: reason || 'Queue update',
        timestamp: new Date().toISOString()
      };

      client.reply.raw.write(`event: patient_update\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch (err) {
      console.error(`Error sending patient SSE data for token ${client.targetId}:`, err);
    }
  }

  private static async broadcastDoctorQueue(doctorId: string, reason?: string) {
    for (const [, client] of this.clients) {
      if (client.type === 'doctor' && client.targetId === doctorId) {
        await this.sendDoctorQueueData(client, reason);
      }
    }
  }

  private static async broadcastAffectedPatients(doctorId: string, reason?: string) {
    for (const [, client] of this.clients) {
      if (client.type === 'patient') {
        await this.sendPatientQueueData(client, true, reason);
      }
    }
  }
}
