/* Receptionist › Settings › Account — own profile + password only. */
SCREENS.receptionist.settings.account = {
  title: 'Account',
  subtitle: 'Manage your own account.',
  render: () => `<div class="panel"><div class="section-title" style="margin-top:0"><h3>Manage account</h3></div>${accountPanel()}</div>`
};
