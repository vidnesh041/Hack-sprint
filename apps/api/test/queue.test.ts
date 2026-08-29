import { describe, it, expect } from 'vitest';
import { QueueService } from '../src/modules/queue/queue.service';
import { Priority } from '@queuesense/shared-types';

describe('QueueService (Ordering & Priority Rules)', () => {
  it('correctly sorts entries by priority tier: EMERGENCY > URGENT > ROUTINE', () => {
    const now = Date.now();
    const mockEntries = [
      { id: '1', priority: Priority.ROUTINE, createdAt: new Date(now - 3000) },
      { id: '2', priority: Priority.EMERGENCY, createdAt: new Date(now - 1000) },
      { id: '3', priority: Priority.URGENT, createdAt: new Date(now - 2000) },
    ];

    const sorted = QueueService.sortWaitingQueue(mockEntries);

    expect(sorted[0].id).toBe('2'); // EMERGENCY first
    expect(sorted[1].id).toBe('3'); // URGENT second
    expect(sorted[2].id).toBe('1'); // ROUTINE third
  });

  it('maintains strict FIFO ordering within the same priority tier', () => {
    const now = Date.now();
    const mockEntries = [
      { id: 'p2', priority: Priority.ROUTINE, createdAt: new Date(now - 10000) }, // arrived first
      { id: 'p3', priority: Priority.ROUTINE, createdAt: new Date(now - 5000) },  // arrived second
      { id: 'p4', priority: Priority.ROUTINE, createdAt: new Date(now - 1000) },  // arrived third
    ];

    const sorted = QueueService.sortWaitingQueue(mockEntries);

    expect(sorted.map(e => e.id)).toEqual(['p2', 'p3', 'p4']);
  });

  it('safely inserts a newly arrived EMERGENCY ahead of existing URGENT and ROUTINE patients without reordering emergencies', () => {
    const now = Date.now();
    const mockEntries = [
      { id: 'e1', priority: Priority.EMERGENCY, createdAt: new Date(now - 50000) },
      { id: 'u1', priority: Priority.URGENT, createdAt: new Date(now - 40000) },
      { id: 'r1', priority: Priority.ROUTINE, createdAt: new Date(now - 30000) },
      { id: 'e2', priority: Priority.EMERGENCY, createdAt: new Date(now - 1000) }, // new emergency
    ];

    const sorted = QueueService.sortWaitingQueue(mockEntries);

    expect(sorted[0].id).toBe('e1'); // Existing emergency stays first
    expect(sorted[1].id).toBe('e2'); // New emergency placed second
    expect(sorted[2].id).toBe('u1'); // Urgent after all emergencies
    expect(sorted[3].id).toBe('r1'); // Routine last
  });
});
