'use strict';

const router = require('express').Router();
const db = require('../db');
const {
  authenticateToken,
  authorizeRoles
} = require('../middleware/auth');

// GET /api/dashboard
// GET /api/dashboard/summary

router.get(
  ['/', '/summary'],
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      // 1. Total active patients
      const [patientRows] = await db.query(`
        SELECT COUNT(*) AS totalPatients
        FROM patient
        WHERE is_active = 1
          AND is_archived = 0
      `);

      // 2. Total appointments
      const [appointmentRows] = await db.query(`
        SELECT COUNT(*) AS totalAppointments
        FROM appointment
      `);

      // 3. Today's appointments
      const [todayRows] = await db.query(`
        SELECT COUNT(*) AS todayAppointments
        FROM appointment
        WHERE DATE(appointment_datetime) = CURDATE()
      `);

      // 4. Scheduled appointments
      const [scheduledRows] = await db.query(`
        SELECT COUNT(*) AS scheduledAppointments
        FROM appointment
        WHERE appointment_status = 'Scheduled'
      `);

      // 5. Completed appointments
      const [completedRows] = await db.query(`
        SELECT COUNT(*) AS completedAppointments
        FROM appointment
        WHERE appointment_status = 'Completed'
      `);

      // 6. Cancelled appointments
      const [cancelledRows] = await db.query(`
        SELECT COUNT(*) AS cancelledAppointments
        FROM appointment
        WHERE appointment_status = 'Cancelled'
      `);

      // 7. Today's appointment list
      const [todayAppointmentList] = await db.query(`
        SELECT
          a.appointment_id,
          a.patient_id,
          p.full_name AS patient_name,
          p.phone_number,
          a.doctor_id,
          d.doctor_name,
          a.service_id,
          a.procedure_type,
          a.booking_type,
          a.appointment_datetime,
          a.appointment_status
        FROM appointment a
        INNER JOIN patient p
          ON a.patient_id = p.patient_id
        INNER JOIN doctor d
          ON a.doctor_id = d.doctor_id
        WHERE DATE(a.appointment_datetime) = CURDATE()
        ORDER BY a.appointment_datetime ASC
      `);

      // 8. Appointment counts grouped by status
      const [statusRows] = await db.query(`
        SELECT
          appointment_status,
          COUNT(*) AS total
        FROM appointment
        GROUP BY appointment_status
        ORDER BY appointment_status
      `);

      const appointmentStatusSummary = {};

      statusRows.forEach(row => {
        appointmentStatusSummary[row.appointment_status] =
          Number(row.total);
      });

      return res.status(200).json({
        success: true,
        message: 'Dashboard data retrieved successfully.',
        data: {
          totalPatients: Number(patientRows[0].totalPatients),
          totalAppointments: Number(appointmentRows[0].totalAppointments),
          todayAppointments: Number(todayRows[0].todayAppointments),
          scheduledAppointments: Number(scheduledRows[0].scheduledAppointments),
          completedAppointments: Number(completedRows[0].completedAppointments),
          cancelledAppointments: Number(cancelledRows[0].cancelledAppointments),
          todayAppointmentList,
          appointmentStatusSummary
        }
      });

    } catch (error) {
      console.error('Dashboard error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve dashboard data.'
      });
    }
  }
);

module.exports = router;