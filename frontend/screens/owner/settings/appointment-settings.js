/* Owner › Settings › Appointment Settings — booking window, notice period, cancellation deadline. */
SCREENS.owner.settings.rules = {
  title: 'Appointment Settings',
  subtitle: 'Booking window, notice period and cancellation deadline.',
  render: () => `<div class="panel">${rulesPanel()}</div>`
};

function rulesPanel() {
  const s = db.settings;
  return `<h3>Appointment settings</h3><div class="form-grid"><div class="field"><label>Booking window (days in advance)</label><input type="number" id="bookingDays" min="1" value="${s.bookingDays}"></div><div class="field"><label>Booking notice (hours before appointment)</label><input type="number" id="cutoff" min="0" value="${s.cutoff}"></div><div class="field"><label>Cancellation deadline (hours before appointment)</label><input type="number" id="cancelHours" min="0" value="${s.cancelHours}"></div></div><button class="btn" onclick="saveRules()">Save appointment settings</button>
  <div class="notice" style="margin-top:16px"><b>Status rules:</b> Scheduled → Completed or Cancelled. No-show is recorded under Cancelled. Completed and Cancelled are final and cannot be edited. A cancellation reason is selected when cancelling.</div>`;
}
const rulesText = s => `Booking window ${s.bookingDays} days · Notice ${s.cutoff} hours · Cancellation deadline ${s.cancelHours} hours`;
async function saveRules() {
  if (!confirm('Save the appointment settings changes?')) return;
  if (!isOwner()) return;

  const s = db.settings;
  const bookingDays = Number(document.getElementById('bookingDays').value);
  const cutoff = Number(document.getElementById('cutoff').value);
  const cancelHours = Number(document.getElementById('cancelHours').value);

  if (!Number.isInteger(bookingDays) || bookingDays < 1) {
    alert('The booking window must be at least 1 day.');
    return;
  }

  if (!Number.isFinite(cutoff) || cutoff < 0 ||
      !Number.isFinite(cancelHours) || cancelHours < 0) {
    alert('Notice period and cancellation deadline cannot be negative.');
    return;
  }

  const updatedSettings = {
    ...s,
    bookingDays,
    cutoff,
    cancelHours
  };

  try {
    await updateSettingsOnServer(updatedSettings);
    renderPage();
    toast('Appointment settings saved.', 'ok');
  } catch (err) {
    alert('Unable to save appointment settings. ' + err.message);
  }
}
