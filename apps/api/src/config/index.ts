import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  jwtSecret: process.env.JWT_SECRET || 'queuesense-super-secret-jwt-key-minimum-32-chars-length',
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  
  // Workload weighting factors (w1=queue count, w2=total predicted duration, w3=remaining current, w4=priority bonus)
  workloadWeights: {
    w1_queueCount: 1.0,
    w2_totalPredictedDuration: 1.0,
    w3_remainingCurrent: 1.0,
    w4_priorityBonus: 1.0,
  },

  // EMA Alpha factor
  emaAlpha: 0.3,

  // Grace period in minutes for no-shows
  noShowGracePeriodMinutes: 5,

  // Real-time SSE alert threshold (minutes delta)
  sseAlertThresholdMinutes: 5,
};
