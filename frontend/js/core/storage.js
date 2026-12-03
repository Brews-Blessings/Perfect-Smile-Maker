/* ==========================================================================
   Storage — the ONLY place that reads / writes the data.
   Right now the data lives in the browser (localStorage) so the front-end
   runs on its own. To connect the real database, replace load() and save()
   (and the places that call save()) with calls to your backend API.
   ========================================================================== */
const KEY = 'psm_frontend_v1';
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || emptyDb(); } catch (e) { return emptyDb(); } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { } }
