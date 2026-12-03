/* Pop-up: Patient file (information → visit summary → history → loyalty) */
/* Patient file: information → visit summary → appointment & treatment HISTORY → loyalty */
function viewPatient(id) {
  const p = db.patients.find(x => x.id === id), st = patientStats(p), g = p.guardian;
  showModal('Patient file · ' + p.id, `<h3 class="sub">Patient information</h3>
    <div class="detail-list"><span>Patient ID</span><b>${p.id}</b><span>Patient name</span><b>${esc(p.name)}</b><span>Birthday / Age</span><b>${dateLabel(p.birthday)} · ${age(p.birthday)} years old</b><span>Address</span><b>${esc(p.address || '—')}</b><span>Occupation</span><b>${esc(p.occupation || '—')}</b><span>Civil status</span><b>${esc(p.civil || '—')}</b><span>Phone number</span><b>${esc(p.phone)}</b><span>Registered</span><b>${dateLabel(p.registered)}</b>${g ? `<span>Parent / guardian</span><b>${esc(g.name)} (${esc(g.relationship)}) · ${esc(g.phone)}${g.consent ? ' · consent given' : ''}</b>` : ''}</div>
    <h3 class="sub">Visit summary</h3>
    <div class="mini-stats"><div><strong>${st.completed.length}</strong><span>Completed visits</span></div><div><strong>${st.upcoming.length}</strong><span>Upcoming</span></div><div><strong>${st.cancelled}</strong><span>Cancelled</span></div><div><strong>${st.noshow}</strong><span>of which no-show</span></div></div>
    <div class="detail-list" style="margin-top:12px"><span>Last visit</span><b>${st.last ? dateLabel(st.last.date) : 'No completed visits yet'}</b><span>Last service</span><b>${st.last ? esc(st.last.service) : '—'}</b></div>
    <h3 class="sub">Complete appointment &amp; treatment history <span class="muted-small">(${st.all.length} record${st.all.length === 1 ? '' : 's'}, newest first)</span></h3>${appointmentTable(st.all, true, id)}
    <h3 class="sub">Loyalty visit count</h3>${loyaltyBlock(p)}`,
    roleScreens().patientFileFooter(id), 'wide');
}
