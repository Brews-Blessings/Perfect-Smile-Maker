/* Settings › Account — the "Manage account" panel every user sees (profile + change password) */
/* ---- Manage Account: profile + credentials ---- */
function accountPanel() {
  return `<div class="two-col">
    <form class="card-form" onsubmit="saveProfile(event)"><h3>Profile &amp; username</h3><p class="muted-small">Change how your name appears and the username you log in with.</p>
      <div class="field"><label>Full name *</label><input id="acName" required value="${esc(user.name)}"></div>
      <div class="field"><label>Role</label><input value="${user.role}" disabled></div>
      <div class="field"><label>Username *</label><input id="acUser" required minlength="3" pattern="[A-Za-z0-9._\\-]+" title="Letters, numbers, dot, dash and underscore only" value="${esc(user.username)}"></div>
      <div class="field"><label>Current password * <span class="muted-small">(to confirm it's you)</span></label><input id="acCur1" type="password" required autocomplete="current-password"></div>
      <button class="btn">Save profile</button></form>
    <form class="card-form" onsubmit="saveOwnPassword(event)"><h3>Change password</h3><p class="muted-small">Use at least 8 characters. Your current password is never displayed.</p>
      <div class="field"><label>Current password *</label><input id="oldPw" type="password" required autocomplete="current-password"></div>
      <div class="field"><label>New password *</label><input id="newPw" type="password" minlength="8" required autocomplete="new-password"></div>
      <div class="field"><label>Confirm new password *</label><input id="confirmPw" type="password" minlength="8" required autocomplete="new-password"></div>
      <button class="btn">Update password</button></form></div>`;
}
function saveProfile(e) {
  e.preventDefault();
  if(!confirm('Save your profile and username changes?')) return;
  const name = document.getElementById('acName').value.trim(), uname = document.getElementById('acUser').value.trim();
  if (document.getElementById('acCur1').value !== user.password) { alert('Current password is incorrect.'); return; }
  if (!/^[A-Za-z0-9._-]{3,}$/.test(uname)) { alert('Username must be at least 3 characters: letters, numbers, dot, dash or underscore.'); return; }
  if (uname !== user.username && db.users.some(x => x.username === uname)) { alert('That username is already taken.'); return; }
  const old = user.username, oldName = user.name;
  if (uname !== old) { db.appointments.forEach(a => { if (a.createdBy === old) a.createdBy = uname; }); db.logs.forEach(l => { if (l.user === old) l.user = uname; }); }
  user.name = name; user.username = uname; save(); log('Updated own account', 'Profile & username', `Full name: ${oldName} · Username: ${old}`, `Full name: ${name} · Username: ${uname}`);
  render(); toast('Account updated.' + (old !== uname ? ' Use the new username next time you log in.' : ''), 'ok');
}
function saveOwnPassword(e) {
  e.preventDefault();
  if(!confirm('Confirm changing your password?')) return;
  if (document.getElementById('oldPw').value !== user.password) { alert('Current password is incorrect.'); return; }
  const p = document.getElementById('newPw').value;
  if (p !== document.getElementById('confirmPw').value) { alert('New passwords do not match.'); return; }
  if (p === user.password) { alert('The new password must be different from the current one.'); return; }
  user.password = p; save(); log('Changed own password', 'Password updated', 'Password: ••••••••', 'Password: changed'); renderPage(); toast('Password updated successfully.', 'ok');
}
