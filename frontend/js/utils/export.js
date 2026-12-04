/* ==========================================================================
   Export (PDF / CSV / Excel .xlsx) — no external libraries needed.
   Works for whichever Reports sub-module is on screen: reports.js stores its
   tables in `currentExport` every time the page is drawn.
   ========================================================================== */
function toggleExport(e) { e.stopPropagation(); document.getElementById('exportMenu').classList.toggle('open'); }
document.addEventListener('click', () => document.getElementById('exportMenu')?.classList.remove('open'));
function download(name, blob) { const u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); }
function exportReport(fmt) {
  document.getElementById('exportMenu')?.classList.remove('open');
  const E = currentExport; if (!E) return;
  const clean = s => s.replace(/[^A-Za-z0-9]+/g, '-'), base = `PerfectSmile-${clean(E.title)}-Report-${clean(E.range.label)}`, what = `${E.title} · ${E.range.label}`;
  if (fmt === 'pdf') { const old = document.title; document.title = base; toast('In the print window, choose “Save as PDF” as the destination.'); setTimeout(() => { window.print(); document.title = old; }, 400); log('Exported report', 'PDF · ' + what); return; }
  if (fmt === 'csv') {
    const q = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const rows = E.sheets.flatMap((s, i) => i === 0 ? [...s.rows, []] : [[s.name.toUpperCase()], ...s.rows, []]);
    download(base + '.csv', new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  } else {
    download(base + '.xlsx', makeXlsx(E.sheets.map(s => ({ name: s.name.slice(0, 31), rows: s.rows }))));
  }
  log('Exported report', fmt.toUpperCase() + ' · ' + what); toast(fmt.toUpperCase() + ' file downloaded.', 'ok');
}
