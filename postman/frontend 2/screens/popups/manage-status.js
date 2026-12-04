/* Pop-up: Manage status — Owner only (Scheduled → Completed or Cancelled) */
/* Manage status: Scheduled → Completed or Cancelled. Cancellation requires a reason. */
function manageAppointment(id) {
  if (!isOwner()) return;
  const a = db.appointments.find(x => x.id === id);
  if (isLocked(a)) { toast('This appointment is locked and cannot be edited.', 'err'); return; }
  showModal('Manage status', `
    <div class="detail-list" style="margin-bottom:14px"><span>Patient ID</span><b>${esc(a.patientId)}</b><span>Patient name</span><b>${esc(a.patientName)}</b><span>Appointment</span><b>${dateLabel(a.date)} · ${timeLabel(a.time)} · ${esc(a.service)}</b><span>Current status</span><b>${statusPill(a.status)}</b></div>
    <div class="field"><label>Change status to</label><select id="newStatus" onchange="statusChanged('${id}')">${STATUS_GROUPS.map(s => `<option ${a.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    <div class="field" id="cancelKindWrap" style="display:none"><label>Cancellation reason *</label><select id="cancelReason"><option value="">Select reason</option><option>Patient requested cancellation</option><option>Clinic rescheduled</option><option>No-show</option><option>Other</option></select></div>
    <div class="notice" id="statusHint"></div>`,
    `<button class="btn" onclick="saveStatus('${id}')">Save status</button>`);
  statusChanged(id);
}
function statusChanged(id) {
  const s = document.getElementById('newStatus').value;
  document.getElementById('cancelKindWrap').style.display = s === 'Cancelled' ? 'block' : 'none';

  document.getElementById('statusHint').textContent = {
    Scheduled: 'Scheduled = the appointment is on the calendar.',
    Completed: 'Completed is final and counts toward loyalty rewards.',
    Cancelled: 'Cancelled is final and requires a cancellation reason. Cancelled and No-show appointments do not count toward or reset loyalty progress.'
  }[s];
}
function saveStatus(id) {
  const a = db.appointments.find(x => x.id === id), pick = document.getElementById('newStatus').value;
  if(!confirm('Confirm this appointment status change?')) return;
  const status = pick;
  if (isLocked(a)) { alert('This appointment is locked and cannot be edited.'); return; }
  if (status === a.status) { closeModal(); return; }
  const reason = status === 'Cancelled' ? document.getElementById('cancelReason')?.value : '';
  if (status === 'Cancelled' && !reason) { alert('Please select a cancellation reason.'); return; }
  const was = a.status; a.status = status; if (status === 'Cancelled') a.cancellationReason = reason; else delete a.cancellationReason;
  save(); log('Updated appointment status', `${a.id} · ${a.patientName} (${a.patientId})`, 'Status: ' + was, 'Status: ' + status + (reason ? ' · Reason: ' + reason : ''));
  closeModal(); renderPage(); toast(`Status updated to ${status}.`, 'ok');
}
