# DentCare Frontend

React, Material UI, React Router and Context API implementation of the frontend scope of **DentCare – Project Specification & API Contract v1.0**.

## Run the interface

Use Node.js 22.12 or later. From the repository root:

```sh
cd frontend
npm ci
npm run dev -- --mode mock
```

Open the local URL from Vite. The mock data is fictional and resets when the browser page reloads. The demo credentials work only in mock mode.

| Role | Email |
| --- | --- |
| Admin | admin@dentcare.test |
| Doctor | doctor@dentcare.test |
| Patient | patient@dentcare.test |

Mock password for all three accounts: `DentCareDemo!`

## Connect the team API

Copy `frontend/.env.example` to `frontend/.env`, set `VITE_API_BASE_URL` to the backend's API base ending in `/api/v1`, and keep `VITE_USE_MOCK=false`. Run `npm run dev` in `frontend`. The UI uses the bearer token and the success/error envelopes specified by the project.

For deployment, run `npm run build` and serve `dist/` over HTTPS. Configure the host to serve `index.html` for application routes like `/doctors/1` while preserving static filenames and API paths. The manifest and service worker assume the app is hosted at the domain root.

## Frontend handoff

The UI follows the supplied DentCare screen references for the sign-in page and the Admin, Doctor, and Patient portals. See the [verification notes](docs/frontend-evidence/README.md) for the browser checks and the reference controls that need backend support.

- Exactly seven main modules across roles: Dashboard, Appointments, Doctors, Patients, Services, Invoices and Settings. Authentication and notifications are utility interfaces.
- The doctor schedule first uses a doctor profile ID from the session profile. If it is absent, it attempts to resolve the ID from the first assigned appointment. A doctor without assigned appointments needs the backend to include `doctorId` on their own response from the documented `GET /me` endpoint or on the returned session user. The backend team should confirm this existing response shape.
- Confirm the sort-field allowlists, weekday numbering, bulk preview conflict items and field-error shapes at integration. The fixture uses weekday IDs 0–6, starting with Sunday. The frontend sends only documented endpoint paths. Mock replies illustrate the expected handoff and cannot validate server permissions, scheduling transactions, Brevo or Google Calendar.
- Appointment times display in `Asia/Gaza`. The frontend sends the selected server-provided timestamp unchanged. Prices and booking end times come from the server.
- The service worker caches public static assets and an offline page. It does not cache private API responses. Booking requires connectivity.

## Checks

```sh
cd frontend
npm test
npm run build
npm run build -- --mode mock
npm run preview
```

Use the preview build to verify the service worker. Tests cover frontend permission rules, API request construction, session races and fixture responses. The screenshots in `docs/frontend-evidence/` use fictional fixture data. See the evidence notes for what was verified.
