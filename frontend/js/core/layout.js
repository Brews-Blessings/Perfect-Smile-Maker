/* ==========================================================================
   Layout — sidebar, top bar, navigation (incl. Patient Records / Reports / Settings sub-modules)
   ========================================================================== */
/* Sub-modules shown in the sidebar dropdown under Reports and Settings. */
function subNavItems(group) {
  if (group === 'patients') return [['new', 'New Patients'], ['existing', 'Existing Patients']];
  if (group === 'reports') return [['appointments', 'Appointments'], ['patients', 'Patients'], ['services', 'Services'], ['loyalty', 'Loyalty']];
  return [['account', 'Account'], ['doctors', 'Doctors'], ['services', 'Services'], ['schedule', 'Clinic Schedule'], ['rules', 'Appointment Settings'], ['loyalty', 'Loyalty Settings'], ['logs', 'Activity Log']];
}
function currentSub(group) { return group === 'patients' ? patientSub : group === 'reports' ? reportSub : settingsSub; }
const NAV_CLOSED = () => ({ patients: false, reports: false, settings: false });
function render() {
  if (!user) { renderLogin(); return; }
  const owner = isOwner();
  const nav = [['appointments', 'cal', 'Appointments'], owner ? ['booking', 'plus', 'Booking Management'] : ['walkin', 'plus', 'Walk-in Patient'], ['patients', 'users', 'Patient Records', true], ['reports', 'chart', 'Reports', true], ['settings', 'gear', 'Settings', true]];
  const initials = user.name.split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase();
  const navHtml = n => {
    if (!n[3]) return `<button class="nav ${view === n[0] ? 'active' : ''}" onclick="go('${n[0]}')">${icon(n[1])}<span>${n[2]}</span></button>`;
    const inGroup = view === n[0], open = navOpen[n[0]];
    return `<button class="nav nav-parent ${inGroup ? 'active' : ''}" aria-expanded="${open}" onclick="toggleGroup('${n[0]}')">${icon(n[1])}<span>${n[2]}</span><i class="chev ${open ? 'open' : ''}">${icon('chev', 16)}</i></button>
      <div class="subnav ${open ? 'open' : ''}">${subNavItems(n[0]).map(s => `<button class="subnav-item ${inGroup && currentSub(n[0]) === s[0] ? 'active' : ''}" onclick="goSub('${n[0]}','${s[0]}')"><span>${s[1]}</span></button>`).join('')}</div>`;
  };
  document.getElementById('app').innerHTML = `
  <div class="shell">
    <aside class="sidebar">
      <div class="logo"><img class="logo-img" src="assets/logo.png" alt="Perfect Smile Maker – Dental and Laboratory Clinic"></div>
      <div class="nav-label">Workspace</div>
      <div class="nav-list">${nav.map(navHtml).join('')}</div>
      <div class="side-bottom"><button class="nav" onclick="confirmLogout()">${icon('out')}<span>Log out</span></button></div>
    </aside>
    <main class="main">
      <header class="topbar">
        <div><div class="crumb">${owner ? 'Owner workspace' : 'Reception workspace'}</div></div>
        <button class="user-chip" onclick="openAccount()" title="Manage account"><div class="avatar">${esc(initials)}</div><div><b>${esc(user.name)}</b><div class="role-tag">${user.role} · ${esc(user.username)}</div></div></button>
      </header>
      <section class="content" id="page"></section>
    </main>
  </div>`;
  renderPage();
}
/* ---------- navigation ---------- */
function go(v) { view = v; navOpen = NAV_CLOSED(); render(); window.scrollTo(0, 0); }
/* Clicking Reports / Settings opens its dropdown and lands on the first sub-module.
   Clicking it again while already inside it just folds / unfolds the dropdown. */
function toggleGroup(group) {
  if (view !== group) {
    view = group; navOpen = NAV_CLOSED(); navOpen[group] = true;
    if (group === 'patients') patientSub = 'new'; else if (group === 'reports') { reportSub = 'appointments'; reportDrill = null; } else settingsSub = 'account';
    render(); window.scrollTo(0, 0);
  } else { navOpen[group] = !navOpen[group]; render(); }
}
function goSub(group, sub) {
  view = group; navOpen = NAV_CLOSED(); navOpen[group] = true;
  if (group === 'patients') { patientSub = sub; patientFilter = 'all'; patientSearch = ''; } else if (group === 'reports') { if (reportSub !== sub) reportDrill = null; reportSub = sub; } else settingsSub = sub;
  render(); window.scrollTo(0, 0);
}
function openAccount() { goSub('settings', 'account'); }
/* parent = the module the page lives under (shown in the breadcrumb), e.g. "Reports" */
function pageHead(title, sub, actions = '', parent = '') {
  return `<div class="page-head"><div><h1>${title}</h1><p>${sub}</p></div><div class="head-right"><div class="breadcrumb"><span>Workspace</span> › ${parent ? `<span>${parent}</span> › ` : ''}<b>${title}</b></div><div class="actions">${actions}</div></div></div>`;
}
/* Every summary card is a real button that does something. */
function iconFor(l) { l = l.toLowerCase(); return /complet|treat/.test(l) ? 'check' : /cancel|no-show|reset/.test(l) ? 'x' : /referr|reward|loyal|eligible|discount/.test(l) ? 'gift' : /patient/.test(l) ? 'users' : /schedul|upcoming|today|appointment/.test(l) ? 'cal' : 'chart'; }
function stat(label, value, note, action, o = {}) {
  return `<button type="button" class="stat ${o.yellow ? 'yellow' : ''} ${o.selected ? 'selected' : ''} ${o.noIcon ? 'noicon' : ''}" onclick="${action}"><div class="stat-label">${label}</div><strong>${value}</strong><div class="stat-note">${note}</div>${o.noIcon ? '' : `<span class="stat-ico">${icon(iconFor(label), 22)}</span>`}</button>`;
}
function scrollToEl(id) { setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); }

/* Each nav item draws its screen. Screens that differ by role come from roleScreens()
   (see js/core/roles.js and the screens/owner, screens/receptionist folders). */
function renderPage() {
  const el = document.getElementById('page');
  if (view === 'appointments') el.innerHTML = appointments();
  else if (view === 'booking' || view === 'walkin') el.innerHTML = roleScreens().bookingPage();
  else if (view === 'patients') el.innerHTML = patients();
  else if (view === 'reports') el.innerHTML = reports();
  else if (view === 'settings') el.innerHTML = settingsPage();
}
