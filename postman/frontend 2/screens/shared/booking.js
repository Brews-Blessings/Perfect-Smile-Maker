/* ==========================================================================
   Booking form (used by Owner "Booking Management" and Receptionist "Walk-in Patient")
   ========================================================================== */
/* Booking page shell. The title / intro text comes from the role's own screen file:
   Owner → "Booking Management" (screens/owner/booking-management.js)
   Receptionist → "Walk-in Patient" (screens/receptionist/walk-in-patient.js) */
function bookingPage(title, sub, walkin) {
  bookingPatientId = null; window._slotNote = '';
  return pageHead(title, sub) +
    `<div class="notice" style="margin-bottom:16px">Search for an existing patient first — their <b>last visit and last service</b> appear in the form. </div><div class="panel">${bookingForm(walkin)}</div>`;
}
function guardianBlock(g = {}) {
  return `<div id="guardianBlock" class="guardian" style="display:none"><div class="guardian-head"><b>Parent / guardian information</b><span>Required — the patient is under ${ADULT_AGE}.</span></div>
    <div class="form-grid"><div class="field"><label>Guardian full name *</label><input id="gName" value="${esc(g.name || '')}"></div>
    <div class="field"><label>Relationship *</label><select id="gRel">${['Mother', 'Father', 'Legal guardian', 'Grandparent', 'Other relative'].map(r => `<option ${g.relationship === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
    <div class="field"><label>Guardian phone number * <span class="muted-small">(11 digits)</span></label><input id="gPhone" ${PHONE_ATTR} value="${esc(g.phone || '')}"></div>
    <div class="field"><label>&nbsp;</label><label class="check"><input type="checkbox" id="gConsent" ${g.consent ? 'checked' : ''}> Guardian consents to treatment *</label></div></div></div>`;
}
function toggleGuardian(bid) {
  const b = document.getElementById(bid).value, show = !!b && age(b) < ADULT_AGE, blk = document.getElementById('guardianBlock');
  if (!blk) return; blk.style.display = show ? 'block' : 'none';
  blk.querySelectorAll('input:not([type=checkbox]),select').forEach(el => el.required = show);
  document.getElementById('gConsent').required = show;
}
function readGuardian() { return { name: document.getElementById('gName').value.trim(), relationship: document.getElementById('gRel').value, phone: document.getElementById('gPhone').value.trim(), consent: document.getElementById('gConsent').checked }; }
/* Field order follows the clinic data design (ERD):
   PATIENT  full name · birthday · address · occupation · civil status · phone number
   APPOINTMENT  doctor · service (procedure) · date & time · created by */
function doctorField() {
  const active = activeDoctors();
  if (!active.length) return `<div class="notice warn">No active doctors are available. ${roleScreens().noDoctorHelp} Booking is unavailable until a doctor is active.</div><input id="aDoctor" type="hidden" value=""><button class="btn" disabled>Booking unavailable</button>`;
  if (active.length === 1) return `<input id="aDoctor" value="${esc(active[0].name)}" disabled><input type="hidden" id="aDoctorValue" value="${esc(active[0].name)}">`;
  return `<select id="aDoctor" required onchange="updateTimes()">${active.map(d => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join('')}</select>`;
}
function bookingForm(walkin) {
  const bookingBlocked = activeDoctors().length === 0;
  return `<form id="appointmentForm" onsubmit="saveAppointment(event,${!!walkin})"><div class="form-grid">
    <div class="field wide"><label>Find existing patient by name or ID</label><input id="patientLookup" list="patientOptions" placeholder="Start typing a name or patient ID…" oninput="lookupPatient()" autocomplete="off"><datalist id="patientOptions">${db.patients.map(p => `<option value="${esc(p.id + ' — ' + p.name)}"></option>`).join('')}</datalist><div class="muted-small">Pick a patient to load their details and last visit. Leave empty to register a new patient.</div></div>
    <div class="wide" id="historyCard"></div>
    <h3 class="sub wide">Patient information</h3>
    <div class="field wide"><label>Full name *</label><input id="pName" required></div>
    <div class="field"><label>Birthday *</label><input id="pBirthday" type="date" max="${latestBirthday()}" required onchange="validateBookingBirthday();toggleGuardian('pBirthday')"></div>
    <div class="wide">${guardianBlock()}</div>
    <div class="field wide"><label>Address</label><input id="pAddress"></div>
    <div class="field"><label>Occupation</label><input id="pOccupation"></div>
    <div class="field"><label>Civil status</label><select id="pCivil"><option>Single</option><option>Married</option><option>Widowed</option><option>Separated</option></select></div>
    <div class="field"><label>Phone number * <span class="muted-small">(11 digits)</span></label><input id="pPhone" required ${PHONE_ATTR} placeholder="09XXXXXXXXX"></div>
    <h3 class="sub wide">Appointment</h3>
    <div class="field"><label>Doctor *</label>${doctorField()}</div>
    <div class="field"><label>Service *</label><select id="aService" required onchange="refreshBookingNotice()"><option value="">Select service</option>${activeServices().map(s => `<option value="${esc(s.name)}">${esc(s.name)}</option>`).join('')}</select><div class="muted-small" id="svcAgeNote">Select a service to see the age it is available for.</div></div>
    <div class="field"><label>Created / managed by</label><input value="${esc(user.name)} (${esc(user.username)})" disabled></div>
    <div class="field"><label>Appointment date *</label><input id="aDate" type="date" min="${today()}" max="${addDays(today(), db.settings.bookingDays)}" required onchange="updateTimes()"></div>
    <div class="field"><label>Preferred time * <span class="muted-small">(${timeLabel(db.settings.open)} – 5:00 PM; 6:00 PM is closing time)</span></label><select id="aTime" required><option value="">Select a date first</option></select></div>
    <div class="field wide"><label>Dental concern / reason for visit *</label><textarea id="aConcern" required placeholder="What would the patient like the dentist to check?"></textarea></div>
    <div class="wide"><div id="bookingNotice" class="notice">Select a date to see available times. Booked times are disabled, and bookings need at least ${db.settings.cutoff} hours' notice.</div></div>
  </div><div class="form-actions"><button type="button" class="btn secondary" onclick="renderPage()">Clear form</button><button class="btn" ${bookingBlocked ? 'disabled' : ''}>Save appointment</button></div></form>`;
}
function validateBookingBirthday() {
  const field = document.getElementById('pBirthday');
  if (!field || !field.value) return true;
  if (field.value > latestBirthday()) {
    alert('Patients must be at least 3 years old. Please choose a birthdate on or before ' + dateLabel(latestBirthday()) + '.');
    field.value = '';
    const guardian = document.getElementById('guardianBlock');
    if (guardian) guardian.style.display = 'none';
    refreshBookingNotice();
    return false;
  }
  return true;
}
function lookupPatient() {
  const val = document.getElementById('patientLookup').value.trim().toLowerCase();
  const p = val && db.patients.find(x => val === x.id.toLowerCase() || val === (x.id + ' — ' + x.name).toLowerCase() || val === x.name.toLowerCase());
  const card = document.getElementById('historyCard');
  if (!p) { if (bookingPatientId) { bookingPatientId = null; card.innerHTML = ''; } return; }
  bookingPatientId = p.id;
  [['pName', p.name], ['pBirthday', p.birthday], ['pPhone', p.phone], ['pAddress', p.address || ''], ['pOccupation', p.occupation || ''], ['pCivil', p.civil || 'Single']].forEach(([id, v]) => document.getElementById(id).value = v);
  document.getElementById('gName').value = p.guardian?.name || ''; document.getElementById('gRel').value = p.guardian?.relationship || 'Mother'; document.getElementById('gPhone').value = p.guardian?.phone || ''; document.getElementById('gConsent').checked = !!p.guardian?.consent;
  toggleGuardian('pBirthday');
  const st = patientStats(p), last = st.last;
  card.innerHTML = `<div class="history-preview"><div class="hp-title">${icon('cal', 16)} Visit history · ${esc(p.name)} (${p.id})</div>
    <div class="history-preview-grid">
      <span>Last visit</span><b>${last ? dateLabel(last.date) : 'No completed visits yet'}</b>
      <span>Last service done</span><b>${last ? esc(last.service) : '—'}</b>
      <span>Dentist</span><b>${last ? esc(last.doctor) : '—'}</b>
      <span>Completed visits</span><b>${st.completed.length}</b>
      <span>Next appointment</span><b>${st.next ? `${dateLabel(st.next.date)} · ${timeLabel(st.next.time)} — ${esc(st.next.service)}${st.next.source === 'Automatic follow-up' ? ' <em>(auto-scheduled)</em>' : ''}` : 'None scheduled'}</b>
    </div>
    ${st.completed.length > 1 ? `<div class="hp-more">Earlier: ${st.completed.slice(1, 4).map(a => `${dateLabel(a.date)} – ${esc(a.service)}`).join(' · ')}</div>` : ''}</div>`;
  refreshBookingNotice(); if (document.getElementById('aDate').value) updateTimes();
}
/* time slot rules: hourly 9 AM–6 PM, booked / past / <2h notice slots disabled */
function slotState(date, t, doctor) {
  const dt = new Date(date + 'T' + t + ':00');
  if (t > '17:00') return 'Clinic closing time';
  if (dt < new Date()) return 'Past';
  if (dt < new Date(Date.now() + db.settings.cutoff * 3600000)) return `Needs ${db.settings.cutoff}h notice`;
  if (db.appointments.some(a => a.date === date && a.time === t && a.doctor === doctor && a.status !== 'Cancelled')) return 'Booked';
  if (bookingPatientId && db.appointments.some(a => a.date === date && a.time === t && a.patientId === bookingPatientId && a.status !== 'Cancelled')) return 'Patient already booked';
  return '';
}
function updateTimes() {
  const date = document.getElementById('aDate').value, sel = document.getElementById('aTime'), doctor = (document.getElementById('aDoctorValue')?.value || document.getElementById('aDoctor').value), keep = sel.value;
  sel.innerHTML = '<option value="">Select preferred time</option>';
  window._slotNote = '';
  if (!date) { sel.innerHTML = '<option value="">Select a date first</option>'; refreshBookingNotice(); return; }
  if (!db.settings.days.includes(weekday(date))) { window._slotNote = `The clinic is closed on ${weekday(date)}s. Please choose another date.`; refreshBookingNotice(); return; }
  let free = 0;
  slotTimes().forEach(t => { const why = slotState(date, t, doctor); if (!why) free++; sel.insertAdjacentHTML('beforeend', `<option value="${t}" ${why ? 'disabled' : ''}>${timeLabel(t)}${why ? ' — ' + why : ''}</option>`); });
  if (keep && !sel.querySelector(`option[value="${keep}"]`)?.disabled) sel.value = keep;
  window._slotNote = free ? '' : 'No times are available on this date. Please choose another date.';
  refreshBookingNotice();
}
/* Services have no per-service age restriction in the approved catalogue. */
function bookingIssue() {
  const b = document.getElementById('pBirthday').value, name = document.getElementById('aService').value, s = db.services.find(x => x.name === name);
  if (b && b > latestBirthday()) return 'Patients must be at least 3 years old to book an appointment.';
  if (s && bookingPatientId) { const dup = patientStats(db.patients.find(p => p.id === bookingPatientId)).upcoming.find(a => a.service === name); if (dup) return `${db.patients.find(p => p.id === bookingPatientId).name} already has ${name} ${dup.source === 'Automatic follow-up' ? 'automatically scheduled' : 'booked'} on ${dateLabel(dup.date)} at ${timeLabel(dup.time)}. No new booking is needed.`; }
  return '';
}
function refreshBookingNotice() {
  const n = document.getElementById('bookingNotice'); if (!n) return;

  const issue = bookingIssue(), msg = issue || window._slotNote;
  n.className = 'notice' + (msg ? ' warn' : '');
  n.textContent = msg || `Booked times are disabled. Bookings need at least ${db.settings.cutoff} hours' notice.`;
}
function saveAppointment(e, walkin) {
  e.preventDefault();
  if(!confirm('Confirm saving this appointment?')) return;
  const v = id => document.getElementById(id).value;
  const name = v('pName').trim(), birthday = v('pBirthday'), phone = v('pPhone').trim(), date = v('aDate'), time = v('aTime'), service = v('aService'), doctor = v('aDoctor'), s = db.services.find(x => x.name === service);
  if (!name || !birthday || !phone || !date || !time || !service || !doctor) return;
  const issue = bookingIssue(); if (issue) { alert(issue); return; }
  if (!phoneOk(phone)) { alert(PHONE_MSG); return; }
  if (!db.settings.days.includes(weekday(date))) { alert('The clinic is closed on the selected day.'); return; }
  const why = slotState(date, time, doctor); if (why) { alert(`That time cannot be booked (${why}). Please pick another time.`); return; }
  if (birthday > latestBirthday()) { alert('The minimum patient age is 3 years old. Please choose a birthdate on or before ' + dateLabel(latestBirthday()) + '.'); return; }
   const minor = age(birthday) < ADULT_AGE, guardian = minor ? readGuardian() : null;
  if (minor && (!guardian.name || !guardian.phone || !guardian.consent)) { alert('Parent/guardian name, phone and consent are required for patients under 18.'); return; }
  if (minor && !phoneOk(guardian.phone)) { alert(PHONE_MSG); return; }
  let patient = bookingPatientId && db.patients.find(p => p.id === bookingPatientId);
  if (!patient) {
    patient = { id: nextPatientId(), name, birthday, phone, address: v('pAddress'), occupation: v('pOccupation'), civil: v('pCivil'), registered: today() };
    db.patients.unshift(patient); log('Created patient record', `${patient.id} ${patient.name}`);
  } else { Object.assign(patient, { birthday, phone, address: v('pAddress'), occupation: v('pOccupation'), civil: v('pCivil') }); }
  if (guardian) patient.guardian = guardian; else delete patient.guardian;
  const ap = { id: 'A-' + Date.now(), patientId: patient.id, patientName: patient.name, date, time, service, doctor, concern: v('aConcern'), status: 'Scheduled', source: walkin ? 'Walk-in' : 'Online Booking', createdBy: user.username };
  db.appointments.push(ap); save(); log('Created appointment', `${ap.id} · ${patient.name} · ${date} ${time}`);
  closeModal(); view = 'appointments'; selectedDate = date; calMonth = new Date(date + 'T00:00:00'); render();
  toast(`Appointment booked for ${patient.name} on ${dateLabel(date)} at ${timeLabel(time)}.`, 'ok');
}
/* bookable time slots: one per hour from the opening time up to the closing time (Settings › Clinic Schedule) */
function slotTimes() {
  const s = db.settings, out = [], a = s.open.split(':'), b = s.close.split(':');
  for (let m = +a[0] * 60 + +a[1]; m <= Math.min(17*60, +b[0] * 60 + +b[1]); m += 60) out.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
  return out;
}
