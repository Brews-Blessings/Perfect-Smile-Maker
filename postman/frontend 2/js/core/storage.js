/* ==========================================================================
   Storage — the ONLY place that reads / writes the data.
   Right now the data lives in the browser (localStorage) so the front-end
   runs on its own. To connect the real database, replace load() and save()
   (and the places that call save()) with calls to your backend API.
   ========================================================================== */
const KEY = 'psm_frontend_v1';
/* Doctors and Services now come from the API (js/core/api.js), so they are NOT kept in the browser. */
function load() { let d; try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { } d = d || emptyDb(); d.doctors = []; d.services = []; return d; }
function save() { try { localStorage.setItem(KEY, JSON.stringify({ ...db, doctors: [], services: [] })); } catch (e) { } }
