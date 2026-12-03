/* Owner › Settings › Services — add, edit, activate / deactivate. */
SCREENS.owner.settings.services = {
  title: 'Services',
  subtitle: 'Manage the clinic service catalogue.',
  render: () => `<div class="panel">${servicesPanel()}</div>`
};

function servicesPanel() {
  const popular = Object.entries(db.appointments.reduce((o,a)=>(o[a.service]=(o[a.service]||0)+1,o),{})).sort((a,b)=>b[1]-a[1]).slice(0,3);
  return `<div class="panel" style="margin-bottom:16px"><div class="card-head"><h3>Most-used services</h3><span class="muted-small">Ranked by appointment count</span></div><div class="popular-services">${popular.map(([n,c])=>`<span class="tag">${esc(n)} · <b>${c}</b></span>`).join('') || 'No service usage yet'}</div></div><div class="section-title" style="margin-top:0"><h3>Service management</h3><button class="btn" onclick="editService()">${icon('plus', 16)} Add Service</button></div><div class="table-wrap"><table><thead><tr><th>Service ID</th><th>Service Name</th><th>Status</th><th>Actions</th></tr></thead><tbody>${db.services.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(s => `<tr><td><b>${serviceCode(s.id)}</b></td><td><b>${esc(s.name)}</b></td><td>${s.active ? 'Active' : 'Inactive'}</td><td><button class="text-btn" onclick="editService('${s.id}')">Edit</button><button class="text-btn red" onclick="toggleService('${s.id}')">${s.active ? 'Deactivate' : 'Activate'}</button></td></tr>`).join('')}</tbody></table></div>`;
}
async function toggleService(id) {
  if (!isOwner() || !confirm('Confirm changing this service status?')) return;
  const s = db.services.find(x => String(x.id) === String(id)), was = s.active;
  try {
    await ServicesAPI.setStatus(id, !was); await loadServices();
    log(!was ? 'Activated service' : 'Deactivated service', s.name, 'Status: ' + (was ? 'Active' : 'Inactive'), 'Status: ' + (!was ? 'Active' : 'Inactive')); renderPage();
  } catch (err) { alert(err.message); }
}
