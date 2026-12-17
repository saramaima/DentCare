# DentCare — Project Specification & API Contract

**Version:** 1.0 — proposed baseline for team approval  
**Course:** Software Development Frameworks (SDEV 3308 / MOBC 4314), 2026/2027  
**Team:** Frontend owner / Backend owner / Database owner  
**Status:** Planning specification, not evidence of implementation.

## 1. Scope and decisions

DentCare is a cloud-based appointment management system for one dental clinic with multiple dentists. It replaces manual scheduling with online booking, conflict prevention, patient management and billing. Users are administrators, doctors and patients. Patients may register themselves or be registered by an administrator. Available appointments are automatically confirmed. Each appointment has one service and at most one invoice. Payments are recorded at the clinic; no online payment gateway. The interface supports Arabic (RTL) and English (LTR), light/dark themes and optional email reminders. Use fictional patient data only. No medical records, prescriptions, insurance, chat, multiple branches or online payments in v1.

Stack: React + Material UI + React Router + Context API; Node.js + Express; MySQL-compatible SQL (local XAMPP may actually run MariaDB) via Prisma; MongoDB via Mongoose; JWT and password hashing; Zod validation; Git/GitHub; Vitest and Supertest. Use CommonJS initially to match the existing backend package. Verify library/runtime compatibility and instructor approval before locking versions. Proposed cloud integrations: Brevo email and Google Calendar FreeBusy. Hosting providers remain TBD.

## 2. Navigation and authorization

Exactly seven main modules. Login/register and notification bell are utility interfaces, not additional main modules. Reports belong to Dashboard; schedules belong to Doctors. A doctor manages their own schedule through Appointments (schedule tab) or their profile; administrator manages all schedules through Doctors.

| Module | Admin | Doctor | Patient |
|---|---|---|---|
| Dashboard | Clinic-wide statistics | Own workload | Own appointments and balance |
| Appointments | All bookings | Assigned bookings and own schedule | Own bookings |
| Doctors | Manage doctors, schedules, services | No main navigation item | Browse active doctors |
| Patients | Manage all patients | Read assigned patients' basic details/history of own visits | No main navigation item |
| Services | Manage catalog | Read catalog | Browse active catalog |
| Invoices | Create/manage all invoices | No access | Read own invoices |
| Settings | Own profile/preferences | Own profile/preferences | Own profile/preferences |

Enforce role and ownership on the server for every request. Hiding UI elements is not authorization. Public registration always creates PATIENT; only admin creates doctor accounts. Admin accounts are seeded securely. Disabled accounts cannot log in or use existing tokens. Never expose password hashes, internal logs or other patients' data.

## 3. Frontend specification

All list pages support loading, empty, error and success states. Management lists have search, filters, sorting and server pagination (default 10, maximum 100). Confirm destructive/bulk actions. Forms show field errors; disable submit while pending. Use responsive cards/tables, accessible labels, keyboard navigation and translated messages. No button may require an undocumented API.

| Module / route | Components and displayed data | Actions / forms | API group |
|---|---|---|---|
| Dashboard `/dashboard` | Role-specific cards; appointment trend chart; upcoming list; admin revenue and status breakdown | Date range; open appointment | dashboard, appointments |
| Appointments `/appointments` | Table: ID, patient, doctor, service, start/end, status, price; filters: date, doctor, status; doctor schedule tab | Book, view, reschedule, cancel; doctor/admin status update; admin/doctor bulk schedule and closure preview/confirm | appointments, schedules |
| Doctors `/doctors` | Name, specialization, experience, offered services, active status; detail `/doctors/:id` | Admin add/edit/deactivate; assign services; schedule editor and bulk creation; patient browse/book | doctors, schedules |
| Patients `/patients` | Name, email, phone, active status; detail `/patients/:id` and permitted appointment history | Admin add/edit/deactivate; doctor read only | patients, appointments |
| Services `/services` | Name (EN/AR), description, duration, price, active status | Admin add/edit/deactivate; doctor/patient browse; patient book | services |
| Invoices `/invoices` | ID, appointment, patient, subtotal, discount, total, payment status, date | Admin create for completed visit, mark paid; patient view own | invoices |
| Settings `/settings` | Profile form; password form; language/theme/reminder controls | Save profile, change password, save preferences | me |
| Utility `/login`, `/register` | Email/password; registration name/phone | Sign in, register, sign out | auth |
| Header notification bell | Title, message, date, unread count | Mark read / mark all read | notifications |

