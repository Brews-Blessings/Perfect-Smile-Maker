/* ==========================================================================
   Empty database shape + default clinic settings.
   There are NO sample records here: every list starts empty and is filled
   from the screens (or, later, from your backend / database).
   ========================================================================== */
function emptyDb() {
  return {
    users: [],            // { username, password, role: 'Owner' | 'Receptionist', name, email, phone, createdAt, active }
    doctors: [],          // loaded from the API: { id, name, phone, email, active }
    services: [],         // loaded from the API: { id, name, active }
    patients: [],         // { id, name, birthday, phone, address, occupation, civil, registered, guardian? }
    appointments: [],     // { id, patientId, patientName, date, time, service, doctor, concern, status, source, createdBy }
    logs: [],             // { ts, date, user, role, action, detail, before, after }
    redemptions: [],      // { rewardId, patientId, date, by, type, value }
    settings: {
      loyalty: { enabled: true, visitsRequired: 10, rewardType: 'Discount', rewardValue: '10% discount on the next service', expiryDays: 90, maxRewards: 0, conditions: 'Only Completed visits count toward a reward. A reward must be redeemed before it expires.' },
      open: '09:00', close: '18:00',
      days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      cutoff: 2, cancelHours: 2, minPatientAge: 3, retentionYears: 5, bookingDays: 30
    }
  };
}
