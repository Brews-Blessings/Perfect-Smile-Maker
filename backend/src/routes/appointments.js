'use strict';

const router = require('express').Router();
const db = require('../db');
const {
  authenticateToken,
  authorizeRoles
} = require('../middleware/auth');

const BOOKING_TYPES = ['Online', 'Walk-in'];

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

function parseDateTime(value) {
  if (typeof value !== 'string') return null;

  const match = value.match(
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/
  );

  if (!match || !validDate(match[1])) return null;

  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = Number(match[4] || '0');

  if (
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }

  const time = `${match[2]}:${match[3]}:${match[4] || '00'}`;

  return {
    date: match[1],
    time,
    mysql: `${match[1]} ${time}`
  };
}

function fail(res, status, message) {
  return res.status(status).json({
    success: false,
    data: null,
    message
  });
}

async function getSettings(connection) {
  const [rows] = await connection.query(
    `
      SELECT setting_key, setting_value
      FROM settings
    `
  );

  return Object.fromEntries(
    rows.map(row => [
      row.setting_key,
      row.setting_value
    ])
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

// Converts a local clinic datetime into a comparable numeric value.
function localDateTimeValue(value) {
  const parsed = parseDateTime(value);

  if (!parsed) return NaN;

  const [year, month, day] = parsed.date.split('-').map(Number);
  const [hour, minute, second] = parsed.time.split(':').map(Number);

  return Date.UTC(
    year,
    month - 1,
    day,
    hour,
    minute,
    second
  );
}

function addMinutesToTime(date, time, minutes) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute, second] = time.split(':').map(Number);

  const result = new Date(
    Date.UTC(
      year,
      month - 1,
      day,
      hour,
      minute,
      second
    ) + minutes * 60000
  );

  return result;
}

