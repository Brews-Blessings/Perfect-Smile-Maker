const router = require('express').Router();
const db = require('../db');
const { authenticateToken } = require('../middleware/auth');

router.use(authenticateToken);

// ============================================
// Shared helpers
// ============================================

function isValidCalendarDate(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function getField(body, keys, fallback = null) {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      return body[key];
    }
  }

  return fallback;
}

function normalizeText(value, label, maxLength, required = false) {
  if (value === undefined || value === null) {
    return {
      value: null,
      error: required ? `${label} is required.` : null
    };
  }

  if (typeof value !== 'string') {
    return {
      value: null,
      error: `${label} must be a string.`
    };
  }

  const cleaned = value.trim();

  if (!cleaned) {
    return {
      value: null,
      error: required ? `${label} is required.` : null
    };
  }

  if (cleaned.length > maxLength) {
    return {
      value: null,
      error: `${label} must not exceed ${maxLength} characters.`
    };
  }

  return {
    value: cleaned,
    error: null
  };
}

function normalizeDate(value, label) {
  if (value === undefined || value === null || value === '') {
    return {
      value: null,
      error: null
    };
  }

  if (!isValidCalendarDate(value)) {
    return {
      value: null,
      error: `${label} must be a valid YYYY-MM-DD date.`
    };
  }

  return {
    value,
    error: null
  };
}

// Calculate age using the server's local calendar date
function calculateAge(birthday) {
  const birthDate = new Date(`${birthday}T00:00:00`);
  const today = new Date();

  let age = today.getFullYear() - birthDate.getFullYear();

  const monthDifference =
    today.getMonth() - birthDate.getMonth();

  if (
    monthDifference < 0 ||
    (
      monthDifference === 0 &&
      today.getDate() < birthDate.getDate()
    )
  ) {
    age--;
  }

  return age;
}

// Normalize and validate patient information.
// Existing values are preserved when an update omits a field.
function buildPatientData(body, fallback = {}) {
  const fields = {
    full_name: normalizeText(
      getField(body, ['name', 'full_name'], fallback.full_name),
      'Full name',
      50,
      true
    ),

    phone_number: normalizeText(
      getField(body, ['phone', 'phone_number'], fallback.phone_number),
      'Phone number',
      20,
      true
    ),

    address: normalizeText(
      getField(body, ['address'], fallback.address),
      'Address',
      100
    ),

    occupation: normalizeText(
      getField(body, ['occupation'], fallback.occupation),
      'Occupation',
      50
    ),

    civil_status: normalizeText(
      getField(body, ['civilStatus', 'civil_status'], fallback.civil_status),
      'Civil status',
      50
    ),

    guardian_full_name: normalizeText(
      getField(
        body,
        ['guardianFullName', 'guardian_full_name'],
        fallback.guardian_full_name
      ),
      'Guardian full name',
      100
    ),

    guardian_relationship: normalizeText(
      getField(
        body,
        ['guardianRelationship', 'guardian_relationship'],
        fallback.guardian_relationship
      ),
      'Guardian relationship',
      50
    ),

    guardian_contact_number: normalizeText(
      getField(
        body,
        ['guardianContactNumber', 'guardian_contact_number'],
        fallback.guardian_contact_number
      ),
      'Guardian contact number',
      20
    )
  };

  const birthday = normalizeDate(
    getField(body, ['birthday'], fallback.birthday),
    'Birthday'
  );

  const retentionUntil = normalizeDate(
    getField(
      body,
      ['retentionUntil', 'retention_until'],
      fallback.retention_until
    ),
    'Retention date'
  );

  for (const field of Object.values(fields)) {
    if (field.error) {
      return {
        data: null,
        error: field.error
      };
    }
  }

  if (birthday.error) {
    return {
      data: null,
      error: birthday.error
    };
  }

  if (retentionUntil.error) {
    return {
      data: null,
      error: retentionUntil.error
    };
  }

  if (
    birthday.value &&
    birthday.value > new Date().toISOString().slice(0, 10)
  ) {
    return {
      data: null,
      error: 'Birthday cannot be in the future.'
    };
  }

  const guardianFields = [
    fields.guardian_full_name.value,
    fields.guardian_relationship.value,
    fields.guardian_contact_number.value
  ];

  const hasGuardianInformation = guardianFields.some(Boolean);
  const hasCompleteGuardianInformation = guardianFields.every(Boolean);

  // Database CHECK constraint requires all guardian fields
  // to be populated together or all to be NULL.
  if (
    hasGuardianInformation &&
    !hasCompleteGuardianInformation
  ) {
    return {
      data: null,
      error: 'Please provide all guardian information or leave all guardian fields empty.'
    };
  }

  // Validation rule: Patients below 18 years old
  // must provide complete guardian information.
  if (
    birthday.value &&
    calculateAge(birthday.value) < 18 &&
    !hasCompleteGuardianInformation
  ) {
    return {
      data: null,
      error: 'Guardian information is required for patients below 18 years old.'
    };
  }

  return {
    data: {
      full_name: fields.full_name.value,
      phone_number: fields.phone_number.value,
      birthday: birthday.value,
      address: fields.address.value,
      occupation: fields.occupation.value,
      civil_status: fields.civil_status.value,
      guardian_full_name: fields.guardian_full_name.value,
      guardian_relationship: fields.guardian_relationship.value,
      guardian_contact_number: fields.guardian_contact_number.value,
      retention_until: retentionUntil.value
    },
    error: null
  };
}

