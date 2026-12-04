/* Start-up: keep tabs in sync via localStorage, then draw the app. */
window.addEventListener('storage', () => { const keep = { doctors: db.doctors, services: db.services }; db = Object.assign(load(), keep); if (user) { user = db.users.find(u => u.username === user.username) || null; } render(); });
render();
