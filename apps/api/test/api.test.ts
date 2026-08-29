import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildServer } from '../src/server';
import prisma from '../src/db/client';

describe('QueueSense Full API Integration Test Suite', () => {
  let app: ReturnType<typeof buildServer>;
  let doctorToken: string;
  let staffToken: string;
  let doctorSarahId: string;
  let testQueueEntryId: string;
  let testPatientToken: string;
  let drMarcusId: string;

  beforeAll(async () => {
    app = buildServer();
    await app.ready();

    // Fetch seeded doctor & patient IDs
    const drSarah = await prisma.doctor.findFirst({ where: { name: { contains: 'Sarah' } } });
    const drMarcus = await prisma.doctor.findFirst({ where: { name: { contains: 'Marcus' } } });
    doctorSarahId = drSarah!.id;
    drMarcusId = drMarcus!.id;

    const patient = await prisma.patient.findFirst({ where: { token: 'demo_beatrice_p2' } });
    testPatientToken = patient!.token;

    const entry = await prisma.queueEntry.findFirst({ where: { patientId: patient!.id } });
    testQueueEntryId = entry!.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /auth/login - authenticates doctor and returns JWT + user payload', async () => {
    const res = await request(app.server)
      .post('/auth/login')
      .send({
        email: 'doctor.sarah@queuesense.com',
        password: 'doctor123'
      });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.role).toBe('DOCTOR');
    expect(res.body.user.doctorId).toBe(doctorSarahId);
    doctorToken = res.body.token;
  });

  it('POST /auth/login - authenticates reception staff and returns JWT', async () => {
    const res = await request(app.server)
      .post('/auth/login')
      .send({
        email: 'reception@queuesense.com',
        password: 'staff123'
      });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.role).toBe('RECEPTION');
    staffToken = res.body.token;
  });

  it('POST /auth/login - rejects invalid credentials with 401', async () => {
    const res = await request(app.server)
      .post('/auth/login')
      .send({
        email: 'doctor.sarah@queuesense.com',
        password: 'wrongpassword'
      });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('GET /queue/patient/:token - retrieves patient ETA range and position', async () => {
    const res = await request(app.server)
      .get(`/queue/patient/${testPatientToken}`);

    expect(res.status).toBe(200);
    expect(res.body.patient.name).toBe('Beatrice Gomez');
    expect(res.body.waitEstimate.etaWindow.formattedRange).toBeDefined();
    expect(res.body.waitEstimate.etaMinutes).toBeGreaterThanOrEqual(0);
  });

  it('GET /queue/patient/:token - returns 401 on non-existent or invalid token', async () => {
    const res = await request(app.server)
      .get('/queue/patient/invalid_nonexistent_token_123');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_PATIENT_TOKEN');
  });

  it('GET /queue/doctors/:id - returns doctor queue with waiting patients & stats', async () => {
    const res = await request(app.server)
      .get(`/queue/doctors/${doctorSarahId}`)
      .set('Authorization', `Bearer ${doctorToken}`);

    expect(res.status).toBe(200);
    expect(res.body.doctor.id).toBe(doctorSarahId);
    expect(res.body.waitingQueue).toBeInstanceOf(Array);
    expect(res.body.stats.currentEmaMinutes).toBeDefined();
  });

  it('POST /queue/:id/priority - changes priority tier and creates immutable AuditEvent', async () => {
    const res = await request(app.server)
      .post(`/queue/${testQueueEntryId}/priority`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        priority: 'EMERGENCY',
        reason: 'Patient showing acute chest pain symptoms'
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    // Verify audit event written to DB
    const auditEvent = await prisma.auditEvent.findFirst({
      where: {
        targetId: testQueueEntryId,
        action: 'PRIORITY_CHANGED'
      }
    });

    expect(auditEvent).toBeDefined();
    expect(auditEvent?.reason).toBe('Patient showing acute chest pain symptoms');
    expect(auditEvent?.actorRole).toBe('RECEPTION');
  });

  it('POST /queue/:id/priority - rejects request without reason', async () => {
    const res = await request(app.server)
      .post(`/queue/${testQueueEntryId}/priority`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        priority: 'ROUTINE',
        reason: '  '
      });

    expect(res.status).toBe(400);
  });

  it('GET /workload/doctors - returns load scores across all active doctors', async () => {
    const res = await request(app.server)
      .get('/workload/doctors')
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(200);
    expect(res.body.workloads).toBeInstanceOf(Array);
    expect(res.body.workloads.length).toBeGreaterThanOrEqual(2);
    expect(res.body.workloads[0].loadScore).toBeDefined();
  });

  it('POST /queue/:id/transfer - transfers patient to another doctor atomically', async () => {
    // Ensure we pick an entry currently with drSarah to transfer to drMarcus
    let entryToTransfer = await prisma.queueEntry.findFirst({
      where: { doctorId: doctorSarahId, status: 'WAITING' }
    });

    if (!entryToTransfer) {
      // Re-assign testQueueEntryId to doctorSarahId
      entryToTransfer = await prisma.queueEntry.update({
        where: { id: testQueueEntryId },
        data: { doctorId: doctorSarahId, status: 'WAITING' }
      });
    }

    const res = await request(app.server)
      .post(`/queue/${entryToTransfer.id}/transfer`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        targetDoctorId: drMarcusId,
        reason: 'Load balancing to less busy physician'
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.queueEntry.doctorId).toBe(drMarcusId);

    // Verify Audit log
    const audit = await prisma.auditEvent.findFirst({
      where: {
        targetId: entryToTransfer.id,
        action: 'PATIENT_TRANSFERRED'
      }
    });
    expect(audit).toBeDefined();
    expect(audit?.reason).toBe('Load balancing to less busy physician');
  });

  it('GET /audit/events - retrieves filterable audit logs for admin', async () => {
    const res = await request(app.server)
      .get('/audit/events')
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toBeInstanceOf(Array);
    expect(res.body.events.length).toBeGreaterThanOrEqual(2);
  });
});
