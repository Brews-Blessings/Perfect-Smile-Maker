
/* Owner-only receptionist account management.
   Accounts are created, loaded, updated, and reset through the backend API. */

let receptionistCache = [];

function receptionists() {
  return receptionistCache;
}

function receptionistById(userId) {
  return receptionistCache.find(
    x => String(x.userId) === String(userId)
  );
}

const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

const accountText = u =>
  `Full name: ${u.name} · Email: ${u.email || '—'} · Status: ${u.active ? 'Active' : 'Inactive'}`;

async function loadReceptionists() {
  if (!isOwner()) return;

  try {
    const response = await ReceptionistsAPI.list();
    const list = response.data.receptionists || [];

    receptionistCache = list.map(u => ({
      userId: u.userId,
      username: u.username,
      name: u.fullName,
      role: 'Receptionist',
      email: u.email || '',
      phoneNumber: u.phoneNumber || '',
      birthdate: u.birthdate || '',
      active: Boolean(u.active) && !u.isArchived,
      createdAt: null
    }));

    renderPage();
  } catch (error) {
    console.error('Could not load receptionist accounts:', error);
    toast(error.message || 'Could not load receptionist accounts.', 'err');
  }
}

function createAccount() {
  if (!isOwner()) return;

  showModal('Create receptionist account', `
    <form id="accountForm" onsubmit="saveNewAccount(event)">
      <div class="field">
        <label>Full name *</label>
        <input id="accName" maxlength="50" required>
      </div>

      <div class="field">
        <label>Role</label>
        <input value="Receptionist" disabled>
      </div>

      <div class="field">
        <label>Username *</label>
        <input id="accUsername" minlength="3" maxlength="50"
          pattern="[A-Za-z0-9._-]+" required>
      </div>

      <div class="field">
        <label>Email *</label>
        <input id="accEmail" type="email" required>
      </div>

      <div class="field">
        <label>Phone number * (09XXXXXXXXX)</label>
        <input id="accPhone" type="tel" pattern="09[0-9]{9}"
          maxlength="11" placeholder="09123456789" required>
      </div>

      <div class="field">
        <label>Birthdate *</label>
        <input id="accBirthdate" type="date" required>
      </div>

      <div class="field">
        <label>Temporary password * (at least 12 characters)</label>
        <input id="accPassword" type="password" minlength="12"
          maxlength="72" autocomplete="new-password" required>
      </div>
    </form>
  `, '<button class="btn" form="accountForm">Create account</button>');
}

async function saveNewAccount(e) {
  e.preventDefault();

  if (!isOwner()) return;

  const fullName = document.getElementById('accName').value.trim();
  const username = document.getElementById('accUsername').value.trim();
  const email = document.getElementById('accEmail').value.trim();
  const phoneNumber = document.getElementById('accPhone').value.trim();
  const birthdate = document.getElementById('accBirthdate').value;
  const password = document.getElementById('accPassword').value;

  if (!emailOk(email)) {
    alert('Please enter a valid email address.');
    return;
  }

  if (!/^09[0-9]{9}$/.test(phoneNumber)) {
    alert('Enter an 11-digit Philippine mobile number starting with 09.');
    return;
  }

  if (password.length < 12) {
    alert('Password must be at least 12 characters.');
    return;
  }

  if (new TextEncoder().encode(password).length > 72) {
    alert('Password is too long. Use no more than 72 bytes.');
    return;
  }

  if (!confirm('Create this receptionist account?')) return;

  try {
    const response = await ReceptionistsAPI.create({
      fullName,
      username,
      email,
      phoneNumber,
      birthdate,
      password
    });

    const created = response.data.receptionist;

    receptionistCache.push({
      userId: created.userId,
      username: created.username,
      name: created.fullName,
      role: 'Receptionist',
      email: created.email || '',
      phoneNumber: created.phoneNumber || '',
      birthdate: created.birthdate || '',
      active: Boolean(created.active),
      createdAt: null
    });

    log(
      'Created receptionist account',
      username,
      '',
      `Full name: ${fullName} · Email: ${email} · Status: Active`
    );

    closeModal();
    renderPage();
    toast('Receptionist account created successfully.', 'ok');
  } catch (error) {
    console.error('Could not create receptionist account:', error);
    alert(error.message || 'Could not create receptionist account.');
  }
}

/* Owner-only editing of receptionist details. */

function manageAccount(userId) {
  const a = receptionistById(userId);

  if (!isOwner() || !a) {
    toast('Only receptionist accounts can be managed here.', 'err');
    return;
  }

  showModal('Manage receptionist account', `
    <form id="editReceptionistForm"
      onsubmit="saveReceptionistAccount(event, '${esc(a.userId)}')">

      <div class="field">
        <label>Full name *</label>
        <input id="editAccName" maxlength="50"
          value="${esc(a.name)}" required>
      </div>

      <div class="field">
        <label>Role</label>
        <input value="Receptionist" disabled>
      </div>

      <div class="field">
        <label>Username *</label>
        <input id="editAccUsername" minlength="3" maxlength="50"
          pattern="[A-Za-z0-9._-]+"
          value="${esc(a.username)}" required>
      </div>

      <div class="field">
        <label>Email *</label>
        <input id="editAccEmail" type="email"
          value="${esc(a.email)}" required>
      </div>

      <div class="field">
        <label>Phone number * (09XXXXXXXXX)</label>
        <input id="editAccPhone" type="tel"
          pattern="09[0-9]{9}" maxlength="11"
          value="${esc(a.phoneNumber)}" required>
      </div>

      <div class="field">
        <label>Birthdate *</label>
        <input id="editAccBirthdate" type="date"
          value="${esc(a.birthdate)}" required>
      </div>

      <div class="field">
        <label>Account status</label>
        <label style="display:flex;align-items:center;gap:8px">
          <input id="editAccActive" type="checkbox"
            ${a.active ? 'checked' : ''}>
          Active account
        </label>
      </div>
    </form>

    <div class="panel" style="margin-top:16px">
      <h4 style="margin-top:0">Password</h4>
      <p class="muted-small">
        Passwords are never displayed. You can set a new password for this receptionist.
      </p>
      <button class="btn" type="button"
        onclick="resetReceptionistPassword('${esc(a.userId)}')">
        Reset Password
      </button>
    </div>
  `, `
    <button class="btn" type="submit" form="editReceptionistForm">
      Save Changes
    </button>
    <button class="btn btn-secondary" type="button"
      onclick="closeModal()">
      Close
    </button>
  `);
}

