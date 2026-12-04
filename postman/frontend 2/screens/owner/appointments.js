/* Owner › Appointments — the Owner can manage (change) an appointment's status. */
SCREENS.owner.appointmentCardAction = x => isLocked(x)
  ? `<span class="locked-tag">${icon('lock', 13)} Locked</span>`
  : `<button class="btn small" onclick="manageAppointment('${x.id}')">Manage status</button>`;
SCREENS.owner.appointmentRowAction = a => isLocked(a)
  ? `<span class="locked-tag">${icon('lock', 13)} Locked</span>`
  : `<button class="text-btn" onclick="manageAppointment('${a.id}')">Manage status</button>`;
