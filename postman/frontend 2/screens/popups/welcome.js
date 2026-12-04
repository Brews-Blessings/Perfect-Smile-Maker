/* Pop-ups: Welcome (after login) and Owner account created */
function showWelcomePopup() {
  showModal('Welcome, ' + esc(user.name) + '!', `
    <div class="welcome-content">
      <img class="welcome-logo" src="assets/logo.png" alt="Perfect Smile Maker logo">
      <p>Welcome back to <b>Perfect Smile Maker</b>.</p>
      <span class="welcome-caption">Your clinic workspace is ready.</span>
    </div>`, '', 'welcome');
}
function showOwnerCreatedPopup(name) {
  showModal('Welcome, ' + esc(name) + '!', '<p>Your owner account has been created successfully.</p>', '', 'small');
}
