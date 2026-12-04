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
  if (typeof value !== 'string') {
    return NaN;
  }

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

  const yearNumber = Number(year);
  const monthNumber = Number(month);
  const dayNumber = Number(day);
  const hourNumber = Number(hour);
  const minuteNumber = Number(minute);
  const secondNumber = Number(second);

  if (
    monthNumber < 1 || monthNumber > 12 ||
    dayNumber < 1 || dayNumber > 31 ||
    hourNumber > 23 ||
    minuteNumber > 59 ||
    secondNumber > 59
  ) {
    return NaN;
  }

  const timestamp = Date.UTC(
    yearNumber,
    monthNumber - 1,
    dayNumber,
    hourNumber,
    minuteNumber,
    secondNumber
  );

  const parsed = new Date(timestamp);

  if (
    parsed.getUTCFullYear() !== yearNumber ||
    parsed.getUTCMonth() !== monthNumber - 1 ||
    parsed.getUTCDate() !== dayNumber
  ) {
    return NaN;
  }

  return timestamp;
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

  if (hours > 23 || minutes > 59) {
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
      // ----------------------------------------
      // 1. VALIDATE INPUT
      // ----------------------------------------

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

      // ----------------------------------------
      // 2. CHECK DOCTOR
      // ----------------------------------------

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

      // ----------------------------------------
      // 3. GET CLINIC SETTINGS
      // ----------------------------------------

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

      // Validate timezone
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

      const duration = Number(
        settings.appointment_duration_minutes ?? 60
      );

      if (
        !Number.isFinite(duration) ||
        duration <= 0
      ) {
        return res.status(500).json({
          success: false,
          message: 'Invalid appointment duration configuration.'
        });
      }

      // ----------------------------------------
      // 4. GET CURRENT CLINIC DATE AND TIME
      // ----------------------------------------

      const currentClinicDateTime =
        getClinicDateTime(timezone);

      const currentClinicDate =
        currentClinicDateTime.slice(0, 10);

      const currentClinicValue =
        localDateTimeValue(currentClinicDateTime);

      if (!Number.isFinite(currentClinicValue)) {
        throw new Error(
          'Unable to determine current clinic date and time.'
        );
      }

      if (date < currentClinicDate) {
        return res.status(400).json({
          success: false,
          message: 'Cannot check availability for a past date.'
        });
      }

      // ----------------------------------------
      // 5. CHECK CLINIC OPERATING DAY
      // ----------------------------------------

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

      // ----------------------------------------
      // 6. CHECK CLINIC CLOSURES
      // ----------------------------------------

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
            appointment_duration_minutes: duration,
            slots: []
          }
        });
      }

      // ----------------------------------------
      // 7. GET CLINIC OPERATING HOURS
      // ----------------------------------------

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
        openingMinutes >= closingMinutes
      ) {
        return res.status(500).json({
          success: false,
          message: 'Invalid clinic operating hours configuration.'
        });
      }

      // ----------------------------------------
      // 8. GET ACTIVE CLINIC SLOTS
      // ----------------------------------------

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

      // ----------------------------------------
      // 9. GET EXISTING DOCTOR APPOINTMENTS
      // ----------------------------------------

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

      const bookedStarts = booked
        .map(row =>
          localDateTimeValue(row.appointment_datetime)
        )
        .filter(Number.isFinite);

      // ----------------------------------------
      // 10. DETERMINE SLOT AVAILABILITY
      // ----------------------------------------

      const result = slots.map(slot => {
        const slotTime = slot.time;

        const startMinutes =
          getTimeInMinutes(slotTime);

        const endMinutes =
          startMinutes + duration;

        const startValue =
          localDateTimeValue(`${date} ${slotTime}`);

        const endValue =
          startValue + duration * 60000;

        // Check if slot is outside clinic hours
        const outsideOperatingHours =
          !Number.isFinite(startMinutes) ||
          !Number.isFinite(startValue) ||
          startMinutes < openingMinutes ||
          endMinutes > closingMinutes;

        // Check if slot has already passed
        const isPastTime =
          startValue <= currentClinicValue;

        // Check if slot overlaps an existing appointment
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
        } else if (overlaps) {
          reason = 'Already booked.';
        }

        return {
          time: slotTime,

          end_time: Number.isFinite(endMinutes)
            ? `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}:00`
            : null,

          duration_minutes: duration,
          available: reason === null,
          reason
        };
      });

      // ----------------------------------------
      // 11. RETURN AVAILABLE SLOTS
      // ----------------------------------------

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