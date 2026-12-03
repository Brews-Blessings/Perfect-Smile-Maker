/* ==========================================================================
   Reports — hub.
   Reports is a parent module. Its sub-modules (Appointments, Patients, Services,
   Loyalty lives in its own file and registers itself in REPORT_MODULES.
   This file owns what they share: the period selector, the page shell, the drill-down
   panel and the data handed to the Export menu.
   Every sub-module's build(c, drill) returns:
     { body, drillTitle, drillBody, calc, summary: [[label,value]...], sheets: [{name, rows}] }
   ========================================================================== */
const REPORT_MODULES = {};
let reportPeriod = 'month', reportDrill = null, reportFrom = '', reportTo = '';    // reportDrill = the card/row that was clicked (null = module default)
let currentExport = null;                           // what the Export menu will write for the page on screen

function periodRange(p) {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth(), t = today();
  if (p === 'day') return { from: t, to: t, label: dateLabel(t) };
  if (p === 'month') return { from: fmt(new Date(y, m, 1)), to: fmt(new Date(y, m + 1, 0)), label: n.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) };
  if (p === 'quarter') { const q = Math.floor(m / 3); return { from: fmt(new Date(y, q * 3, 1)), to: fmt(new Date(y, q * 3 + 3, 0)), label: `Quarter ${q + 1}, ${y}` }; }
  if (p === 'year') return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y) };
  return { from: '0000-01-01', to: '9999-12-31', label: 'All time' };
}
function inPeriod(d, r) { return !!d && d >= r.from && d <= r.to; }
function setReportRange(){ if(reportFrom && reportTo && reportFrom<=reportTo){reportPeriod='custom';reportDrill=null;renderPage();} }
function setReportPeriod(p) { reportPeriod = p; reportDrill = null; renderPage(); }
function setDrill(v) { reportDrill = v; renderPage(); scrollToEl('drillAnchor'); }

/* Figures every report module needs, worked out once per render. */
function reportCtx() {
  const r = reportPeriod==='custom' && reportFrom && reportTo ? {from:reportFrom,to:reportTo,label:`${dateLabel(reportFrom)} – ${dateLabel(reportTo)}`} : periodRange(reportPeriod), t = today();
  const appts = db.appointments.filter(a => inPeriod(a.date, r)), by = s => appts.filter(a => a.status === s);
  const seenIds = new Set(by('Completed').map(a => a.patientId)), seen = db.patients.filter(p => seenIds.has(p.id));
  const newP = db.patients.filter(p => isNewIn(p, r));
  return { r, t, appts, by, owner: isOwner(), newP, seen, returning: seen.filter(p => !isNewIn(p, r)), overdue: appts.filter(a => OPEN_ST.includes(a.status) && a.date < t) };
}
/* report cards never show icons */
const rstat = (label, value, note, action, o = {}) => stat(label, value, note, action, { ...o, noIcon: true });
const byDateTime = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);

function reports() {
  if (!REPORT_MODULES[reportSub]) reportSub = 'appointments';
  const m = REPORT_MODULES[reportSub], c = reportCtx(), r = c.r, title = m.title();
  const drill = reportDrill ?? m.defaultDrill; c.drill = drill; c.sel = v => drill === v;
  const out = m.build(c);
  const header = [['Perfect Smile Maker — ' + title + ' report'], ['Period', r.label], ['Dates', reportPeriod === 'all' ? 'All records' : `${r.from} to ${r.to}`], ['Generated', new Date().toLocaleString()], []];
  currentExport = { title, range: r, sheets: [{ name: 'Summary', rows: [...header, ...out.summary] }, ...out.sheets] };
  const periods = [['day', 'Today'], ['month', 'This month'], ['quarter', 'This quarter'], ['year', 'This year'], ['all', 'All time']];
  const exportMenu = `<div class="dropdown"><button class="btn secondary" onclick="toggleExport(event)">${icon('down', 16)} Export ▾</button><div class="dd-menu" id="exportMenu"><button onclick="exportReport('pdf')">PDF document</button><button onclick="exportReport('csv')">CSV file</button><button onclick="exportReport('xlsx')">Excel workbook (.xlsx)</button></div></div>`;
  return pageHead(title, `${m.subtitle(c)} Showing <b>${r.label}</b>. Click any card or row to see the records behind the number.`, exportMenu, 'Reports') +
    `<div class="period-bar">${periods.map(p => `<button class="seg ${reportPeriod === p[0] ? 'active' : ''}" onclick="setReportPeriod('${p[0]}')">${p[1]}</button>`).join('')}<div class="field compact-date"><label>From</label><input class="control" type="date" value="${reportFrom}" onchange="reportFrom=this.value;setReportRange()"></div><div class="field compact-date"><label>To</label><input class="control" type="date" value="${reportTo}" min="${reportFrom}" onchange="reportTo=this.value;setReportRange()"></div><button class="btn secondary small" onclick="reportFrom='';reportTo='';reportPeriod='month';reportDrill=null;renderPage()">Reset dates</button><span class="muted-small">${reportPeriod === 'all' ? 'Every record' : `${dateLabel(r.from)} – ${dateLabel(r.to)}`}</span></div>
    ${out.body}
    <div class="panel" id="drillAnchor" style="margin-top:20px"><div class="section-title" style="margin-top:0"><h3>${esc(out.drillTitle)}</h3><span class="muted-small">Details for the card you clicked</span></div>${out.drillBody}</div>
    <details class="panel logic"><summary>How are these numbers calculated?</summary><ul>${out.calc}</ul></details>`;
}
