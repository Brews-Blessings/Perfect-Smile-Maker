/* Reports › Patients */
REPORT_MODULES.patients = {
  title: () => 'Patients', defaultDrill: 'total',
  subtitle: () => 'Unique people, never counted twice.',
  build(c) {
    const { newP, seen, returning, sel, drill } = c, r = c.r;
    const map = { total: [db.patients, 'All patients on record'], new: [newP, 'New patients registered in this period'], seen: [seen, 'Patients with a completed visit in this period'], returning: [returning, 'Returning patients seen in this period'] };
    const [rows, drillTitle] = map[drill] || map.total;
    const flag = (list, p) => list.some(x => x.id === p.id) ? 'Yes' : 'No';
    return {
      body: `<div class="cards">
      ${rstat('Total patients on record', db.patients.length, 'Entire clinic, any date — matches Patient Records', `setDrill('total')`, { yellow: true, selected: sel('total') })}
      ${rstat('New patients', newP.length, 'First registered in this period', `setDrill('new')`, { selected: sel('new') })}
      ${rstat('Patients seen', seen.length, 'Had a Completed visit in this period', `setDrill('seen')`, { selected: sel('seen') })}
      ${rstat('Returning patients seen', returning.length, 'Seen, and registered before this period', `setDrill('returning')`, { selected: sel('returning') })}
    </div>`,
      drillTitle, drillBody: patientTable(rows),
      calc: `<li><b>Total patients on record</b> = all patient files in the clinic, regardless of period. This is the same number you see in Patient Records.</li>
        <li><b>New patients</b> = patients registered, or having their first visit, in the period.</li>
        <li><b>Patients seen</b> = different patients with at least one Completed visit in the period (a patient who came 3 times counts once).</li>
        <li><b>Returning</b> = patients seen who registered before the period started.</li>
        <li><b>Visits per patient</b> (Patient Records) = that patient’s Completed appointments. The same appointment records feed the list, the patient file and these reports, so the numbers always agree.</li>`,
      summary: [['PATIENTS'], ['Total patients on record', db.patients.length], ['New patients', newP.length], ['Patients seen', seen.length], ['Returning patients seen', returning.length]],
      sheets: [{ name: 'Patients', rows: [['Patient ID', 'Name', 'Birthday', 'Age', 'Phone', 'Address', 'Registered', 'New in period', 'Seen in period', 'Returning in period', 'Completed visits', 'Upcoming', 'Last visit', 'Loyalty progress', 'Guardian'],
        ...db.patients.map(p => { const st = patientStats(p), lo = loyaltyOf(p); return [p.id, p.name, p.birthday, age(p.birthday), p.phone, p.address || '', p.registered, flag(newP, p), flag(seen, p), flag(returning, p), st.completed.length, st.upcoming.length, st.last ? st.last.date : '', `${lo.count} of ${lo.required}`, p.guardian ? `${p.guardian.name} (${p.guardian.relationship}) ${p.guardian.phone}` : '']; })] }]
    };
  }
};
