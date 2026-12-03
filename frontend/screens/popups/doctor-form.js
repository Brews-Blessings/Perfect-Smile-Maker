/* Pop-up: Add / Edit doctor (Owner only) */
const doctorText = d => `${d.name} · ${d.phone || '—'} · ${d.email || '—'}`;
function editDoctor(id) {
  if (!isOwner()) return;
  const d = id ? db.doctors.find(x => x.id === id) : { name: '', phone: '', email: '' };
  showModal(id ? 'Edit doctor' : 'Add doctor', `<form id="doctorForm" onsubmit="saveDoctor(event,'${id || ''}')">
    <div class="field"><label>Doctor name *</label><input id="docName" required value="${esc(d.name)}"></div><div class="field wide"><label>Doctor image / profile photo</label><input id="docImage" type="file" accept="image/*" onchange="previewDoctorImage(event)"><img id="doctorImagePreview" class="doctor-preview" src="${d.image||''}" style="${d.image?'':'display:none'}" alt="Doctor preview"></div>
    <div class="field"><label>Phone number <span class="muted-small">(11 digits)</span></label><input id="docPhone" ${PHONE_ATTR} value="${esc(d.phone || '')}"></div>
    <div class="field"><label>Email</label><input id="docEmail" type="email" value="${esc(d.email || '')}"></div></form>`, '<button class="btn" form="doctorForm">Save doctor</button>');
}
function previewDoctorImage(e){const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{document.getElementById('doctorImagePreview').src=r.result;document.getElementById('doctorImagePreview').style.display='block';};r.readAsDataURL(f);}
function saveDoctor(e, id) {
  e.preventDefault(); if (!isOwner()) return;
  if(!confirm('Save these doctor details?')) return;
  const phone = document.getElementById('docPhone').value.trim();
  if (phone && !phoneOk(phone)) { alert(PHONE_MSG); return; }
  const d = id ? db.doctors.find(x => x.id === id) : { id: 'D-' + String(db.doctors.length + 1).padStart(3, '0'), active: true }, before = id ? doctorText(d) : '';
  d.name = document.getElementById('docName').value.trim(); d.image = document.getElementById('doctorImagePreview')?.src || d.image || ''; delete d.specializations; delete d.specialization; d.phone = phone; d.email = document.getElementById('docEmail').value.trim();
  if (!id) db.doctors.push(d); save(); log(id ? 'Edited doctor' : 'Added doctor', d.name, before, doctorText(d)); closeModal(); renderPage();
}