async function saveReceptionistAccount(e, userId) {
  e.preventDefault();

  if (!isOwner()) return;

  const a = receptionistById(userId);

  if (!a) {
    toast('Receptionist account was not found.', 'err');
    return;
  }

  const fullName = document.getElementById('editAccName').value.trim();
  const username = document.getElementById('editAccUsername').value.trim();
  const email = document.getElementById('editAccEmail').value.trim();
  const phoneNumber = document.getElementById('editAccPhone').value.trim();
  const birthdate = document.getElementById('editAccBirthdate').value;
  const active = document.getElementById('editAccActive').checked;

  if (!fullName || fullName.length > 50) {
    alert('Full name is required and must not exceed 50 characters.');
    return;
  }

  if (!/^[A-Za-z0-9._-]{3,50}$/.test(username)) {
    alert('Username must be 3–50 characters and contain only letters, numbers, dots, underscores, or hyphens.');
    return;
  }

  if (!emailOk(email)) {
    alert('Please enter a valid email address.');
    return;
  }

  if (!/^09[0-9]{9}$/.test(phoneNumber)) {
    alert('Enter an 11-digit Philippine mobile number starting with 09.');
    return;
  }

  if (!birthdate) {
    alert('Please enter a birthdate.');
    return;
  }

  if (!confirm('Save these receptionist account changes?')) return;

  try {
    const response = await ReceptionistsAPI.update(userId, {
      fullName,
      username,
      email,
      phoneNumber,
      birthdate,
      active
    });

    const updated = response.data.receptionist;

    Object.assign(a, {
      userId: updated.userId,
      username: updated.username,
      name: updated.fullName,
      email: updated.email || '',
      phoneNumber: updated.phoneNumber || '',
      birthdate: updated.birthdate || '',
      active: Boolean(updated.active)
    });

    log(
      'Updated receptionist account',
      username,
      '',
      accountText(a)
    );

    closeModal();
    renderPage();
    toast('Receptionist account updated successfully.', 'ok');
  } catch (error) {
    console.error('Could not update receptionist account:', error);
    alert(error.message || 'Could not update receptionist account.');
  }
}

/* Owner-only receptionist password reset. */

function resetReceptionistPassword(userId) {
  if (!isOwner()) return;

  const a = receptionistById(userId);

  if (!a) {
    toast('Receptionist account was not found.', 'err');
    return;
  }

  showModal('Reset receptionist password', `
    <p>
      Set a new password for <b>${esc(a.name)}</b>.
    </p>

    <form id="resetReceptionistPasswordForm"
      onsubmit="saveReceptionistPassword(event, '${esc(a.userId)}')">

      <div class="field">
        <label>New password * (at least 12 characters)</label>
        <input id="resetAccPassword" type="password"
          minlength="12" maxlength="72"
          autocomplete="new-password" required>
      </div>

      <div class="field">
        <label>Confirm new password *</label>
        <input id="resetAccPasswordConfirm" type="password"
          minlength="12" maxlength="72"
          autocomplete="new-password" required>
      </div>
    </form>
  `, `
    <button class="btn" type="submit"
      form="resetReceptionistPasswordForm">
      Reset Password
    </button>
    <button class="btn btn-secondary" type="button"
      onclick="closeModal()">
      Cancel
    </button>
  `);
}

async function saveReceptionistPassword(e, userId) {
  e.preventDefault();

  if (!isOwner()) return;

  const a = receptionistById(userId);

  if (!a) {
    toast('Receptionist account was not found.', 'err');
    return;
  }

  const password = document.getElementById('resetAccPassword').value;
  const confirmPassword =
    document.getElementById('resetAccPasswordConfirm').value;

  if (password.length < 12) {
    alert('Password must be at least 12 characters.');
    return;
  }

  if (new TextEncoder().encode(password).length > 72) {
    alert('Password is too long. Use no more than 72 bytes.');
    return;
  }

  if (password !== confirmPassword) {
    alert('The passwords do not match.');
    return;
  }

  if (!confirm(`Reset the password for ${a.name}?`)) return;

  try {
    await ReceptionistsAPI.resetPassword(userId, password);

    log(
      'Reset receptionist password',
      a.username,
      '',
      'Receptionist password was reset by the Owner.'
    );

    closeModal();
    toast('Receptionist password reset successfully.', 'ok');
  } catch (error) {
    console.error('Could not reset receptionist password:', error);
    alert(error.message || 'Could not reset receptionist password.');
  }
}
