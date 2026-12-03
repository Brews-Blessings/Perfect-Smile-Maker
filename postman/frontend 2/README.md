# Perfect Smile Maker — Clinic Management (front-end)

Plain HTML / CSS / JavaScript. No build step: open `index.html` in Chrome or Edge.
The app starts with **no data**. On first launch, click **Create Owner Account**, then add doctors, services and receptionist accounts from Settings.

## Folder structure

```
index.html                      loads the CSS, then every script in order (order matters)
assets/                         logo
css/                            style.css · submodules.css
js/
  main.js                       starts the app
  core/                         config.js (constants, date helpers) · defaults.js (empty data shape + default settings)
                                api.js (backend calls) · storage.js (local data) · state.js · icons.js · domain.js
                                modal.js · roles.js (role registry) · layout.js (sidebar, navigation, page header)
  utils/                        export.js (PDF / CSV / Excel) · xlsx.js
screens/
  owner/                        what only the Owner sees or can do
    appointments.js             "Manage status" button
    booking-management.js       Booking Management page
    patient-records.js          Edit patient button
    settings/                   account · doctors · services · clinic-schedule · appointment-settings
                                loyalty-settings · activity-log          (editable versions)
  receptionist/                 what the Receptionist sees
    appointments.js · walk-in-patient.js · patient-records.js
    settings/                   same 7 sub-modules as above, view-only (Account stays editable)
  popups/                       every pop-up: welcome, logout, appointment details, manage status,
                                patient file, edit patient, receptionist account, doctor form, service form
  shared/                       screens that are identical for both roles
    login.js · appointments.js · booking.js · settings-hub.js · account-panel.js
    patient-records/            patient-records.js (hub) · new-patients.js · existing-patients.js
    reports/                    reports.js (hub) · appointments · patients · services · loyalty
```

## Connecting the database / backend

**Connected to the API so far: Settings › Doctors and Settings › Services** (`js/core/api.js`).
Everything else still uses the browser (`js/core/storage.js`, localStorage) until its endpoints exist.

`js/core/api.js`
- `API_BASE` is the backend URL (default `http://localhost:3000/api`; change it there, or set `window.PSM_API_BASE` before the script loads).
- Every request sends `Authorization: Bearer <token>`. The token is read with `getAuthToken()` / saved with `setAuthToken()`. **Login is not connected yet**, so for testing run `setAuthToken('<token from the login endpoint>')` in the browser console, then sign in.
- JSON is camelCase. Errors are `{ "message": "..." }` with a status code; the screens show that message.
- The backend needs CORS enabled for the front-end's origin (for example `http://127.0.0.1:5500`) and for the `Authorization` header and the PUT / PATCH methods.

| Screen | Endpoint | Who |
|---|---|---|
| Doctors, Services (list) | `GET /api/doctors` · `GET /api/services` | Owner + Receptionist |
| Add | `POST /api/doctors` · `POST /api/services` | Owner |
| Edit | `PUT /api/doctors/:id` · `PUT /api/services/:id` | Owner |
| Activate / deactivate | `PATCH /api/doctors/:id/status` · `PATCH /api/services/:id/status` with `{ "active": true \| false }` | Owner |

- Doctor: `{ id, name, phone, email, active }`. Service: `{ id, name, active }`. Ids are the database's numeric keys; the screens display them as `D-001` / `S-001`.
- Doctors and services are loaded after login (`loadReferenceData()`) and reloaded after every change. They are not kept in localStorage.
- The doctor photo was removed for now (no image column in the database).
- The Activity Log is still local; `log()` calls stay until the log endpoints exist.

**Still local (to connect next):** login, receptionist accounts, patients, appointments, clinic schedule, appointment settings, loyalty settings, activity log, reports. Replace `load()` / `save()` and the `save*` functions for each one as its endpoints are agreed. `js/core/defaults.js` shows the record shapes.

## Adding a sub-module

Reports: create `screens/shared/reports/<name>.js`, register it in `REPORT_MODULES`, add its label in `subNavItems()` (`js/core/layout.js`) and add the `<script>` line in `index.html`.
Settings: create one file in `screens/owner/settings/` and one in `screens/receptionist/settings/` that register `SCREENS.<role>.settings.<key>`, then the same label + `<script>` steps.
