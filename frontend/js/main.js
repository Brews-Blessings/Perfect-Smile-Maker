
/* Start-up and session restoration */

async function initializeApp() {
  const token = getAuthToken();

  user = null;

  if (token) {
    try {
      const backendUser = await AuthAPI.me();

      user = {
        id: backendUser.user_id,
        name: backendUser.full_name,
        username: backendUser.username,
        role: backendUser.role.toLowerCase() === 'owner'
          ? 'Owner'
          : 'Receptionist'
      };

      view = 'appointments';
      navOpen = NAV_CLOSED();

    } catch (error) {
      AuthAPI.logout();
      user = null;
    }
  }

  render();

  if (user) {
    await loadReferenceData();
    renderPage();
  }
}

// Sync database changes from other tabs.
window.addEventListener('storage', (event) => {
  if (event.key === 'psm_token') {
    initializeApp();
    return;
  }

  const keep = {
    doctors: db.doctors,
    services: db.services,
    patients: db.patients
  };

  db = Object.assign(load(), keep);
  render();
});

// Start the application.
initializeApp();
