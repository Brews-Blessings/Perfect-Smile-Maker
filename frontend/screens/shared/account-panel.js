
/* Settings › Account — profile and password management */

/* ---- Manage Account panel ---- */

function accountPanel() {
  const isReceptionist =
    String(user.role || '').toLowerCase() === 'receptionist';

  // Receptionist: read-only account information.
  if (isReceptionist) {
    return `
      <div class="two-col">
        <div class="card-form">
          <h3>Profile information</h3>
          <p class="muted-small">
            Your account information is managed by the Owner.
          </p>

          <div class="field">
            <label>Full name</label>
            <input value="${esc(user.name || '')}" disabled>
          </div>

          <div class="field">
            <label>Role</label>
            <input value="${esc(user.role || '')}" disabled>
          </div>

          <div class="field">
            <label>Username</label>
            <input value="${esc(user.username || '')}" disabled>
          </div>

          <p class="muted-small">
            Contact the Owner if your profile information needs to be updated.
          </p>
        </div>

        <div class="card-form">
          <h3>Password</h3>
          <p class="muted-small">
            Your password is protected and is never displayed here.
          </p>

          <div class="field">
            <label>Password status</label>
            <input value="Managed by Owner" disabled>
          </div>

          <p class="muted-small">
            Contact the Owner if you need assistance with your password.
          </p>
        </div>
      </div>
    `;
  }

  // Owner: retain existing profile and password management.
  return `
    <div class="two-col">
      <form class="card-form" onsubmit="saveProfile(event)">
        <h3>Profile &amp; username</h3>
        <p class="muted-small">
          Change how your name appears and the username you log in with.
        </p>

        <div class="field">
          <label>Full name *</label>
          <input id="acName" required value="${esc(user.name)}">
        </div>

        <div class="field">
          <label>Role</label>
          <input value="${esc(user.role || '')}" disabled>
        </div>

        <div class="field">
          <label>Username *</label>
          <input
            id="acUser"
            required
            minlength="3"
            pattern="[A-Za-z0-9._\\-]+"
            title="Letters, numbers, dot, dash and underscore only"
            value="${esc(user.username)}"
          >
        </div>

        <div class="field">
          <label>
            Current password *
            <span class="muted-small">(to confirm it's you)</span>
          </label>
          <input
            id="acCur1"
            type="password"
            required
            autocomplete="current-password"
          >
        </div>

        <button class="btn">Save profile</button>
      </form>

      <form class="card-form" onsubmit="saveOwnPassword(event)">
        <h3>Change password</h3>
        <p class="muted-small">
          Use at least 8 characters. Your current password is never displayed.
        </p>

        <div class="field">
          <label>Current password *</label>
          <input
            id="oldPw"
            type="password"
            required
            autocomplete="current-password"
          >
        </div>

        <div class="field">
          <label>New password *</label>
          <input
            id="newPw"
            type="password"
            minlength="8"
            required
            autocomplete="new-password"
          >
        </div>

        <div class="field">
          <label>Confirm new password *</label>
          <input
            id="confirmPw"
            type="password"
            minlength="8"
            required
            autocomplete="new-password"
          >
        </div>

        <button class="btn">Update password</button>
      </form>
    </div>
  `;
}

/* ---- Save profile ---- */

function saveProfile(e) {
  e.preventDefault();

  if (!confirm('Save your profile and username changes?')) return;

  const name = document.getElementById('acName').value.trim();
  const uname = document.getElementById('acUser').value.trim();

  if (document.getElementById('acCur1').value !== user.password) {
    alert('Current password is incorrect.');
    return;
  }

  if (!/^[A-Za-z0-9._-]{3,}$/.test(uname)) {
    alert(
      'Username must be at least 3 characters: letters, numbers, dot, dash or underscore.'
    );
    return;
  }

  if (
    uname !== user.username &&
    db.users.some(x => x.username === uname)
  ) {
    alert('That username is already taken.');
    return;
  }

  const old = user.username;
  const oldName = user.name;

  if (uname !== old) {
    db.appointments.forEach(a => {
      if (a.createdBy === old) a.createdBy = uname;
    });

    db.logs.forEach(l => {
      if (l.user === old) l.user = uname;
    });
  }

  user.name = name;
  user.username = uname;

  save();

  log(
    'Updated own account',
    'Profile & username',
    `Full name: ${oldName} · Username: ${old}`,
    `Full name: ${name} · Username: ${uname}`
  );

  render();

  toast(
    'Account updated.' +
    (old !== uname ? ' Use the new username next time you log in.' : ''),
    'ok'
  );
}

/* ---- Change own password using the backend ---- */

async function saveOwnPassword(e) {
  e.preventDefault();

  if (!confirm('Confirm changing your password?')) return;

  const currentPassword =
    document.getElementById('oldPw').value;

  const newPassword =
    document.getElementById('newPw').value;

  const confirmPassword =
    document.getElementById('confirmPw').value;

  if (newPassword !== confirmPassword) {
    alert('New passwords do not match.');
    return;
  }

  if (newPassword.length < 8) {
    alert('New password must be at least 8 characters.');
    return;
  }

  if (newPassword === currentPassword) {
    alert('The new password must be different from the current password.');
    return;
  }

  try {
    await AuthAPI.changePassword(currentPassword, newPassword);

    log(
      'Changed own password',
      'Password updated',
      'Password: ••••••••',
      'Password: changed'
    );

    document.getElementById('oldPw').value = '';
    document.getElementById('newPw').value = '';
    document.getElementById('confirmPw').value = '';

    renderPage();

    toast('Password updated successfully.', 'ok');

  } catch (error) {
    alert(error.message || 'Failed to update password.');
  }
}