### Form fields and validation

| Form | Fields (JSON names) | Rules |
|---|---|---|
| Register / admin patient create | fullName, email, password, phone; optional dateOfBirth, gender, address | Name 2–100 chars; valid unique email; password >= 8 chars; phone <=20 chars; DOB not future |
| Login | email, password | Required |
| Doctor create/edit | fullName, email, password (create only), phone, specialization, licenseNumber, experienceYears, bio | Unique email/license; experience integer >=0; password never returned |
| Service | nameEn, nameAr, description, price, durationMinutes | Both names required; price >=0; duration positive multiple of 15, max 240 |
| Schedule | workDate, startTime, endTime | Local date/time; start < end; no overlapping active schedules |
| Bulk schedule | fromDate, toDate, weekdays, startTime, endTime, confirm | Maximum 31 days; preview before confirmation; atomic validation |
| Booking | doctorId, serviceId, startAt; patientId (admin only) | Active doctor/patient/service; doctor offers service; future time; valid available slot |
| Reschedule | startAt | Same doctor/service; future available slot; confirmed appointments only |
| Status | status | Allowed transitions only (section 4) |
| Invoice | appointmentId, discount | Completed appointment; discount 0..bookedPrice; one invoice per appointment |
| Profile | fullName, phone | Valid name/phone; email read-only in v1 |
| Password | currentPassword, newPassword | Verify current password; new >=8 chars |
| Preferences | language, theme, emailReminders | en/ar; light/dark; boolean |

## 4. Business rules and workflows

**Booking:** Patient selects service, doctor and date. Backend derives slots at 15-minute intervals from working hours, service duration, existing non-cancelled bookings and external calendar busy periods. Start/end use ISO 8601 with offset; persist UTC and display Asia/Gaza. Compute endAt = startAt + durationMinutes and bookedPrice = current service price. Revalidate on submission; never trust client price/end time. Lock the doctor row inside a SQL transaction, check overlapping intervals (`existing.startAt < newEnd AND existing.endAt > newStart`), then insert. All scheduling mutations must use the same locking convention. Also prevent overlapping appointments for the same patient by locking the patient row in a consistent order. Concurrent booking tests must prove only one conflicting request succeeds. Use half-open intervals so adjacent appointments are valid. Google Calendar is advisory external availability, not an atomic lock across systems; if unavailable, return 503 for new booking/rescheduling rather than silently ignoring conflicts. After commit, create notification/audit entry and attempt confirmation email; failure must not undo a valid booking.

**Status:** CONFIRMED -> IN_PROGRESS -> COMPLETED; CONFIRMED -> CANCELLED or NO_SHOW. Admin/assigned doctor may start, complete or mark no-show (no-show only after start time). Patient may cancel/reschedule own confirmed future appointment; admin may cancel/reschedule confirmed future bookings. Terminal states cannot be edited. Cancellation is not deletion. Admin/doctor may view historical visits within permissions.

**Billing:** Admin creates one invoice for a completed appointment. subtotal = bookedPrice; total = subtotal - discount. Store money as SQL DECIMAL(10,2), use decimal arithmetic, return money as decimal strings. Payment status UNPAID -> PAID; no refunds or partial payments in v1. Dashboard revenue counts paid invoices only.

**Advanced operation A — bulk schedule creation:** Admin or assigned doctor selects date range, weekdays and hours. Preview generated dates and conflicts; confirmation revalidates and inserts all valid schedules atomically or rejects entire batch with conflict details.

**Advanced operation B — schedule closure/rescheduling:** Admin or assigned doctor selects an existing schedule and previews affected confirmed appointments plus available alternatives for each. Admin/doctor selects replacement times; confirm revalidates all choices and updates appointments + closes schedule in one transaction. Reject if unresolved appointments or in-progress visits exist. Notify affected patients after commit. No silent cancellations.

