/* Receptionist › Settings › Clinic Schedule — view only. */
SCREENS.receptionist.settings.schedule = {
  title: 'Clinic Schedule',
  subtitle: 'View clinic hours and operating days.',
  render: () => `<div class="panel">${scheduleViewPanel()}</div>`
};

function scheduleViewPanel() {
  const s = db.settings;
  return `<h3>Clinic schedule</h3><p>Operating hours: <b>${timeLabel(s.open)} – ${timeLabel(s.close)}</b></p><p>Available days: <b>${s.days.join(', ')}</b></p><p>Data retention setting: <b>${s.retentionYears} years</b></p>`;
}
