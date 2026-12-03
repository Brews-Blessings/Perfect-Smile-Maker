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
                                storage.js (load / save — see below) · state.js · icons.js · domain.js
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

- **All data access goes through `js/core/storage.js`** (`load()` and `save()`). Today it keeps the data in the browser's localStorage so the front-end runs by itself.
  Replace these with calls to your API. `js/core/defaults.js` shows the shape of every record (users, doctors, services, patients, appointments, logs, redemptions, settings).
- Every place that changes data calls `save()` and then re-draws, so those are the spots to turn into API calls (`saveAppointment`, `saveStatus`, `savePatientEdit`, `saveDoctor`, `saveService`, `saveNewAccount`, `saveAccount`, `saveLoyalty`, `saveRules`, `saveSchedule`, `log`).
- Login (`screens/shared/login.js`) currently compares passwords in the browser. Replace it with server-side authentication; never store passwords in the front-end in production.
- Role differences live in `screens/owner` and `screens/receptionist`; shared screens call `roleScreens()` (`js/core/roles.js`) for the parts that differ.

## Adding a sub-module

Reports: create `screens/shared/reports/<name>.js`, register it in `REPORT_MODULES`, add its label in `subNavItems()` (`js/core/layout.js`) and add the `<script>` line in `index.html`.
Settings: create one file in `screens/owner/settings/` and one in `screens/receptionist/settings/` that register `SCREENS.<role>.settings.<key>`, then the same label + `<script>` steps.
