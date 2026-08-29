import { config } from '../../config';
import { EtaWindowDto } from '@queuesense/shared-types';

export class PredictionService {
  private static readonly ALPHA = config.emaAlpha; // 0.3 default

  /**
   * Calculates new EMA pace after a consultation ends.
   * new_avg = α × last_duration_minutes + (1 - α) × old_avg_minutes
   */
  static calculateNewEma(oldEmaMinutes: number, lastDurationMinutes: number, alpha: number = this.ALPHA): number {
    // Ensure reasonable boundaries
    const safeDuration = Math.max(1, lastDurationMinutes);
    const updated = (alpha * safeDuration) + ((1 - alpha) * oldEmaMinutes);
    // Round to 1 decimal place for clean persistence, whole minute arithmetic used for schedules
    return Math.round(updated * 10) / 10;
  }

  /**
   * Calculates remaining minutes in the currently in-progress consultation.
   * If elapsed time exceeds EMA, we apply an overtime tail estimate (e.g., min 2 min remaining).
   */
  static calculateRemainingCurrentMinutes(
    consultationStartedAt: Date | null,
    doctorEmaMinutes: number,
    now: Date = new Date()
  ): { elapsedSeconds: number; remainingMinutes: number } {
    if (!consultationStartedAt) {
      return { elapsedSeconds: 0, remainingMinutes: 0 };
    }

    const elapsedSeconds = Math.max(0, Math.floor((now.getTime() - consultationStartedAt.getTime()) / 1000));
    const elapsedMinutes = Math.floor(elapsedSeconds / 60);

    const doctorEmaWholeMinutes = Math.max(1, Math.round(doctorEmaMinutes));
    
    // If consultation has run past EMA, anticipate at least 2 minutes remaining for completion
    let remainingMinutes = doctorEmaWholeMinutes - elapsedMinutes;
    if (remainingMinutes <= 0) {
      remainingMinutes = 2; // Overtime minimum window
    }

    return {
      elapsedSeconds,
      remainingMinutes
    };
  }

  /**
   * Calculates the patient's ETA in whole minutes.
   * ETA = remaining_current_consultation + (patients_ahead_count × doctor_ema)
   */
  static calculatePatientEta(
    remainingCurrentMinutes: number,
    patientsAheadCount: number,
    doctorEmaMinutes: number
  ): number {
    const paceWholeMinutes = Math.max(1, Math.round(doctorEmaMinutes));
    const queueWait = patientsAheadCount * paceWholeMinutes;
    return remainingCurrentMinutes + queueWait;
  }

  /**
   * Formats ETA into an honest, explainable window (e.g. "25–35 min") rather than a false precision number.
   */
  static createEtaWindow(etaMinutes: number, isBeingSeen: boolean = false): EtaWindowDto {
    if (isBeingSeen) {
      return {
        minMinutes: 0,
        maxMinutes: 0,
        formattedRange: 'Now in consultation',
        isBeingSeen: true,
      };
    }

    if (etaMinutes <= 0) {
      return {
        minMinutes: 0,
        maxMinutes: 5,
        formattedRange: 'Up next (0–5 min)',
        isBeingSeen: false,
      };
    }

    // Spread window: ±5 minutes (capped at 0 min lower bound)
    const spread = 5;
    const minMinutes = Math.max(0, etaMinutes - spread);
    const maxMinutes = etaMinutes + spread;

    return {
      minMinutes,
      maxMinutes,
      formattedRange: `${minMinutes}–${maxMinutes} min`,
      isBeingSeen: false,
    };
  }
}
