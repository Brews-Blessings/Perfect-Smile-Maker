/* Owner › Settings › Clinic Schedule — opening / closing time, open days, data-retention period. */
SCREENS.owner.settings.schedule = {
  title: 'Clinic Schedule',
  subtitle: 'Set opening hours, operating days and the data-retention period.',
  render: () => `<div class="panel">${schedulePanel()}</div>`
};

function schedulePanel() {
  const s = db.settings;
  return `<h3>Clinic schedule</h3><div class="form-grid"><div class="field"><label>Opening time</label><input type="time" id="openTime" value="${s.open}" required></div><div class="field"><label>Closing time</label><input type="time" id="closeTime" value="${s.close}" required></div><div class="field"><label>Data retention period (years)</label><input type="number" id="retention" min="1" value="${s.retentionYears}"></div><div class="field wide"><label>Available days</label><div class="actions">${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(d => `<label class="check"><input type="checkbox" class="dayCheck" value="${d}" ${s.days.includes(d) ? 'checked' : ''}> ${d}</label>`).join('')}</div></div></div><button class="btn" onclick="saveSchedule()">Save clinic schedule</button>`;
}
const scheduleText = s => `Open ${timeLabel(s.open)} – ${timeLabel(s.close)} · Days: ${s.days.join(', ') || 'none'} · Retention: ${s.retentionYears} years`;
function saveSchedule() {
  if(!confirm('Save the clinic schedule changes?')) return;
  if (!isOwner()) return;
  const s = db.settings, open = document.getElementById('openTime').value, close = document.getElementById('closeTime').value;
  if (!open || !close) { alert('Please enter the opening and closing time.'); return; }
  if (open >= close) { alert('The opening time must be earlier than the closing time.'); return; }
  const before = scheduleText(s);
  s.open = open; s.close = close; s.retentionYears = +document.getElementById('retention').value || s.retentionYears; s.days = [...document.querySelectorAll('.dayCheck:checked')].map(x => x.value);
  save(); log('Updated clinic schedule', 'Clinic hours, operating days or retention period', before, scheduleText(s)); renderPage(); toast('Clinic schedule saved.', 'ok');
}
