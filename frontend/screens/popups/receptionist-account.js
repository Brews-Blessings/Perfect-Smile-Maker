
/* Owner-only receptionist account management.
   Accounts are created and loaded through the backend API. */

let receptionistCache = [];

function receptionists() {
  return receptionistCache;
}

function receptionistByName(username) {
  return receptionistCache.find(x => x.username === username);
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
      username: u.username,
      name: u.fullName,
      role: 'Receptionist',
      email: u.email,
      phoneNumber: u.phoneNumber,
      birthdate: u.birthdate,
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
      username: created.username,
      name: created.fullName,
      role: 'Receptionist',
      email: created.email,
      phoneNumber: created.phoneNumber,
      birthdate: created.birthdate,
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

/* Editing is temporarily read-only until backend update endpoints are added. */
function manageAccount(username) {
  const a = receptionistByName(username);

  if (!isOwner() || !a) {
    toast('Only receptionist accounts can be viewed here.', 'err');
    return;
  }

  showModal('Receptionist account details', `
    <div class="field">
      <label>Full name</label>
      <input value="${esc(a.name)}" disabled>
    </div>
    <div class="field">
      <label>Role</label>
      <input value="Receptionist" disabled>
    </div>
    <div class="field">
      <label>Username</label>
      <input value="${esc(a.username)}" disabled>
    </div>
    <div class="field">
      <label>Email</label>
      <input value="${esc(a.email || '')}" disabled>
    </div>
    <div class="field">
      <label>Phone number</label>
      <input value="${esc(a.phoneNumber || '')}" disabled>
    </div>
    <div class="field">
      <label>Birthdate</label>
      <input value="${esc(a.birthdate || '')}" disabled>
    </div>
    <div class="field">
      <label>Account status</label>
      <input value="${a.active ? 'Active' : 'Inactive'}" disabled>
    </div>
    <p class="muted-small">
      Account editing and password resets will be connected after the
      backend update endpoints are implemented.
    </p>
  `, '<button class="btn" type="button" onclick="closeModal()">Close</button>');
}