// Get authenticated user ID from the verified JWT.
function getAuthenticatedUserId(req) {
  const rawId =
    req.user?.userId ??
    req.user?.user_id ??
    req.user?.id;

  const userId = Number(rawId);

  return Number.isInteger(userId) && userId > 0
    ? userId
    : null;
}

// Shared patient selection
const PATIENT_SELECT = `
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
    p.archived_at,
    p.created_at,
    p.updated_at,
    p.created_by,

    CASE
      WHEN p.retention_until IS NULL
        THEN 'Not set'
      WHEN p.retention_until < CURDATE()
        THEN 'Review due'
      ELSE 'Within retention period'
    END AS retention_status,

    (
      SELECT MAX(a.appointment_datetime)
      FROM appointment a
      WHERE a.patient_id = p.patient_id
        AND a.appointment_status = 'Completed'
    ) AS last_completed_visit

  FROM patient p
`;

function mapPatient(patient) {
  return {
    patient_id: patient.patient_id,

    name: patient.full_name,
    full_name: patient.full_name,

    phone: patient.phone_number,
    phone_number: patient.phone_number,

    birth: patient.birthday,
    birthday: patient.birthday,

    address: patient.address,
    occupation: patient.occupation,

    civilStatus: patient.civil_status,
    civil_status: patient.civil_status,

    guardian_full_name: patient.guardian_full_name,
    guardian_relationship: patient.guardian_relationship,
    guardian_contact_number: patient.guardian_contact_number,

    retention_until: patient.retention_until,
    retentionStatus: patient.retention_status,

    registrationDate:
      patient.registration_date || patient.created_at,

    last: patient.last_completed_visit || '\u2014',
    lastCompletedVisit: patient.last_completed_visit,

    created_by: patient.created_by,

    status: Number(patient.is_archived)
      ? 'Archived'
      : Number(patient.is_active)
        ? 'Active'
        : 'Inactive',

    isActive: Boolean(patient.is_active),
    isArchived: Boolean(patient.is_archived),
    archivedAt: patient.archived_at
  };
}

async function findPatientById(patientId) {
  const [rows] = await db.query(
    `${PATIENT_SELECT}
     WHERE p.patient_id = ?
     LIMIT 1`,
    [patientId]
  );

  return rows[0] || null;
}

// ============================================
// Shared patient listing
// ============================================