**Deactivation:** Doctors/patients/services are soft-disabled, preserving history. Reject deactivation while future confirmed appointments or in-progress appointments exist; resolve them first. Disabled services/doctors cannot be booked. Doctor service assignment removal also rejects unresolved future bookings for that pair.

## 5. REST API contract

Base `/api/v1`; JSON; `Authorization: Bearer <token>` except public endpoints. IDs are positive integers (Mongo notification IDs are strings). JSON field names camelCase; enums uppercase except language/theme. Dates YYYY-MM-DD, times HH:mm, timestamps ISO 8601 with offset. Never send SQL column names to UI. List query: `page=1&limit=10&search=&sortBy=&sortOrder=asc`; allowlist sort fields. Unsupported filters return 400. Lists return `{success:true,data:[...],meta:{page,limit,total,totalPages}}`. Single responses return `{success:true,data:{...}}`; errors `{success:false,error:{code,message,fields}}` (fields optional). UI translates stable error codes. HTTP 200 read/update, 201 create, 400 invalid input, 401 unauthenticated, 403 forbidden, 404 missing/not visible, 409 conflict, 503 unavailable integration, 500 unexpected. No stack traces in responses.

Legend: A=Admin, D=Doctor (own/assigned), P=Patient (own), Public=no login. Ownership rules in section 2 apply even if not repeated. Paths below are relative to `/api/v1`.

| Method & path | Roles | Input / output |
|---|---|---|
| POST /auth/register | Public | Registration fields -> user + token |
| POST /auth/login | Public | email,password -> user + token |
| GET /me | A,D,P | Own user/profile |
| PATCH /me | A,D,P | Profile fields -> updated user |
| PATCH /me/password | A,D,P | Password fields -> success |
| GET /me/preferences | A,D,P | Preferences (defaults if absent) |
| PUT /me/preferences | A,D,P | Preferences -> saved preferences |
| GET /dashboard | A,D,P | fromDate,toDate -> scoped metrics, trend, upcoming |
| GET /doctors | A,P | search,serviceId,active (admin only) -> doctor list |
| GET /doctors/:id | A,P | Doctor detail + offered services |
| POST /doctors | A | Doctor form -> doctor |
| PATCH /doctors/:id | A | Editable doctor fields -> doctor |
| PATCH /doctors/:id/active | A | isActive -> doctor |
| PUT /doctors/:id/services | A | serviceIds[] -> assigned services |
| GET /patients | A,D | search,active (admin only) -> scoped list |
| GET /patients/:id | A,D | Scoped patient detail |
| POST /patients | A | Registration fields -> patient |
| PATCH /patients/:id | A | Profile + patient fields -> patient |
| PATCH /patients/:id/active | A | isActive -> patient |
| GET /services | A,D,P | search,active (admin only) -> service list |
| GET /services/:id | A,D,P | Service detail |
| POST /services | A | Service form -> service |
| PATCH /services/:id | A | Service form subset -> service |
| PATCH /services/:id/active | A | isActive -> service |
| GET /doctors/:doctorId/schedules | A,D | fromDate,toDate -> schedules |
| POST /doctors/:doctorId/schedules | A,D | Schedule form -> schedule |
| PATCH /doctors/:doctorId/schedules/:id | A,D | Schedule form subset; reject affected bookings |
| POST /doctors/:doctorId/schedules/bulk/preview | A,D | Bulk form -> generated dates/conflicts |
| POST /doctors/:doctorId/schedules/bulk | A,D | Bulk form + confirm:true -> created schedules |
| POST /schedules/:id/closure/preview | A,D | -> affected appointments and alternative slots |
| POST /schedules/:id/closure | A,D | replacements[{appointmentId,startAt}],confirm:true -> result |
| GET /appointments/available-slots | A,P | doctorId,serviceId,date -> slots |
| GET /appointments | A,D,P | doctorId,patientId,status,fromDate,toDate,search -> scoped list |
| GET /appointments/:id | A,D,P | Scoped appointment detail |
| POST /appointments | A,P | Booking form -> confirmed appointment |
| PATCH /appointments/:id/reschedule | A,P | startAt -> appointment |
| PATCH /appointments/:id/cancel | A,P | optional reason -> cancelled appointment |
| PATCH /appointments/:id/status | A,D | status -> appointment |
| GET /invoices | A,P | paymentStatus,fromDate,toDate,search -> scoped list |
| GET /invoices/:id | A,P | Scoped invoice |
| POST /invoices | A | Invoice form -> invoice |
| PATCH /invoices/:id/payment | A | paymentStatus:PAID -> invoice |
| GET /notifications | A,D,P | unreadOnly,page,limit -> own notifications + unreadCount in meta |
| PATCH /notifications/:id/read | A,D,P | -> notification |
| PATCH /notifications/read-all | A,D,P | -> updatedCount |
| GET /health | Public | Basic service status; no secrets |

