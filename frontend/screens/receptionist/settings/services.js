/* Receptionist › Settings › Services — view active services only. */
SCREENS.receptionist.settings.services = {
  title: 'Services',
  subtitle: 'View active clinic services.',
  render: () => `<div class="panel">${servicesViewPanel()}</div>`
};

function servicesViewPanel() {
  const popular = Object.entries(db.appointments.reduce((o,a)=>(o[a.service]=(o[a.service]||0)+1,o),{})).sort((a,b)=>b[1]-a[1]).slice(0,3);
  return `<div class="panel" style="margin-bottom:16px"><div class="card-head"><h3>Most-used services</h3><span class="muted-small">Ranked by appointment count</span></div><div class="popular-services">${popular.map(([n,c])=>`<span class="tag">${esc(n)} · <b>${c}</b></span>`).join('') || 'No service usage yet'}</div></div><div class="section-title" style="margin-top:0"><h3>Service management</h3></div><p class="muted-small">Reception can view active services only.</p><div class="table-wrap"><table><thead><tr><th>Service ID</th><th>Service Name</th><th>Status</th></tr></thead><tbody>${db.services.filter(s => s.active).slice().sort((a,b)=>a.name.localeCompare(b.name)).map(s => `<tr><td><b>${serviceCode(s.id)}</b></td><td><b>${esc(s.name)}</b></td><td>${s.active ? 'Active' : 'Inactive'}</td></tr>`).join('')}</tbody></table></div>`;
}
