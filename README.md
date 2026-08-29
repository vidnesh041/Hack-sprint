# QueueSense — Outpatient Wait-Time & Dynamic Queue Velocity Tracker
## PS7 Production Solution

QueueSense is an event-driven outpatient queue management system that models outpatient doctors as continuous, time-varying service channels. It recalculates patient waiting times dynamically using actual consultation velocity via Exponential Moving Average (EMA) and streams real-time updates through Server-Sent Events (SSE) to Patients, Doctors, and Reception Staff.

---

## 🚀 Quick Start & Running Locally

### 1. Install Dependencies & Build
```bash
npm install
npm run build
```

### 2. Database Sync & Seed Demo Data
```bash
npm --workspace=@queuesense/api run db:push
npm --workspace=@queuesense/api run db:seed
```

### 3. Run Development Servers
- **Backend API (Fastify on port 3000):**
  ```bash
  npm run dev:api
  ```
- **Frontend Web (React/Vite on port 5173):**
  ```bash
  npm run dev:web
  ```

---

## 🔑 Demo Credentials

| Role | Email | Password | Landing Page |
|---|---|---|---|
| **Doctor (Cardiology)** | `doctor.sarah@queuesense.com` | `doctor123` | `/doctor` |
| **Doctor (Gen Med)** | `doctor.marcus@queuesense.com` | `doctor123` | `/doctor` |
| **Doctor (Orthopedics)** | `doctor.elena@queuesense.com` | `doctor123` | `/doctor` |
| **Reception Triage** | `reception@queuesense.com` | `staff123` | `/reception` |
| **Administrator** | `admin@queuesense.com` | `admin123` | `/audit` |

### 📱 Patient Direct Links (Token-based, No Password Needed)
- Arthur Pendelton (Currently in Room): `/patient/demo_arthur_p1`
- Beatrice Gomez (#1 Waiting - Urgent): `/patient/demo_beatrice_p2`
- Charles Montgomery (#2 Waiting - Routine): `/patient/demo_charles_p3`

---

## 🧪 Running Automated Tests

Run the full Vitest suite covering EMA pace calculations, FIFO/priority ordering, safe emergency insertions, load balancing formulas, and full API integration tests:

```bash
npm test
```

---

## 📐 Mathematical Models & Architecture

### 1. EMA Pace Tracking
$$\text{new\_avg} = \alpha \times \text{last\_duration} + (1 - \alpha) \times \text{old\_avg} \quad (\alpha = 0.3)$$
- Seeds from `Department.defaultConsultationMinutes` on cold start.
- Updates immediately after every consultation ends.

### 2. Dynamic ETA Window Formula
$$\text{ETA}(\text{Patient}_i) = \text{RemainingCurrent}(\text{Doctor}) + \sum_{k \in \text{Ahead}} \text{EMA}(\text{Doctor})$$
- Presented as an honest spread window (e.g. `25–35 min`), avoiding false decimal precision.

### 3. Priority Tiers & Emergency Preemption
- Tiers: `ROUTINE` $\to$ `URGENT` $\to$ `EMERGENCY`.
- Newly arrived emergencies are safely inserted right after the in-progress consultation without interrupting ongoing patient care.
- Every priority elevation logs an immutable `AuditEvent` in the same database transaction.

### 4. Multi-Doctor Load Scoring
$$\text{LoadScore} = w_1 \cdot (\text{queue\_count}) + w_2 \cdot (\text{predicted\_duration}) + w_3 \cdot (\text{remaining\_current}) + w_4 \cdot (\text{priority\_bonus})$$

### 5. Server-Sent Events (SSE) Bus
- Doctor queue stream: `GET /stream/doctors/:id/queue`
- Patient live stream: `GET /stream/patients/:token`
- Threshold alert filter: only triggers prominent delay notifications when ETA delta changes by $\ge \pm 5$ min.
