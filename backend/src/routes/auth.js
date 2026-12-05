
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');

const emailOk = value =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

function validBirthdate(birthdate) {
  if (
    typeof birthdate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(birthdate)
  ) {
    return false;
  }

  const date = new Date(`${birthdate}T00:00:00Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== birthdate
  ) {
    return false;
  }

  const manilaDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());

  const [year, month, day] = manilaDate.split('-').map(Number);

  let age = year - date.getUTCFullYear();

  if (
    month < date.getUTCMonth() + 1 ||
    (
      month === date.getUTCMonth() + 1 &&
      day < date.getUTCDate()
    )
  ) {
    age--;
  }

  return age >= 18;
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (
      typeof username !== 'string' ||
      typeof password !== 'string' ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: 'Username and password are required.'
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: 'Authentication configuration error.'
      });
    }

    const [users] = await db.execute(
      `SELECT user_id, full_name, role, username, password_hash
       FROM user
       WHERE username = ?
         AND is_active = 1
         AND is_archived = 0
       LIMIT 1`,
      [username.trim()]
    );

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username or password.'
      });
    }

    const user = users[0];

    const passwordMatch = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username or password.'
      });
    }

    const token = jwt.sign(
      {
        userId: user.user_id,
        fullName: user.full_name,
        role: user.role
      },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    );

    return res.json({
      success: true,
      message: 'Login successful.',
      data: {
        token,
        user: {
          user_id: user.user_id,
          full_name: user.full_name,
          role: user.role,
          username: user.username
        }
      }
    });
  } catch (error) {
    console.error('Login error:', error);

    return res.status(500).json({
      success: false,
      message: 'An unexpected server error occurred.'
    });
  }
});

// GET /api/auth/me
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const [users] = await db.execute(
      `SELECT user_id, full_name, role, username
       FROM user
       WHERE user_id = ?
         AND is_active = 1
         AND is_archived = 0
       LIMIT 1`,
      [req.user.userId]
    );

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Account is inactive or unavailable.'
      });
    }

    const currentUser = users[0];

    return res.json({
      success: true,
      data: {
        user: {
          user_id: currentUser.user_id,
          full_name: currentUser.full_name,
          role: currentUser.role,
          username: currentUser.username
        }
      }
    });
  } catch (error) {
    console.error('Session validation error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to validate session.'
    });
  }
});

// GET /api/auth/receptionists
router.get(
  '/receptionists',
  authenticateToken,
  authorizeRoles('owner'),
  async (req, res) => {
    try {
      const [receptionists] = await db.execute(
        `SELECT
           user_id,
           full_name,
           username,
           email,
           phone_number,
           birthdate,
           is_active,
           is_archived
         FROM user
         WHERE role = 'Receptionist'
           AND is_archived = 0
         ORDER BY full_name ASC`
      );

      return res.json({
        success: true,
        data: {
          receptionists: receptionists.map(user => ({
            userId: user.user_id,
            fullName: user.full_name,
            username: user.username,
            email: user.email,
            phoneNumber: user.phone_number,
            birthdate: user.birthdate,
            active: Boolean(user.is_active),
            isArchived: Boolean(user.is_archived)
          }))
        }
      });
    } catch (error) {
      console.error('Get receptionists error:', error);

      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve receptionist accounts.'
      });
    }
  }
);

// POST /api/auth/receptionists
router.post(
  '/receptionists',
  authenticateToken,
  authorizeRoles('owner'),
  async (req, res) => {
    try {
      const {
        fullName,
        username,
        email,
        phoneNumber,
        birthdate,
        password
      } = req.body;

      if (
        typeof fullName !== 'string' ||
        typeof username !== 'string' ||
        typeof email !== 'string' ||
        typeof phoneNumber !== 'string' ||
        typeof birthdate !== 'string' ||
        typeof password !== 'string' ||
        !fullName.trim() ||
        !username.trim() ||
        !email.trim() ||
        !phoneNumber.trim() ||
        !birthdate.trim() ||
        !password
      ) {
        return res.status(400).json({
          success: false,
          message: 'Full name, username, email, phone number, birthdate, and password are required.'
        });
      }

      const cleanName = fullName.trim();
      const cleanUsername = username.trim();
      const cleanEmail = email.trim().toLowerCase();
      const cleanPhone = phoneNumber.trim();

      if (cleanName.length > 50) {
        return res.status(400).json({
          success: false,
          message: 'Full name must not exceed 50 characters.'
        });
      }

      if (
        cleanUsername.length < 3 ||
        cleanUsername.length > 50 ||
        !/^[A-Za-z0-9._-]+$/.test(cleanUsername)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Username must be 3-50 characters and contain only letters, numbers, dots, underscores, or hyphens.'
        });
      }

      if (
        cleanEmail.length > 254 ||
        !emailOk(cleanEmail)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid email address.'
        });
      }

      if (password.length < 12) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 12 characters.'
        });
      }

      if (Buffer.byteLength(password, 'utf8') > 72) {
        return res.status(400).json({
          success: false,
          message: 'Password must not exceed 72 bytes.'
        });
      }

      if (!/^09\d{9}$/.test(cleanPhone)) {
        return res.status(400).json({
          success: false,
          message: 'Phone number must be an 11-digit Philippine mobile number starting with 09.'
        });
      }

      if (!validBirthdate(birthdate)) {
        return res.status(400).json({
          success: false,
          message: 'Receptionist must be at least 18 years old and have a valid birthdate.'
        });
      }

      const [existingUsers] = await db.execute(
        `SELECT user_id
         FROM user
         WHERE username = ?
         LIMIT 1`,
        [cleanUsername]
      );

      if (existingUsers.length > 0) {
        return res.status(409).json({
          success: false,
          message: 'Username already exists.'
        });
      }

      const passwordHash = await bcrypt.hash(password, 10);

      const [result] = await db.execute(
        `INSERT INTO user (
           full_name,
           email,
           phone_number,
           birthdate,
           role,
           username,
           password_hash,
           is_active,
           is_archived,
           archived_at
         ) VALUES (?, ?, ?, ?, 'Receptionist', ?, ?, 1, 0, NULL)`,
        [
          cleanName,
          cleanEmail,
          cleanPhone,
          birthdate,
          cleanUsername,
          passwordHash
        ]
      );

      return res.status(201).json({
        success: true,
        message: 'Receptionist account created successfully.',
        data: {
          receptionist: {
            userId: result.insertId,
            fullName: cleanName,
            username: cleanUsername,
            email: cleanEmail,
            phoneNumber: cleanPhone,
            birthdate,
            active: true,
            isArchived: false
          }
        }
      });
    } catch (error) {
      console.error('Create receptionist error:', error);

      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          success: false,
          message: 'Username or email already exists.'
        });
      }

      return res.status(500).json({
        success: false,
        message: 'Failed to create receptionist account.'
      });
    }
  }
);

// PUT /api/auth/receptionists/:userId
// Owner-only: update receptionist profile and account status.
router.put(
  '/receptionists/:userId',
  authenticateToken,
  authorizeRoles('owner'),
  async (req, res) => {
    try {
      const userId = Number(req.params.userId);

      if (!Number.isSafeInteger(userId) || userId <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid receptionist account ID.'
        });
      }

      const {
        fullName,
        username,
        email,
        phoneNumber,
        birthdate,
        active
      } = req.body;

      if (
        typeof fullName !== 'string' ||
        typeof username !== 'string' ||
        typeof email !== 'string' ||
        typeof phoneNumber !== 'string' ||
        typeof birthdate !== 'string' ||
        typeof active !== 'boolean'
      ) {
        return res.status(400).json({
          success: false,
          message: 'All receptionist fields are required.'
        });
      }

      const cleanName = fullName.trim();
      const cleanUsername = username.trim();
      const cleanEmail = email.trim().toLowerCase();
      const cleanPhone = phoneNumber.trim();

      if (!cleanName || cleanName.length > 50) {
        return res.status(400).json({
          success: false,
          message: 'Full name is required and must not exceed 50 characters.'
        });
      }

      if (
        cleanUsername.length < 3 ||
        cleanUsername.length > 50 ||
        !/^[A-Za-z0-9._-]+$/.test(cleanUsername)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Username must be 3-50 characters and contain only letters, numbers, dots, underscores, or hyphens.'
        });
      }

      if (
        cleanEmail.length > 254 ||
        !emailOk(cleanEmail)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid email address.'
        });
      }

      if (!/^09\d{9}$/.test(cleanPhone)) {
        return res.status(400).json({
          success: false,
          message: 'Phone number must be an 11-digit Philippine mobile number starting with 09.'
        });
      }

      if (!validBirthdate(birthdate)) {
        return res.status(400).json({
          success: false,
          message: 'Receptionist must be at least 18 years old and have a valid birthdate.'
        });
      }

      const [targets] = await db.execute(
        `SELECT user_id
         FROM user
         WHERE user_id = ?
           AND role = 'Receptionist'
           AND is_archived = 0
         LIMIT 1`,
        [userId]
      );

      if (targets.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Receptionist account not found.'
        });
      }

      const [duplicates] = await db.execute(
        `SELECT user_id
         FROM user
         WHERE username = ?
           AND user_id <> ?
         LIMIT 1`,
        [cleanUsername, userId]
      );

      if (duplicates.length > 0) {
        return res.status(409).json({
          success: false,
          message: 'Username already exists.'
        });
      }

      await db.execute(
        `UPDATE user
         SET full_name = ?,
             username = ?,
             email = ?,
             phone_number = ?,
             birthdate = ?,
             is_active = ?
         WHERE user_id = ?
           AND role = 'Receptionist'
           AND is_archived = 0`,
        [
          cleanName,
          cleanUsername,
          cleanEmail,
          cleanPhone,
          birthdate,
          active ? 1 : 0,
          userId
        ]
      );

      return res.json({
        success: true,
        message: 'Receptionist account updated successfully.',
        data: {
          receptionist: {
            userId,
            fullName: cleanName,
            username: cleanUsername,
            email: cleanEmail,
            phoneNumber: cleanPhone,
            birthdate,
            active
          }
        }
      });
    } catch (error) {
      console.error('Update receptionist error:', error);

      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          success: false,
          message: 'Username or email already exists.'
        });
      }

      return res.status(500).json({
        success: false,
        message: 'Failed to update receptionist account.'
      });
    }
  }
);

// POST /api/auth/receptionists/:userId/reset-password
// Owner-only: set a temporary password for a receptionist.
router.post(
  '/receptionists/:userId/reset-password',
  authenticateToken,
  authorizeRoles('owner'),
  async (req, res) => {
    try {
      const userId = Number(req.params.userId);
      const { newPassword } = req.body;

      if (!Number.isSafeInteger(userId) || userId <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid receptionist account ID.'
        });
      }

      if (
        typeof newPassword !== 'string' ||
        newPassword.length < 12
      ) {
        return res.status(400).json({
          success: false,
          message: 'Temporary password must be at least 12 characters.'
        });
      }

      if (Buffer.byteLength(newPassword, 'utf8') > 72) {
        return res.status(400).json({
          success: false,
          message: 'Password must not exceed 72 bytes.'
        });
      }

      const [targets] = await db.execute(
        `SELECT user_id
         FROM user
         WHERE user_id = ?
           AND role = 'Receptionist'
           AND is_archived = 0
         LIMIT 1`,
        [userId]
      );

      if (targets.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Receptionist account not found.'
        });
      }

      const passwordHash = await bcrypt.hash(newPassword, 10);

      await db.execute(
        `UPDATE user
         SET password_hash = ?
         WHERE user_id = ?
           AND role = 'Receptionist'
           AND is_archived = 0`,
        [passwordHash, userId]
      );

      return res.json({
        success: true,
        message: 'Receptionist password reset successfully.'
      });
    } catch (error) {
      console.error('Reset receptionist password error:', error);

      return res.status(500).json({
        success: false,
        message: 'Failed to reset receptionist password.'
      });
    }
  }
);

// POST /api/auth/change-password
// Receptionists cannot change their own passwords.
// Owner accounts can change their own passwords.
router.post(
  '/change-password',
  authenticateToken,
  async (req, res) => {
    try {
      if (
        String(req.user.role || '').toLowerCase() === 'receptionist'
      ) {
        return res.status(403).json({
          success: false,
          message: 'Please contact the Owner to change or reset your password.'
        });
      }

      const { currentPassword, newPassword } = req.body;

      if (
        typeof currentPassword !== 'string' ||
        typeof newPassword !== 'string' ||
        !currentPassword ||
        !newPassword
      ) {
        return res.status(400).json({
          success: false,
          message: 'Current password and new password are required.'
        });
      }

      if (newPassword.length < 8) {
        return res.status(400).json({
          success: false,
          message: 'New password must be at least 8 characters.'
        });
      }

      if (Buffer.byteLength(newPassword, 'utf8') > 72) {
        return res.status(400).json({
          success: false,
          message: 'New password must not exceed 72 bytes.'
        });
      }

      const [users] = await db.execute(
        `SELECT password_hash
         FROM user
         WHERE user_id = ?
           AND is_active = 1
           AND is_archived = 0
         LIMIT 1`,
        [req.user.userId]
      );

      if (users.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Account not found.'
        });
      }

      const passwordMatch = await bcrypt.compare(
        currentPassword,
        users[0].password_hash
      );

      if (!passwordMatch) {
        return res.status(401).json({
          success: false,
          message: 'Current password is incorrect.'
        });
      }

      if (
        await bcrypt.compare(newPassword, users[0].password_hash)
      ) {
        return res.status(400).json({
          success: false,
          message: 'New password must be different from the current password.'
        });
      }

      const newPasswordHash = await bcrypt.hash(newPassword, 10);

      await db.execute(
        `UPDATE user
         SET password_hash = ?
         WHERE user_id = ?`,
        [newPasswordHash, req.user.userId]
      );

      return res.json({
        success: true,
        message: 'Password updated successfully.'
      });
    } catch (error) {
      console.error('Change password error:', error);

      return res.status(500).json({
        success: false,
        message: 'Failed to update password.'
      });
    }
  }
);

module.exports = router;
