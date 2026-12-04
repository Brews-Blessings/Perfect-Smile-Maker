const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    // Validate inputs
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

    // Find account
    const [users] = await db.execute(
      `SELECT user_id, full_name, role, username, password_hash
       FROM user
       WHERE username = ?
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

    // Verify password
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

    // Generate JWT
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
// Verify the current session and retrieve the latest user information.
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
// Owner only: retrieve non-archived receptionist accounts.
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
// Owner only: create a receptionist account.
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

      // Required fields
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

      // Full name validation
      if (cleanName.length > 50) {
        return res.status(400).json({
          success: false,
          message: 'Full name must not exceed 50 characters.'
        });
      }

      // Username validation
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

      // Email validation
      if (
        cleanEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid email address.'
        });
      }

      // Password validation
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

      // Required Philippine mobile number validation
      const cleanPhone = phoneNumber.trim();

      if (!/^09\d{9}$/.test(cleanPhone)) {
        return res.status(400).json({
          success: false,
          message: 'Phone number must be an 11-digit Philippine mobile number starting with 09.'
        });
      }

      // Required birthdate validation
      if (
        typeof birthdate !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(birthdate)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Birthdate is required and must use YYYY-MM-DD format.'
        });
      }

      const parsedDate = new Date(`${birthdate}T00:00:00Z`);

      if (
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== birthdate
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid birthdate.'
        });
      }

// Check minimum age of 18
const manilaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(new Date());

const [currentYear, currentMonth, currentDay] =
  manilaDate.split('-').map(Number);

let age = currentYear - parsedDate.getUTCFullYear();

const hasHadBirthday =
  currentMonth > parsedDate.getUTCMonth() + 1 ||
  (
    currentMonth === parsedDate.getUTCMonth() + 1 &&
    currentDay >= parsedDate.getUTCDate()
  );

if (!hasHadBirthday) {
  age--;
}

if (age < 18) {
  return res.status(400).json({
    success: false,
    message: 'Receptionist must be at least 18 years old.'
  });
}

const cleanBirthdate = birthdate;

      // Check duplicate username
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

      // Hash password before saving
      const passwordHash = await bcrypt.hash(password, 10);

      // Create receptionist account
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
          cleanBirthdate,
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
            birthdate: cleanBirthdate,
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
          message: 'Username already exists.'
        });
      }

      return res.status(500).json({
        success: false,
        message: 'Failed to create receptionist account.'
      });
    }
  }
);

module.exports = router;
