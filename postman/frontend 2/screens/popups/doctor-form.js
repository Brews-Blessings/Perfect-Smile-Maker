/* Pop-up: Add / Edit doctor (Owner only). Saves through the API (js/core/api.js). */
const doctorText = d => `${d.name} · ${d.phone || '—'} · ${d.email || '—'}`;
function editDoctor(id) {
  if (!isOwner()) return;
  const d = id ? db.doctors.find(x => String(x.id) === String(id)) : { name: '', phone: '', email: '' };
  showModal(id ? 'Edit doctor' : 'Add doctor', `<form id="doctorForm" onsubmit="saveDoctor(event,'${id || ''}')">
    <div class="field"><label>Doctor name *</label><input id="docName" required value="${esc(d.name)}"></div>
    <div class="field"><label>Phone number <span class="muted-small">(11 digits)</span></label><input id="docPhone" ${PHONE_ATTR} value="${esc(d.phone || '')}"></div>
    <div class="field"><label>Email</label><input id="docEmail" type="email" value="${esc(d.email || '')}"></div></form>`, '<button class="btn" form="doctorForm">Save doctor</button>');
}
async function saveDoctor(e, id) {
  e.preventDefault(); if (!isOwner()) return;
  if (!confirm('Save these doctor details?')) return;
  const phone = document.getElementById('docPhone').value.trim();
  if (phone && !phoneOk(phone)) { alert(PHONE_MSG); return; }
  const body = { name: document.getElementById('docName').value.trim(), phone, email: document.getElementById('docEmail').value.trim() };
  const old = id ? db.doctors.find(x => String(x.id) === String(id)) : null, before = old ? doctorText(old) : '';
  try {
    if (id) await DoctorsAPI.update(id, body); else await DoctorsAPI.create(body);
    await loadDoctors();
    log(id ? 'Edited doctor' : 'Added doctor', body.name, before, doctorText(body)); closeModal(); renderPage();
  } catch (err) { alert(err.message); }
}
