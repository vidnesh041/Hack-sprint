import { describe, it, expect } from 'vitest';
import { WorkloadService } from '../src/modules/workload/workload.service';

describe('WorkloadService (Load Scoring & Balancer)', () => {
  it('calculates multi-factor load score according to formula: w1*queue + w2*predicted_duration + w3*remaining + w4*priority_bonus', () => {
    // 3 waiting patients, 45 min predicted duration, 5 min remaining in current consultation, 1 urgent, 0 emergency
    // priorityBonus = (1 * 2) + (0 * 5) = 2
    // With w1=w2=w3=w4=1: loadScore = 1*3 + 1*45 + 1*5 + 1*2 = 55
    const score = WorkloadService.calculateLoadScore({
      queueCount: 3,
      totalPredictedDurationMinutes: 45,
      remainingCurrentMinutes: 5,
      urgentCount: 1,
      emergencyCount: 0,
    });

    expect(score).toBe(55);
  });

  it('heavily penalizes emergency waiting backlog in load score', () => {
    // Doctor A: 2 routine patients (2 * 15 = 30 min) -> score = 2 + 30 + 0 = 32
    const scoreA = WorkloadService.calculateLoadScore({
      queueCount: 2,
      totalPredictedDurationMinutes: 30,
      remainingCurrentMinutes: 0,
      urgentCount: 0,
      emergencyCount: 0,
    });

    // Doctor B: 1 emergency patient (15 min) -> priority bonus = 5 -> score = 1 + 15 + 0 + 5 = 21
    const scoreB = WorkloadService.calculateLoadScore({
      queueCount: 1,
      totalPredictedDurationMinutes: 15,
      remainingCurrentMinutes: 0,
      urgentCount: 0,
      emergencyCount: 1,
    });

    expect(scoreA).toBe(32);
    expect(scoreB).toBe(21);
  });
});
