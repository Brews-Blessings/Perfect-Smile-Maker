/* ==========================================================================
   Perfect Smile Maker — clinic management front-end
   Constants and date helpers.
   ========================================================================== */
const STATUSES = ['Scheduled', 'Completed', 'Cancelled'];
const LOCKED = ['Completed', 'Cancelled'];   // cannot be edited any more
const CANCELLED = ['Cancelled'];
const STATUS_GROUPS = ['Scheduled', 'Completed', 'Cancelled'];   // what the user picks / what reports total up
/* every phone / contact number in the system is exactly 11 digits */
const PHONE_ATTR = 'inputmode="numeric" maxlength="11" pattern="[0-9]{11}" title="Enter exactly 11 digits (numbers only)" oninput="this.value=this.value.replace(/\\D/g,\'\').slice(0,11)"';
function phoneOk(v) { return /^\d{11}$/.test(String(v || '').trim()); }
const PHONE_MSG = 'Phone / contact numbers must be exactly 11 digits (numbers only).';
const OPEN_ST = ['Scheduled'];                // still upcoming / active
const ADULT_AGE = 18;

/* ---------- date helpers ---------- */
function fmt(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function today() { return fmt(new Date()); }
function addDays(d, n) { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return fmt(x); }
function dateLabel(d) { return d ? new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'; }
function timeLabel(t) { if (!t) return ''; const [h, m] = t.split(':'); return new Date(2000, 0, 1, +h, +m).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
function weekday(d) { return new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long' }); }
function age(b) { if (!b) return 0; const d = new Date(b), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; }
