/* Reports › Appointments */
REPORT_MODULES.appointments = {
  title: () => 'Appointments', defaultDrill: 'all',
  subtitle: () => 'Every appointment counted by its appointment date.',
  build(c) {
    const { appts, by, overdue, sel, drill } = c, r = c.r;
    const grp = s => by(s);
    const noShow = appts.filter(a => a.status === 'Cancelled' && /no.?show/i.test(a.cancellationReason || ''));
    let rows = appts, drillTitle = 'All appointments';
    if (STATUS_GROUPS.includes(drill)) { rows = grp(drill); drillTitle = drill + ' appointments' + (drill === 'Cancelled' ? ' (including no-shows)' : ''); }
    else if (drill === 'No-Show') { rows = noShow; drillTitle = 'No-show appointments (under Cancelled)'; }
    else if (drill === 'overdue') { rows = overdue; drillTitle = 'Appointments that still need a final status'; }
    const maxBar = Math.max(1, appts.length), colors = { Scheduled: '#2f6db5', Completed: '#1f8a4c', Cancelled: '#e07b6f' };
    let acc = 0; const C = 2 * Math.PI * 42;
    const donut = appts.length ? STATUS_GROUPS.map(st => { const n = grp(st).length; if (!n) return ''; const len = n / appts.length * C, o = -acc; acc += len; return `<circle cx="60" cy="60" r="42" fill="none" stroke="${colors[st]}" stroke-width="18" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${o}" transform="rotate(-90 60 60)"/>`; }).join('') : '<circle cx="60" cy="60" r="42" fill="none" stroke="#eee" stroke-width="18"/>';
    const sources = ['Online Booking', 'Walk-in'].map(s => [s, appts.filter(a => a.source === s).length]);
    const maxSrc = Math.max(1, ...sources.map(x => x[1]));
    const notes = { Scheduled: 'On the calendar', Completed: 'Visit finished', Cancelled: 'Includes no-shows' };
    const body = `
    <div class="cards cards-5">
      ${rstat('Total appointments', appts.length, 'All statuses in the period', `setDrill('all')`, { yellow: true, selected: sel('all') })}
      ${STATUS_GROUPS.map(s => rstat(s, grp(s).length, notes[s], `setDrill('${s}')`, { selected: sel(s) })).join('')}
      ${rstat('↳ No-show', noShow.length, 'Under Cancelled — patient did not come', `setDrill('No-Show')`, { selected: sel('No-Show') })}
    </div>
    <div class="panel eq">
      <div class="eq-line"><b>${appts.length}</b> total = ${STATUS_GROUPS.map(s => `<span class="eq-part"><i class="s-${s}"></i>${grp(s).length} ${s}${s === 'Cancelled' ? ` <small>(${noShow.length} of them no-show)</small>` : ''}`).join(' + </span>')}</span></div>
      <div class="stack">${STATUS_GROUPS.map(s => grp(s).length ? `<span class="s-${s}" style="width:${grp(s).length / maxBar * 100}%" title="${s}: ${grp(s).length}"></span>` : '').join('')}</div>
      ${overdue.length ? `<button class="warn-line" onclick="setDrill('overdue')">⚠ ${overdue.length} appointment${overdue.length === 1 ? ' is' : 's are'} still Scheduled but the date has passed — mark them Completed or Cancelled. <u>Show</u></button>` : ''}
    </div>
    <div class="chart-row"><div class="panel"><div class="card-head"><h3>Appointments by status</h3><span class="muted-small">${r.label}</span></div><div class="donut-wrap"><svg viewBox="0 0 120 120" width="170" height="170">${donut}<text x="60" y="58" text-anchor="middle" font-size="20" font-weight="800" fill="#1c1700">${appts.length}</text><text x="60" y="74" text-anchor="middle" font-size="9" fill="#667085">appointments</text></svg><ul class="donut-legend">${STATUS_GROUPS.map(st => `<li><i style="background:${colors[st]}"></i>${st}<b>${grp(st).length}</b></li>${st === 'Cancelled' ? `<li class="sub-li"><i style="background:#c0392b"></i>↳ No-show<b>${noShow.length}</b></li>` : ''}`).join('')}</ul></div></div>
    <div class="panel"><div class="card-head"><h3>Appointments by source</h3><span class="muted-small">${r.label}</span></div>${sources.map(x => `<div class="hbar"><span>${x[0]}</span><div class="bar"><i style="width:${x[1] / maxSrc * 100}%"></i></div><b>${x[1]}</b></div>`).join('')}</div></div>`;
    const list = appts.slice().sort(byDateTime);
    return {
      body, drillTitle, drillBody: appointmentTable(rows.slice().sort(byDateTime), true),
      calc: `<li><b>Period</b> — an appointment belongs to the period of its <i>appointment date</i> (not the day it was booked).</li>
        <li><b>Total appointments</b> = every appointment in the period, whatever its status. It always equals Scheduled + Completed + Cancelled (see the line under the cards).</li>
        <li><b>Scheduled</b> = on the calendar · <b>Completed</b> = the patient was treated · <b>Cancelled</b> = did not happen. <b>No-show</b> is a kind of cancellation (the patient did not come), so it is counted <i>inside</i> Cancelled and also shown on its own card. Only Completed counts as a visit.</li>
        <li><b>Still Scheduled but past</b> = Scheduled appointments whose date has already passed and still need a final status.</li>
        <li><b>Source</b> = how the appointment was created: Online Booking or Walk-in.</li>`,
      summary: [['APPOINTMENTS'], ['Total appointments', appts.length], ...STATUS_GROUPS.map(s => [s, grp(s).length]), ['  of which No-show (under Cancelled)', noShow.length], ['Scheduled but date has passed', overdue.length]],
      sheets: [{ name: 'Appointments', rows: [['Appointment ID', 'Date', 'Time', 'Patient ID', 'Patient', 'Service', 'Doctor', 'Status', 'Source'], ...list.map(x => [x.id, x.date, timeLabel(x.time), x.patientId, x.patientName, x.service, x.doctor, x.status, x.source || ''])] }]
    };
  }
};
