# DentCare · Dental Clinic Management

**English & العربية** · React 19 · Express 5 · Prisma 7 · MySQL / MariaDB · MongoDB

DentCare connects patients, dentists and clinic administrators through a shared appointment schedule. Patients can book an available time, dentists can manage visits, and administrators can track invoices and revenue. The interface supports Arabic with right-to-left layouts, English, and light and dark themes.

[Quick start](#quick-start) · [First-time setup](#first-time-setup) · [Demo walkthrough](#demo-walkthrough) · [Development](#development) · [دليل التشغيل بالعربية](README-AR.txt)

> **للتشغيل على ويندوز** استخدمي فرع `main`. بعد إعداد قواعد البيانات وملف `backend/.env`، شغّلي `START-DENTCARE.cmd` واتركي النافذة مفتوحة. رابط التطبيق محلي ويعمل على الجهاز نفسه فقط.

## What each role can do

| Role | Main workflows |
| --- | --- |
| Patient | Browse services and doctors, find an available time, book or change a visit, and review invoices and notifications. |
| Doctor | Review assigned appointments and patients, preview a shift closure, reschedule affected visits, and record visit progress. |
| Administrator | Manage doctors, patients, services and assignments, publish individual or bulk shifts, apply discounts, record payments and review dashboard totals. |

### What happens when a doctor closes a shift?

A closure preview lists affected visits without changing them. For each visit, DentCare suggests up to three alternatives. The reviewer can choose a suggestion or enter a different time.

For example, a 45-minute filling on Saturday at 09:00 can move to Sunday at 09:45–10:30. The booking keeps its identity, original duration and booked price.

1. The system checks working hours, patient and doctor conflicts, active closures and Google Calendar busy periods for linked doctors.
2. Confirmation requires a valid replacement for every affected visit. A missing replacement, stale plan or conflicting time blocks the operation.
3. The shift closure and appointment changes are saved in one SQL transaction. Notifications follow a successful commit.
4. Reopening the shift restores availability. Visits stay at their new times.

## Architecture

```mermaid
flowchart LR
    UI["React + Material UI"] -->|"/api"| API["Express"]
    API --> Prisma --> SQL[("MySQL / MariaDB")]
    API --> Mongoose --> Mongo[("MongoDB")]
    API --> Gmail["Gmail API"]
    API --> Calendar["Google Calendar FreeBusy"]
```

- **SQL** stores users, doctor assignments, schedules, appointments, closure proposals and invoices. See the [Prisma schema](backend/prisma/schema.prisma).
- **MongoDB** stores OTP challenges, rate limits, preferences, notifications, activity logs and reminder delivery records.
- **Google integrations** send verification codes and check calendar availability. The calendar integration reads busy periods. Booking a visit does not create a Google Calendar event.

## Quick start

Use the [main branch](https://github.com/saramaima/DentCare/tree/main) for the combined application. The [backend](https://github.com/saramaima/DentCare/tree/backend) and [frontend](https://github.com/saramaima/DentCare/tree/frontend) branches contain the individual components.

On an **already configured Windows machine**, start MySQL or MariaDB, ensure MongoDB is reachable, then double-click [START-DENTCARE.cmd](START-DENTCARE.cmd). The launcher installs missing backend packages, generates Prisma Client when needed and serves the built frontend and API together.

| Local address | Purpose |
| --- | --- |
| [127.0.0.1:5180/login](http://127.0.0.1:5180/login) | Sign in |
| [127.0.0.1:5180/api/health](http://127.0.0.1:5180/api/health) | Check the running API |

Keep the console open. Stop the server with **Ctrl+C**. The launcher does not apply migrations or populate a database.

> **Database selection:** The launcher prefers `backend/.env`. If absent, it checks `%USERPROFILE%\Documents\DentCareApp\backend\.env`. Create a dedicated local file for a new demo to avoid connecting to an older database.

## First-time setup

Commands below use **Windows Command Prompt (CMD)**. Use a current Node.js 24 LTS installation with npm, Git, an empty MySQL or MariaDB database, and a transaction-capable MongoDB deployment such as a replica set. Internet access is needed for package installation and Google services.

### 1. Get the combined project

```cmd
git clone --branch main https://github.com/saramaima/DentCare.git
cd DentCare\backend
npm ci --include=dev
if not exist .env copy .env.example .env
```

### 2. Configure the backend

Edit the private `backend/.env` using [the example](backend/.env.example). Keep credentials, OAuth files, verification codes and database exports out of Git.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | SQL connection string, e.g. `mysql://USER:PASSWORD@127.0.0.1:3306/dentcare`. URL-encode special characters in credentials. |
| `MONGODB_URI` | MongoDB connection string including the database name. |
| `JWT_SECRET`, `OTP_SECRET` | Two independent random secrets, each at least 64 characters long. |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `1h`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` | OAuth credentials for Gmail and Calendar. Required by the bundled launcher. |
| `GOOGLE_TEST_CALENDAR_ID` | Calendar identifier for the standalone calendar test. |
| `DENTCARE_VISIT_EMAILS` | Optional visit emails and reminders. Defaults to `false`. Login and recovery codes still use Gmail. |
| `PORT`, `CLIENT_URL` | Separate development servers use `5000` and `http://localhost:5173`. The bundled launcher overrides both. |

Run this command twice and privately save a different result for each secret.

```cmd
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

<details>
<summary>Google OAuth setup on Windows</summary>

Enable Gmail API and Google Calendar API in your Google Cloud project. Configure consent for the account you intend to use and create a desktop OAuth client. Save its downloaded JSON outside the repository as `%USERPROFILE%\Documents\dentcare-google-credentials.json`.

From `backend`, run the [authorization helper](backend/scripts/authorizeGoogle.js).

```cmd
node scripts\authorizeGoogle.js
```

Open the printed URL and approve Gmail sending and Calendar free/busy access. The helper writes `dentcare-google-token.json` in Documents. Copy the client ID and client secret from the credentials file and the refresh token from the token file into the corresponding private environment variables. Keep both JSON files private.

</details>

### 3. Prepare the database and start

Check that the connection points to your intended demo database. From `backend`, run

```cmd
npx prisma validate
npx prisma migrate deploy
npx prisma generate
cd ..
START-DENTCARE.cmd
```

**First accounts:** Migrations create the schema. They do not create a usable administrator login. For a fresh demo, review the seed script `backend/prisma/seed.js` with the project maintainer before loading sample data, or use an authorized demo database. Public registration creates a patient account. Each account used for sign-in needs an accessible inbox to receive its OTP. Addresses ending in `.example` are placeholders.

## Demo walkthrough

Use fictional patient records and a dedicated test database.

1. **Admin** — Open **Services → Assign doctors**, link a service to a doctor, then publish two future shifts in **Schedules**.
2. **Patient** — Choose the service and doctor, select **Find earliest time**, choose a slot and confirm the booking.
3. **Doctor** — Open **Appointments → Schedule → Close schedule** for the booked shift. Review the alternatives, choose a different time and confirm. Check the updated appointment and patient notification.
4. **Billing** — Use a visit whose start time has arrived. The doctor starts and completes it, which creates an unpaid invoice. The administrator can apply a discount before marking it paid.

**Example check:** With 400 in collected revenue, a 500 invoice and a 50 discount, the dashboard should show 850 after payment in the same reporting month.

## Development

For separate development servers, finish the setup above, stop the bundled server, and open two CMD windows at the repository root.

**API**

```cmd
cd backend
npm start
```

**Web interface**

```cmd
cd frontend
npm ci
set "VITE_API_BASE_URL=http://localhost:5000/api"
set "VITE_USE_MOCK=false"
npm run dev -- --host localhost --port 5173 --strictPort
```

### Tests and frontend build

From the repository root, after installing both sets of dependencies, run

```cmd
cd backend
npm test
cd ..\frontend
npm test
set "VITE_API_BASE_URL=/api"
set "VITE_USE_MOCK=false"
npm run build
```

The backend test command covers shift closures, activity logging and visit mail. Frontend checks cover sign-in, booking, time selection and integration behavior. Rebuilding refreshes `frontend/dist`, the interface served by the Windows launcher.

Database-backed checks such as [the closure API suite](backend/scripts/testScheduleClosureApi.js) create and clean up records. Run them only with isolated test databases and suitable fixtures.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Login page cannot connect | Keep the launcher open, check the first startup error and try the health URL. Verify both database connections. |
| No verification code | Check the account inbox, spam folder and Gmail authorization. Use the newest code and respect the resend cooldown. |
| No times available | Check the doctor–service assignment and future active shifts. Allow enough time for the full service and check calendar conflicts. |
| Confirm booking is disabled | Select an available time. A date alone does not reserve a slot. |
| Interface still shows an older version | Rebuild the frontend with `/api`, restart the launcher and refresh the browser. |

**Project scope:** This repository supports local development and academic demonstrations. The bundled server listens on the local machine. Hosting, private environment settings and live database contents are separate from the source code.
