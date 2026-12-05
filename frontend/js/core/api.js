
/* ==========================================================================
   API — talks to the backend (Node / Express + MySQL).
   ========================================================================== */

const API_BASE = window.PSM_API_BASE || '/api';
const TOKEN_KEY = 'psm_token';

function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch (e) {
    return '';
  }
}

function setAuthToken(token) {
  try {
    token
      ? localStorage.setItem(TOKEN_KEY, token)
      : localStorage.removeItem(TOKEN_KEY);
  } catch (e) {}
}

async function api(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getAuthToken();

  if (token) {
    headers.Authorization = 'Bearer ' + token;
  }

  let res;

  try {
    res = await fetch(API_BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch (e) {
    throw new Error(
      'Cannot reach the server. Please check that the backend is running.'
    );
  }

  let data = null;

  try {
    data = await res.json();
  } catch (e) {}

  if (!res.ok) {
    throw new Error(
      (data && data.message) || ('Request failed (' + res.status + ').')
    );
  }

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

  changePassword: (currentPassword, newPassword) =>
    api('POST', '/auth/change-password', {
      currentPassword,
      newPassword
    }),

  logout: () => {
    setAuthToken(null);
  }
};

/* ---- Receptionist Accounts ---- */

const ReceptionistsAPI = {
  list: () => api('GET', '/auth/receptionists'),

  create: body => api('POST', '/auth/receptionists', body),

  update: (userId, body) =>
    api(
      'PUT',
      '/auth/receptionists/' + encodeURIComponent(userId),
      body
    ),

  resetPassword: (userId, newPassword) =>
    api(
      'POST',
      '/auth/receptionists/' +
        encodeURIComponent(userId) +
        '/reset-password',
      { newPassword }
    )
};

/* ---- Response helpers ---- */

function asList(r, key) {
  return Array.isArray(r) ? r : (r && (r.data || r[key])) || [];
}

const isActiveFlag = v => v === true || v === 1 || v === '1';

/* ---- Doctors ---- */

const DoctorsAPI = {
  list: () => api('GET', '/doctors'),

  create: body => api('POST', '/doctors', body),

  update: (id, body) =>
    api('PUT', '/doctors/' + encodeURIComponent(id), body),

  setStatus: (id, active) =>
    api('PATCH', '/doctors/' + encodeURIComponent(id) + '/status', {
      is_active: !!active
    })
};

/* ---- Services ---- */

const ServicesAPI = {
  list: () => api('GET', '/services'),

  create: body => api('POST', '/services', body),

  update: (id, body) =>
    api('PUT', '/services/' + encodeURIComponent(id), body),

  setStatus: (id, active) =>
    api('PATCH', '/services/' + encodeURIComponent(id) + '/status', {
      active
    })
};

/* ---- Patients ---- */

const PatientsAPI = {
  list: () => api('GET', '/patients?limit=100')
};

/* ---- Load into the in-memory lists the screens read ---- */

async function loadDoctors() {
  db.doctors = asList(await DoctorsAPI.list(), 'doctors').map(d => ({
    id: d.id,
    name: d.name || '',
    phone: d.phone || '',
    email: d.email || '',
    active: isActiveFlag(d.is_active ?? d.active)
  }));
}

async function loadServices() {
  db.services = asList(await ServicesAPI.list(), 'services').map(s => ({
    id: s.id,
    name: s.name || '',
    active: isActiveFlag(s.is_active ?? s.active)
  }));
}

/* Load patient records from the backend database. */

async function loadPatients() {
  const response = await PatientsAPI.list();

  if (!response.success || !Array.isArray(response.data)) {
    throw new Error('The backend did not return the patient records.');
  }

  db.patients = response.data.map(p => ({
    id: 'P-' + String(p.patient_id).padStart(3, '0'),
    name: p.full_name || '',
    birthday: p.birthday
      ? String(p.birthday).slice(0, 10)
      : '',
    phone: p.phone_number || '',
    address: p.address || '',
    occupation: p.occupation || '',
    civil: p.civil_status || '',
    registered: p.created_at
      ? String(p.created_at).slice(0, 10)
      : '',
    guardian: p.guardian_full_name
      ? {
          name: p.guardian_full_name,
          relationship: p.guardian_relationship || '',
          phone: p.guardian_contact_number || '',
          consent: true
        }
      : null
  }));

  save();

  return db.patients;
}

/* ---- Settings ---- */

const SettingsAPI = {
  get: () => api('GET', '/settings'),

  update: settings => api('PUT', '/settings', { settings }),

  logs: () => api('GET', '/settings/logs')
};

/* Load saved Settings from the backend. */

async function loadSettings() {
  const response = await SettingsAPI.get();
  const settings = response?.data?.settings;

  if (!settings) {
    throw new Error('The backend did not return the clinic settings.');
  }

  db.settings = {
    ...db.settings,
    ...settings,
    loyalty: {
      ...db.settings.loyalty,
      ...settings.loyalty
    }
  };

  save();

  return db.settings;
}

/* Load audit records from the backend. */

async function loadSettingsLogs() {
  const response = await SettingsAPI.logs();
  const rows = response?.data?.logs;

  if (!Array.isArray(rows)) {
    throw new Error('The backend did not return the activity logs.');
  }

  db.logs = rows.map(row => ({
    id: row.id,
    ts: row.ts,
    date: row.ts ? new Date(row.ts).toLocaleString() : '',
    user: row.user || 'System',
    role: row.role || '',
    action: row.action || '',
    detail: row.detail || '',
    before: row.before ?? '',
    after: row.after ?? ''
  }));

  return db.logs;
}

/* Save Settings to MySQL and refresh the local copy. */

async function updateSettingsOnServer(settings) {
  const response = await SettingsAPI.update(settings);
  const savedSettings = response?.data?.settings;

  if (!savedSettings) {
    throw new Error('The backend did not return the saved settings.');
  }

  db.settings = {
    ...db.settings,
    ...savedSettings,
    loyalty: {
      ...db.settings.loyalty,
      ...savedSettings.loyalty
    }
  };

  save();

  try {
    await loadSettingsLogs();
  } catch (error) {
    console.warn(
      'Settings saved, but activity logs could not be refreshed:',
      error
    );
  }

  return db.settings;
}

/* ---- Load reference data ---- */

async function loadReferenceData() {
  const requests = [
    loadDoctors(),
    loadServices(),
    loadSettings(),
    loadPatients()
  ];

  // Activity Logs are accessible to the Owner only.
  if (isOwner()) {
    requests.push(loadSettingsLogs());
  }

  const results = await Promise.allSettled(requests);

  results.forEach(result => {
    if (result.status === 'rejected') {
      toast(result.reason?.message || 'A startup request failed.', 'err');
    }
  });
}
