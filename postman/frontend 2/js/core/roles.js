/* ==========================================================================
   Roles — where the Owner and Receptionist screens plug in.
   Each role file under screens/owner and screens/receptionist fills in its
   own entry here. The shared screens (screens/shared) call roleScreens()
   for the parts that differ between the two roles.
   ========================================================================== */
const SCREENS = {
  owner:        { settings: {} },
  receptionist: { settings: {} }
};
function roleScreens() { return SCREENS[isOwner() ? 'owner' : 'receptionist']; }
