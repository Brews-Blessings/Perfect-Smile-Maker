/* Pop-up: Log out confirmation, and the logout itself (writes the Activity Log entry) */
function confirmLogout() { showModal('Log out', '<p>Are you sure you want to log out?</p>', '<button class="btn" onclick="logout()">Log out</button>', 'small'); }
function logout() {
  closeModal();

  if (user) {
    const sessionUser = {
      username: user.username,
      role: user.role,
      name: user.name
    };

    db.logs.unshift({
      ts: new Date().toISOString(),
      date: new Date().toLocaleString(),
      user: sessionUser.username,
      role: sessionUser.role,
      action: 'Logout',
      detail: 'Signed out',
      before: '',
      after: ''
    });

    save();
  }

  AuthAPI.logout();
  user = null;
  render();
}
