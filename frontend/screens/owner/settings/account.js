
/* Owner › Settings › Account — own profile + receptionist accounts. */

let accountReceptionistsLoadStarted = false;

SCREENS.owner.settings.account = {
  title: 'Account',
  subtitle: 'Manage your own account and the receptionist accounts.',

  render: () => {
    if (!accountReceptionistsLoadStarted && isOwner()) {
      accountReceptionistsLoadStarted = true;
      Promise.resolve().then(() => loadReceptionists());
    }

    return `
      <div class="panel">
        <div class="section-title" style="margin-top:0">
          <h3>Manage account</h3>
        </div>
        ${accountPanel()}
      </div>

      <div class="panel" style="margin-top:18px">
        ${receptionistAccountsPanel()}
      </div>
    `;
  }
};

function receptionistAccountsPanel() {
  const list = receptionists();

  return `
    <div class="section-title" style="margin-top:0">
      <h3>Receptionist accounts</h3>
      <button class="btn" onclick="createAccount()">
        ${icon('plus', 16)} Create Receptionist Account
      </button>
    </div>

    <p class="muted-small">
      Only receptionist accounts are listed here. Passwords are never displayed.
    </p>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Full name</th>
            <th>Role</th>
            <th>Username</th>
            <th>Email</th>
            <th>Status</th>
            <th>Created</th>
            <th>Action</th>
          </tr>
        </thead>

        <tbody>
          ${
            list.map(u => `
              <tr>
                <td><b>${esc(u.name)}</b></td>
                <td>${esc(u.role)}</td>
                <td>${esc(u.username)}</td>
                <td>${esc(u.email || '—')}</td>
                <td>
                  <span class="pill ${u.active ? 'Completed' : 'Cancelled'}">
                    ${u.active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td>${u.createdAt ? dateLabel(u.createdAt) : '—'}</td>
                <td>
                  <button class="text-btn"
                    onclick="manageAccount('${esc(String(u.userId || ''))}')">
                    Manage
                  </button>
                </td>
              </tr>
            `).join('')
            || '<tr><td colspan="7">No receptionist accounts yet. Use “Create Receptionist Account”.</td></tr>'
          }
        </tbody>
      </table>
    </div>
  `;
}