async function listPatients(req, res, archivedOnly = false) {
  try {
    const {
      registrationFrom,
      registrationTo,
      retentionStatus,
      page = '1',
      limit = '10'
    } = req.query;

    const currentPage = Number(page);
    const pageSize = Number(limit);

    // Validate pagination
    if (
      !Number.isInteger(currentPage) ||
      currentPage < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination values.'
      });
    }

    // Validate registration date filters
    if (
      ![registrationFrom, registrationTo].every(
        value => value === undefined || isValidCalendarDate(value)
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid registration date filter.'
      });
    }

    if (
      registrationFrom &&
      registrationTo &&
      registrationFrom > registrationTo
    ) {
      return res.status(400).json({
        success: false,
        message: 'Start date cannot be later than end date.'
      });
    }

    // Validate retention filter
    const allowedRetentionStatuses = [
      'review_due',
      'within_retention',
      'not_set'
    ];

    if (
      retentionStatus &&
      !allowedRetentionStatuses.includes(retentionStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid retention status filter.'
      });
    }

    const conditions = archivedOnly
  ? ['p.is_archived = 1']
  : ['p.is_archived = 0'];

    const params = [];

    if (registrationFrom) {
      conditions.push('DATE(p.created_at) >= ?');
      params.push(registrationFrom);
    }

    if (registrationTo) {
      conditions.push('DATE(p.created_at) <= ?');
      params.push(registrationTo);
    }

    if (retentionStatus === 'review_due') {
      conditions.push(
        'p.retention_until IS NOT NULL AND p.retention_until < CURDATE()'
      );
    } else if (retentionStatus === 'within_retention') {
      conditions.push('p.retention_until >= CURDATE()');
    } else if (retentionStatus === 'not_set') {
      conditions.push('p.retention_until IS NULL');
    }

    const whereClause = conditions.join(' AND ');
    const offset = (currentPage - 1) * pageSize;

    const [countRows] = await db.query(
      `SELECT COUNT(*) AS total
       FROM patient p
       WHERE ${whereClause}`,
      params
    );

    const [rows] = await db.query(
      `${PATIENT_SELECT}
       WHERE ${whereClause}
       ORDER BY p.full_name ASC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    const patients = rows.map(mapPatient);
    const total = Number(countRows[0].total);

    return res.status(200).json({
      success: true,
      message: archivedOnly
        ? 'Archived patient records retrieved successfully.'
        : 'Patient records retrieved successfully.',
      data: patients,
      pagination: {
        page: currentPage,
        limit: pageSize,
        total,
        totalPages: Math.ceil(total / pageSize)
      }
    });

  } catch (error) {
    console.error('Patient listing error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve patient records.'
    });
  }
}

// ============================================
// GET /api/patients
// Retrieve all non-archived patients (active and inactive)
// ============================================

router.get('/', (req, res) => {
  return listPatients(req, res, false);
});

// ============================================
// GET /api/patients/archived
// Retrieve archived patients
// ============================================

router.get('/archived', (req, res) => {
  return listPatients(req, res, true);
});

// ============================================
// POST /api/patients
// Find existing patient or register new patient
// ============================================

router.post('/', async (req, res) => {
  try {
    const { data, error } = buildPatientData(req.body || {});

    if (error) {
      return res.status(400).json({
        success: false,
        message: error
      });
    }

    // Always get created_by from the authenticated token.
    // Never trust a user ID supplied in the request body.
    const createdBy = getAuthenticatedUserId(req);

    if (!createdBy) {
      return res.status(401).json({
        success: false,
        message: 'Authenticated user ID is missing or invalid.'
      });
    }

    // Check existing patient
    const [existingPatients] = await db.query(
      `${PATIENT_SELECT}
       WHERE LOWER(TRIM(p.full_name)) = LOWER(?)
         AND p.phone_number = ?
       LIMIT 1`,
      [data.full_name, data.phone_number]
    );

    if (existingPatients.length > 0) {
  return res.status(409).json({
    success: false,
    message: 'This patient is already registered. Please check the existing patient record.',
    data: mapPatient(existingPatients[0]),
    existing: true
  });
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
        retention_until,
        created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        createdBy
      ]
    );

    const patient = await findPatientById(result.insertId);

    return res.status(201).json({
      success: true,
      message: 'Patient registered successfully.',
      data: mapPatient(patient),
      existing: false
    });

  } catch (error) {
    console.error('Patient registration error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to register patient.'
    });
  }
});

// ============================================
// PUT /api/patients/:id
// Update patient information
// Original created_by is preserved
// ============================================

router.put('/:id', async (req, res) => {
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
});

module.exports = router;