Register static paths before dynamic `/:id` paths. Logout removes token on client; use short-lived tokens and require login again on expiry. Password changes invalidate prior tokens using tokenVersion. Use HTTPS in production, restrict CORS to configured frontend origin, rate-limit auth, never log credentials.

### Shared response models (minimum fields)

- User: id, fullName, email, phone, role, isActive; own/admin views only as authorized.
- Doctor: id, fullName, specialization, experienceYears, bio, isActive, services[]; licenseNumber/email/phone admin only.
- Patient: id, fullName, email, phone, dateOfBirth, gender, address, isActive; doctor receives only id/fullName and permitted appointment history.
- Service: id, nameEn, nameAr, description, price (string), durationMinutes, isActive.
- Schedule: id, doctorId, workDate, startTime, endTime, isAvailable.
- Appointment: id, patientId, patientName, doctorId, doctorName, serviceId, serviceNameEn, serviceNameAr, startAt, endAt, status, bookedPrice (string), createdAt. Patient name only for authorized viewers.
- Invoice: id, appointmentId, patientId, patientName, subtotal, discount, total, paymentStatus, createdAt, paidAt.
- Preferences: language, theme, emailReminders. Notification: id, title, message, appointmentId (optional), isRead, createdAt.
- Dashboard: metrics (admin: appointments, patients, doctors, paidRevenue; doctor: assignedAppointments, completedAppointments, upcomingCount; patient: upcomingCount, completedCount, unpaidBalance), trend[{date,count}], statusBreakdown[{status,count}], upcoming[Appointment].
- Slots: {date,doctorId,serviceId,slots:[{startAt,endAt}]}. Bulk preview: {dates:[],conflicts:[]}. Closure preview: {scheduleId,affected:[{appointment,alternatives:[{startAt,endAt}]}]}.

### Example booking exchange

Request `POST /api/v1/appointments` (patient token):

```json
{"doctorId":3,"serviceId":2,"startAt":"2027-01-10T10:00:00+02:00"}
```

Response 201 (illustrative):

```json
{"success":true,"data":{"id":15,"patientId":7,"patientName":"Demo Patient","doctorId":3,"doctorName":"Dr. Ahmad","serviceId":2,"serviceNameEn":"Cleaning","serviceNameAr":"تنظيف الأسنان","startAt":"2027-01-10T08:00:00Z","endAt":"2027-01-10T08:30:00Z","status":"CONFIRMED","bookedPrice":"100.00","createdAt":"2027-01-09T09:00:00Z"}}
```

Response 409: `{"success":false,"error":{"code":"SLOT_UNAVAILABLE","message":"Choose another time."}}`. Other stable codes: VALIDATION_ERROR, INVALID_CREDENTIALS, FORBIDDEN, NOT_FOUND, DUPLICATE_EMAIL, INVALID_STATUS, SCHEDULE_CONFLICT, INVOICE_EXISTS, CALENDAR_UNAVAILABLE.

## 6. Database contract

SQL is the source of truth for users, bookings and billing. All IDs auto-increment integer PKs unless noted. FK columns required; preserve history with restrictive deletes. SQL names below are snake_case; Prisma maps them to camelCase. Required fields NOT NULL unless marked optional. Use UTC DATETIME(3) for instants, DATE for work dates, TIME for local schedule times; configure connection timezone explicitly. Store decimal prices, never floating point.

