/* ==========================================================================
   Appointments screen (Owner + Receptionist)
   Same page for both roles. The only role difference — the "Manage status"
   button — comes from screens/owner/appointments.js and
   screens/receptionist/appointments.js (roleScreens().appointmentCardAction / RowAction).
   ========================================================================== */
function quickLabel(k) { return { today: 'Today’s appointments', upcoming: 'Upcoming this month', completed: 'Completed today', cancelled: 'Cancelled today' }[k]; }
let apptTab = 'calendar', apptFrom = '', apptTo = '';
function setApptDates(){ refreshAppt(); }
function quickFilter(k) {
  apptQuick = apptQuick === k ? null : k; apptStatus = 'all'; apptSearch = ''; apptDoctor = 'all'; apptService = 'all';
  if (apptQuick === 'today' || apptQuick === 'completed' || apptQuick === 'cancelled') { selectedDate = today(); calMonth = new Date(); }
  if (apptQuick) apptTab = 'list';
  renderPage(); scrollToEl('apptBody');
}
function clearApptFilters() { apptQuick = null; apptStatus = 'all'; apptSearch = ''; apptDoctor = 'all'; apptService = 'all'; apptFrom=''; apptTo=''; renderPage(); }
function setApptTab(t) { apptTab = t; refreshAppt(); }
function filteredAppointments() {
  const t = today(), month = t.slice(0, 7), q = apptSearch.toLowerCase();
  return db.appointments.filter(a => {
    if (q && !a.patientName.toLowerCase().includes(q) && !a.patientId.toLowerCase().includes(q)) return false;
    if (apptDoctor !== 'all' && a.doctor !== apptDoctor) return false;
    if (apptService !== 'all' && a.service !== apptService) return false;
    if (apptStatus !== 'all' && a.status !== apptStatus) return false;
     if (apptFrom && a.date < apptFrom) return false; if (apptTo && a.date > apptTo) return false;
    if (apptQuick === 'today' && a.date !== t) return false;
    if (apptQuick === 'upcoming' && !(a.date >= t && a.date.startsWith(month) && OPEN_ST.includes(a.status))) return false;
    if (apptQuick === 'completed' && !(a.date === t && a.status === 'Completed')) return false;
    if (apptQuick === 'cancelled' && !(a.date === t && CANCELLED.includes(a.status))) return false;
    return true;
  }).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
function appointments() {
  const popular = Object.entries(db.appointments.reduce((o,a)=>(o[a.service]=(o[a.service]||0)+1,o),{})).sort((a,b)=>b[1]-a[1]).slice(0,3);
  return pageHead('Appointments', 'Filter appointments first — the calendar and the list both follow your filters.') +
    `<div class="panel" style="margin-bottom:16px"><div class="card-head"><h3>Most-used services</h3><span class="muted-small">Based on recorded appointments</span></div><div class="popular-services">${popular.map(([n,c])=>`<span class="tag">${esc(n)} · <b>${c}</b></span>`).join('')||'No service usage yet'}</div></div>` +
    `<div class="panel filter-bar"><div class="filter-title">Filters</div><div class="filters" style="margin:0">
      <input class="control" placeholder="Search patient name or ID" value="${esc(apptSearch)}" oninput="apptSearch=this.value;refreshAppt()">
      <select class="control" onchange="apptDoctor=this.value;refreshAppt()"><option value="all">All doctors</option>${db.doctors.map(x => `<option ${apptDoctor === x.name ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
      <select class="control" onchange="apptService=this.value;refreshAppt()"><option value="all">All procedures</option>${db.services.map(s => `<option ${apptService === s.name ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
      <select class="control" onchange="apptStatus=this.value;apptQuick=null;refreshAppt()"><option value="all">All statuses</option>${['Scheduled', 'Completed', 'Cancelled'].map(s => `<option ${apptStatus === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <div class="field compact-date"><label>From</label><input class="control" type="date" value="${apptFrom}" onchange="apptFrom=this.value;refreshAppt()"></div><div class="field compact-date"><label>To</label><input class="control" type="date" value="${apptTo}" min="${apptFrom}" onchange="apptTo=this.value;refreshAppt()"></div><button class="btn secondary" onclick="clearApptFilters()">Reset</button></div><div id="apptChip">${apptChip()}</div></div>
    <div class="cards" id="apptCards">${apptCards()}</div>
    <div id="apptBody">${apptBody()}</div>`;
}
function apptChip() { return apptQuick ? `<div class="chip-row" style="margin:12px 0 0"><span class="chip">Showing: ${quickLabel(apptQuick)} <button onclick="clearApptFilters()" aria-label="Clear">✕</button></span></div>` : ''; }
function apptCards() {
  const t = today(), month = t.slice(0, 7), A = db.appointments;
  return `${stat('Appointments today', A.filter(a => a.date === t).length, 'All statuses', `quickFilter('today')`, { yellow: true, selected: apptQuick === 'today' })}
      ${stat('Upcoming this month', A.filter(a => a.date >= t && a.date.startsWith(month) && OPEN_ST.includes(a.status)).length, 'Scheduled from today', `quickFilter('upcoming')`, { selected: apptQuick === 'upcoming' })}
      ${stat('Completed today', A.filter(a => a.date === t && a.status === 'Completed').length, 'Finished visits', `quickFilter('completed')`, { selected: apptQuick === 'completed' })}
      ${stat('Cancelled today', A.filter(a => a.date === t && CANCELLED.includes(a.status)).length, 'Cancelled appointments', `quickFilter('cancelled')`, { selected: apptQuick === 'cancelled' })}`;
}
function refreshAppt() { document.getElementById('apptChip').innerHTML = apptChip(); document.getElementById('apptCards').innerHTML = apptCards(); document.getElementById('apptBody').innerHTML = apptBody(); }
function apptBody() {
  const list = filteredAppointments(), t = today();
  const tabs = `<div class="tabs"><button class="tab ${apptTab === 'calendar' ? 'active' : ''}" onclick="setApptTab('calendar')">Calendar</button><button class="tab ${apptTab === 'list' ? 'active' : ''}" onclick="setApptTab('list')">List <span class="count-badge">${list.length}</span></button></div>`;
  if (apptTab === 'list') return tabs + `<div class="panel"><div class="section-title" style="margin-top:0"><h3>Appointment list</h3><span class="muted-small">${list.length} matching record${list.length === 1 ? '' : 's'}</span></div>${appointmentTable(list)}</div>`;
  const d = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1), first = (d.getDay() + 6) % 7, days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  let cells = '';
  for (let i = 0; i < first; i++) cells += '<div class="cal-blank"></div>';
  for (let n = 1; n <= days; n++) {
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(n).padStart(2, '0')}`;
    const arr = list.filter(a => a.date === date), closed = !db.settings.days.includes(weekday(date));
    cells += `<button class="cal-day ${date === selectedDate ? 'active' : ''} ${date === t ? 'today' : ''} ${closed ? 'closed' : ''}" onclick="selectDate('${date}')">
      <div class="cal-top"><b>${n}</b>${arr.length ? `<span class="cal-count">${arr.length}</span>` : (closed ? '<span class="cal-closed">Closed</span>' : '')}</div>
      ${arr.slice(0, 3).map(a => `<span class="cal-dot s-${a.status}"><b>${timeLabel(a.time)}</b>${esc(a.patientName.split(' ')[0])}</span>`).join('')}
      ${arr.length > 3 ? `<span class="cal-more">+${arr.length - 3} more</span>` : ''}</button>`;
  }
  return tabs + `<div class="cal-layout">
      <div class="panel">
        <div class="calendar-head"><button class="btn secondary small" onclick="changeMonth(-1)" aria-label="Previous month">‹</button><strong>${calMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong><button class="btn secondary small" onclick="changeMonth(1)" aria-label="Next month">›</button><button class="btn secondary small" onclick="calMonth=new Date();selectedDate=today();refreshAppt()">Today</button></div>
        <div class="calendar">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<div class="cal-day-name">${x}</div>`).join('')}${cells}</div>
        <div class="legend"><span><i class="s-Scheduled"></i>Scheduled</span><span><i class="s-Completed"></i>Completed</span><span><i class="s-Cancelled"></i>Cancelled</span><span><i class="closed-key"></i>Clinic closed</span></div>
      </div>
      <div class="panel day-panel"><h3>${dateLabel(selectedDate)}</h3><p class="muted-small" style="margin:-8px 0 12px">${weekday(selectedDate)} · ${list.filter(a => a.date === selectedDate).length} appointment(s)</p><div class="day-list">${dailyList()}</div></div>
    </div>`;
}
function dailyList() {
  const a = filteredAppointments().filter(x => x.date === selectedDate);
  if (!a.length) return '<div class="empty">No appointments for this date.</div>';
  return a.map(x => `<div class="appt-card s-${x.status}"><div class="time"><span>${timeLabel(x.time)}</span>${statusPill(x.status)}</div><h4>${esc(x.patientName)}</h4><p>${esc(x.service)} · ${esc(x.doctor)}</p>
    <div class="actions" style="margin-top:10px"><button class="btn secondary small" onclick="viewAppointment('${x.id}')">View</button>${roleScreens().appointmentCardAction(x)}</div></div>`).join('');
}
function appointmentTable(arr, readOnly = false, returnPatientId = null) {
  if (!arr.length) return '<div class="empty">No appointment records found.</div>';
  return `<div class="table-wrap"><table><thead><tr><th>Date &amp; time</th><th>Patient ID</th><th>Patient name</th><th>Service</th><th>Doctor</th><th>Status</th><th>Actions</th></tr></thead><tbody>${arr.map(a => `<tr class="click" onclick="viewAppointment('${a.id}',${returnPatientId ? `'${returnPatientId}'` : 'null'})"><td>${dateLabel(a.date)}<br><span class="muted-small">${timeLabel(a.time)}</span></td><td><b>${esc(a.patientId)}</b></td><td><div class="who"><span class="av">${esc(a.patientName.split(' ').map(w => w[0]).join('').slice(0, 2))}</span><b>${esc(a.patientName)}</b></div></td><td>${esc(a.service)}${a.source === 'Automatic follow-up' ? '<br><span class="muted-small">Auto follow-up</span>' : ''}</td><td>${esc(a.doctor)}</td><td>${statusPill(a.status)}</td><td onclick="event.stopPropagation()"><button class="text-btn" onclick="viewAppointment('${a.id}',${returnPatientId ? `'${returnPatientId}'` : 'null'})">View</button>${readOnly ? '' : roleScreens().appointmentRowAction(a)}</td></tr>`).join('')}</tbody></table></div>`;
}
function selectDate(d) { selectedDate = d; refreshAppt(); }
function changeMonth(n) { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + n, 1); refreshAppt(); }

/* ---- view / manage appointment ---- */
