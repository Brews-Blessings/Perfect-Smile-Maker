/* ---- modal ---- */
let modalHistory = [];
function showModal(title, body, foot = '', size = '', backAction = null) {
  closeModal();
  window.modalBackAction = backAction;
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-backdrop" id="modalBackdrop"><div class="modal ${size}" role="dialog" aria-modal="true"><div class="modal-head"><div class="modal-head-leading">${backAction ? '<button type="button" class="modal-back-btn modal-back-icon" onclick="const fn=window.modalBackAction;closeModal();if(fn)fn()" aria-label="Back to previous view" title="Back"><span>←</span></button>' : ''}<h2>${title}</h2></div><button type="button" class="modal-close-btn" onclick="closeModal()" aria-label="Close">✕</button></div><div class="modal-body">${body}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ''}</div></div>`);
}
function closeModal() { document.getElementById('modalBackdrop')?.remove(); }

function confirmAction(message, onYes, title='Confirm changes') { showModal(title, `<p>${message}</p>`, `<button class="btn" onclick="(${onYes.toString()})()">Confirm</button>`); }