| Table | Columns and constraints |
|---|---|
| users | id PK, full_name VARCHAR(100), email VARCHAR(255) UNIQUE, password_hash VARCHAR(255), phone VARCHAR(20) optional, role ENUM(ADMIN,DOCTOR,PATIENT), is_active BOOL default true, token_version INT default 0, created_at DATETIME |
| doctors | id PK, user_id FK users UNIQUE, specialization VARCHAR(100), license_number VARCHAR(50) UNIQUE, experience_years INT, bio TEXT optional |
| patients | id PK, user_id FK users UNIQUE, date_of_birth DATE optional, gender VARCHAR(20) optional, address VARCHAR(255) optional |
| services | id PK, name_en VARCHAR(100), name_ar VARCHAR(100), description TEXT optional, price DECIMAL(10,2), duration_minutes INT, is_active BOOL default true |
| doctor_schedules | id PK, doctor_id FK doctors, work_date DATE, start_time TIME, end_time TIME, is_available BOOL default true; unique(doctor_id,work_date,start_time) |
| doctor_services | doctor_id FK doctors, service_id FK services; composite PK |
| appointments | id PK, patient_id FK patients, doctor_id FK doctors, service_id FK services, start_at DATETIME(3), end_at DATETIME(3), status ENUM(CONFIRMED,IN_PROGRESS,COMPLETED,CANCELLED,NO_SHOW), booked_price DECIMAL(10,2), cancellation_reason TEXT optional, created_at DATETIME |
| invoices | id PK, appointment_id FK appointments UNIQUE, subtotal DECIMAL(10,2), discount DECIMAL(10,2), total DECIMAL(10,2), payment_status ENUM(UNPAID,PAID), created_at DATETIME, paid_at DATETIME optional |

Indexes: appointments(doctor_id,start_at,status), appointments(patient_id,start_at,status), schedules(doctor_id,work_date), invoices(payment_status,created_at). Validate positive duration, nonnegative money, valid date intervals and discount bounds in service layer and DB checks where supported. Unique constraints alone do not prevent interval overlaps; transaction locking is mandatory.

```mermaid
erDiagram
 USERS ||--o| DOCTORS : profile
 USERS ||--o| PATIENTS : profile
 DOCTORS ||--o{ DOCTOR_SCHEDULES : works
 DOCTORS ||--o{ DOCTOR_SERVICES : offers
 SERVICES ||--o{ DOCTOR_SERVICES : assigned
 DOCTORS ||--o{ APPOINTMENTS : attends
 PATIENTS ||--o{ APPOINTMENTS : books
 SERVICES ||--o{ APPOINTMENTS : selected
 APPOINTMENTS ||--o| INVOICES : billed
```

MongoDB collections (Mongoose):

| Collection | Document fields / indexes |
|---|---|
| notifications | _id ObjectId, userId SQL integer, type, title, message, appointmentId optional, isRead default false, createdAt; index(userId,isRead,createdAt) |
| user_preferences | _id, userId unique, language default en, theme default light, emailReminders default true, updatedAt |
| activity_logs | _id, actorUserId, action, entityType, entityId, outcome, timestamp, metadata (allowlisted, no secrets); index(actorUserId,timestamp) |

No cross-database foreign keys. Validate SQL user IDs before Mongo writes. SQL transaction commits first; Mongo/email failures are logged and retried where feasible; return accurate booking result. Never duplicate authoritative appointment or invoice records in Mongo. Database owner supplies schema, migrations, models and seed script with fictional users, services, schedules and bookings; no real credentials in repository.

## 7. Architecture and framework features

```mermaid
flowchart LR
 UI[React UI] -->|HTTPS JSON| R[Express routes]
 R --> M[Auth and validation middleware]
 M --> C[Controllers]
 C --> S[Application services]
 S --> I[Injected repository interfaces]
 I --> SQL[(MySQL / Prisma)]
 I --> NOSQL[(MongoDB / Mongoose)]
 S --> E[Email adapter]
 S --> G[Calendar adapter]
```

