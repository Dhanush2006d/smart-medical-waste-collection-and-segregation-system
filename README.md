# BioTrackRx — Smart Mobile Medical-Waste Collection and Segregation System

**BioTrackRx** is a complete, **software-only** digital platform that manages the entire lifecycle of medical (biomedical) waste — from the moment a hospital nurse or technician separates used needles, soiled bandages, or IV tubes, all the way to pickup scheduling, optimized truck routing, QR-coded handoffs, and safe treatment & final disposal at an authorized treatment plant.

If you have never seen this project before, this README explains **what problem it solves**, **how it works in plain language**, **what each user role does**, and **how to run and test everything on your own computer**.

---

## 1. What Problem Does This Project Solve?

Every day, hospitals, clinics, and diagnostic labs produce hazardous biomedical waste (blood-soaked dressings, used syringes, scalpels, expired medicines, glass vials). If this waste is handled manually on paper registers:

1. **Wrong bin segregation:** Hazardous items can end up in the wrong waste stream, endangering sanitation workers and recyclers.
2. **Slow or blind pickups:** Hospitals with overflowing storage rooms may wait just as long as nearly empty clinics because pickups follow fixed, unprioritized schedules.
3. **Wasted fuel & time:** Collection vans drive inefficient zig-zag routes between hospitals instead of optimized paths.
4. **Missing accountability (weight discrepancies):** If a hospital hands over `40 kg` of waste, but only `34 kg` reaches the treatment facility, paper logs make it hard to trace *when*, *where*, and *under whose custody* the difference happened.

**BioTrackRx solves all four problems digitally** in one connected web application — without needing any Arduino boards, physical GPS trackers, or IoT bin sensors.

---

## 2. Software-Only Design & Simulation Notice

> **Strictly Software-Only Project:** This system requires **zero physical hardware**. No Arduino, ESP32, Raspberry Pi, ultrasonic sensors, motors, or physical GPS devices are needed.

To stay completely honest and transparent:
- **Simulated Vehicle Movement:** Vehicle locations on the map (`simulatedCurrentLocation`) are advanced via a software step simulator (`Simulate Next Vehicle Step`) and are explicitly marked `[SIMULATED]`.
- **Simulated Storage Utilization:** Hospital storage fill percentages are calculated in software by summing logged `WasteRecord` weights against each hospital's configured storage capacity.
- **Experimental AI Classification:** The AI-assisted waste classifier is explicitly labeled `AI_ASSISTED_EXPERIMENTAL` and **never** authorizes hazardous waste disposal on its own — a trained human staff member must always confirm the category.
- **Fictional Demonstration Network:** All 12 seeded Chennai hospitals, 4 vehicles, 6 collectors, and 2 treatment facilities are fictional demonstration records clearly prefixed with `[DEMO - FICTIONAL]`.
- **Statutory Disclaimer:** Digital traceability records assist operational transparency and are not a replacement for official Pollution Control Board (PCB) statutory manifests.

---

## 3. How the System Works (The Big Picture)

BioTrackRx digitizes the **11-stage biomedical waste lifecycle**:

```
1. Waste Generated (at Hospital Department)
        │
        ▼
2. Classified & Human-Verified (Yellow / Red / White / Blue per BMW Rules 2016)
        │
        ▼
3. Collection Request Created (Priority Score calculated automatically)
        │
        ▼
4. Request Approved (by Super Admin)
        │
        ▼
5. Vehicle & Collector Assigned (checked for payload capacity & waste compatibility)
        │
        ▼
6. Route Optimized (OSRM Road Network / Haversine + Nearest Neighbor + 2-opt)
        │
        ▼
7. Collector En Route → Arrives & Weighs Waste → Confirms Pickup (+ Photo/PDF Evidence)
        │
        ▼
8. In Transit to Authorized Treatment Facility (CBWTF)
        │
        ▼
9. Treatment Facility Confirms Receipt & Scale Weight (auto-flags >5% discrepancies)
        │
        ▼
10. Treatment Started & Completed (Incineration / Autoclaving / Microwaving / etc.)
        │
        ▼
11. Final Disposal Recorded (Complete QR-coded, append-only audit trail)
```

