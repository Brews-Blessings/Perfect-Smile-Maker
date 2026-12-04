'use strict';

const router = require('express').Router();
const db = require('../db');
const {
  authenticateToken,
  authorizeRoles
} = require('../middleware/auth');

function getUserId(req) {
  return Number(
    req.user.userId ||
    req.user.user_id ||
    req.user.id
  );
}

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message
  });
}

function cleanOptional(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  return typeof value === 'string' ? value.trim() : value;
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

// Calculate the patient's age using their birthday.
function calculateAge(birthday) {
  const birthDate = new Date(`${birthday}T00:00:00.000Z`);
  const today = new Date();

  const currentYear = today.getUTCFullYear();
  const currentMonth = today.getUTCMonth();
  const currentDay = today.getUTCDate();

  let age = currentYear - birthDate.getUTCFullYear();

  const monthDifference =
    currentMonth - birthDate.getUTCMonth();

  const dayDifference =
    currentDay - birthDate.getUTCDate();

  if (
    monthDifference < 0 ||
    (monthDifference === 0 && dayDifference < 0)
  ) {
    age--;
  }

  return age;
}

function validatePatient(data) {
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
    return {
      error: 'Patient full name is required.'
    };
  }

  if (name.length > 50) {
    return {
      error: 'Patient full name must not exceed 50 characters.'
    };
  }

  if (phone !== null && typeof phone !== 'string') {
    return {
      error: 'Invalid phone number.'
    };
  }

  if (phone && phone.length > 20) {
    return {
      error: 'Phone number must not exceed 20 characters.'
    };
  }

  // Validate birthday format.
  if (!validDate(birthday)) {
    return {
      error: 'Birthday must use YYYY-MM-DD format.'
    };
  }

  // Enforce minimum patient age.
  if (birthday) {
    const age = calculateAge(birthday);

    if (age < 0) {
      return {
        error: 'Birthday cannot be in the future.'
      };
    }

    if (age < 3) {
      return {
        error: 'Patient must be at least 3 years old.'
      };
    }
  }

  if (address && address.length > 100) {
    return {
      error: 'Address must not exceed 100 characters.'
    };
  }

  if (occupation && occupation.length > 50) {
    return {
      error: 'Occupation must not exceed 50 characters.'
    };
  }

  if (civilStatus && civilStatus.length > 50) {
    return {
      error: 'Civil status must not exceed 50 characters.'
    };
  }

  if (
    guardianName &&
    guardianName.length > 100
  ) {
    return {
      error: 'Guardian name must not exceed 100 characters.'
    };
  }

  if (
    guardianRelationship &&
    guardianRelationship.length > 50
  ) {
    return {
      error: 'Guardian relationship must not exceed 50 characters.'
    };
  }

  if (
    guardianContact &&
    guardianContact.length > 20
  ) {
    return {
      error: 'Guardian contact number must not exceed 20 characters.'
    };
  }

  // Check whether all guardian details were provided.
  const guardianFields = [
    guardianName,
    guardianRelationship,
    guardianContact
  ];

  const guardianProvided = guardianFields.filter(
    value => value !== null
  ).length;

  const hasCompleteGuardianInformation = guardianProvided === 3;

  // Reject incomplete guardian information.
  if (guardianProvided !== 0 && guardianProvided !== 3) {
    return {
      error: 'Please provide all guardian details: name, relationship, and contact number.'
    };
  }

  // Require guardian information for patients below 18.
  if (
    birthday &&
    calculateAge(birthday) < 18 &&
    !hasCompleteGuardianInformation
  ) {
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

router.use(authenticateToken);

// ============================================
// GET /api/patients
// Retrieve active patient records
// ============================================

router.get(
  '/',
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      const includeArchived =
        String(req.query.include_archived).toLowerCase() === 'true';

      const conditions = [];

      if (includeArchived) {
        conditions.push('p.is_archived = 1');
      } else {
        conditions.push('p.is_active = 1');
        conditions.push('p.is_archived = 0');
      }

      const [rows] = await db.query(
        `
        SELECT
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
          p.is_archived,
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

        WHERE ${conditions.join(' AND ')}

        ORDER BY p.patient_id DESC
        `
      );

      const patients = rows.map(patient => ({
        ...patient,
        name: patient.full_name,
        phone: patient.phone_number,
        birth: patient.birthday,
        civilStatus: patient.civil_status,
        last: patient.last_appointment || null,
        status: patient.last_appointment_status || 'No Appointment'
      }));

      return res.status(200).json({
        success: true,
        message: 'Patient records retrieved successfully.',
        data: patients
      });

    } catch (error) {
      console.error('Patient retrieval error:', error);

      return sendError(
        res,
        500,
        'Unable to retrieve patient records.'
      );
    }
  }
);

