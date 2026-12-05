
/* Owner › Patient Records (New / Existing Patients) — the Owner can edit patient information. */

// Edit button inside the patient table
SCREENS.owner.patientRowAction = p => {
  const patientId = p.patient_id ?? p.id;

  return `
    <button
      class="text-btn"
      onclick="editPatient('${patientId}')"
    >
      Edit
    </button>
  `;
};

// Edit button inside the patient profile/footer
SCREENS.owner.patientFileFooter = id => {
  return `
    <button
      class="btn"
      onclick="closeModal(); editPatient('${id}')"
    >
      Edit patient info
    </button>
  `;
};
