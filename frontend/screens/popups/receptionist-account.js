/* Pop-ups: Create / Manage receptionist account (Owner only) */
/* ---- Receptionist accounts (owner only; owner accounts are never listed) ----
   Field order follows the data design: full name · role · username · email · status · created.
   One action only: Manage. Everything on the list is role-checked to be a Receptionist. */
function receptionists() { return db.users.filter(u => u.role === 'Receptionist'); }
function receptionistByName(username) { return receptionists().find(x => x.username === username); }
const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const accountText = u => `Full name: ${u.name} · Email: ${u.email || '—'} · Status: ${u.active ? 'Active' : 'Inactive'}`;
function createAccount() {
  if (!isOwner()) return;
  showModal('Create receptionist account', `<form id="accountForm" onsubmit="saveNewAccount(event)">
    <div class="field"><label>Full name *</label><input id="accName" required></div>
    <div class="field"><label>Role</label><input value="Receptionist" disabled></div>
    <div class="field"><label>Username *</label><input id="accUsername" required minlength="3" pattern="[A-Za-z0-9._\\-]+"></div>
    <div class="field"><label>Email *</label><input id="accEmail" type="email" required></div>
    <div class="field"><label>Temporary password *</label><input id="accPassword" type="password" required minlength="8"></div></form>`, '<button class="btn" form="accountForm">Create account</button>');
}
function saveNewAccount(e) {
  e.preventDefault(); if (!isOwner()) return;
  if(!confirm('Create this receptionist account?')) return;
  const u = document.getElementById('accUsername').value.trim(), email = document.getElementById('accEmail').value.trim();
  if (db.users.some(x => x.username === u)) { alert('Username already exists.'); return; }
  if (!emailOk(email)) { alert('Please enter a valid email address.'); return; }
  const acc = { username: u, name: document.getElementById('accName').value.trim(), role: 'Receptionist', email, password: document.getElementById('accPassword').value, createdAt: today(), active: true };
  db.users.push(acc); save(); log('Created receptionist account', u, '', accountText(acc)); closeModal(); renderPage();
}
/* Manage: edit name / email, set Active or Inactive, see when it was created, optionally reset the password. */
function manageAccount(username) {
  const a = receptionistByName(username);
  if (!isOwner() || !a) { toast('Only receptionist accounts can be managed here.', 'err'); return; }
  showModal('Manage receptionist account', `<form id="accountForm" onsubmit="saveAccount(event,'${esc(username)}')">
    <div class="field"><label>Full name *</label><input id="accName" required value="${esc(a.name)}"></div>
    <div class="field"><label>Role</label><input value="${esc(a.role)}" disabled></div>
    <div class="field"><label>Username</label><input value="${esc(a.username)}" disabled></div>
    <div class="field"><label>Email *</label><input id="accEmail" type="email" required value="${esc(a.email || '')}"></div>
    <div class="field"><label>Account status</label><select id="accActive"><option value="1" ${a.active ? 'selected' : ''}>Active</option><option value="0" ${a.active ? '' : 'selected'}>Inactive</option></select></div>
    <div class="field"><label>Account created</label><input value="${a.createdAt ? dateLabel(a.createdAt) : '—'}" disabled></div>
    <div class="field"><label>Reset password <span class="muted-small">(optional — leave empty to keep the current one)</span></label><input id="accPassword" type="password" minlength="8" autocomplete="new-password" placeholder="New temporary password"></div>
    <p class="muted-small">Existing passwords are never displayed.</p></form>`, '<button class="btn" form="accountForm">Save changes</button>');
}
function saveAccount(e, username) {
  e.preventDefault(); if(!confirm('Save the receptionist account changes?')) return; const a = receptionistByName(username);
  if (!isOwner() || !a || a.role !== 'Receptionist') { alert('Only receptionist accounts can be managed here.'); return; }
  const email = document.getElementById('accEmail').value.trim(), pw = document.getElementById('accPassword').value;
  if (!emailOk(email)) { alert('Please enter a valid email address.'); return; }
  if (pw && pw.length < 8) { alert('Password must be at least 8 characters.'); return; }
  const before = accountText(a);
  a.name = document.getElementById('accName').value.trim(); a.email = email; a.active = document.getElementById('accActive').value === '1'; if (pw) a.password = pw;
  save(); log('Managed receptionist account', username, before, accountText(a) + (pw ? ' · Password: reset' : '')); closeModal(); renderPage(); toast('Account updated.', 'ok');
}
