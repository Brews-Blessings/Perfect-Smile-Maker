/* Receptionist › Settings › Activity Log — their own activity only, filter by date range. */
SCREENS.receptionist.settings.logs = {
  title: 'Activity Log',
  subtitle: 'Your own account activities, with before and after values.',
  render: () => `<div class="panel">${logsViewPanel()}</div>`
};

function logsViewPanel() {
  let logs = db.logs.filter(l => l.user === user.username);
  const dayOf = l => fmt(new Date(l.ts || l.date));
  if (logFrom) logs = logs.filter(l => dayOf(l) >= logFrom);
  if (logTo) logs = logs.filter(l => dayOf(l) <= logTo);
  const cell = v => v ? esc(v) : '<span class="muted-small">—</span>';
  return `<h3>System activity log</h3><p class="muted-small">Your own account activities only</p>
    <div class="filters log-filters"><div class="field"><label>From date</label><input class="control" type="date" value="${logFrom}" max="${logTo || ''}" onchange="logFrom=this.value;renderPage()"></div><div class="field"><label>To date</label><input class="control" type="date" value="${logTo}" min="${logFrom || ''}" onchange="logTo=this.value;renderPage()"></div><div class="field"><label>&nbsp;</label><button class="btn secondary" onclick="logFrom='';logTo='';logRole='all';renderPage()">Reset filters</button></div></div>
    <p class="muted-small">${logs.length} record${logs.length === 1 ? '' : 's'} shown</p>
    <div class="table-wrap"><table><thead><tr><th>Date &amp; time</th><th>User</th><th>Role</th><th>Activity</th><th>Details</th><th>Before</th><th>After</th></tr></thead><tbody>${logs.map(l => `<tr><td>${esc(l.date)}</td><td>${esc(l.user)}</td><td>${esc(l.role)}</td><td>${esc(l.action)}</td><td>${esc(l.detail)}</td><td class="log-ba">${cell(l.before)}</td><td class="log-ba">${cell(l.after)}</td></tr>`).join('') || '<tr><td colspan="7">No activities found for these filters.</td></tr>'}</tbody></table></div>`;
}