function getTimeInMinutes(date) {
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

// ============================================
// GET ALL APPOINTMENTS
// GET /api/appointments
// ============================================

router.get(
  '/',
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      const role = String(req.user.role || '').toLowerCase();

      const conditions = [];
      const params = [];

      // Filter by one date OR a date range (useful for calendar views).
      if (req.query.date && (req.query.date_from || req.query.date_to)) {
        return fail(res, 400, 'Use either date or date_from/date_to, not both.');
      }

      if (req.query.date) {
        if (!validDate(req.query.date)) {
          return fail(res, 400, 'Invalid date. Use YYYY-MM-DD.');
        }

        conditions.push('a.appointment_datetime >= ? AND a.appointment_datetime < DATE_ADD(?, INTERVAL 1 DAY)');
        params.push(req.query.date, req.query.date);
      } else if (req.query.date_from || req.query.date_to) {
        const dateFrom = req.query.date_from || req.query.date_to;
        const dateTo = req.query.date_to || req.query.date_from;

        if (!validDate(dateFrom) || !validDate(dateTo)) {
          return fail(res, 400, 'Invalid date range. Use YYYY-MM-DD for date_from and date_to.');
        }
        if (dateFrom > dateTo) {
          return fail(res, 400, 'date_from must be earlier than or equal to date_to.');
        }

        conditions.push('a.appointment_datetime >= ? AND a.appointment_datetime < DATE_ADD(?, INTERVAL 1 DAY)');
        params.push(dateFrom, dateTo);
      }

      // Optional patient and service filters.
      for (const [queryKey, column, label] of [
        ['patient_id', 'a.patient_id', 'patient'],
        ['service_id', 'a.service_id', 'service']
      ]) {
        if (req.query[queryKey] !== undefined && req.query[queryKey] !== '') {
          const id = Number(req.query[queryKey]);
          if (!Number.isInteger(id) || id < 1) {
            return fail(res, 400, `Invalid ${label} ID.`);
          }
          conditions.push(`${column} = ?`);
          params.push(id);
        }
      }

      // Filter by appointment status.
      if (req.query.status) {
        const [statusRows] = await db.query(
          `
            SELECT status_name
            FROM appointment_status
            WHERE status_name = ?
          `,
          [req.query.status]
        );

        if (!statusRows.length) {
          return fail(res, 400, 'Invalid appointment status.');
        }

        conditions.push(
          'a.appointment_status = ?'
        );

        params.push(req.query.status);
      }

      // Filter by booking type.
      if (req.query.booking_type) {
        if (!BOOKING_TYPES.includes(req.query.booking_type)) {
          return fail(res, 400, 'Invalid booking type.');
        }

        conditions.push(
          'a.booking_type = ?'
        );

        params.push(req.query.booking_type);
      }

      // Filter by doctor.
      if (req.query.doctor_id) {
        const doctorId = Number(req.query.doctor_id);

        if (
          !Number.isInteger(doctorId) ||
          doctorId < 1
        ) {
          return fail(res, 400, 'Invalid doctor ID.');
        }

        conditions.push(
          'a.doctor_id = ?'
        );

        params.push(doctorId);
      }

      const where = conditions.length
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

      const from = `
        FROM appointment a
        INNER JOIN patient p
          ON p.patient_id = a.patient_id
        INNER JOIN doctor d
          ON d.doctor_id = a.doctor_id
        INNER JOIN user u
          ON u.user_id = a.user_id
        LEFT JOIN cancellation_reason cr
          ON cr.cancellation_reason_id = a.cancellation_reason_id
        ${where}
      `;

      let page = null;
      let limit = null;
      let total = null;
      let paginationSql = '';

      const queryParams = [...params];

      // Owner pagination.
      if (role === 'owner') {
        page = Number(req.query.page || 1);
        limit = Number(req.query.limit || 10);

        if (
          !Number.isInteger(page) ||
          page < 1 ||
          !Number.isInteger(limit) ||
          limit < 1 ||
          limit > 100
        ) {
          return fail(
            res,
            400,
            'Invalid pagination. Page must be positive and limit must be 1–100.'
          );
        }

        const [count] = await db.query(
          `SELECT COUNT(*) AS total ${from}`,
          params
        );

        total = Number(count[0].total);

        paginationSql = 'LIMIT ? OFFSET ?';

        queryParams.push(
          limit,
          (page - 1) * limit
        );
      }

      const [rows] = await db.query(
        `
          SELECT
            a.appointment_id,
            a.patient_id,
            p.full_name AS patient_name,
            p.phone_number,
            a.doctor_id,
            d.doctor_name,
            a.user_id,
            u.full_name AS created_by,
            a.service_id,
            a.procedure_type,
            a.booking_type,
            a.appointment_datetime,
            a.appointment_status,
            a.cancellation_reason_id,
            cr.reason_name AS cancellation_reason,
            a.cancellation_notes,
            a.created_at,
            a.updated_at
          ${from}
          ORDER BY a.appointment_datetime DESC
          ${paginationSql}
        `,
        queryParams
      );

      return res.json({
        success: true,
        data: {
          appointments: rows,
          pagination:
            role === 'owner'
              ? {
                  page,
                  limit,
                  total,
                  totalPages: Math.ceil(total / limit)
                }
              : null
        },
        message: 'Appointments retrieved successfully.'
      });

    } catch (error) {
      console.error(
        'Appointment retrieval error:',
        error
      );

      return fail(
        res,
        500,
        'Unable to retrieve appointments.'
      );
    }
  }
);

// ============================================
// CREATE APPOINTMENT
// POST /api/appointments
// ============================================

