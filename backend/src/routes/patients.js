'use strict';

const router = require('express').Router();
const db = require('../db');
const {
  authenticateToken,
  authorizeRoles
} = require('../middleware/auth');

router.use(authenticateToken);

// ============================================
// HELPERS
// ============================================

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message
  });
}

function getUserId(req) {
  return Number(
    req.user?.userId ??
    req.user?.user_id ??
    req.user?.id
  );
}

function cleanOptional(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  return typeof value === 'string' ? value.trim() || null : value;
}

function validDate(value) {
  if (value === null || value === undefined || value === '') {
    return true;
  }

  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function calculateAge(birthday) {
  const birthDate = new Date(`${birthday}T00:00:00.000Z`);
  const today = new Date();

  let age = today.getUTCFullYear() - birthDate.getUTCFullYear();

  const monthDifference =
    today.getUTCMonth() - birthDate.getUTCMonth();

  const dayDifference =
    today.getUTCDate() - birthDate.getUTCDate();

  if (
    monthDifference < 0 ||
    (monthDifference === 0 && dayDifference < 0)
  ) {
    age--;
  }

  return age;
}

function validatePatient(data = {}) {
  const name = cleanOptional(data.name ?? data.full_name);
  const phone = cleanOptional(data.phone ?? data.phone_number);
  const birthday = cleanOptional(data.birthday);
  const address = cleanOptional(data.address);
  const occupation = cleanOptional(data.occupation);

  const civilStatus = cleanOptional(
    data.civilStatus ?? data.civil_status
  );

  const guardianName = cleanOptional(data.guardian_full_name);
  const guardianRelationship = cleanOptional(
    data.guardian_relationship
  );
  const guardianContact = cleanOptional(
    data.guardian_contact_number
  );

  if (!name || typeof name !== 'string') {
    return { error: 'Patient full name is required.' };
  }

  if (name.length > 50) {
    return { error: 'Patient full name must not exceed 50 characters.' };
  }

  if (phone !== null && typeof phone !== 'string') {
    return { error: 'Invalid phone number.' };
  }

  if (phone && phone.length > 20) {
    return { error: 'Phone number must not exceed 20 characters.' };
  }

  if (!validDate(birthday)) {
    return { error: 'Birthday must use YYYY-MM-DD format.' };
  }

  if (birthday) {
    const age = calculateAge(birthday);

    if (age < 0) {
      return { error: 'Birthday cannot be in the future.' };
    }

    if (age < 3) {
      return { error: 'Patient must be at least 3 years old.' };
    }
  }

  if (address && (typeof address !== 'string' || address.length > 100)) {
    return { error: 'Address must not exceed 100 characters.' };
  }

  if (
    occupation &&
    (typeof occupation !== 'string' || occupation.length > 50)
  ) {
    return { error: 'Occupation must not exceed 50 characters.' };
  }

  if (
    civilStatus &&
    (typeof civilStatus !== 'string' || civilStatus.length > 50)
  ) {
    return { error: 'Civil status must not exceed 50 characters.' };
  }

  if (
    guardianName &&
    (typeof guardianName !== 'string' || guardianName.length > 100)
  ) {
    return { error: 'Guardian name must not exceed 100 characters.' };
  }

  if (
    guardianRelationship &&
    (
      typeof guardianRelationship !== 'string' ||
      guardianRelationship.length > 50
    )
  ) {
    return { error: 'Guardian relationship must not exceed 50 characters.' };
  }

  if (
    guardianContact &&
    (typeof guardianContact !== 'string' || guardianContact.length > 20)
  ) {
    return { error: 'Guardian contact number must not exceed 20 characters.' };
  }

  const guardianFields = [
    guardianName,
    guardianRelationship,
    guardianContact
  ];

  const guardianProvided = guardianFields.filter(
    value => value !== null
  ).length;

  if (guardianProvided !== 0 && guardianProvided !== 3) {
    return {
      error: 'Please provide all guardian details: name, relationship, and contact number.'
    };
  }

  if (birthday && calculateAge(birthday) < 18 && guardianProvided !== 3) {
    return {
      error: 'Guardian information is required for patients below 18 years old.'
    };
  }

  return {
    value: {
      full_name: name,
      phone_number: phone,
      birthday,
      address,
      occupation,
      civil_status: civilStatus,
      guardian_full_name: guardianName,
      guardian_relationship: guardianRelationship,
      guardian_contact_number: guardianContact
    }
  };
}

function mapPatient(patient) {
  const isActive = Number(patient.is_active) === 1;
  const isArchived = Number(patient.is_archived) === 1;

  return {
    ...patient,
    name: patient.full_name,
    phone: patient.phone_number,
    birth: patient.birthday,
    civilStatus: patient.civil_status,
    last: patient.last_appointment || patient.last_completed_visit || null,
    status: !isActive
      ? 'Inactive'
      : (patient.last_appointment_status || 'No Appointment'),
    isActive,
    isArchived
  };
}

async function findPatientById(patientId) {
  const [rows] = await db.query(
    `SELECT
       p.patient_id,
       p.full_name,
       p.phone_number,
       p.birthday,
       p.address,
       p.occupation,
       p.civil_status,
       p.guardian_full_name,
       p.guardian_relationship,
       p.guardian_contact_number,
       p.retention_until,
       p.is_active,
       p.previous_is_active,
       p.is_archived,
       p.archived_at,
       p.created_at,
       p.updated_at
     FROM patient p
     WHERE p.patient_id = ?
     LIMIT 1`,
    [patientId]
  );

  return rows[0] || null;
}

// ============================================
// PATIENT LIST
// ============================================

async function listPatients(req, res, includeArchived = false) {
  const pageValue = req.query.page ?? '1';
  const limitValue = req.query.limit ?? req.query.perPage ?? '10';

  const page = Number(pageValue);
  const limit = Number(limitValue);

  if (
    !/^\d+$/.test(String(pageValue)) ||
    !Number.isInteger(page) ||
    page < 1 ||
    !/^\d+$/.test(String(limitValue)) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    return sendError(res, 400, 'Invalid pagination parameters.');
  }

  const registrationFrom = req.query.registrationFrom;
  const registrationTo = req.query.registrationTo;

  if (
    (registrationFrom && !validDate(registrationFrom)) ||
    (registrationTo && !validDate(registrationTo))
  ) {
    return sendError(
      res,
      400,
      'Invalid registration date. Use YYYY-MM-DD.'
    );
  }

  const conditions = [
    includeArchived
      ? 'p.is_archived = 1'
      : 'p.is_archived = 0'
  ];

  const params = [];

  if (registrationFrom) {
    conditions.push('DATE(p.created_at) >= ?');
    params.push(registrationFrom);
  }

  if (registrationTo) {
    conditions.push('DATE(p.created_at) <= ?');
    params.push(registrationTo);
  }

  const whereClause = conditions.join(' AND ');

  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total
     FROM patient p
     WHERE ${whereClause}`,
    params
  );

  const total = Number(countRows[0]?.total || 0);
  const offset = (page - 1) * limit;

  const [rows] = await db.query(
    `SELECT
       p.patient_id,
       p.full_name,
       p.phone_number,
       p.birthday,
       p.address,
       p.occupation,
       p.civil_status,
       p.guardian_full_name,
       p.guardian_relationship,
       p.guardian_contact_number,
       p.retention_until,
       p.is_active,
       p.previous_is_active,
       p.is_archived,
       p.archived_at,
       p.created_at,
       p.updated_at,
       latest.appointment_datetime AS last_appointment,
       latest.appointment_status AS last_appointment_status
     FROM patient p
     LEFT JOIN (
       SELECT
         a.patient_id,
         a.appointment_datetime,
         a.appointment_status
       FROM appointment a
       INNER JOIN (
         SELECT
           patient_id,
           MAX(appointment_datetime) AS latest_datetime
         FROM appointment
         GROUP BY patient_id
       ) latest_date
         ON latest_date.patient_id = a.patient_id
        AND latest_date.latest_datetime = a.appointment_datetime
     ) latest
       ON latest.patient_id = p.patient_id
     WHERE ${whereClause}
     ORDER BY p.full_name ASC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return res.status(200).json({
    success: true,
    message: includeArchived
      ? 'Archived patient records retrieved successfully.'
      : 'Patient records retrieved successfully.',
    data: rows.map(mapPatient),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  });
}

// ============================================
// GET /api/patients
// All non-archived patients, active or inactive
// ============================================

router.get(
  '/',
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      return await listPatients(req, res, false);
    } catch (error) {
      console.error('Patient retrieval error:', error);
      return sendError(res, 500, 'Unable to retrieve patient records.');
    }
  }
);

