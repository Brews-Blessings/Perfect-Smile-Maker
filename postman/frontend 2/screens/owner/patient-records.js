/* Owner › Patient Records (New / Existing Patients) — the Owner can edit patient information. */
SCREENS.owner.patientRowAction = p => `<button class="text-btn" onclick="editPatient('${p.id}')">Edit</button>`;
SCREENS.owner.patientFileFooter = id => `<button class="btn" onclick="closeModal();editPatient('${id}')">Edit patient info</button>`;