Repository layout: `frontend/`, `backend/`, `database/`, `docs/`, `README.md`, `.gitignore`. Backend: `src/routes`, `controllers`, `services`, `repositories`, `middleware`, `validators`, `integrations`, `config`, `errors`, `app.js`, `server.js`; `prisma/schema.prisma` and migrations in backend (database owner maintains them), Mongo models under `src/repositories/models`; database folder holds ERD, seed instructions and schema documentation. Frontend: `src/pages`, `components`, `layouts`, `context`, `api`, `hooks`, `i18n`, `theme`, `routes`.

Request lifecycle: React submits JSON -> Express router -> auth/role/validation middleware -> controller -> injected service -> repository/transaction -> response serializer -> UI; errors go to centralized error middleware. Use constructor injection with explicit repository contracts (JSDoc interfaces or documented abstract classes in JavaScript); composition root constructs concrete adapters and injects them. Do not instantiate DB clients inside business services. Middleware delegates authorization/validation to reusable services. Use shared layouts, reusable forms/tables, local form state and Context for auth/preferences. Dynamic routes include `/doctors/:id` and `/patients/:id`. Demonstrate at least three framework extension points: custom Express middleware, custom React hook, Material UI theme extension; document purpose, code and evidence, confirm instructor accepts these examples. User preferences are separate from framework extensions.

## 8. External services and deployment

- Brevo: send booking confirmation/change/cancellation email using server-side API key. Optional reminders honor preference; transactional confirmation is separate. Implement reminder job only after agreeing on deployment scheduler; record send failures and avoid duplicate sends. Never include clinical notes.
- Google Calendar FreeBusy: map doctor to authorized calendar ID (admin configuration; add nullable calendar_id to doctors or secure config). Fetch busy intervals for requested date, subtract from working hours and recheck at booking. Use authorized test calendars and least privilege; keep credentials server-side. If not configured, show clear configuration error; do not claim integration works. Verify OAuth/service-account access and quota before final approval.
- Environment variables: DATABASE_URL, MONGODB_URI, JWT_SECRET, PORT, FRONTEND_ORIGIN, BREVO_API_KEY, BREVO_SENDER_EMAIL, GOOGLE credentials/config. Commit `.env.example` with placeholders only. Keep `.env`, node_modules and secrets out of Git. Commit package manifests and lockfiles. Use hosted SQL/Mongo and HTTPS frontend/backend, public demo URL and test accounts; local XAMPP is not production hosting. Choose providers after checking budget, runtime and persistence. Maintain accessibility for at least one month after submission.
- PWA: manifest, icons, responsive installable shell and service worker where supported; never cache authenticated API responses or patient information; offline booking disabled with clear message. Document actual tested behavior.

## 9. Team workflow and ownership

| Owner | Deliverables | Handoff |
|---|---|---|
| Frontend | Seven modules, utility screens, responsive UI, forms, state, API client, i18n/theme, PWA shell | Mock responses matching contract, UI screenshots, integration tests |
| Backend | Routes/controllers, auth, services, validation, DI, booking/billing, external adapters, error handling, API tests | Working API, endpoint examples, environment template |
| Database | ERD, Prisma schema/migrations, Mongoose models, repository implementations with backend owner, seed, transaction/index support, data tests | Schema and reproducible setup; agreed repository contracts |
| Shared | Review, integration, deployment, report, video | Public URL, repository, test evidence, documentation |

Use branches `feature/frontend-*`, `feature/backend-*`, `feature/database-*`; merge via reviewed pull requests. Each GitHub issue names module, owner, UI action, endpoint, data model, acceptance test and dependencies. Agree on API names before coding. Frontend uses mock JSON until backend is ready. Backend uses injected fake repositories until database is ready. Integrate one vertical slice at a time: auth -> services/doctors -> schedules -> appointments -> invoices -> dashboard/settings/notifications. Do not add new buttons, fields, endpoints or tables without team approval and updating this document in the same PR. Never commit secrets or real patient data.

Definition of done: feature works for permitted roles, rejects forbidden access, validates input, handles loading/error states, passes tests, matches contract, has reviewed code and evidence for report. Mark planned features as planned until tested.

