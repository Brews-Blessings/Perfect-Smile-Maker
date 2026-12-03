/* Pop-up: Edit patient information (Owner only) + the "what was edited" result pop-up */
const PATIENT_FIELDS = { name: 'Full name', birthday: 'Birthday', address: 'Address', occupation: 'Occupation', civil: 'Civil status', phone: 'Phone number', guardian: 'Parent / guardian' };
const guardianText = g => g ? `${g.name} (${g.relationship}) ${g.phone}${g.consent ? ' · consent given' : ''}` : '';
/* Edit form — no Cancel button (the X closes it). */
function editPatient(id) {
  if (!isOwner()) return;
  const p = db.patients.find(x => x.id === id);
  showModal('Edit patient information', `<form id="patientEdit" onsubmit="savePatientEdit(event,'${id}')"><div class="form-grid">
    <div class="field"><label>Patient ID</label><input value="${p.id}" disabled></div>
    <div class="field"><label>Full name (locked by default)</label><input id="editName" value="${esc(p.name)}" disabled><button type="button" class="btn secondary small" style="align-self:flex-start" onclick="document.getElementById('editName').disabled=false;document.getElementById('editName').focus()">Edit name</button></div>
    <div class="field"><label>Birthday</label><input id="editBirthday" type="date" max="${latestBirthday()}" value="${p.birthday}" required onchange="toggleGuardian('editBirthday')"><span class="muted-small">A parent or guardian is required for patients under 18.</span></div>
    <div class="wide">${guardianBlock(p.guardian)}</div>
    <div class="field wide"><label>Address</label><input id="editAddress" value="${esc(p.address || '')}"></div>
    <div class="field"><label>Occupation</label><input id="editOccupation" value="${esc(p.occupation || '')}"></div>
    <div class="field"><label>Civil status</label><select id="editCivil">${['Single', 'Married', 'Widowed', 'Separated'].map(x => `<option ${p.civil === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
    <div class="field"><label>Phone number *</label><input id="editPhone" required ${PHONE_ATTR} value="${esc(p.phone)}"></div></div></form>`,
    '<button class="btn" form="patientEdit">Save changes</button>', 'wide', () => viewPatient(id));
  toggleGuardian('editBirthday');
}
function savePatientEdit(e, id) {
  e.preventDefault(); const p = db.patients.find(x => x.id === id), v = k => document.getElementById(k).value;
  const bIssue = birthdayIssue(v('editBirthday')); if (age(v('editBirthday')) < 3) { alert('The minimum patient age is 3 years old.'); return; } if(!confirm('Save the patient information changes?')) return; if (bIssue) { alert(bIssue); return; }
  if (!phoneOk(v('editPhone'))) { alert(PHONE_MSG); return; }
  const minor = age(v('editBirthday')) < ADULT_AGE, g = minor ? readGuardian() : null;
  if (g && !phoneOk(g.phone)) { alert(PHONE_MSG); return; }
  const before = { name: p.name, birthday: p.birthday, address: p.address || '', occupation: p.occupation || '', civil: p.civil || '', phone: p.phone, guardian: guardianText(p.guardian) };
  const after = { name: v('editName').trim(), birthday: v('editBirthday'), address: v('editAddress').trim(), occupation: v('editOccupation').trim(), civil: v('editCivil'), phone: v('editPhone').trim(), guardian: guardianText(g) };
  const ch = changesOf(before, after, PATIENT_FIELDS);
  if (!ch.length) { closeModal(); toast('No changes were made.'); return; }
  Object.assign(p, { name: after.name, birthday: after.birthday, address: after.address, occupation: after.occupation, civil: after.civil, phone: after.phone });
  if (g) p.guardian = g; else delete p.guardian;
  db.appointments.filter(a => a.patientId === id).forEach(a => a.patientName = p.name);
  save(); log('Edited patient record', `${id} ${p.name}`, changeText(ch, 'from'), changeText(ch, 'to')); closeModal(); renderPage();
  /* pop-up that tells the user exactly what was edited */
  showModal('Patient information updated', `<p><b>${esc(p.name)}</b> (${p.id}) — the following ${ch.length === 1 ? 'field was' : 'fields were'} edited:</p>
    <div class="table-wrap"><table><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>${ch.map(c => `<tr><td><b>${esc(c.label)}</b></td><td>${esc(c.from || '—')}</td><td>${esc(c.to || '—')}</td></tr>`).join('')}</tbody></table></div>`, '', 'small');
}
