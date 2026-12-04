/* ==========================================================================
   API — talks to the backend (Node / Express + MySQL).
   • Base URL: change API_BASE below (or set window.PSM_API_BASE before this file loads).
   • Auth: the login token is sent as   Authorization: Bearer <token>
   • JSON is camelCase.  The backend sends numeric ids; the screens show them as
     D-001 (doctors) and S-001 (services) with doctorCode() / serviceCode().
   • Errors: the backend answers with a status code and { "message": "..." };
     api() turns that into a thrown Error whose message can be shown on screen.
   ========================================================================== */
const API_BASE = window.PSM_API_BASE || 'http://localhost:3000/api';   // TODO: confirm base URL / port with backend
const TOKEN_KEY = 'psm_token';

function getAuthToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
function setAuthToken(token) { try { token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY); } catch (e) { } }

async function api(method, path, body) {
  const headers = { 'Content-Type': 'application/json' }, token = getAuthToken();
  if (token) headers.Authorization = 'Bearer ' + token;
  let res;
  try { res = await fetch(API_BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch (e) { throw new Error('Cannot reach the server. Please check that the backend is running.'); }
  let data = null; try { data = await res.json(); } catch (e) { }
  if (!res.ok) throw new Error((data && data.message) || ('Request failed (' + res.status + ').'));
  return data;
}
/* ---- Authentication ---- */
const AuthAPI = {
  login: async (username, password) => {
    const response = await api('POST', '/auth/login', {
      username,
      password
    });

    const token = response?.data?.token;
    const loggedInUser = response?.data?.user;

    if (!token || !loggedInUser) {
      throw new Error('Invalid login response from server.');
    }

    setAuthToken(token);

    return loggedInUser;
  },

  me: async () => {
    const response = await api('GET', '/auth/me');

    const loggedInUser = response?.data?.user;

    if (!loggedInUser) {
      throw new Error('Invalid session response from server.');
    }

    return loggedInUser;
  },

  logout: () => {
    setAuthToken(null);
  }
};
/* a list may come back as [...] or { data: [...] } */
function asList(r, key) { return Array.isArray(r) ? r : (r && (r.data || r[key])) || []; }
const isActiveFlag = v => v === true || v === 1 || v === '1';

/* ---- Doctors ---- */
const DoctorsAPI = {
  list: () => api('GET', '/doctors'),
  create: body => api('POST', '/doctors', body),
  update: (id, body) => api('PUT', '/doctors/' + encodeURIComponent(id), body),
  /* the database column is doctor.is_active, so the backend expects { is_active } */
  setStatus: (id, active) => api('PATCH', '/doctors/' + encodeURIComponent(id) + '/status', { is_active: !!active })
};
/* ---- Services ---- */
const ServicesAPI = {
  list: () => api('GET', '/services'),
  create: body => api('POST', '/services', body),
  update: (id, body) => api('PUT', '/services/' + encodeURIComponent(id), body),
  setStatus: (id, active) => api('PATCH', '/services/' + encodeURIComponent(id) + '/status', { active })
};

/* ---- load into the in-memory lists the screens read (db.doctors / db.services) ---- */
async function loadDoctors() {
  db.doctors = asList(await DoctorsAPI.list(), 'doctors').map(d => ({ id: d.id, name: d.name || '', phone: d.phone || '', email: d.email || '', active: isActiveFlag(d.is_active ?? d.active) }));
}
async function loadServices() {
  db.services = asList(await ServicesAPI.list(), 'services').map(s => ({ id: s.id, name: s.name || '', active: isActiveFlag(s.is_active ?? s.active) }));
}
async function loadReferenceData() {
  try { await Promise.all([loadDoctors(), loadServices()]); }
  catch (err) { toast(err.message, 'err'); }
}
