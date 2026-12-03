/* Pop-up: Add / Edit service (Owner only) */
const serviceText = s => `${s.name} · ${s.active ? 'Active' : 'Inactive'}`;
function editService(id) {
  if (!isOwner()) return;
  const s = id ? db.services.find(x => x.id === id) : { name: '' };
  showModal(id ? 'Edit service' : 'Add service', `<form id="serviceForm" onsubmit="saveService(event,'${id || ''}')"><div class="field"><label>Service name *</label><input id="svcName" required value="${esc(s.name)}"></div></form>`, '<button class="btn" form="serviceForm">Save service</button>');
}
function saveService(e, id) {
  e.preventDefault();
  if(!confirm('Save these service changes?')) return; if (!isOwner()) return;
  const s = id ? db.services.find(x => x.id === id) : { id: 'S-' + String(db.services.length + 1).padStart(3, '0'), active: true }, before = id ? serviceText(s) : '';
  s.name = document.getElementById('svcName').value.trim(); delete s.minAge; delete s.duration; delete s.followUpDays;
  if (!id) db.services.push(s); save(); log(id ? 'Edited service' : 'Added service', s.name, before, serviceText(s)); closeModal(); renderPage();
}
