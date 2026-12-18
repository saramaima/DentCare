# DentCare Frontend

React, Material UI, React Router, and Context API implementation of the frontend scope defined in **DentCare – Project Specification & API Contract v1.0**.

## Run the interface

Use Node.js 22.12 or later. Run these commands from the repository root.

```sh
cd DentCare/frontend
npm ci
npm run dev -- --mode mock
```

Make sure `DentCare/frontend/.env.mock` contains `VITE_USE_MOCK=true`. Open the local URL printed by Vite. Mock mode uses fictional data that resets when the page reloads.

| Role | Demo email |
| --- | --- |
| Admin | `admin@dentcare.test` |
| Doctor | `doctor@dentcare.test` |
| Patient | `patient@dentcare.test` |

The password for all three mock accounts is `DentCareDemo!`.

## Connect the team API

Copy `DentCare/frontend/.env.example` to `DentCare/frontend/.env`. Set `VITE_API_BASE_URL` to the backend API URL ending in `/api/v1` and set `VITE_USE_MOCK=false`. Then run `npm run dev` from `DentCare/frontend`.

The frontend sends bearer tokens and handles the response formats defined in the API contract.

For deployment, run `npm run build` from `DentCare/frontend` and serve `DentCare/frontend/dist/` over HTTPS. Configure the host to serve `index.html` for application routes such as `/doctors/1` while preserving static assets and API routes. The manifest and service worker assume the app is hosted at the domain root.

## Frontend handoff

- The seven main modules are Dashboard, Appointments, Doctors, Patients, Services, Invoices, and Settings. Sign-in, registration, and notifications are available according to each role.
- The doctor schedule uses `doctorId` from the doctor's own `GET /me` response or session profile. If that field is absent, the frontend tries to obtain it from the doctor's first assigned appointment. Doctors without appointments need their `doctorId` in the profile response.
- During integration, confirm the supported sort fields, weekday numbering, bulk-preview conflict details, and field-error format with the backend team. Verify server permissions, scheduling, Brevo, and Google Calendar against the live API.
- Appointment times display in `Asia/Gaza`. The frontend submits the selected timestamp as returned by the server. The server supplies the appointment price and end time.
- The service worker caches public static assets and an offline page. Authenticated API responses stay outside the cache, and booking requires a connection.

## Checks

Run these commands from the repository root.

```sh
cd DentCare/frontend
npm test
npm run build
```

To preview the mock build and test the service worker, run these commands from `DentCare/frontend`.

```sh
npm run build -- --mode mock
npm run preview
```

The tests cover frontend permissions, API request construction, and mock behavior. Screenshots and verification notes are in [`DentCare/docs/frontend-evidence/`](DentCare/docs/frontend-evidence/).
