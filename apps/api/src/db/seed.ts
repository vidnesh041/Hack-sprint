import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding QueueSense database...');

  // Clean existing records
  await prisma.auditEvent.deleteMany();
  await prisma.consultation.deleteMany();
  await prisma.queueEntry.deleteMany();
  await prisma.user.deleteMany();
  await prisma.doctor.deleteMany();
  await prisma.patient.deleteMany();
  await prisma.department.deleteMany();

  const passwordHashDoctor = await bcrypt.hash('doctor123', 10);
  const passwordHashStaff = await bcrypt.hash('staff123', 10);
  const passwordHashAdmin = await bcrypt.hash('admin123', 10);

  // 1. Departments
  const cardiology = await prisma.department.create({
    data: {
      name: 'Cardiology',
      defaultConsultationMinutes: 20,
    }
  });

  const generalMed = await prisma.department.create({
    data: {
      name: 'General Medicine',
      defaultConsultationMinutes: 12,
    }
  });

  const orthopedics = await prisma.department.create({
    data: {
      name: 'Orthopedics',
      defaultConsultationMinutes: 15,
    }
  });

  console.log('✅ Created departments: Cardiology, General Medicine, Orthopedics');

  // 2. Doctors
  const drSarah = await prisma.doctor.create({
    data: {
      name: 'Dr. Sarah Jenkins',
      specialty: 'Interventional Cardiology',
      departmentId: cardiology.id,
      emaMinutes: 18.5,
    }
  });

  const drMarcus = await prisma.doctor.create({
    data: {
      name: 'Dr. Marcus Vance',
      specialty: 'Internal Medicine & Triage',
      departmentId: generalMed.id,
      emaMinutes: 11.8,
    }
  });

  const drElena = await prisma.doctor.create({
    data: {
      name: 'Dr. Elena Rostova',
      specialty: 'Sports Orthopedics',
      departmentId: orthopedics.id,
      emaMinutes: 14.2,
    }
  });

  console.log('✅ Created doctors: Dr. Sarah, Dr. Marcus, Dr. Elena');

  // 3. User Accounts
  await prisma.user.createMany({
    data: [
      {
        email: 'doctor.sarah@queuesense.com',
        name: 'Dr. Sarah Jenkins',
        passwordHash: passwordHashDoctor,
        role: 'DOCTOR',
        doctorId: drSarah.id,
      },
      {
        email: 'doctor.marcus@queuesense.com',
        name: 'Dr. Marcus Vance',
        passwordHash: passwordHashDoctor,
        role: 'DOCTOR',
        doctorId: drMarcus.id,
      },
      {
        email: 'doctor.elena@queuesense.com',
        name: 'Dr. Elena Rostova',
        passwordHash: passwordHashDoctor,
        role: 'DOCTOR',
        doctorId: drElena.id,
      },
      {
        email: 'reception@queuesense.com',
        name: 'Reception Triage Desk',
        passwordHash: passwordHashStaff,
        role: 'RECEPTION',
      },
      {
        email: 'admin@queuesense.com',
        name: 'Clinic Administrator',
        passwordHash: passwordHashAdmin,
        role: 'ADMIN',
      }
    ]
  });

  console.log('✅ Created staff & doctor user accounts');

  // 4. Patients & Active Queues
  const patientsData = [
    { name: 'Arthur Pendelton', phone: '+1 555-0101', token: 'demo_arthur_p1' },
    { name: 'Beatrice Gomez', phone: '+1 555-0102', token: 'demo_beatrice_p2' },
    { name: 'Charles Montgomery', phone: '+1 555-0103', token: 'demo_charles_p3' },
    { name: 'Diana Prince', phone: '+1 555-0104', token: 'demo_diana_p4' },
    { name: 'Edward Norton', phone: '+1 555-0105', token: 'demo_edward_p5' },
    { name: 'Fiona Gallagher', phone: '+1 555-0106', token: 'demo_fiona_p6' },
  ];

  const createdPatients: Record<string, { id: string; name: string; token: string }> = {};
  for (const p of patientsData) {
    const created = await prisma.patient.create({ data: p });
    createdPatients[p.name] = created;
  }

  // Active consultation for Dr. Sarah: Arthur Pendelton
  const p1Entry = await prisma.queueEntry.create({
    data: {
      patientId: createdPatients['Arthur Pendelton'].id,
      doctorId: drSarah.id,
      priority: 'ROUTINE',
      status: 'IN_PROGRESS',
      position: 0,
      calledAt: new Date(Date.now() - 8 * 60 * 1000), // started 8 mins ago
    }
  });

  await prisma.consultation.create({
    data: {
      queueEntryId: p1Entry.id,
      doctorId: drSarah.id,
      startedAt: new Date(Date.now() - 8 * 60 * 1000),
    }
  });

  // Waiting in Dr. Sarah's queue: Beatrice (URGENT), Charles (ROUTINE), Diana (ROUTINE)
  await prisma.queueEntry.create({
    data: {
      patientId: createdPatients['Beatrice Gomez'].id,
      doctorId: drSarah.id,
      priority: 'URGENT',
      status: 'WAITING',
      position: 1,
      createdAt: new Date(Date.now() - 25 * 60 * 1000),
    }
  });

  await prisma.queueEntry.create({
    data: {
      patientId: createdPatients['Charles Montgomery'].id,
      doctorId: drSarah.id,
      priority: 'ROUTINE',
      status: 'WAITING',
      position: 2,
      createdAt: new Date(Date.now() - 30 * 60 * 1000),
    }
  });

  await prisma.queueEntry.create({
    data: {
      patientId: createdPatients['Diana Prince'].id,
      doctorId: drSarah.id,
      priority: 'ROUTINE',
      status: 'WAITING',
      position: 3,
      createdAt: new Date(Date.now() - 15 * 60 * 1000),
    }
  });

  // Dr. Marcus's queue: Edward Norton (ROUTINE), Fiona Gallagher (EMERGENCY)
  await prisma.queueEntry.create({
    data: {
      patientId: createdPatients['Fiona Gallagher'].id,
      doctorId: drMarcus.id,
      priority: 'EMERGENCY',
      status: 'WAITING',
      position: 1,
      createdAt: new Date(Date.now() - 10 * 60 * 1000),
    }
  });

  await prisma.queueEntry.create({
    data: {
      patientId: createdPatients['Edward Norton'].id,
      doctorId: drMarcus.id,
      priority: 'ROUTINE',
      status: 'WAITING',
      position: 2,
      createdAt: new Date(Date.now() - 20 * 60 * 1000),
    }
  });

  // Initial audit log event
  await prisma.auditEvent.create({
    data: {
      actorId: 'system',
      actorRole: 'SYSTEM',
      action: 'QUEUE_SEEDED',
      targetId: drSarah.id,
      reason: 'System initialization and clinical queue seeding',
      metadataJson: JSON.stringify({ seededAt: new Date().toISOString() })
    }
  });

  console.log('✅ Seeded demo patients, queue entries, and initial audit record.');
  console.log('🎉 Seed complete!');
}

main()
  .catch((e) => {
    console.error('❌ Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
