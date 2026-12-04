/* ==========================================================================
   Patient Records — hub. Parent module with two sub-modules (sidebar dropdown),
   each in its own file in this folder and registered in PATIENT_MODULES:
     new-patients.js        registered in the selected period
     existing-patients.js   registered before that period
   Field order follows the clinic data design (ERD):
     Patient ID · Full name · Birthday · Address · Occupation · Civil status · Phone number
   ========================================================================== */
const PATIENT_MODULES = {};
function patientFilterFn(p) {
  const r = patientPeriod==='custom' && patientFrom && patientTo ? {from:patientFrom,to:patientTo} : periodRange(patientPeriod), q = patientSearch.toLowerCase();
  if (q && !p.name.toLowerCase().includes(q) && !p.id.toLowerCase().includes(q)) return false;
  if (patientSub === 'new' ? !isNewIn(p, r) : isNewIn(p, r)) return false;
  if (patientFilter === 'upcoming') return patientStats(p).upcoming.length > 0;
  return true;
}
function setPatientFilter(f) { patientFilter = f; patientSearch = ''; renderPage(); scrollToEl('patientListAnchor'); }
function patients() {
  const r = patientPeriod==='custom' && patientFrom && patientTo ? {from:patientFrom,to:patientTo} : periodRange(patientPeriod), nNew = db.patients.filter(p => isNewIn(p, r)).length, nUp = db.patients.filter(p => patientStats(p).upcoming.length).length;
  const list = db.patients.filter(patientFilterFn), plabel = patientPeriod==='custom' ? 'the selected date range' : ({ day: 'today', month: 'this month', quarter: 'this quarter', year: 'this year' }[patientPeriod] || 'this month');
  const isNew = patientSub === 'new', pm = PATIENT_MODULES[patientSub] || PATIENT_MODULES.existing, title = pm.title;
  return pageHead(title, pm.subtitle(plabel), '', 'Patient Records') +
    `<div class="cards">
      ${stat('Total patients', db.patients.length, 'Everyone on record', `setPatientFilter('all')`, { yellow: true, selected: patientFilter === 'all' })}
      ${stat('New patients', nNew, 'Registered ' + plabel, `goSub('patients','new')`, { selected: isNew })}
      ${stat('Existing patients', db.patients.length - nNew, 'Registered before ' + plabel, `goSub('patients','existing')`, { selected: !isNew })}
      ${stat('With upcoming visit', nUp, 'At least one Scheduled appointment', `setPatientFilter('upcoming')`, { selected: patientFilter === 'upcoming' })}
    </div>
    <div class="panel" id="patientListAnchor"><div class="filters">
      <input class="control" placeholder="Search by patient name or ID" value="${esc(patientSearch)}" oninput="patientSearch=this.value;refreshPatients()">
      <select class="control" onchange="patientFilter=this.value;renderPage()">${[['all', 'All ' + title.toLowerCase()], ['upcoming', 'With upcoming visit']].map(o => `<option value="${o[0]}" ${patientFilter === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <select class="control" onchange="patientPeriod=this.value;renderPage()" title="Period used for New / Existing">${[['day', 'Period: Today'], ['month', 'Period: This month'], ['quarter', 'Period: This quarter'], ['year', 'Period: This year']].map(o => `<option value="${o[0]}" ${patientPeriod === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select><div class="field compact-date"><label>From</label><input class="control" type="date" value="${patientFrom}" onchange="patientFrom=this.value;patientPeriod='custom';renderPage()"></div><div class="field compact-date"><label>To</label><input class="control" type="date" value="${patientTo}" min="${patientFrom}" onchange="patientTo=this.value;patientPeriod='custom';renderPage()"></div><button class="btn secondary" onclick="patientFrom='';patientTo='';patientPeriod='month';renderPage()">Reset dates</button></div>
      <p class="muted-small" style="margin:-6px 0 12px"><b>New</b> = registered within the selected period. <b>Existing</b> = registered before the selected period.</p>
      <div id="patientTable">${patientTable(list)}</div></div>`;
}
/* Patient ID and Patient name are separate columns (ID first). */
function patientTable(arr) {
  if (!arr.length) return '<div class="empty">No patient records found.</div>';
  const on = db.settings.loyalty.enabled;
  return `<div class="table-wrap"><table><thead><tr><th>Patient ID</th><th>Patient name</th><th>Phone number</th><th>Registered</th><th>Completed visits</th><th>Upcoming</th><th>Last visit</th><th>Loyalty</th><th>Actions</th></tr></thead><tbody>${arr.map(p => {
    const st = patientStats(p), lo = loyaltyOf(p), n = st.upcoming.length;
    return `<tr class="click" onclick="viewPatient('${p.id}')"><td><b>${p.id}</b></td><td><div class="who"><span class="av">${esc(p.name.split(' ').map(w => w[0]).join('').slice(0, 2))}</span><b>${esc(p.name)}</b>${age(p.birthday) < ADULT_AGE ? ' <span class="tag">Minor</span>' : ''}</div></td><td>${esc(p.phone)}</td><td>${dateLabel(p.registered)}</td><td>${st.completed.length}</td>
      <td>${n ? `${dateLabel(st.next.date)}${n > 1 ? ` <span class="count-badge" title="${n} upcoming appointments">${n}</span>` : ''}` : '—'}</td><td>${st.last ? dateLabel(st.last.date) : '—'}</td><td>${on ? `${lo.count} of ${lo.required}${lo.available.length ? ' <span class="tag gift">🎁 Reward</span>' : ''}` : '—'}</td>
      <td onclick="event.stopPropagation()"><button class="icon-btn" title="View file" aria-label="View file" onclick="viewPatient('${p.id}')">${icon('eye', 18)}</button>${roleScreens().patientRowAction(p)}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}
function refreshPatients() { document.getElementById('patientTable').innerHTML = patientTable(db.patients.filter(patientFilterFn)); }
