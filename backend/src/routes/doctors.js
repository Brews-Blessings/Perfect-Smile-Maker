'use strict';

const router = require('express').Router();
const db = require('../db');
const {
  authenticateToken,
  authorizeRoles
} = require('../middleware/auth');

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message
  });
}

function clean(value) {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function validateDoctor(body) {
  const doctorName = clean(body.doctor_name ?? body.name);
  const email = clean(body.email);
  const contactNumber = clean(
    body.contact_number ?? body.phone
  );

  if (!doctorName) {
    return { error: 'Doctor name is required.' };
  }

  if (doctorName.length > 100) {
    return {
      error: 'Doctor name must not exceed 100 characters.'
    };
  }

  if (!email) {
    return { error: 'Doctor email is required.' };
  }

  if (email.length > 255) {
    return {
      error: 'Email must not exceed 255 characters.'
    };
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailPattern.test(email)) {
    return { error: 'Please provide a valid email address.' };
  }

  if (!contactNumber) {
    return { error: 'Contact number is required.' };
  }

  if (contactNumber.length > 20) {
    return {
      error: 'Contact number must not exceed 20 characters.'
    };
  }

  return {
    value: {
      doctor_name: doctorName,
      email,
      contact_number: contactNumber
    }
  };
}

function isDuplicateError(error) {
  return error && error.code === 'ER_DUP_ENTRY';
}


// ============================================
// GET /api/doctors
// Retrieve registered doctors
// Owner and receptionist
// ============================================

router.get(
  '/',
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      const includeArchived =
        String(req.query.include_archived).toLowerCase() === 'true';

      let where = 'WHERE is_archived = 0';

      if (includeArchived) {
        where = 'WHERE is_archived = 1';
      }

      const [rows] = await db.query(
        `
        SELECT
          doctor_id,
          doctor_name,
          email,
          contact_number,
          is_active,
          is_archived,
          archived_at,
          is_default
        FROM doctor
        ${where}
        ORDER BY
          is_default DESC,
          doctor_name ASC
        `
      );

      const doctors = rows.map(doctor => ({
        ...doctor,
        id: doctor.doctor_id,
        name: doctor.doctor_name,
        phone: doctor.contact_number,
        active: Boolean(doctor.is_active),
        is_default: Boolean(doctor.is_default)
      }));

      return res.json({
        success: true,
        message: 'Doctors retrieved successfully.',
        data: doctors
      });

    } catch (error) {
      console.error('Doctor retrieval error:', error);

      return sendError(
        res,
        500,
        'Unable to retrieve doctors.'
      );
    }
  }
);


// ============================================
// GET /api/doctors/:id
// Retrieve one doctor
// ============================================

router.get(
  '/:id',
  authenticateToken,
  authorizeRoles('owner', 'receptionist'),
  async (req, res) => {
    try {
      const doctorId = Number(req.params.id);

      if (!Number.isInteger(doctorId) || doctorId < 1) {
        return sendError(res, 400, 'Invalid doctor ID.');
      }

      const [rows] = await db.query(
        `
        SELECT
          doctor_id,
          doctor_name,
          email,
          contact_number,
          is_active,
          is_archived,
          archived_at,
          is_default
        FROM doctor
        WHERE doctor_id = ?
        LIMIT 1
        `,
        [doctorId]
      );

      if (!rows.length) {
        return sendError(res, 404, 'Doctor not found.');
      }

      return res.json({
        success: true,
        message: 'Doctor retrieved successfully.',
        data: rows[0]
      });

    } catch (error) {
      console.error('Doctor details error:', error);

      return sendError(
        res,
        500,
        'Unable to retrieve doctor information.'
      );
    }
  }
);


// ============================================
// POST /api/doctors
// Add a new doctor
// Owner only
// ============================================

