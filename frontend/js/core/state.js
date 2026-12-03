/* ---------- state ---------- */
let db = load(), user = null, view = 'appointments';
let selectedDate = today(), calMonth = new Date();
let apptSearch = '', apptDoctor = 'all', apptService = 'all', apptStatus = 'all', apptQuick = null;
let patientSearch = '', patientFilter = 'all', patientPeriod = 'month';
let patientFrom = '', patientTo = '';
let bookingPatientId = null;
let patientSub = 'new';   // Patient Records sub-modules: 'new' | 'existing'
/* sidebar sub-modules: which one is open inside Reports / Settings, and whether its dropdown is expanded */
let reportSub = 'appointments', settingsSub = 'account';
let navOpen = { patients: false, reports: false, settings: false };

function esc(s = '') { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
/* before / after are optional text snapshots shown in Settings › Activity Log */
function log(action, detail, before = '', after = '') { db.logs.unshift({ ts: new Date().toISOString(), date: new Date().toLocaleString(), user: user?.username || 'System', role: user?.role || '', action, detail, before, after }); save(); }
function activeDoctors() { return db.doctors.filter(x => x.active); }
function activeServices() { return db.services.filter(x => x.active); }
function statusPill(s) { return `<span class="pill ${esc(s)}">${esc(s)}</span>`; }
function isLocked(a) { return LOCKED.includes(a.status); }
function isOwner() { return user?.role === 'Owner'; }
function toast(msg, kind = '') { const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.classList.add('show'), 10); setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3800); }
