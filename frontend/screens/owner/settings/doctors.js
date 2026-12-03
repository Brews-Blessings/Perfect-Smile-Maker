/* Owner › Settings › Doctors — add, edit, activate / deactivate. */
SCREENS.owner.settings.doctors = {
  title: 'Doctors',
  subtitle: 'Add doctors and set who is available for appointments.',
  render: () => `<div class="panel">${doctorsPanel()}</div>`
};

function doctorsPanel() {
  return `<div class="section-title" style="margin-top:0"><h3>Doctor management</h3><button class="btn" onclick="editDoctor()">${icon('plus', 16)} Add Doctor</button></div><div class="table-wrap"><table><thead><tr><th>Photo</th><th>Doctor ID</th><th>Doctor name</th><th>Phone number</th><th>Email</th><th>Availability</th><th>Actions</th></tr></thead><tbody>${db.doctors.map(d => `<tr><td>${doctorPhoto(d)}</td><td><b>${esc(d.id)}</b></td><td><b>${esc(d.name)}</b></td><td>${esc(d.phone || '—')}</td><td>${esc(d.email || '—')}</td><td>${d.active ? 'Active' : 'Inactive'}</td><td><button class="text-btn" onclick="editDoctor('${d.id}')">Edit</button><button class="text-btn red" onclick="toggleDoctor('${d.id}')">${d.active ? 'Deactivate' : 'Activate'}</button></td></tr>`).join('')}</tbody></table></div>`;
}
function toggleDoctor(id) { if (!isOwner() || !confirm('Confirm changing this doctor’s availability?')) return; const d = db.doctors.find(x => x.id === id), was = d.active; d.active = !d.active; save(); log(d.active ? 'Activated doctor' : 'Deactivated doctor', d.name, 'Availability: ' + (was ? 'Active' : 'Inactive'), 'Availability: ' + (d.active ? 'Active' : 'Inactive')); renderPage(); }