// ============================================
// GET /api/patients/archived
// ============================================

router.get(
  '/archived',
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      return await listPatients(req, res, true);
    } catch (error) {
      console.error('Archived patient retrieval error:', error);
      return sendError(res, 500, 'Unable to retrieve archived patient records.');
    }
  }
);

// ============================================
// GET /api/patients/:id
// ============================================

router.get(
  '/:id',
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      const patientId = Number(req.params.id);

      if (!Number.isInteger(patientId) || patientId < 1) {
        return sendError(res, 400, 'Invalid patient ID.');
      }

      const patient = await findPatientById(patientId);

      if (!patient) {
        return sendError(res, 404, 'Patient not found.');
      }

      return res.json({
        success: true,
        message: 'Patient retrieved successfully.',
        data: patient
      });
    } catch (error) {
      console.error('Patient details error:', error);
      return sendError(res, 500, 'Unable to retrieve patient information.');
    }
  }
);

// ============================================
// POST /api/patients
// Register patient
// ============================================

router.post(
  '/',
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      const validation = validatePatient(req.body || {});

      if (validation.error) {
        return sendError(res, 400, validation.error);
      }

      const patient = validation.value;
      const userId = getUserId(req);

      if (!Number.isInteger(userId) || userId < 1) {
        return sendError(res, 401, 'Unable to identify the logged-in user.');
      }

      if (patient.phone_number) {
        const [existing] = await db.query(
          `SELECT p.patient_id
           FROM patient p
           WHERE LOWER(TRIM(p.full_name)) = LOWER(TRIM(?))
             AND p.phone_number = ?
             AND p.is_archived = 0
           LIMIT 1`,
          [
            patient.full_name,
            patient.phone_number
          ]
        );

        if (existing.length) {
          return res.status(409).json({
            success: false,
            message: 'This patient is already registered. Please check the existing patient record.',
            data: {
              patient_id: existing[0].patient_id
            },
            existing: true
          });
        }
      }

      const [result] = await db.query(
        `INSERT INTO patient (
           full_name,
           phone_number,
           birthday,
           address,
           occupation,
           civil_status,
           guardian_full_name,
           guardian_relationship,
           guardian_contact_number,
           created_by
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          patient.full_name,
          patient.phone_number,
          patient.birthday,
          patient.address,
          patient.occupation,
          patient.civil_status,
          patient.guardian_full_name,
          patient.guardian_relationship,
          patient.guardian_contact_number,
          userId
        ]
      );

      return res.status(201).json({
        success: true,
        message: 'Patient registered successfully.',
        data: {
          patient_id: result.insertId,
          ...patient,
          is_active: 1,
          is_archived: 0
        },
        existing: false
      });
    } catch (error) {
      console.error('Patient registration error:', error);
      return sendError(res, 500, 'Unable to register patient.');
    }
  }
);

// ============================================
// PUT /api/patients/:id
// Update patient
// ============================================

router.put(
  '/:id',
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      const patientId = Number(req.params.id);

      if (!Number.isInteger(patientId) || patientId < 1) {
        return sendError(res, 400, 'Invalid patient ID.');
      }

      const existing = await findPatientById(patientId);

      if (!existing) {
        return sendError(res, 404, 'Patient not found.');
      }

      if (Number(existing.is_archived) === 1) {
        return sendError(
          res,
          409,
          'Archived patients must be restored before editing.'
        );
      }

      const validation = validatePatient(req.body || {});

      if (validation.error) {
        return sendError(res, 400, validation.error);
      }

      const patient = validation.value;

      if (patient.phone_number) {
        const [duplicates] = await db.query(
          `SELECT patient_id
           FROM patient
           WHERE LOWER(TRIM(full_name)) = LOWER(TRIM(?))
             AND phone_number = ?
             AND patient_id <> ?
             AND is_archived = 0
           LIMIT 1`,
          [
            patient.full_name,
            patient.phone_number,
            patientId
          ]
        );

        if (duplicates.length) {
          return res.status(409).json({
            success: false,
            message: 'A patient with the same name and phone number already exists.',
            existing: true,
            duplicatePatientId: duplicates[0].patient_id
          });
        }
      }

      await db.query(
        `UPDATE patient
         SET
           full_name = ?,
           phone_number = ?,
           birthday = ?,
           address = ?,
           occupation = ?,
           civil_status = ?,
           guardian_full_name = ?,
           guardian_relationship = ?,
           guardian_contact_number = ?
         WHERE patient_id = ?`,
        [
          patient.full_name,
          patient.phone_number,
          patient.birthday,
          patient.address,
          patient.occupation,
          patient.civil_status,
          patient.guardian_full_name,
          patient.guardian_relationship,
          patient.guardian_contact_number,
          patientId
        ]
      );

      const updatedPatient = await findPatientById(patientId);

      return res.json({
        success: true,
        message: 'Patient information updated successfully.',
        data: updatedPatient
      });
    } catch (error) {
      console.error('Patient update error:', error);
      return sendError(res, 500, 'Unable to update patient information.');
    }
  }
);

// ============================================
// PATCH /api/patients/:id/archive
// Save previous active status before archiving
// ============================================

router.patch(
  '/:id/archive',
  authorizeRoles('owner'),
  async (req, res) => {
    try {
      const patientId = Number(req.params.id);

      if (!Number.isInteger(patientId) || patientId < 1) {
        return sendError(res, 400, 'Invalid patient ID.');
      }

      const existing = await findPatientById(patientId);

      if (!existing) {
        return sendError(res, 404, 'Patient not found.');
      }

      if (Number(existing.is_archived) === 1) {
        return sendError(res, 409, 'Patient is already archived.');
      }

      await db.query(
        `UPDATE patient
         SET
           previous_is_active = is_active,
           is_active = 0,
           is_archived = 1,
           archived_at = CURRENT_TIMESTAMP
         WHERE patient_id = ?`,
        [patientId]
      );

      const archivedPatient = await findPatientById(patientId);

      return res.json({
        success: true,
        message: 'Patient archived successfully.',
        data: archivedPatient
      });
    } catch (error) {
      console.error('Patient archive error:', error);
      return sendError(res, 500, 'Unable to archive patient record.');
    }
  }
);

// ============================================
// PATCH /api/patients/:id/restore
// Restore the previous active/inactive status
// ============================================

router.patch(
  '/:id/restore',
  authorizeRoles('owner'),
  async (req, res) => {
    try {
      const patientId = Number(req.params.id);

      if (!Number.isInteger(patientId) || patientId < 1) {
        return sendError(res, 400, 'Invalid patient ID.');
      }

      const existing = await findPatientById(patientId);

      if (!existing) {
        return sendError(res, 404, 'Patient not found.');
      }

      if (Number(existing.is_archived) !== 1) {
        return sendError(res, 409, 'Patient is not archived.');
      }

      await db.query(
        `UPDATE patient
         SET
           is_active = COALESCE(previous_is_active, 0),
           previous_is_active = NULL,
           is_archived = 0,
           archived_at = NULL
         WHERE patient_id = ?`,
        [patientId]
      );

      const restoredPatient = await findPatientById(patientId);

      return res.json({
        success: true,
        message: 'Patient restored successfully.',
        data: restoredPatient
      });
    } catch (error) {
      console.error('Patient restoration error:', error);
      return sendError(res, 500, 'Unable to restore patient.');
    }
  }
);

module.exports = router;