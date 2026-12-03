/* Start-up: keep tabs in sync via localStorage, then draw the app. */
window.addEventListener('storage', () => { db = load(); if (user) { user = db.users.find(u => u.username === user.username) || null; } render(); });
render();