router.post(
  '/',
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    let conn;
    let lockName;
    let lockAcquired = false;

    try {
      const patientId = Number(req.body.patient_id);
      const doctorId = Number(req.body.doctor_id);

      const userId = Number(
        req.user.userId ||
        req.user.user_id ||
        req.user.id
      );

      const parsed = parseDateTime(
        req.body.appointment_datetime
      );

      const procedure =
        typeof req.body.procedure_type === 'string'
          ? req.body.procedure_type.trim()
          : '';

      const serviceId =
        req.body.service_id == null ||
        req.body.service_id === ''
          ? null
          : Number(req.body.service_id);

      const role = String(
        req.user.role || ''
      ).toLowerCase();

      const bookingType =
        role === 'receptionist'
          ? 'Walk-in'
          : (req.body.booking_type || 'Online');

      // Validate required fields.
      if (
        !Number.isInteger(patientId) ||
        patientId < 1 ||
        !Number.isInteger(doctorId) ||
        doctorId < 1 ||
        !Number.isInteger(userId) ||
        userId < 1 ||
        !parsed
      ) {
        return fail(
          res,
          400,
          'Provide valid patient, doctor, user, and appointment date/time.'
        );
      }

      if (!BOOKING_TYPES.includes(bookingType)) {
        return fail(
          res,
          400,
          'Booking type must be Online or Walk-in.'
        );
      }

      if (procedure.length > 50) {
        return fail(
          res,
          400,
          'Procedure type must not exceed 50 characters.'
        );
      }

      if (
        serviceId !== null &&
        (
          !Number.isInteger(serviceId) ||
          serviceId < 1
        )
      ) {
        return fail(res, 400, 'Invalid service ID.');
      }

      conn = await db.getConnection();

      const settings = await getSettings(conn);

      const minAdvance = Math.max(
        0,
        Number(settings.booking_min_advance_hours || 0)
      );

      const duration = Math.max(
        1,
        Number(settings.appointment_duration_minutes || 60)
      );

      const timezone =
        settings.clinic_timezone || 'Asia/Manila';

      // Validate timezone.
      try {
        new Intl.DateTimeFormat('en-US', {
          timeZone: timezone
        });
      } catch {
        return fail(
          res,
          500,
          'Invalid clinic timezone configuration.'
        );
      }

      // ========================================
      // MINIMUM ADVANCE BOOKING CHECK
      // ========================================

      const currentClinicDateTime = getClinicDateTime(timezone);
      const currentClinicDate = currentClinicDateTime.slice(0, 10);

      // Receptionists can only create Walk-in appointments for the
      // clinic's current date. The active-slot and overlap checks below
      // ensure that the selected time is actually available.
      if (role === 'receptionist' && parsed.date !== currentClinicDate) {
        return fail(
          res,
          400,
          'Receptionists can only create Walk-in appointments for the current clinic date.'
        );
      }

      const appointmentValue = localDateTimeValue(
        parsed.mysql
      );

      const currentValue = localDateTimeValue(
        currentClinicDateTime
      );

      const secondsUntil =
        (appointmentValue - currentValue) / 1000;

      if (
  bookingType === 'Online' &&
  secondsUntil < minAdvance * 3600
) {
  return fail(
    res,
    400,
    `Online appointments must be booked at least ${minAdvance} hour(s) in advance.`
  );
}
      // ========================================
      // CHECK PATIENT
      // ========================================

      const [patients] = await conn.query(
        `
          SELECT patient_id
          FROM patient
          WHERE patient_id = ?
            AND is_active = 1
            AND is_archived = 0
        `,
        [patientId]
      );

      if (!patients.length) {
        return fail(
          res,
          404,
          'Active patient not found.'
        );
      }

      // ========================================
      // CHECK DOCTOR
      // ========================================

      const [doctors] = await conn.query(
        `
          SELECT doctor_id
          FROM doctor
          WHERE doctor_id = ?
            AND is_active = 1
            AND is_archived = 0
        `,
        [doctorId]
      );

      if (!doctors.length) {
        return fail(
          res,
          404,
          'Active doctor not found.'
        );
      }

      // ========================================
      // CHECK SERVICE
      // ========================================

      if (serviceId !== null) {
        const [services] = await conn.query(
          `
            SELECT service_id
            FROM service
            WHERE service_id = ?
              AND is_active = 1
              AND is_archived = 0
          `,
          [serviceId]
        );

        if (!services.length) {
          return fail(
            res,
            404,
            'Active service not found.'
          );
        }
      }

      // ========================================
      // CHECK CLINIC SLOT
      // ========================================

      const [slots] = await conn.query(
        `
          SELECT slot_time
          FROM clinic_slot
          WHERE slot_time = ?
            AND is_active = 1
            AND is_archived = 0
        `,
        [parsed.time]
      );

      if (!slots.length) {
        return fail(
          res,
          400,
          'Selected time is not an active clinic slot.'
        );
      }

      // ========================================
      // CHECK OPERATING DAY
      // ========================================

      const [dayRows] = await conn.query(
        `
          SELECT is_open
          FROM clinic_operating_day
          WHERE day_of_week = WEEKDAY(?) + 1
        `,
        [parsed.date]
      );

      if (
        !dayRows.length ||
        Number(dayRows[0].is_open) !== 1
      ) {
        return fail(
          res,
          400,
          'The clinic is closed on the selected day.'
        );
      }
            // ========================================
      // CHECK CLINIC CLOSURE
      // ========================================

      const [closures] = await conn.query(
        `
          SELECT closure_id
          FROM clinic_closure
          WHERE closure_date = ?
            AND is_active = 1
            AND is_archived = 0
        `,
        [parsed.date]
      );

      if (closures.length) {
        return fail(
          res,
          400,
          'The clinic is closed on the selected date.'
        );
      }

      // ========================================
      // CHECK CLINIC OPERATING HOURS
      // ========================================

      const opening =
        settings.clinic_opening_time || '09:00';

      const closing =
        settings.clinic_closing_time || '18:00';

      const openingMinutes =
        Number(opening.slice(0, 2)) * 60 +
        Number(opening.slice(3, 5));

      const closingMinutes =
        Number(closing.slice(0, 2)) * 60 +
        Number(closing.slice(3, 5));

      const appointmentStart = addMinutesToTime(
        parsed.date,
        parsed.time,
        0
      );

      const appointmentEnd = addMinutesToTime(
        parsed.date,
        parsed.time,
        duration
      );

      const startMinutes = getTimeInMinutes(
        appointmentStart
      );

      const endMinutes = getTimeInMinutes(
        appointmentEnd
      );

      const nextDay =
        appointmentEnd.getUTCDate() !== appointmentStart.getUTCDate() ||
        appointmentEnd.getUTCMonth() !== appointmentStart.getUTCMonth() ||
        appointmentEnd.getUTCFullYear() !== appointmentStart.getUTCFullYear();

      if (
        startMinutes < openingMinutes ||
        nextDay ||
        endMinutes > closingMinutes
      ) {
        return fail(
          res,
          400,
          'The appointment must start and finish within clinic operating hours.'
        );
      }

      // ========================================
      // PREVENT SIMULTANEOUS BOOKING
      // LOCK PER DOCTOR AND DATE
      // ========================================

      lockName =
        `psm_${doctorId}_${parsed.date.replace(/-/g, '')}`;

      const [lockRows] = await conn.query(
        'SELECT GET_LOCK(?, 5) AS acquired',
        [lockName]
      );

      lockAcquired =
        Number(lockRows[0].acquired) === 1;

      if (!lockAcquired) {
        return fail(
          res,
          503,
          'This doctor schedule is currently being booked. Please try again.'
        );
      }

      // ========================================
      // CHECK OVERLAPPING APPOINTMENTS
      // ========================================

      const [conflicts] = await conn.query(
        `
          SELECT a.appointment_id
          FROM appointment a
          INNER JOIN appointment_status s
            ON s.status_name = a.appointment_status
            AND s.occupies_slot = 1
          WHERE a.doctor_id = ?
            AND a.appointment_datetime < DATE_ADD(
              ?,
              INTERVAL ? MINUTE
            )
            AND DATE_ADD(
              a.appointment_datetime,
              INTERVAL ? MINUTE
            ) > ?
          LIMIT 1
        `,
        [
          doctorId,
          parsed.mysql,
          duration,
          duration,
          parsed.mysql
        ]
      );

      if (conflicts.length) {
        return fail(
          res,
          409,
          'This doctor already has an appointment during the selected time.'
        );
      }

      // ========================================
      // INSERT APPOINTMENT
      // ========================================

      const [insert] = await conn.query(
        `
          INSERT INTO appointment (
            patient_id,
            doctor_id,
            user_id,
            service_id,
            procedure_type,
            booking_type,
            appointment_datetime,
            appointment_status
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, 'Scheduled')
        `,
        [
          patientId,
          doctorId,
          userId,
          serviceId,
          procedure || null,
          bookingType,
          parsed.mysql
        ]
      );

      return res.status(201).json({
        success: true,
        data: {
          appointment_id: insert.insertId,
          patient_id: patientId,
          doctor_id: doctorId,
          user_id: userId,
          service_id: serviceId,
          procedure_type: procedure || null,
          booking_type: bookingType,
          appointment_datetime: parsed.mysql,
          appointment_status: 'Scheduled'
        },
        message: 'Appointment scheduled successfully.'
      });

    } catch (error) {
      console.error(
        'Appointment creation error:',
        error
      );

      return fail(
        res,
        500,
        'Unable to create appointment.'
      );

    } finally {
      if (conn) {
        if (lockAcquired && lockName) {
          try {
            await conn.query(
              'SELECT RELEASE_LOCK(?)',
              [lockName]
            );
          } catch (error) {
            console.error(
              'Could not release appointment lock:',
              error
            );
          }
        }

        conn.release();
      }
    }
  }
);

