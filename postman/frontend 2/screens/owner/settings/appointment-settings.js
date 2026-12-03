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
function saveRules() {
  if(!confirm('Save the appointment settings changes?')) return;
  if (!isOwner()) return;
  const s = db.settings, before = rulesText(s);
  s.bookingDays = Math.max(1, +document.getElementById('bookingDays').value || s.bookingDays); s.cutoff = Math.max(0, +document.getElementById('cutoff').value); s.cancelHours = Math.max(0, +document.getElementById('cancelHours').value || 0);
  save(); log('Updated appointment settings', 'Booking window, notice or minimum patient age', before, rulesText(s)); renderPage(); toast('Appointment settings saved.', 'ok');
}
