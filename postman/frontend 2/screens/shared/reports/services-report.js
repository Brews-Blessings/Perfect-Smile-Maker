/* Reports › Services */
REPORT_MODULES.services = {
  title: () => 'Services', defaultDrill: 'all',
  subtitle: () => 'What patients came for.',
  build(c) {
    const { appts, by, sel, drill } = c, r = c.r;
    const svcRows = db.services.map(s => { const a = appts.filter(x => x.service === s.name); return { s, total: a.length, done: a.filter(x => x.status === 'Completed').length, lost: a.filter(x => ['Cancelled', 'No-Show'].includes(x.status)).length, pats: new Set(a.map(x => x.patientId)).size }; }).filter(x => x.total || x.s.active);
    const maxSvc = Math.max(1, ...svcRows.map(x => x.total));
    const rows = drill === 'all' ? appts : appts.filter(a => a.service === drill);
    const body = `
    <div class="cards">
      ${rstat('Total appointments', appts.length, 'Across all services', `setDrill('all')`, { yellow: true, selected: sel('all') })}
      ${rstat('Completed treatments', by('Completed').length, 'Visits finished', `setDrill('all')`)}
      ${rstat('Cancelled (incl. no-show)', by('Cancelled').length + by('No-Show').length, 'Did not happen', `setDrill('all')`)}
      ${rstat('Services used', svcRows.filter(x => x.total).length, `of ${db.services.length} services`, `setDrill('all')`)}
    </div>
    <div class="chart-row"><div class="panel"><div class="card-head"><h3>Appointments per service</h3><span class="muted-small">${r.label}</span></div>${svcRows.map(x => `<div class="hbar"><span>${esc(x.s.name)}</span><div class="bar"><i style="width:${x.total / maxSvc * 100}%"></i></div><b>${x.total}</b></div>`).join('') || '<div class="empty">No services</div>'}</div>
    <div class="panel"><div class="card-head"><h3>Service breakdown</h3><span class="muted-small">Click a row</span></div><div class="table-wrap"><table><thead><tr><th>Service</th><th>Appts</th><th>Completed</th><th>Cancelled (incl. no-show)</th><th>Patients</th></tr></thead><tbody>
      ${svcRows.map(x => `<tr class="click ${sel(x.s.name) ? 'selected' : ''}" onclick="setDrill('${esc(x.s.name)}')"><td><b>${esc(x.s.name)}</b>${x.s.active ? '' : ' <span class="tag">Inactive</span>'}</td><td>${x.total}</td><td>${x.done}</td><td>${x.lost}</td><td>${x.pats}</td></tr>`).join('')}
      <tr class="total-row"><td><b>Total</b></td><td><b>${appts.length}</b></td><td><b>${by('Completed').length}</b></td><td><b>${by('Cancelled').length + by('No-Show').length}</b></td><td><b>${new Set(appts.map(a => a.patientId)).size}</b></td></tr>
    </tbody></table></div></div></div>`;
    return {
      body, drillTitle: drill === 'all' ? 'All appointments' : drill + ' — appointments', drillBody: appointmentTable(rows.slice().sort(byDateTime), true),
      calc: `<li><b>Services</b> = the appointments of the period grouped by the service that was booked.</li>
        <li><b>Completed</b> = the patient was treated. <b>Cancelled (incl. no-show)</b> = the visit did not happen.</li>
        <li><b>Patients</b> = different people who booked that service in the period (counted once each). The Total row counts every patient once, even if they used several services.</li>
        <li>Inactive services still appear when they have appointments in the period.</li>`,
      summary: [['SERVICES'], ['Total appointments', appts.length], ['Completed', by('Completed').length], ['Cancelled (incl. no-show)', by('Cancelled').length + by('No-Show').length], ['Services used', svcRows.filter(x => x.total).length]],
      sheets: [
        { name: 'Services', rows: [['Service', 'Appointments', 'Completed', 'Cancelled (incl. no-show)', 'Unique patients'], ...svcRows.map(x => [x.s.name, x.total, x.done, x.lost, x.pats])] },
        { name: 'Service appointments', rows: [['Service', 'Appointment ID', 'Date', 'Time', 'Patient ID', 'Patient', 'Doctor', 'Status'], ...appts.slice().sort((a, b) => a.service.localeCompare(b.service) || byDateTime(a, b)).map(x => [x.service, x.id, x.date, timeLabel(x.time), x.patientId, x.patientName, x.doctor, x.status])] }]
    };
  }
};