router.post(
  '/',
  authenticateToken,
  authorizeRoles('owner'),
  async (req, res) => {
    try {
      const validation = validateDoctor(req.body);

      if (validation.error) {
        return sendError(res, 400, validation.error);
      }

      const doctor = validation.value;

      const [existing] = await db.query(
        `
        SELECT doctor_id
        FROM doctor
        WHERE LOWER(doctor_name) = LOWER(?)
           OR email = ?
           OR contact_number = ?
        LIMIT 1
        `,
        [
          doctor.doctor_name,
          doctor.email,
          doctor.contact_number
        ]
      );

      if (existing.length) {
        return sendError(
          res,
          409,
          'A doctor with the same name, email, or contact number already exists.'
        );
      }

      const [result] = await db.query(
        `
        INSERT INTO doctor (
          doctor_name,
          email,
          contact_number
        )
        VALUES (?, ?, ?)
        `,
        [
          doctor.doctor_name,
          doctor.email,
          doctor.contact_number
        ]
      );

      return res.status(201).json({
        success: true,
        message: 'Doctor added successfully.',
        data: {
          doctor_id: result.insertId,
          ...doctor,
          is_active: 1,
          is_archived: 0,
          is_default: 0
        }
      });

    } catch (error) {
      console.error('Doctor creation error:', error);

      if (isDuplicateError(error)) {
        return sendError(
          res,
          409,
          'Doctor email or contact number is already registered.'
        );
      }

      return sendError(
        res,
        500,
        'Unable to add doctor.'
      );
    }
  }
);


// ============================================
// PUT /api/doctors/:id
// Update doctor information
// Owner only
// ============================================

router.put(
  '/:id',
  authenticateToken,
  authorizeRoles('owner'),
  async (req, res) => {
    try {
      const doctorId = Number(req.params.id);

      if (!Number.isInteger(doctorId) || doctorId < 1) {
        return sendError(res, 400, 'Invalid doctor ID.');
      }

      const validation = validateDoctor(req.body);

      if (validation.error) {
        return sendError(res, 400, validation.error);
      }

      const doctor = validation.value;

      const [existing] = await db.query(
        `
        SELECT doctor_id
        FROM doctor
        WHERE doctor_id = ?
          AND is_archived = 0
        `,
        [doctorId]
      );

      if (!existing.length) {
        return sendError(
          res,
          404,
          'Active doctor record not found.'
        );
      }

      const [duplicates] = await db.query(
        `
        SELECT doctor_id
        FROM doctor
        WHERE doctor_id <> ?
          AND (
            LOWER(doctor_name) = LOWER(?)
            OR email = ?
            OR contact_number = ?
          )
        LIMIT 1
        `,
        [
          doctorId,
          doctor.doctor_name,
          doctor.email,
          doctor.contact_number
        ]
      );

      if (duplicates.length) {
        return sendError(
          res,
          409,
          'Another doctor already uses this name, email, or contact number.'
        );
      }

      await db.query(
        `
        UPDATE doctor
        SET
          doctor_name = ?,
          email = ?,
          contact_number = ?
        WHERE doctor_id = ?
        `,
        [
          doctor.doctor_name,
          doctor.email,
          doctor.contact_number,
          doctorId
        ]
      );

      return res.json({
        success: true,
        message: 'Doctor information updated successfully.',
        data: {
          doctor_id: doctorId,
          ...doctor
        }
      });

    } catch (error) {
      console.error('Doctor update error:', error);

      if (isDuplicateError(error)) {
        return sendError(
          res,
          409,
          'Doctor email or contact number is already registered.'
        );
      }

      return sendError(
        res,
        500,
        'Unable to update doctor information.'
      );
    }
  }
);


// ============================================
// PATCH /api/doctors/:id/status
// Activate or deactivate a doctor
// Owner only
// ============================================

router.patch(
  '/:id/status',
  authenticateToken,
  authorizeRoles('owner'),
  async (req, res) => {
    try {
      const doctorId = Number(req.params.id);
      const isActive = req.body.is_active;

      if (!Number.isInteger(doctorId) || doctorId < 1) {
        return sendError(res, 400, 'Invalid doctor ID.');
      }

      if (typeof isActive !== 'boolean') {
        return sendError(
          res,
          400,
          'is_active must be true or false.'
        );
      }

      const [existing] = await db.query(
        `
        SELECT doctor_id, is_active
        FROM doctor
        WHERE doctor_id = ?
          AND is_archived = 0
        `,
        [doctorId]
      );

      if (!existing.length) {
        return sendError(res, 404, 'Active doctor not found.');
      }

      // Deactivating a default doctor also removes its default status.
      if (!isActive) {
        await db.query(
          `
          UPDATE doctor
          SET
            is_active = 0,
            is_default = 0
          WHERE doctor_id = ?
          `,
          [doctorId]
        );
      } else {
        await db.query(
          `
          UPDATE doctor
          SET is_active = 1
          WHERE doctor_id = ?
          `,
          [doctorId]
        );
      }

      return res.json({
        success: true,
        message: isActive
          ? 'Doctor activated successfully.'
          : 'Doctor deactivated successfully.',
        data: {
          doctor_id: doctorId,
          is_active: isActive
        }
      });

    } catch (error) {
      console.error('Doctor status update error:', error);

      return sendError(
        res,
        500,
        'Unable to update doctor status.'
      );
    }
  }
);


