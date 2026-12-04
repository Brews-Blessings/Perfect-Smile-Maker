
const router = require('express').Router();
const db = require('../db');

const {
  authenticateToken,
  authorizeRoles
} = require('../middleware/auth');

// ============================================
// HELPER FUNCTIONS
// ============================================

function validDate(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

router.get('/slots', authenticateToken, async (req, res) => {
  try {
    const { doctor_id, date } = req.query;

    const selectedDoctor = Number(doctor_id);

    // Validate required parameters
    if (!doctor_id || !date) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a doctor ID and appointment date.'
      });
    }

    // Validate doctor ID
    if (!Number.isInteger(selectedDoctor) || selectedDoctor <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid doctor ID.'
      });
    }

      if (!validDate(date)) {
        return res.status(400).json({
          success: false,
          message: 'A valid date in YYYY-MM-DD format is required.'
        });
      }

      // ========================================
      // CHECK DOCTOR
      // ========================================

      const [doctors] = await db.query(
        `
          SELECT doctor_id, doctor_name
          FROM doctor
          WHERE doctor_id = ?
            AND is_active = 1
            AND is_archived = 0
        `,
        [doctorId]
      );

    if (!doctors.length) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found.'
      });
    }

    // Get current date and time from MySQL
    const [clockRows] = await db.query(
      'SELECT CURDATE() AS today, CURTIME() AS current_time'
    );

    const today = String(clockRows[0].today).slice(0, 10);
    const currentTime = String(clockRows[0].current_time).slice(0, 8);

    // Reject past dates
    if (date < today) {
      return res.status(400).json({
        success: false,
        message: 'Cannot check availability for a past date.'
      });
    }

    // Retrieve booked appointment times
    // Only cancelled appointments are excluded.
    const [appointments] = await db.query(
      `SELECT TIME(appointment_datetime) AS appointment_time
       FROM appointment
       WHERE doctor_id = ?
         AND DATE(appointment_datetime) = ?
         AND appointment_status <> 'Cancelled'`,
      [selectedDoctor, date]
    );

    // Store booked times
    const bookedTimes = new Set(
      appointments.map(appointment =>
        String(appointment.appointment_time).substring(0, 8)
      )
    );

    // Determine slot availability
    const slots = CLINIC_TIMES.map(time => {
      const isPastTime = date === today && time <= currentTime;

        return {
          time: slotTime,
          end_time: endTime,
          duration_minutes: duration,
          available: reason === null,
          reason
        };
      });

      // ========================================
      // RESPONSE
      // ========================================

      return res.json({
        success: true,
        message: 'Doctor availability retrieved successfully.',
        data: {
          doctor: doctors[0].doctor_name,
          date,
          closed: false,
          appointment_duration_minutes: duration,
          slots: result
        }
      });

    } catch (error) {
      console.error('Doctor availability error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve doctor availability.'
      });
    }
  }
);

// ============================================
// EXPORT ROUTER
// ============================================

module.exports = router;
