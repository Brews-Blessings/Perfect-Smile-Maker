/* Receptionist › Settings › Doctors — view only. */
SCREENS.receptionist.settings.doctors = {
  title: 'Doctors',
  subtitle: 'View doctor profiles.',
  render: () => `<div class="panel">${doctorsViewPanel()}</div>`
};

function doctorsViewPanel() {
  return `<div class="section-title" style="margin-top:0"><h3>Doctor management</h3></div><p class="muted-small">Reception can view doctor profiles only.</p><div class="table-wrap"><table><thead><tr><th>Photo</th><th>Doctor ID</th><th>Doctor name</th><th>Phone number</th><th>Email</th><th>Availability</th></tr></thead><tbody>${db.doctors.map(d => `<tr><td>${doctorPhoto(d)}</td><td><b>${esc(d.id)}</b></td><td><b>${esc(d.name)}</b></td><td>${esc(d.phone || '—')}</td><td>${esc(d.email || '—')}</td><td>${d.active ? 'Active' : 'Inactive'}</td></tr>`).join('')}</tbody></table></div>`;
}
