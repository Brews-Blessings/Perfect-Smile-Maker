/* Login screen and the one-time "Create owner account" screen */
function renderCreateOwner() {
  document.getElementById('app').innerHTML = `<div class="login-wrap owner-setup"><section class="login-art setup-art"><div class="logo login-logo"><img class="logo-img" src="assets/logo.png" alt="Perfect Smile Maker"></div><h1>Welcome to better clinic management.</h1><p>Create the clinic owner account to get started.</p></section><section class="login-box"><h2>Create owner account</h2><p class="muted">This setup can be completed only once.</p><form onsubmit="createOwner(event)"><div class="field"><label>Full name *</label><input id="ownerName" required></div><div class="field"><label>Username *</label><input id="ownerUsername" required autocomplete="username"></div><div class="field"><label>Password *</label><input id="ownerPassword" type="password" minlength="8" required autocomplete="new-password"></div><div class="field"><label>Confirm password *</label><input id="ownerConfirm" type="password" minlength="8" required></div><div class="field"><label>Phone number *</label><input id="ownerPhone" required inputmode="numeric" maxlength="11" pattern="[0-9]{11}" oninput="this.value=this.value.replace(/\D/g,'').slice(0,11)" placeholder="09XXXXXXXXX"></div><div class="field"><label>Birthdate *</label><input id="ownerBirthdate" type="date" max="${today()}" required></div><div class="error" id="setupError"></div><button class="btn block">Create account</button></form><button type="button" class="text-btn" style="margin-top:14px" onclick="renderLogin()">← Back to login</button></section></div>`;
}
function createOwner(e) {
 e.preventDefault(); if (db.users.some(x=>x.role==='Owner')) { renderLogin(); return; }
 const v=id=>document.getElementById(id).value.trim(), name=v('ownerName'), username=v('ownerUsername'), password=document.getElementById('ownerPassword').value, confirm=document.getElementById('ownerConfirm').value, phone=v('ownerPhone'), birthdate=v('ownerBirthdate');
 const err=document.getElementById('setupError'); if(password!==confirm){err.textContent='Passwords do not match.';return;} if(!/^\d{11}$/.test(phone)){err.textContent='Phone number must contain exactly 11 digits.';return;} if(db.users.some(x=>x.username.toLowerCase()===username.toLowerCase())){err.textContent='That username is already in use.';return;} if(!birthdate||birthdate>today()){err.textContent='Enter a valid birthdate.';return;}
 const owner={name,username,password,phone,birthdate,role:'Owner',createdAt:today(),active:true}; db.users.push(owner); save(); user=owner; log('Created owner account','Initial owner setup'); render(); showOwnerCreatedPopup(name);
}
function renderLogin() {
  const ownerExists = db.users.some(x => x.role === 'Owner');
  document.getElementById('app').innerHTML = `
  <div class="login-wrap">
    <section class="login-art"><div class="logo login-logo"><img class="logo-img" src="assets/logo.png" alt="Perfect Smile Maker – Dental and Laboratory Clinic"></div>
      <h1 class="login-welcome">Welcome</h1><p class="login-tagline">Dedicated to improve and maintain your oral health and aesthetics✨</p></section>
    <section class="login-box"><h2>Welcome back</h2><p class="muted">Sign in to your clinic account to continue.</p>
      <form onsubmit="login(event)">
        <div class="field"><label>Username</label><input id="username" autocomplete="username" placeholder="Enter your username" required></div>
        <div class="field"><label>Password</label><input id="password" type="password" autocomplete="current-password" placeholder="Enter your password" required></div>
        <div class="error" id="loginError"></div><button class="btn block">Log in</button>
      </form>
      ${!ownerExists ? '<button type="button" class="btn secondary block" style="margin-top:14px" onclick="renderCreateOwner()">Create Owner Account</button>' : ''}
    </section>
  </div>`;
}
function login(e) {
  e.preventDefault();
  const u = document.getElementById('username').value.trim(), p = document.getElementById('password').value;
  const found = db.users.find(x => x.username === u && x.password === p && x.active);
  if (!found) { document.getElementById('loginError').textContent = 'Invalid username or password, or the account is inactive.'; return; }
  user = found; view = 'appointments'; navOpen = NAV_CLOSED(); log('Login', 'Signed in'); render();
  showWelcomePopup();
  loadReferenceData().then(renderPage);   // doctors + services from the API
}