// ============================================
// UPDATE APPOINTMENT STATUS
// PATCH /api/appointments/:id/status
// ============================================

router.patch(
  '/:id/status',
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    const appointmentId = Number(req.params.id);

    const nextStatus = req.body.appointment_status;

    const reasonId =
  req.body.cancellation_reason_id == null ||
  req.body.cancellation_reason_id === ''
    ? null
    : Number(req.body.cancellation_reason_id);

const cancellationNotes =
  typeof req.body.cancellation_notes === 'string'
    ? req.body.cancellation_notes.trim()
    : '';

    if (
      !Number.isInteger(appointmentId) ||
      appointmentId < 1
    ) {
      return fail(
        res,
        400,
        'Invalid appointment ID.'
      );
    }

    if (
      !['Scheduled', 'Completed', 'Cancelled'].includes(nextStatus)
    ) {
      return fail(
        res,
        400,
        'Status must be Scheduled, Completed, or Cancelled.'
      );
    }

 if (
  nextStatus === 'Cancelled' &&
  (
    (reasonId === null && !cancellationNotes) ||
    (reasonId !== null && cancellationNotes)
  )
) {
  return fail(
    res,
    400,
    'Provide either a cancellation reason ID or cancellation notes, not both.'
  );
}

if (
  reasonId !== null &&
  (
    !Number.isInteger(reasonId) ||
    reasonId < 1
  )
) {
  return fail(
    res,
    400,
    'Invalid cancellation reason ID.'
  );
}

if (
  nextStatus !== 'Cancelled' &&
  (
    reasonId !== null ||
    cancellationNotes
  )
) {
  return fail(
    res,
    400,
    'Cancellation details are only allowed for cancelled appointments.'
  );
}

    let conn;

    try {
      conn = await db.getConnection();

      await conn.beginTransaction();

      // ========================================
      // GET CURRENT APPOINTMENT
      // ========================================

      const [currentRows] = await conn.query(
        `
          SELECT
            appointment_id,
            appointment_status,
            DATE_FORMAT(
              appointment_datetime,
              '%Y-%m-%d %H:%i:%s'
            ) AS appointment_datetime
          FROM appointment
          WHERE appointment_id = ?
          FOR UPDATE
        `,
        [appointmentId]
      );

      if (!currentRows.length) {
        await conn.rollback();

        return fail(
          res,
          404,
          'Appointment not found.'
        );
      }

      const currentAppointment = currentRows[0];

      const currentStatus =
        currentAppointment.appointment_status;

      if (currentStatus === nextStatus) {
        await conn.rollback();

        return fail(
          res,
          409,
          'Appointment already has this status.'
        );
      }

      // ========================================
      // CHECK ALLOWED STATUS TRANSITION
      // ========================================

      const [allowed] = await conn.query(
        `
          SELECT 1
          FROM status_transition
          WHERE from_status = ?
            AND to_status = ?
        `,
        [
          currentStatus,
          nextStatus
        ]
      );

      if (!allowed.length) {
        await conn.rollback();

        return fail(
          res,
          409,
          `Transition from ${currentStatus} to ${nextStatus} is not allowed.`
        );
      }

// ========================================
// VALIDATE CANCELLATION REASON
// ========================================

if (nextStatus === 'Cancelled') {
  let isNoShow = false;

  // Validate predefined cancellation reason, if supplied.
  if (reasonId !== null) {
    const [reasons] = await conn.query(
      `
        SELECT
          cancellation_reason_id,
          is_no_show
        FROM cancellation_reason
        WHERE cancellation_reason_id = ?
          AND is_active = 1
          AND is_archived = 0
      `,
      [reasonId]
    );

    if (!reasons.length) {
      await conn.rollback();

      return fail(
        res,
        400,
        'Select an active cancellation reason.'
      );
    }

    isNoShow = Number(reasons[0].is_no_show) === 1;
  }

  // ======================================
  // CHECK CANCELLATION DEADLINE
  // No-show reasons are exempt.
  // ======================================

  if (!isNoShow) {
    const settings = await getSettings(conn);

    const cancellationDeadline = Math.max(
      0,
      Number(
        settings.cancellation_deadline_hours || 0
      )
    );

    const timezone =
      settings.clinic_timezone || 'Asia/Manila';

    const appointmentDateTime =
      currentAppointment.appointment_datetime;

    const appointmentValue = localDateTimeValue(
      appointmentDateTime
    );

    const currentClinicDateTime = getClinicDateTime(timezone);

    const currentValue = localDateTimeValue(
      currentClinicDateTime
    );

    const secondsUntil =
      (appointmentValue - currentValue) / 1000;

    if (
      !Number.isFinite(appointmentValue) ||
      !Number.isFinite(currentValue)
    ) {
      await conn.rollback();

      return fail(
        res,
        500,
        'Unable to validate the appointment cancellation time.'
      );
    }

    if (
      secondsUntil < cancellationDeadline * 3600
    ) {
      await conn.rollback();

      return fail(
        res,
        400,
        `Appointments must be cancelled at least ${cancellationDeadline} hour(s) before the scheduled time.`
      );
    }
  }
}

      // ========================================
      // UPDATE APPOINTMENT
      // ========================================

await conn.query(
  `
    UPDATE appointment
    SET appointment_status = ?,
        cancellation_reason_id = ?,
        cancellation_notes = ?
    WHERE appointment_id = ?
  `,
  [
    nextStatus,
    reasonId,
    nextStatus === 'Cancelled'
      ? (cancellationNotes || null)
      : null,
    appointmentId
  ]
);
      await conn.commit();

      return res.json({
        success: true,
data: {
  appointment_id: appointmentId,
  appointment_status: nextStatus,
  cancellation_reason_id: reasonId,
  cancellation_notes:
    nextStatus === 'Cancelled'
      ? (cancellationNotes || null)
      : null
},
        message: 'Appointment status updated successfully.'
      });

    } catch (error) {
      if (conn) {
        try {
          await conn.rollback();
        } catch (rollbackError) {
          console.error(
            'Appointment rollback error:',
            rollbackError
          );
        }
      }

      console.error(
        'Appointment status update error:',
        error
      );

      return fail(
        res,
        500,
        'Unable to update appointment status.'
      );

    } finally {
      if (conn) {
        conn.release();
      }
    }
  }
);