## 10. Acceptance and testing checklist

| Test | Expected result |
|---|---|
| Register with role ADMIN in body | Rejected or ignored; never creates admin |
| Patient reads another patient's appointment/invoice | 403 or 404; no leaked data |
| Disabled account uses existing token | Rejected |
| Invalid email, negative price, invalid date | 400 with field error |
| Book valid slot | 201, confirmed, calculated end and price persisted |
| Two simultaneous conflicting bookings | Exactly one succeeds; other 409 |
| Adjacent bookings | Both succeed if otherwise valid |
| Doctor does not offer service | Rejected |
| Calendar busy interval / outage | Slot excluded / 503 respectively |
| Email failure after booking | Booking remains confirmed; failure logged |
| Bulk schedule conflict | No partial insertion |
| Closure with unresolved appointments | No schedule or booking changes |
| Cancel confirmed future booking | CANCELLED; slot released |
| Invalid status transition | 409 |
| Invoice discount > subtotal / duplicate invoice | Rejected |
| Mark invoice paid | Dashboard revenue updated |
| Search/filter/sort/pagination | Correct scoped results and metadata |
| Save language/theme/reminders | Persist across login; UI reflects settings |
| Mobile layout and RTL | No clipping; forms/navigation usable |
| PWA offline | No cached private data; booking disabled |

Automated unit tests for slot calculation, transitions, billing and bulk validation; API integration tests with Supertest and isolated test databases; manual end-to-end tests for each role and desktop/mobile. Record actual results, not assumed passes.

## 11. Course requirement coverage and report evidence

| Requirement | Planned implementation / evidence |
|---|---|
| Real domain, users, roles | Scope and role matrix; auth and ownership tests |
| Seven modules, CRUD | UI and API tables; soft deactivation/cancellation justified |
| SQL + NoSQL | ERD, Mongo models, migration/seed and data examples |
| Two advanced operations including bulk | Schedule creation and closure/rescheduling tests |
| Business process | Availability calculation, booking transaction, invoice totals |
| Search/filter/sort/pagination | List endpoints and screenshots |
| Two external cloud services | Email send and Calendar retrieval; real integration evidence |
| Responsive UI, dashboard, validation | Desktop/mobile screens, real metrics, client/server errors |
| Profile and three preferences | Language, theme, email reminders |
| Framework structure/routing/lifecycle | Folder tree, dynamic routes, architecture/request diagram |
| Reuse/state/forms/data access | Components, Context, validators, Prisma/Mongoose |
| API and middleware | REST endpoints, HTTP responses, auth/error middleware |
| Package management/config | package.json, lockfile, env example |
| IoC/DI | Constructor injection, abstractions, composition root, delegated middleware |
| Error handling/logging/testing | Error handler, audit logs, automated/manual results |
| Three extension mechanisms | Middleware, hook, theme extension (confirm acceptance) |

Official report template sections: Abstract (two short paragraphs), Introduction, Requirements Analysis, System Architecture and Design, Framework and Technology Selection, Implementation, Cloud Integrations, User Interface, Testing and Quality Assurance, Deployment and Cloud Environment, User Guide, Discussion and Conclusion, References (at least 15), Appendices. Include architecture/component/request lifecycle/API/SQL/NoSQL/external integration diagrams, code excerpts and actual screenshots. Provide public app, GitHub and 5–7 minute demo video links. Submit report PDF via Moodle. Verify the links and integrations before submission.

## 12. Approval and open decisions

Before implementation, all three owners review and approve this baseline. Confirm instructor permits the combined MERN stack plus SQL and selected libraries, framework extension examples and any AI-assisted work under course rules. Confirm exact dependency versions, calendar credentials, email sender, reminder scheduler, hosting, demo accounts and deadlines. Decide whether optional patient demographic fields are necessary; remove unused sensitive fields before release. This specification is a proposed agreement, not a deployed system or a guarantee of instructor acceptance.

| Approval | Name / date |
|---|---|
| Frontend owner | Pending |
| Backend owner | Pending |
| Database owner | Pending |