// ============================================
// GET /api/patients/archived
// Retrieve archived patients
// ============================================

router.get('/archived', (req, res) => {
  return listPatients(req, res, true);
});

// ============================================
// GET /api/patients/:id
// Retrieve one patient
// ============================================

router.get(
  '/:id',
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      const patientId = Number(req.params.id);

      if (!Number.isInteger(patientId) || patientId < 1) {
        return sendError(res, 400, 'Invalid patient ID.');
      }

      const [rows] = await db.query(
        `
        SELECT
          patient_id,
          full_name,
          birthday,
          address,
          occupation,
          civil_status,
          phone_number,
          guardian_full_name,
          guardian_relationship,
          guardian_contact_number,
          retention_until,
          is_active,
          is_archived,
          created_at,
          updated_at
        FROM patient
        WHERE patient_id = ?
        LIMIT 1
        `,
        [patientId]
      );

      if (!rows.length) {
        return sendError(res, 404, 'Patient not found.');
      }

      return res.json({
        success: true,
        message: 'Patient retrieved successfully.',
        data: rows[0]
router.post('/', async (req, res) => {
  try {
    const { data, error } = buildPatientData(req.body || {});

    if (error) {
      return res.status(400).json({
        success: false,
        message: error
      });

    } catch (error) {
      console.error('Patient details error:', error);

      return sendError(
        res,
        500,
        'Unable to retrieve patient information.'
      );
    }
  }
);


// ============================================
// POST /api/patients
// Find existing patient or register new patient
// ============================================

router.post(
  '/',
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      const validation = validatePatient(req.body);

      if (validation.error) {
        return sendError(res, 400, validation.error);
      }

      const patient = validation.value;
      const userId = getUserId(req);

      if (!Number.isInteger(userId) || userId < 1) {
        return sendError(
          res,
          401,
          'Unable to identify the logged-in user.'
        );
      }

      // Find an existing active patient using name and phone.
      if (patient.phone_number) {
        const [existing] = await db.query(
          `
          SELECT patient_id
          FROM patient
          WHERE LOWER(TRIM(full_name)) = LOWER(?)
            AND phone_number = ?
            AND is_active = 1
            AND is_archived = 0
          LIMIT 1
          `,
          [
            patient.full_name,
            patient.phone_number
          ]
        );

        if (existing.length) {
          return res.status(200).json({
            success: true,
            message: 'Existing patient found.',
            data: {
              patient_id: existing[0].patient_id,
              ...patient
            },
            existing: true
          });
        }
      }

      const [result] = await db.query(
        `
        INSERT INTO patient (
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
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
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

      return sendError(
        res,
        500,
        'Unable to register patient.'
      );
    }
  }
);

// ============================================
// PUT /api/patients/:id
// Update patient information
// ============================================

router.put(
  '/:id',
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      const patientId = Number(req.params.id);

      if (!Number.isInteger(patientId) || patientId < 1) {
        return sendError(res, 400, 'Invalid patient ID.');
      }

      const validation = validatePatient(req.body);

      if (validation.error) {
        return sendError(res, 400, validation.error);
      }

      const patient = validation.value;

      const [existing] = await db.query(
        `
        SELECT patient_id
        FROM patient
        WHERE patient_id = ?
          AND is_archived = 0
        LIMIT 1
        `,
        [patientId]
      );

      if (!existing.length) {
        return sendError(res, 404, 'Active patient not found.');
      }

      if (patient.phone_number) {
        const [duplicates] = await db.query(
          `
          SELECT patient_id
          FROM patient
          WHERE LOWER(TRIM(full_name)) = LOWER(?)
            AND phone_number = ?
            AND patient_id <> ?
            AND is_archived = 0
          LIMIT 1
          `,
          [
            patient.full_name,
            patient.phone_number,
            patientId
          ]
        );

        if (duplicates.length) {
          return sendError(
            res,
            409,
            'Another patient with the same name and phone number already exists.'
          );
        }
      }

      await db.query(
        `
        UPDATE patient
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
        WHERE patient_id = ?
        `,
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

      return res.json({
        success: true,
        message: 'Patient information updated successfully.',
        data: {
          patient_id: patientId,
          ...patient
        }
      });

    } catch (error) {
      console.error('Patient update error:', error);

      return sendError(
        res,
        500,
        'Unable to update patient information.'
      );
    }
  }
);

    // Archived patients must be restored before editing.
    if (Number(existing.is_archived) === 1) {
      return res.status(409).json({
        success: false,
        message: 'Archived patients must be restored before editing.'
      });
    }

    const { data, error } = buildPatientData(
      req.body || {},
      existing
    );

    if (error) {
      return res.status(400).json({
        success: false,
        message: error
      });
    }
// Check if another patient already has the same name and phone number.
    // Check if another patient already has the same name and phone number.
    const [duplicatePatients] = await db.query(
      `SELECT patient_id
       FROM patient
       WHERE LOWER(TRIM(full_name)) = LOWER(TRIM(?))
         AND phone_number = ?
         AND patient_id <> ?
       LIMIT 1`,
      [
        data.full_name,
        data.phone_number,
        patientId
      ]
    );

    if (duplicatePatients.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Another patient is already registered with this name and phone number.',
        existing: true,
        duplicatePatientId: duplicatePatients[0].patient_id
      });

    } catch (error) {
      console.error('Patient archive error:', error);

      return sendError(
        res,
        500,
        'Unable to archive patient record.'
      );
    }
    // created_by is deliberately not included in this UPDATE.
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
         guardian_contact_number = ?,
         retention_until = ?
       WHERE patient_id = ?`,
      [
        data.full_name,
        data.phone_number,
        data.birthday,
        data.address,
        data.occupation,
        data.civil_status,
        data.guardian_full_name,
        data.guardian_relationship,
        data.guardian_contact_number,
        data.retention_until,
        patientId
      ]
    );

    const updatedPatient = await findPatientById(patientId);

    return res.status(200).json({
      success: true,
      message: 'Patient information updated successfully.',
      data: mapPatient(updatedPatient)
    });

  } catch (error) {
    console.error('Patient update error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to update patient information.'
    });
  }
});

// ============================================
// PATCH /api/patients/:id/archive
// Soft archive patient
// No permanent deletion
// ============================================

router.patch('/:id/archive', async (req, res) => {
  try {
    const patientId = Number(req.params.id);

    if (!Number.isInteger(patientId) || patientId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid patient ID.'
      });
    }

    const existing = await findPatientById(patientId);

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Patient not found.'
      });
    }

    if (Number(existing.is_archived) === 1) {
      return res.status(409).json({
        success: false,
        message: 'Patient is already archived.'
      });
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

    return res.status(200).json({
      success: true,
      message: 'Patient archived successfully.',
      data: mapPatient(archivedPatient)
    });

  } catch (error) {
    console.error('Patient archive error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to archive patient.'
    });
  }
});

// ============================================
// PATCH /api/patients/:id/restore
// Restore archived patient
// ============================================

router.patch('/:id/restore', async (req, res) => {
  try {
    const patientId = Number(req.params.id);

    if (!Number.isInteger(patientId) || patientId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid patient ID.'
      });
    }

    const existing = await findPatientById(patientId);

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Patient not found.'
      });
    }

    if (Number(existing.is_archived) !== 1) {
      return res.status(409).json({
        success: false,
        message: 'Patient is not archived.'
      });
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

    return res.status(200).json({
      success: true,
      message: 'Patient restored successfully.',
      data: mapPatient(restoredPatient)
    });

  } catch (error) {
    console.error('Patient restoration error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to restore patient.'
    });
  }
);


module.exports = router;