/* ---------- patient / appointment helpers ---------- */
function apptsOf(pid) { return db.appointments.filter(a => a.patientId === pid).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)); }
/* One single source of truth for visit numbers, used everywhere (list, file, reports). */
function patientStats(p) {
  const all = apptsOf(p.id);
  const completed = all.filter(a => a.status === 'Completed');
  const upcoming = all.filter(a => OPEN_ST.includes(a.status) && a.date >= today()).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return { all, completed, upcoming, last: completed[0] || null, next: upcoming[0] || null, cancelled: all.filter(a => CANCELLED.includes(a.status)).length, noshow: all.filter(a => a.status === 'Cancelled' && /no.?show/i.test(a.cancellationReason || '')).length };
}
/* ---------- loyalty (derived from appointment records, so it can never drift) ---------- */
function loyaltyOf(p) {
  const L = db.settings.loyalty;
  const seq = db.appointments.filter(a => a.patientId === p.id).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const redemptions = (db.redemptions || []).filter(x => x.patientId === p.id).slice().sort((a, b) => a.date.localeCompare(b.date));
  let count = 0, redemptionIndex = 0;
  const rewards = [];
  if (L.enabled) {
    for (const a of seq) {
      if (a.status !== 'Completed') continue;
      count++;
      if (count >= L.visitsRequired && (!L.maxRewards || rewards.length < L.maxRewards) && !rewards.some(r => r.status === 'Available')) {
        const id = `${p.id}-R${rewards.length + 1}`;
        const red = redemptions.find(x => x.rewardId === id) || null;
        const exp = L.expiryDays ? addDays(a.date, L.expiryDays) : null;
        rewards.push({ id, patientId: p.id, earned: a.date, expires: exp, redemption: red, status: red ? 'Redeemed' : (exp && exp < today() ? 'Expired' : 'Available') });
        if (red) count = 0;
      }
    }
    // A recorded redemption is the only event that resets active progress.
    for (const r of rewards) {
      if (r.redemption && r.status === 'Redeemed') count = 0;
    }
  }
  return { count, required: L.visitsRequired, rewards, resets: [], available: rewards.filter(r => r.status === 'Available') };
}
function pname(id) { return db.patients.find(p => p.id === id)?.name || id; }
function firstVisitDate(p) { const a = apptsOf(p.id).filter(x => x.status !== 'Cancelled'); return a.length ? a[a.length - 1].date : null; }
/* New/Existing classification is based only on patient registration date. */
function isNewIn(p, r) { return inPeriod(p.registered, r); }
function redeemReward(rewardId, pid) {
  const L = db.settings.loyalty; db.redemptions.push({ rewardId, patientId: pid, date: today(), by: user.username, type: L.rewardType, value: L.rewardValue });
  save(); log('Redeemed loyalty reward', `${pid} · ${rewardId} · ${L.rewardValue}`); toast('Reward marked as redeemed.', 'ok'); reopenAfterReward(pid);
}
function undoReward(rewardId, pid) {
  if (!isOwner()) return; db.redemptions = db.redemptions.filter(x => x.rewardId !== rewardId); save(); log('Undid reward redemption', `${pid} · ${rewardId}`); reopenAfterReward(pid);
}
function reopenAfterReward(pid) { if (document.querySelector('.modal-head h2')?.textContent.startsWith('Patient file')) viewPatient(pid); else renderPage(); }
function rewardTable(list, withActions) {
  if (!list.length) return '<div class="empty">No rewards yet.</div>';
  return `<div class="table-wrap"><table><thead><tr><th>Patient ID</th><th>Patient name</th><th>Earned</th><th>Reward</th><th>Expires</th><th>Status</th>${withActions ? '<th>Action</th>' : ''}</tr></thead><tbody>${list.map(r => `<tr><td>${r.patientId}</td><td><b>${esc(pname(r.patientId))}</b></td><td>${dateLabel(r.earned)}</td><td>${esc(r.redemption ? r.redemption.type + ': ' + r.redemption.value : db.settings.loyalty.rewardType + ': ' + db.settings.loyalty.rewardValue)}</td><td>${r.expires ? dateLabel(r.expires) : 'No expiry'}</td><td><span class="pill ${r.status === 'Available' ? 'Booked' : r.status === 'Redeemed' ? 'Completed' : 'Cancelled'}">${r.status}</span>${r.redemption ? `<br><span class="muted-small">${dateLabel(r.redemption.date)} by ${esc(r.redemption.by)}</span>` : ''}</td>${withActions ? `<td>${r.status === 'Available' ? `<button class="text-btn" onclick="redeemReward('${r.id}','${r.patientId}')">Redeem</button>` : (r.status === 'Redeemed' && isOwner() ? `<button class="text-btn red" onclick="undoReward('${r.id}','${r.patientId}')">Undo</button>` : '')}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}
function resetTable(list) {
  if (!list.length) return '<div class="empty">No loyalty progress has been reset.</div>';
  return `<div class="table-wrap"><table><thead><tr><th>Patient ID</th><th>Patient name</th><th>Date</th><th>Caused by</th><th>Visits lost</th></tr></thead><tbody>${list.map(x => `<tr><td>${x.patientId}</td><td><b>${esc(pname(x.patientId))}</b></td><td>${dateLabel(x.date)}</td><td>${statusPill(x.status)}</td><td>${x.lost}</td></tr>`).join('')}</tbody></table></div>`;
}
function loyaltyBlock(p) {
  const L = db.settings.loyalty; if (!L.enabled) return '<p class="muted-small">The loyalty program is currently turned off.</p>';
  const lo = loyaltyOf(p), red = lo.rewards.filter(r => r.status === 'Redeemed').length;
  return `<div class="loyalty"><div class="loy-top"><b>${lo.count} of ${lo.required} visits</b><span>Reward: ${esc(L.rewardType)} — ${esc(L.rewardValue)}</span></div><div class="bar"><i style="width:${Math.min(100, lo.count / lo.required * 100)}%"></i></div>
    <div class="muted-small" style="margin-top:6px">${lo.required - lo.count} more completed visit${lo.required - lo.count === 1 ? '' : 's'} to the next reward. Cancelled and No-show appointments do not reset progress; only reward redemption resets active progress.</div>
    <div class="mini-stats" style="margin-top:12px"><div><strong>${lo.rewards.length}</strong><span>Rewards earned</span></div><div><strong>${red}</strong><span>Redeemed</span></div><div><strong>${lo.available.length}</strong><span>Available</span></div><div><strong>${lo.resets.length}</strong><span>Progress resets</span></div></div></div>
    <h3 class="sub">Rewards earned &amp; redeemed</h3>${rewardTable(lo.rewards, true)}${lo.resets.length ? `<h3 class="sub">Progress resets</h3>${resetTable(lo.resets)}` : ''}`;
}
function nextPatientId() { return 'P-' + String(Math.max(0, ...db.patients.map(p => +(p.id.split('-')[1]) || 0)) + 1).padStart(3, '0'); }

/* ---------- rules shared by every form ---------- */
/* Latest permitted date of birth: patient must already be at least 3 years old. */
function latestBirthday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setFullYear(d.getFullYear() - 3);
  return fmt(d);
}
function birthdayIssue(b) { return b && b > today() ? 'Birthday cannot be in the future.' : ''; }

/* ---------- before / after (used by the edit pop-ups and the Activity Log) ---------- */
function changesOf(before, after, labels) { return Object.keys(labels).filter(k => String(before[k] ?? '') !== String(after[k] ?? '')).map(k => ({ label: labels[k], from: before[k] ?? '', to: after[k] ?? '' })); }
function changeText(list, side) { return list.map(c => `${c.label}: ${(side === 'from' ? c.from : c.to) || '—'}`).join(' · '); }

/* doctor photo cell (Settings › Doctors, both roles) */
function doctorPhoto(d) { return d.image ? `<img src="${d.image}" class="doctor-thumb" alt="Doctor photo">` : '<span class="doctor-thumb placeholder">👤</span>'; }
