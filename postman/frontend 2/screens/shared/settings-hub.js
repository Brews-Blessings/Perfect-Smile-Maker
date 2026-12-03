/* ==========================================================================
   Settings — hub.
   Settings is a parent module. Each sub-module lives in its own file per role:
     screens/owner/settings/*.js          editable pages
     screens/receptionist/settings/*.js   view-only pages (Account stays editable)
   and registers itself in SCREENS.<role>.settings.<key> as:
     { title, subtitle, render() -> html }
   ========================================================================== */
let logFrom = '', logTo = '', logRole = 'all';   // Activity Log filters

function settingsPage() {
  const mods = roleScreens().settings;
  if (!mods[settingsSub]) settingsSub = 'account';
  const m = mods[settingsSub];
  return pageHead(m.title, m.subtitle, '', 'Settings') + m.render();
}
