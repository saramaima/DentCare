# Frontend verification

All screenshots use the project's fictional mock data. Successful checks on the final frontend revision:

| Check | Result |
| --- | --- |
| Vitest execution | 6 tests passed. Covers navigation and state rules, booking request shape, fixture privacy, slot conflicts, bulk preview, and preferences. |
| Production and mock builds | Both completed. The production output excludes the mock module. |
| Admin, desktop Chromium | Seven main navigation items and dashboard rendered. Marking an unpaid invoice paid updated the invoice list. |
| Doctor, desktop Chromium | Invoices were hidden and direct route access redirected. Schedule closure displayed affected appointments and accepted a replacement. A conflicting bulk preview disabled confirmation. |
| Patient, mobile Chromium | Selected a service, doctor, date and time, created a booking, opened notifications and used Mark all read. |
| Preferences, mobile Chromium | Saved Arabic and dark theme. The screen switched to RTL and had no horizontal overflow at 390 px. |
| Offline, production-style mock preview | Service worker activated and an offline reload showed the offline page with booking unavailable. |

The backend, SQL concurrency, deployed URL, Calendar and email integrations require the live team environment to verify.
