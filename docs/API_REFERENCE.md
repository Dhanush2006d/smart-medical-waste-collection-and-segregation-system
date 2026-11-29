# BioTrackRx REST API Reference (`/api/v1`)

Interactive Swagger UI is served at `http://localhost:5000/api-docs` when the backend is running.

All authenticated endpoints require:
`Authorization: Bearer <JWT_TOKEN>`

## Endpoints Summary

| Group | Method & Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| Auth | `POST /auth/login` | Public | Authenticate & receive JWT |
| Auth | `POST /auth/forgot-password` | Public | Generate reset token (dev fallback returned in non-prod) |
| Auth | `POST /auth/reset-password` | Public | Reset password with token |
| Auth | `GET /auth/me` | Any Auth | Current authenticated profile |
| Users | `GET/POST /users`, `PATCH /users/:id/toggle-status` | Super Admin | Manage user accounts |
| Hospitals | `GET /hospitals`, `GET /hospitals/:id`, `POST /hospitals`, `PUT /hospitals/:id` | Super Admin, Hospital Admin (scoped) | Hospital CRUD & org isolation |
| Departments | `GET/POST /departments` | Super Admin, Hospital Admin | Department management |
| Waste Categories | `GET /waste-categories`, `PATCH /waste-categories/:id` | Auth / Super Admin | BMW Rules 2016 categories |
| Classification | `POST /classification/rule-based`, `POST /classification/ai-experimental` | Auth | Rule-based & experimental AI classifiers |
| Waste Records | `GET/POST /waste-records`, `GET /waste-records/stats` | Super Admin, Hospital Admin | Log & query waste records |
| Collection Requests | `GET/POST /collection-requests`, `PATCH .../:id/approve`, `.../cancel`, `.../en-route`, `.../collect`, `.../transit` | Role-enforced | End-to-end collection request workflow |
| Vehicles & Assignments | `GET/POST /vehicles`, `GET /collectors`, `GET /assignments/recommendations/:id`, `POST /assignments/:id` | Super Admin | Fleet & constraint-checked assignments |
| Routes | `GET /routes`, `POST /routes/optimize`, `POST /routes/:id/simulate-step` | Super Admin, Collector | Nearest Neighbor + 2-opt routing & simulation |
| Traceability | `GET /consignments`, `GET /tracking/:trackingId`, `PATCH /consignments/:id/review-discrepancy` | Role-scoped | QR lookup, append-only timeline & discrepancy review |
| Treatment | `GET/POST /treatment-facilities`, `GET /treatments/incoming`, `GET /treatments`, `POST /treatments/receive`, `PATCH /treatments/:id/lifecycle` | Treatment Operator, Super Admin | Facility receipt, treatment & disposal |
| Analytics & Logs | `GET /analytics/dashboard`, `GET /analytics/export/csv`, `GET /notifications`, `PATCH /notifications/:id/read`, `GET /audit-logs` | Role-scoped | Live DB KPIs, CSV export, notifications, audit logs |
| Intelligence | `GET /predictions`, `GET /anomalies`, `POST /anomalies/scan`, `PATCH /anomalies/:id/review`, `GET /recommendations/collection` | Super Admin, Hospital Admin | 7-day forecast, anomalies, recommendations |