// ============================================
// GET APPOINTMENT DETAILS
// GET /api/appointments/details/:id
// ============================================

router.get(
  '/details/:id',
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    const appointmentId = Number(req.params.id);

    if (!Number.isInteger(appointmentId) || appointmentId < 1) {
      return fail(res, 400, 'Invalid appointment ID.');
    }

    try {
      const [rows] = await db.query(
        `
          SELECT
            a.appointment_id,
            a.patient_id,
            p.full_name AS patient_name,
            p.phone_number,
            p.birthday,
            p.address,
            a.doctor_id,
            d.doctor_name,
            a.user_id,
            u.full_name AS created_by,
            a.service_id,
            sv.service_name,
            a.procedure_type,
            a.booking_type,
            a.appointment_datetime,
            a.appointment_status,
            a.cancellation_reason_id,
            cr.reason_name AS cancellation_reason,
            a.cancellation_notes,
            a.created_at,
            a.updated_at
          FROM appointment a
          INNER JOIN patient p ON p.patient_id = a.patient_id
          INNER JOIN doctor d ON d.doctor_id = a.doctor_id
          INNER JOIN user u ON u.user_id = a.user_id
          LEFT JOIN service sv ON sv.service_id = a.service_id
          LEFT JOIN cancellation_reason cr
            ON cr.cancellation_reason_id = a.cancellation_reason_id
          WHERE a.appointment_id = ?
          LIMIT 1
        `,
        [appointmentId]
      );

      if (!rows.length) {
        return fail(res, 404, 'Appointment not found.');
      }

      return res.json({
        success: true,
        data: rows[0],
        message: 'Appointment details retrieved successfully.'
      });
    } catch (error) {
      console.error('Appointment details retrieval error:', error);
      return fail(res, 500, 'Unable to retrieve appointment details.');
    }
  }
);

// ============================================
// GET CANCELLATION REASONS
// GET /api/appointments/cancellation-reasons
// ============================================

router.get(
  '/cancellation-reasons',
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      const [rows] = await db.query(
        `
          SELECT
            cancellation_reason_id,
            reason_name,
            is_no_show
          FROM cancellation_reason
          WHERE is_active = 1
            AND is_archived = 0
          ORDER BY sort_order, reason_name
        `
      );

      return res.json({
        success: true,
        data: rows,
        message: 'Cancellation reasons retrieved successfully.'
      });

    } catch (error) {
      console.error(
        'Cancellation reason retrieval error:',
        error
      );

      return fail(
        res,
        500,
        'Unable to retrieve cancellation reasons.'
      );
    }
  }
);

// ============================================
// EXPORT ROUTER
// ============================================

module.exports = router;
