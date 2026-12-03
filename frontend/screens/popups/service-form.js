/* Pop-up: Add / Edit service (Owner only). Saves through the API (js/core/api.js). */
const serviceText = s => `${s.name} · ${s.active ? 'Active' : 'Inactive'}`;
function editService(id) {
  if (!isOwner()) return;
  const s = id ? db.services.find(x => String(x.id) === String(id)) : { name: '' };
  showModal(id ? 'Edit service' : 'Add service', `<form id="serviceForm" onsubmit="saveService(event,'${id || ''}')"><div class="field"><label>Service name *</label><input id="svcName" required value="${esc(s.name)}"></div></form>`, '<button class="btn" form="serviceForm">Save service</button>');
}
async function saveService(e, id) {
  e.preventDefault();
  if (!confirm('Save these service changes?')) return; if (!isOwner()) return;
  const body = { name: document.getElementById('svcName').value.trim() };
  const old = id ? db.services.find(x => String(x.id) === String(id)) : null, before = old ? serviceText(old) : '';
  try {
    if (id) await ServicesAPI.update(id, body); else await ServicesAPI.create(body);
    await loadServices();
    const now = db.services.find(x => x.name === body.name);
    log(id ? 'Edited service' : 'Added service', body.name, before, serviceText(now || { name: body.name, active: true })); closeModal(); renderPage();
  } catch (err) { alert(err.message); }
}
