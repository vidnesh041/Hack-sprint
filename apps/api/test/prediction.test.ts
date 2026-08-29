import { describe, it, expect } from 'vitest';
import { PredictionService } from '../src/modules/prediction/prediction.service';

describe('PredictionService (EMA & Wait-Time Math)', () => {
  it('calculates new EMA with alpha = 0.3 according to formula: new_avg = 0.3 * last + 0.7 * old', () => {
    const oldEma = 15.0;
    const lastDuration = 25.0;
    // Expected: 0.3 * 25 + 0.7 * 15 = 7.5 + 10.5 = 18.0
    const newEma = PredictionService.calculateNewEma(oldEma, lastDuration, 0.3);
    expect(newEma).toBe(18.0);
  });

  it('correctly updates EMA on faster consultation', () => {
    const oldEma = 20.0;
    const lastDuration = 10.0;
    // Expected: 0.3 * 10 + 0.7 * 20 = 3 + 14 = 17.0
    const newEma = PredictionService.calculateNewEma(oldEma, lastDuration, 0.3);
    expect(newEma).toBe(17.0);
  });

  it('calculates remaining current consultation time when ongoing', () => {
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const doctorEma = 15.0; // 15 min EMA
    const { remainingMinutes, elapsedSeconds } = PredictionService.calculateRemainingCurrentMinutes(
      tenMinutesAgo,
      doctorEma
    );

    expect(elapsedSeconds).toBeGreaterThanOrEqual(599);
    expect(remainingMinutes).toBe(5); // 15 - 10 = 5 min
  });

  it('applies minimum overtime window if consultation exceeds EMA pace', () => {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
    const doctorEma = 15.0;
    const { remainingMinutes } = PredictionService.calculateRemainingCurrentMinutes(
      thirtyMinutesAgo,
      doctorEma
    );

    // Should return fallback overtime window (e.g. 2 min minimum), not negative time
    expect(remainingMinutes).toBe(2);
  });

  it('calculates patient ETA correctly based on patients ahead', () => {
    const remainingCurrent = 6;
    const patientsAhead = 2;
    const doctorEma = 15.0;

    // ETA = 6 + (2 * 15) = 36 min
    const eta = PredictionService.calculatePatientEta(remainingCurrent, patientsAhead, doctorEma);
    expect(eta).toBe(36);
  });

  it('formats ETA window as an honest spread (e.g. "31–41 min") avoiding false precision', () => {
    const etaMinutes = 36;
    const window = PredictionService.createEtaWindow(etaMinutes);

    expect(window.minMinutes).toBe(31);
    expect(window.maxMinutes).toBe(41);
    expect(window.formattedRange).toBe('31–41 min');
    expect(window.isBeingSeen).toBe(false);
  });

  it('formats ETA window for patient currently in consultation', () => {
    const window = PredictionService.createEtaWindow(0, true);
    expect(window.isBeingSeen).toBe(true);
    expect(window.formattedRange).toBe('Now in consultation');
  });

  it('formats ETA window for patient up next with near-zero wait', () => {
    const window = PredictionService.createEtaWindow(0, false);
    expect(window.isBeingSeen).toBe(false);
    expect(window.formattedRange).toBe('Up next (0–5 min)');
  });
});