// ============================================
// PATCH /api/doctors/:id/default
// Set a doctor as the default doctor
// Owner only
// ============================================

router.patch(
  '/:id/default',
  authenticateToken,
  authorizeRoles('owner'),
  async (req, res) => {
    const doctorId = Number(req.params.id);

    if (!Number.isInteger(doctorId) || doctorId < 1) {
      return sendError(res, 400, 'Invalid doctor ID.');
    }

    let connection;

    try {
      connection = await db.getConnection();

      await connection.beginTransaction();

      const [doctors] = await connection.query(
        `
        SELECT doctor_id, is_default
        FROM doctor
        WHERE doctor_id = ?
          AND is_active = 1
          AND is_archived = 0
        FOR UPDATE
        `,
        [doctorId]
      );

      if (!doctors.length) {
        await connection.rollback();

        return sendError(
          res,
          404,
          'An active, non-archived doctor is required.'
        );
      }

      await connection.query(
        `
        UPDATE doctor
        SET is_default = 0
        WHERE is_default = 1
        `
      );

      await connection.query(
        `
        UPDATE doctor
        SET is_default = 1
        WHERE doctor_id = ?
        `,
        [doctorId]
      );

      await connection.commit();

      return res.json({
        success: true,
        message: 'Default doctor updated successfully.',
        data: {
          doctor_id: doctorId,
          is_default: true
        }
      });

    } catch (error) {
      if (connection) {
        await connection.rollback();
      }

      console.error('Default doctor update error:', error);

      return sendError(
        res,
        500,
        'Unable to set the default doctor.'
      );

    } finally {
      if (connection) {
        connection.release();
      }
    }
  }
);


// ============================================
// PATCH /api/doctors/:id/archive
// Archive a doctor
// Owner only
// ============================================

router.patch(
  '/:id/archive',
  authenticateToken,
  authorizeRoles('owner'),
  async (req, res) => {
    try {
      const doctorId = Number(req.params.id);

      if (!Number.isInteger(doctorId) || doctorId < 1) {
        return sendError(res, 400, 'Invalid doctor ID.');
      }

      const [result] = await db.query(
        `
        UPDATE doctor
        SET
          is_active = 0,
          is_default = 0,
          is_archived = 1,
          archived_at = NOW()
        WHERE doctor_id = ?
          AND is_archived = 0
        `,
        [doctorId]
      );

      if (!result.affectedRows) {
        return sendError(
          res,
          404,
          'Active doctor record not found.'
        );
      }

      return res.json({
        success: true,
        message: 'Doctor archived successfully.'
      });

    } catch (error) {
      console.error('Doctor archive error:', error);

      return sendError(
        res,
        500,
        'Unable to archive doctor.'
      );
    }
  }
);


// ============================================
// PATCH /api/doctors/:id/restore
// Restore an archived doctor
// Owner only
// ============================================

router.patch(
  '/:id/restore',
  authenticateToken,
  authorizeRoles('owner'),
  async (req, res) => {
    try {
      const doctorId = Number(req.params.id);

      if (!Number.isInteger(doctorId) || doctorId < 1) {
        return sendError(res, 400, 'Invalid doctor ID.');
      }

      const [result] = await db.query(
        `
        UPDATE doctor
        SET
          is_active = 0,
          is_archived = 0,
          archived_at = NULL,
          is_default = 0
        WHERE doctor_id = ?
          AND is_archived = 1
        `,
        [doctorId]
      );

      if (!result.affectedRows) {
        return sendError(
          res,
          404,
          'Archived doctor record not found.'
        );
      }

      return res.json({
        success: true,
        message: 'Doctor restored successfully. It remains inactive.',
        data: {
          doctor_id: doctorId,
          is_active: false,
          is_archived: false,
          is_default: false
        }
      });

    } catch (error) {
      console.error('Doctor restore error:', error);

      return sendError(
        res,
        500,
        'Unable to restore doctor.'
      );
    }
  }
);

module.exports = router;