'use strict';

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

function getClinicDateTime(timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date());

  const values = {};

  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  }

  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second}`;
}

function localDateTimeValue(value) {
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/
  );

  if (!match) {
    return NaN;
  }

  const [
    ,
    year,
    month,
    day,
    hour,
    minute,
    second
  ] = match;

  return Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second)
  );
}

function getTimeInMinutes(time) {
  if (
    typeof time !== 'string' ||
    !/^\d{2}:\d{2}(:\d{2})?$/.test(time)
  ) {
    return NaN;
  }

  const [hours, minutes] = time
    .slice(0, 5)
    .split(':')
    .map(Number);

  if (
    hours > 23 ||
    minutes > 59
  ) {
    return NaN;
  }

  return hours * 60 + minutes;
}

// ============================================
// GET AVAILABLE DOCTOR SLOTS
// GET /api/slots?doctor_id=1&date=YYYY-MM-DD
// ============================================

router.get(
  '/',
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      // ========================================
      // VALIDATE INPUT
      // ========================================

      const doctorId = Number(req.query.doctor_id);
      const date = req.query.date;

      if (!Number.isInteger(doctorId) || doctorId < 1) {
        return res.status(400).json({
          success: false,
          message: 'A valid doctor ID is required.'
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
          message: 'Active doctor not found.'
        });
      }

      // ========================================
      // GET CLINIC SETTINGS
      // ========================================

      const [settingsRows] = await db.query(
        `
          SELECT setting_key, setting_value
          FROM settings
        `
      );

      const settings = Object.fromEntries(
        settingsRows.map(row => [
          row.setting_key,
          row.setting_value
        ])
      );

      const timezone =
        settings.clinic_timezone || 'Asia/Manila';

      try {
        new Intl.DateTimeFormat('en-US', {
          timeZone: timezone
        });
      } catch (error) {
        console.error('Invalid clinic timezone:', error);

        return res.status(500).json({
          success: false,
          message: 'Invalid clinic timezone configuration.'
        });
      }

      const minAdvanceHours = Number(
        settings.booking_min_advance_hours ?? 0
      );

      const duration = Number(
        settings.appointment_duration_minutes ?? 60
      );

      if (
        !Number.isFinite(minAdvanceHours) ||
        minAdvanceHours < 0 ||
        !Number.isFinite(duration) ||
        duration <= 0
      ) {
        return res.status(500).json({
          success: false,
          message: 'Invalid appointment settings configuration.'
        });
      }

      // ========================================
      // GET CURRENT CLINIC DATE AND TIME
      // ========================================

      const currentClinicDateTime =
        getClinicDateTime(timezone);

      const currentClinicDate =
        currentClinicDateTime.slice(0, 10);

      if (date < currentClinicDate) {
        return res.status(400).json({
          success: false,
          message: 'Cannot check availability for a past date.'
        });
      }

      const currentClinicValue =
        localDateTimeValue(currentClinicDateTime);

      const minimumBookingValue =
        currentClinicValue +
        minAdvanceHours * 60 * 60 * 1000;

      // ========================================
      // CHECK OPERATING DAY
      // Monday = 1, Sunday = 7
      // ========================================

      const [calendar] = await db.query(
        `
          SELECT WEEKDAY(?) + 1 AS day_of_week
        `,
        [date]
      );

      const [days] = await db.query(
        `
          SELECT is_open
          FROM clinic_operating_day
          WHERE day_of_week = ?
        `,
        [calendar[0].day_of_week]
      );

      // ========================================
      // CHECK CLINIC CLOSURE
      // ========================================

      const [closures] = await db.query(
        `
          SELECT reason
          FROM clinic_closure
          WHERE closure_date = ?
            AND is_active = 1
            AND is_archived = 0
        `,
        [date]
      );

      if (
        !days.length ||
        Number(days[0].is_open) !== 1 ||
        closures.length > 0
      ) {
        return res.json({
          success: true,
          message: 'Clinic is closed on the selected date.',
          data: {
            doctor: doctors[0].doctor_name,
            date,
            closed: true,
            closure_reason: closures[0]?.reason || null,
            slots: []
          }
        });
      }

      // ========================================
      // GET CLINIC OPERATING HOURS
      // ========================================

      const openingTime =
        settings.clinic_opening_time || '09:00';

      const closingTime =
        settings.clinic_closing_time || '18:00';

      const openingMinutes =
        getTimeInMinutes(openingTime);

      const closingMinutes =
        getTimeInMinutes(closingTime);

      if (
        !Number.isFinite(openingMinutes) ||
        !Number.isFinite(closingMinutes) ||
        closingMinutes > 1440 ||
        openingMinutes >= closingMinutes
      ) {
        return res.status(500).json({
          success: false,
          message: 'Invalid clinic operating hours configuration.'
        });
      }

      // ========================================
      // GET ACTIVE CLINIC SLOTS
      // ========================================

      const [slots] = await db.query(
        `
          SELECT
            TIME_FORMAT(slot_time, '%H:%i:%s') AS time
          FROM clinic_slot
          WHERE is_active = 1
            AND is_archived = 0
          ORDER BY slot_time
        `
      );

      // ========================================
      // GET EXISTING DOCTOR APPOINTMENTS
      // ========================================

      const [booked] = await db.query(
        `
          SELECT
            DATE_FORMAT(
              a.appointment_datetime,
              '%Y-%m-%d %H:%i:%s'
            ) AS appointment_datetime
          FROM appointment a
          INNER JOIN appointment_status s
            ON s.status_name = a.appointment_status
            AND s.occupies_slot = 1
          WHERE a.doctor_id = ?
            AND DATE(a.appointment_datetime) = ?
        `,
        [doctorId, date]
      );

      const bookedStarts = booked.map(row =>
        localDateTimeValue(row.appointment_datetime)
      );

      // ========================================
      // DETERMINE SLOT AVAILABILITY
      // ========================================

      const result = slots.map(slot => {
        const slotTime = slot.time;

        const startMinutes = getTimeInMinutes(slotTime);
        const validSlotTime = Number.isFinite(startMinutes);
        const endMinutes = startMinutes + duration;

        const startValue = validSlotTime
          ? localDateTimeValue(`${date} ${slotTime}`)
          : NaN;

        const endValue = startValue + duration * 60000;

        const outsideOperatingHours =
          !validSlotTime ||
          !Number.isFinite(startValue) ||
          startMinutes < openingMinutes ||
          endMinutes > closingMinutes;

        const isPastTime =
          startValue <= currentClinicValue;

        const isTooSoon =
          startValue < minimumBookingValue;

        const overlaps = bookedStarts.some(existingStart => {
          const existingEnd =
            existingStart + duration * 60000;

          return (
            startValue < existingEnd &&
            endValue > existingStart
          );
        });

        let reason = null;

        if (outsideOperatingHours) {
          reason = 'Outside clinic operating hours.';
        } else if (isPastTime) {
          reason = 'This time slot has already passed.';
        } else if (isTooSoon) {
          reason =
            'Minimum advance booking period has not been met.';
        } else if (overlaps) {
          reason = 'Already booked.';
        }

        const endTime = validSlotTime
          ? `${String(Math.floor((endMinutes % 1440) / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}:00`
          : null;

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