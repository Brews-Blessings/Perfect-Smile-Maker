/* Receptionist › Settings › Appointment Settings — view only. */
SCREENS.receptionist.settings.rules = {
  title: 'Appointment Settings',
  subtitle: 'View the booking rules.',
  render: () => `<div class="panel">${rulesViewPanel()}</div>`
};

function rulesViewPanel() {
  const s = db.settings;
  return `<h3>Appointment settings</h3><p>Bookings may be made up to <b>${s.bookingDays} days</b> in advance.</p><p>Bookings must be made at least <b>${s.cutoff} hours</b> before the appointment time.</p><p>Cancellation deadline: <b>${s.cancelHours} hours</b> before the appointment.</p>
  <div class="notice" style="margin-top:16px"><b>Status rules:</b> Scheduled → Completed or Cancelled. No-show is recorded under Cancelled. Completed and Cancelled are final and cannot be edited. A cancellation reason is selected when cancelling.</div>`;
}