Every collection request automatically receives a **unique Consignment Tracking ID** (for example, `BMW-2026-00001`) and a **QR Code**. Scanning or looking up that ID opens the complete, tamper-resistant **append-only timeline** showing every status change, actor, weight measurement, and timestamp.

---

## 4. The Four User Roles (Who Uses BioTrackRx?)

The platform provides **four separate, role-protected dashboards** enforced on both the frontend and backend:

### 1. Super Admin (`admin@biotrackrx.demo`)
- Oversees the entire city network of hospitals, vehicles, collection agents, and treatment facilities.
- Approves pending collection requests and reviews Smart Priority scores.
- Assigns vehicles and collectors (with eligibility checks and audited manual overrides).
- Runs **Route Optimization** on an interactive Chennai map and simulates vehicle progress.
- Views system-wide analytics, 7-day waste forecasts, anomaly alerts, user accounts, and security audit logs.

### 2. Hospital Administrator (`hospital@biotrackrx.demo`)
- **Strictly isolated to their own hospital** (cannot view or edit any other hospital's waste or consignments).
- Uses the **Segregation & Waste** tool to classify and log daily waste by department (Emergency, ICU, Lab, etc.).
- Bundles verified stored waste into **Collection Requests** with urgency and pickup windows.
- Tracks outgoing consignments via QR IDs, views hospital-specific analytics, and exports CSV/PDF reports.

### 3. Collection Agent (`collector@biotrackrx.demo`)
- Uses a mobile-friendly **Collector Field App** showing only tasks assigned to them.
- Views their assigned vehicle, hospital pickup locations, waste categories, and optimized route map.
- Updates pickup progress (`COLLECTOR_EN_ROUTE` → `COLLECTED` → `IN_TRANSIT`).
- Records the **actual collected weight (kg)** and optionally uploads manifest photo/PDF evidence.

### 4. Treatment Facility Operator (`facility@biotrackrx.demo`)
- **Strictly isolated to their authorized treatment plant** (CBWTF).
- Views incoming `IN_TRANSIT` consignments heading to their facility.
- Verifies **received scale weight** and reports any discrepancies.
- Records the treatment method (`INCINERATION`, `AUTOCLAVING`, `MICROWAVING`, `CHEMICAL_DISINFECTION`, `SHREDDING_AND_RECYCLING`), batch timing, treatment completion, and final disposal details.
- Hospital admins and collectors are blocked from marking waste as treated or disposed — only authorized facility operators (or Super Admin) can complete treatment stages.

---

## 5. Biomedical Waste Classification (BMW Rules, 2016 — Schedule I)

BioTrackRx implements India's four statutory color-coded biomedical waste categories:

| Color Bin | Waste Types Included | Segregation & Handling Summary |
| :--- | :--- | :--- |
| **YELLOW** | Human & animal anatomical waste, blood-soiled dressings/cotton, expired/cytotoxic medicines, clinical lab cultures, discarded linen | Non-chlorinated yellow bags; routed for incineration, plasma pyrolysis, or pre-treated autoclaving |
| **RED** | Contaminated recyclable plastics: IV tubes, saline bottles, catheters, urine bags, syringes *without* needles, vacutainers, plastic gloves | Non-chlorinated red bags; autoclaved/microwaved then shredded for authorized recycling |
| **WHITE (Translucent)** | Waste sharps including metals: needles, syringes with fixed needles, scalpels, blades, lancets | Puncture-proof, leak-proof translucent containers; autoclaved/dry-heat sterilized and shredded/encapsulated |
| **BLUE** | Broken/discarded glassware, medicine vials & ampoules *(excluding cytotoxic vials, which go to Yellow)*, metallic body implants | Puncture-proof blue-marked boxes; disinfected and sent to authorized recyclers |

### Two Levels of Classification
1. **Rule-Based Classifier (`POST /api/v1/classification/rule-based`):** Matches waste types and descriptions against Schedule I rules (including cytotoxic safety overrides) and displays segregation instructions.
2. **Experimental AI-Assisted Classifier (`POST /api/v1/classification/ai-experimental`):** Accepts descriptions and optional waste images, proxies to the optional Python FastAPI service (`ai-service/main.py`) with an automatic Node.js fallback, returns a confidence score and uncertainty note, and **requires human checkbox verification** before saving.

---

## 6. How the "Smart" Algorithms Work

### A. Smart Priority Scoring Engine
Whenever a hospital creates a collection request, the backend computes a normalized **0–100 Priority Score**:

$$\text{Priority Score} = (0.35 \times U) + (0.30 \times S) + (0.20 \times Q) + (0.15 \times W)$$

Where each factor is normalized between `0` and `100`:
- **$U$ (Urgency):** `LOW = 25`, `MEDIUM = 50`, `HIGH = 80`, `CRITICAL = 100`.
- **$S$ (Storage Utilization):** $(\text{currentStoredKg} / \text{storageCapacityKg}) \times 100$.
- **$Q$ (Quantity):** $(\text{requestQuantityKg} / 250) \times 100$.
- **$W$ (Waiting Time):** $(\text{waitingHours} / 48) \times 100$.

*(Weights are configurable operational scheduling heuristics and are not statutory regulatory limits.)*

### B. Constraint-Safe Vehicle Assignment
Before recommending or assigning a vehicle, the engine checks:
1. **Vehicle Status:** Rejects vehicles in `MAINTENANCE` or `UNAVAILABLE`.
2. **Payload Capacity:** Ensures `maxPayloadKg - currentLoadKg >= estimatedQuantityKg`.
3. **Waste Compatibility:** Ensures the vehicle is certified for **every** color category in the request (payload capacity alone never overrides waste compatibility).
4. **Collector Availability & Distance:** Prefers vehicles with an available collector closest (via Haversine distance) to the hospital.
5. **Audited Override:** If a Super Admin overrides the top recommendation, an `AuditLog` entry captures the override reason.

### C. Route Optimization (OSRM + Nearest Neighbor + 2-Opt)
1. **Road Matrix:** Calls the free public **OSRM** (`router.project-osrm.org`) service over OpenStreetMap road data to obtain real driving distances, road polylines, and travel times.
2. **Honest Fallback:** If OSRM is offline or unreachable, the engine falls back to **Haversine great-circle distance**, explicitly labels the route `HAVERSINE_FALLBACK`, and sets estimated road duration to `null` (never fabricating travel times).
3. **Nearest Neighbor + 2-Opt:** Builds an initial pickup order starting at the fleet depot and ending at the treatment facility, then runs **2-opt edge swaps** to eliminate route crossings and calculates the **percentage distance reduction** (`Original vs. Optimized km`).

### D. Digital Traceability & Discrepancy Detection
- Every `TrackingEvent` is **append-only** (Mongoose pre-hooks block `updateOne`, `updateMany`, and `findOneAndUpdate`). Corrections must create a new auditable event.
- If the **Collector Confirmed Weight** or **Facility Received Weight** differs from the previous checkpoint by more than `5%` (and `> 1 kg`), the consignment is automatically flagged (`discrepancyDetected: true`) and awaits authorized review (`review-discrepancy`) rather than being silently resolved.

### E. Forecasting & Anomaly Detection
- **7-Day Waste Forecast:** Blends a 7-day trailing moving average with ordinary least-squares linear regression over real historical `WasteRecord` entries, displaying predicted bands separately from actual recorded values.
- **Anomaly Scanner:** Surfaces weight discrepancies, requests waiting `> 12 hours`, and daily hospital volume spikes (`> 1.75×` baseline) for administrator review without accusing users of misconduct.

---

## 7. Project Folder Structure

```text
d:\Smart\
├── ai-service/                 # Optional Python FastAPI service (classification & forecasting)
│   ├── main.py
│   └── requirements.txt
├── backend/                    # Node.js + Express + TypeScript + Mongoose API
│   ├── src/
│   │   ├── algorithms/         # Priority, BMW rules, Vehicle assignment, Route optimizer, Forecasting
│   │   ├── config/             # Env loader, MongoDB connection, Swagger/OpenAPI spec
│   │   ├── controllers/        # HTTP controllers per domain
│   │   ├── middleware/         # JWT auth, RBAC, org isolation, Zod validation, Multer, error handler
│   │   ├── models/             # 17 Mongoose schemas (User, Hospital, Consignment, TrackingEvent, etc.)
│   │   ├── routes/             # /api/v1 REST route definitions
│   │   ├── seeds/              # Chennai fictional demo dataset seeder (seed.ts)
│   │   ├── services/           # Multi-document workflows, QR generation, notifications, audit logs
│   │   ├── sockets/            # Socket.IO real-time event rooms
│   │   ├── tests/              # Jest + Supertest unit & integration tests
│   │   ├── utils/              # AppError, logger, pagination, input sanitizer
│   │   ├── app.ts              # Express app setup
│   │   └── server.ts           # HTTP + Socket.IO server entrypoint
│   ├── .env.example
│   ├── jest.config.js
│   ├── package.json
│   └── tsconfig.json
├── frontend/                   # React + Vite + TypeScript + Tailwind CSS + Leaflet + Recharts
│   ├── src/
│   │   ├── components/         # Reusable UI primitives (Card, Modal, Badges, Toasts, Buttons)
│   │   ├── contexts/           # AuthContext (JWT) & SocketContext (Socket.IO)
│   │   ├── layouts/            # Responsive sidebar + notification bell layout
│   │   ├── pages/              # 12 full pages covering all 4 user roles
│   │   ├── routes/             # ProtectedRoute with role guard
│   │   ├── services/           # Axios client with auth interceptor
│   │   ├── tests/              # Vitest + React Testing Library tests
│   │   ├── types/              # Shared TypeScript interfaces
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .env.example
│   ├── package.json
│   ├── vercel.json             # Vercel SPA rewrite configuration
│   └── vite.config.ts
├── docs/                       # Detailed academic & engineering documentation
│   ├── API_REFERENCE.md
│   └── SYSTEM_DOCUMENTATION.md # Abstract, Architecture, DFD, Use-Case, ERD, Math, User Manual
├── postman/
│   └── collection.json         # Importable Postman API collection
├── DEVELOPMENT_STATUS.md       # Module completion & simulation disclosure report
├── render.yaml                 # Render deployment blueprint for backend
└── README.md                   # You are here
```

---

## 8. Technology Stack Summary

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, GSAP, Lucide React, React Router, Axios, Recharts, Leaflet + OpenStreetMap, React Hook Form, Zod, `qrcode.react` |
| **Backend** | Node.js, Express 5, TypeScript, Mongoose ODM, JWT (`jsonwebtoken`), `bcryptjs`, Zod, Socket.IO, Swagger/OpenAPI (`swagger-ui-express`), Multer, Helmet, `express-rate-limit` |
| **Database** | MongoDB (17 collections with indexes and schema validation) |
| **Routing** | OSRM (`router.project-osrm.org`) + Haversine + Nearest Neighbor + 2-Opt |
| **Optional AI Service** | Python 3, FastAPI, Uvicorn, NumPy |
| **Testing** | Jest, Supertest, `mongodb-memory-server`, Vitest, React Testing Library |

---

## 9. Step-by-Step Installation & Running Locally

### Prerequisites
- **Node.js** `v20+` and **npm**
- **MongoDB** running locally on `mongodb://127.0.0.1:27017` (or a free MongoDB Atlas connection string)
- *(Optional)* **Python 3.10+** if you want to run the separate FastAPI AI microservice

### Step 1: Configure & Start the Backend
```bash
cd backend
cp .env.example .env
npm install
```
*(If using MongoDB Atlas instead of local MongoDB, edit `MONGODB_URI` inside `backend/.env`.)*

Populate the database with the fictional Chennai demonstration dataset:
```bash
npm run seed
```
Start the backend API server:
```bash
npm run dev
```
- Backend API: `http://localhost:5000`
- Health Check: `http://localhost:5000/health`
- Interactive Swagger API Docs: `http://localhost:5000/api-docs`

### Step 2: Configure & Start the Frontend
Open a second terminal:
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
- Web Application: `http://localhost:5173`

### Step 3 *(Optional)*: Start the Python FastAPI AI Service
Open a third terminal:
```bash
cd ai-service
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8001
```
> Note: If you skip Step 3, the backend automatically uses its built-in TypeScript fallback for experimental classification and statistical forecasting.

---

## 10. Demonstration Accounts & 15-Step Guided Tour

The `npm run seed` command creates demo accounts for all four roles (password for all accounts is **`Demo@1234`**). You can also click the quick-fill role cards on the login screen!

| Role | Email | Password | Assigned Organization |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `admin@biotrackrx.demo` | `Demo@1234` | System-wide oversight |
| **Hospital Admin** | `hospital@biotrackrx.demo` | `Demo@1234` | `[DEMO - FICTIONAL] Adyar Coastal Medical Centre` |
| **Collection Agent** | `collector@biotrackrx.demo` | `Demo@1234` | Fleet Agent (`AGT-CHN-001`) |
| **Facility Operator** | `facility@biotrackrx.demo` | `Demo@1234` | `[DEMO - FICTIONAL] Chennai North Eco-CBWTF Facility` |

### Try the Complete End-to-End Workflow in 5 Minutes
1. **Sign in as Hospital Admin** (`hospital@biotrackrx.demo`).
2. Go to **Segregation & Waste**, enter a waste item (e.g., `Used surgical needles`), click **Suggest via BMW 2016 Rules** (or **Experimental AI**), check human verification, enter quantity (e.g., `25 kg`), and save.
3. Go to **Collection Requests**, click **New Collection Request**, select the newly logged waste record, choose urgency `HIGH`, and submit. Notice a unique `BMW-2026-XXXXX` consignment tracking ID is created automatically.
4. **Sign out and sign in as Super Admin** (`admin@biotrackrx.demo`).
5. Open **Collection Requests** to inspect the calculated **Priority Score** (`0.35U + 0.30S + 0.20Q + 0.15W`) and click **Approve Request**.
6. Click **Assign Vehicle & Collector** — review the ranked, constraint-checked vehicle recommendations and assign an eligible vehicle.
7. Open **Route Optimization**, select your approved/assigned requests and vehicle, and click **Run Nearest Neighbor + 2-Opt Optimization** to visualize the route and distance reduction percentage on the Chennai OpenStreetMap view.
8. **Sign out and sign in as Collection Agent** (`collector@biotrackrx.demo`).
9. Open **Collector Field App**, click **Start Pickup (En Route)**, enter the actual collected weight (try entering `20` instead of `25` to test automatic discrepancy flagging!), optionally attach an image/PDF, click **Confirm Waste Collection**, and then **Depart for Treatment Facility (In Transit)**.
10. Open **QR Traceability** to view the consignment's QR code and append-only timeline events.
11. **Sign out and sign in as Facility Operator** (`facility@biotrackrx.demo`).
12. Open **Treatment Facility**, verify the received scale weight for the incoming `IN_TRANSIT` consignment, and click **Confirm Facility Receipt**.
13. Select a treatment method (e.g., `INCINERATION`), click **Start Treatment Batch**, then **Mark Treatment Completed**, and finally **Record Final Disposal**.
14. **Sign back in as Super Admin** (`admin@biotrackrx.demo`).
15. Check **QR Traceability** (full 11-stage timeline + discrepancy review), **Analytics & Reports** (live database charts + CSV/PDF export), and **AI & Predictions** (7-day forecast + anomaly scanner).

---

## 11. Running Automated Tests

All tests run without needing to touch your seeded development database (`backend` tests use `mongodb-memory-server`):

```bash
# Backend unit & integration tests (14 tests across auth, RBAC, isolation, algorithms, lifecycle, traceability)
cd backend
npm test

# Frontend component tests
cd frontend
npm test
```

---

## 12. Deployment Overview

- **Database:** Create a free **MongoDB Atlas** cluster and copy the connection string into `MONGODB_URI`.
- **Backend (Render):** Use [render.yaml](render.yaml) (root directory `backend`, build `npm install && npm run build`, start `npm start`). Configure `MONGODB_URI`, `JWT_SECRET`, and `CORS_ORIGIN`.
- **Frontend (Vercel):** Deploy `frontend/` with [frontend/vercel.json](frontend/vercel.json) and set `VITE_API_URL` and `VITE_SOCKET_URL` to your deployed Render backend URL.

---

## 13. Further Documentation

- [System Documentation (Abstract, Architecture, Mermaid Diagrams, Math & User Manual)](docs/SYSTEM_DOCUMENTATION.md)
- [REST API Reference](docs/API_REFERENCE.md)
- [Postman Collection](postman/collection.json)
- [Development Status Report](DEVELOPMENT_STATUS.md)
