
/* Backend authentication login screen */

function renderLogin() {
  document.getElementById('app').innerHTML = `
    <div class="login-wrap">
      <section class="login-art">
        <div class="logo login-logo">
          <img class="logo-img"
               src="assets/logo.png"
               alt="Perfect Smile Maker – Dental and Laboratory Clinic">
        </div>

        <h1 class="login-welcome">Welcome</h1>
        <p class="login-tagline">
          Dedicated to improve and maintain your oral health and aesthetics✨
        </p>
      </section>

      <section class="login-box">
        <h2>Welcome back</h2>
        <p class="muted">Sign in to your clinic account to continue.</p>

        <form onsubmit="login(event)">
          <div class="field">
            <label>Username</label>
            <input
              id="username"
              autocomplete="username"
              placeholder="Enter your username"
              required>
          </div>

          <div class="field">
            <label>Password</label>
            <input
              id="password"
              type="password"
              autocomplete="current-password"
              placeholder="Enter your password"
              required>
          </div>

          <div class="error" id="loginError"></div>
          <button class="btn block" type="submit">Log in</button>
        </form>
      </section>
    </div>`;
}

async function login(e) {
  e.preventDefault();

  const u = document.getElementById('username').value.trim();
  const p = document.getElementById('password').value;
  const err = document.getElementById('loginError');
  const button = e.submitter;

  err.textContent = '';

  if (button) button.disabled = true;

  try {
    const backendUser = await AuthAPI.login(u, p);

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

    log('Login', 'Signed in');
    render();
    showWelcomePopup();

    await loadReferenceData();
    renderPage();

  } catch (error) {
    err.textContent = error.message ||
      'Invalid username or password.';

    if (button) button.disabled = false;
  }
}
