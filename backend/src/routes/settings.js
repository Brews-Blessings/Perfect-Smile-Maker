const express = require('express');
const db = require('../db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken);

const DEFAULT_SETTINGS = {
  appointment_duration_minutes: '60',
  booking_min_advance_hours: '2',
  cancellation_deadline_hours: '3',
  booking_window_days: '30',
  clinic_opening_time: '09:00',
  clinic_closing_time: '18:00',
  clinic_timezone: 'Asia/Manila',
  retention_years: '5',
  loyalty_enabled: 'true',
  loyalty_min_visits_per_year: '10',
  loyalty_reward_type: 'Discount',
  loyalty_reward_value: '10% discount on the next service',
  loyalty_expiry_days: '90',
  loyalty_max_rewards: '0',
  loyalty_conditions:
    'Only Completed visits count toward a reward. A reward must be redeemed before it expires.'
};

const DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday'
];

const SETTING_DESCRIPTIONS = {
  appointment_duration_minutes: 'Appointment duration in minutes',
  booking_min_advance_hours: 'Minimum advance booking hours',
  cancellation_deadline_hours: 'Cancellation deadline in hours',
  booking_window_days: 'Number of days ahead that bookings are allowed',
  clinic_opening_time: 'Clinic opening time',
  clinic_closing_time: 'Clinic closing time',
  clinic_timezone: 'Clinic timezone',
  retention_years: 'Patient record retention period in years',
  loyalty_enabled: 'Whether the loyalty program is enabled',
  loyalty_min_visits_per_year: 'Completed visits required for a loyalty reward',
  loyalty_reward_type: 'Loyalty reward type',
  loyalty_reward_value: 'Loyalty reward description',
  loyalty_expiry_days: 'Loyalty reward expiry period in days',
  loyalty_max_rewards: 'Maximum loyalty rewards per patient; zero means unlimited',
  loyalty_conditions: 'Loyalty program conditions'
};

function isValidPositiveNumber(value, allowZero = false) {
  const number = Number(value);

  return Number.isInteger(number) &&
    (allowZero ? number >= 0 : number > 0);
}

function validTime(value) {
  return typeof value === 'string' &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function toFrontendSettings(rows, operatingDays) {
  const values = { ...DEFAULT_SETTINGS };

  rows.forEach(row => {
    values[row.setting_key] = row.setting_value;
  });

  const days = operatingDays
    .filter(day => Number(day.is_open) === 1)
    .map(day => day.day_name);

  return {
    open: values.clinic_opening_time.slice(0, 5),
    close: values.clinic_closing_time.slice(0, 5),
    days,
    retentionYears: Number(values.retention_years),
    bookingDays: Number(values.booking_window_days),
    cutoff: Number(values.booking_min_advance_hours),
    cancelHours: Number(values.cancellation_deadline_hours),
    appointmentDuration: Number(values.appointment_duration_minutes),
    timezone: values.clinic_timezone,
    loyalty: {
      enabled: values.loyalty_enabled === 'true',
      visitsRequired: Number(values.loyalty_min_visits_per_year),
      rewardType: values.loyalty_reward_type,
      rewardValue: values.loyalty_reward_value,
      expiryDays: Number(values.loyalty_expiry_days),
      maxRewards: Number(values.loyalty_max_rewards),
      conditions: values.loyalty_conditions
    }
  };
}

async function writeSetting(connection, userId, key, value) {
  const [existing] = await connection.query(
    'SELECT setting_value FROM settings WHERE setting_key = ? FOR UPDATE',
    [key]
  );

  const oldValue = existing.length ? existing[0].setting_value : null;
  const newValue = String(value);

  if (oldValue === newValue) return;

  await connection.query(
    `INSERT INTO settings (setting_key, setting_value, description, updated_by)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       setting_value = VALUES(setting_value),
       description = VALUES(description),
       updated_by = VALUES(updated_by)`,
    [key, newValue, SETTING_DESCRIPTIONS[key] || null, userId]
  );

  await connection.query(
    `INSERT INTO audit_log
       (user_id, table_name, record_key, action, old_value, new_value)
     VALUES (?, 'settings', ?, 'UPDATE', ?, ?)`,
    [
      userId,
      key,
      JSON.stringify({ value: oldValue }),
      JSON.stringify({ value: newValue })
    ]
  );
}

function parseAuditValue(value) {
  if (value === null || value === undefined) return '';

  let parsed = value;

  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch (error) {
      return value;
    }
  }

  if (parsed && typeof parsed === 'object') {
    if (Object.prototype.hasOwnProperty.call(parsed, 'value')) {
      return parsed.value === null ? '' : String(parsed.value);
    }

    return JSON.stringify(parsed);
  }

  return String(parsed);
}

// GET /api/settings
// Owner and Receptionist can view settings.
router.get('/', authorizeRoles('Owner', 'Receptionist'), async (req, res) => {
  try {
    const [settingsRows] = await db.query(
      'SELECT setting_key, setting_value FROM settings'
    );

    const [operatingDays] = await db.query(
      `SELECT day_of_week, day_name, is_open
       FROM clinic_operating_day
       ORDER BY day_of_week`
    );

    return res.json({
      success: true,
      data: {
        settings: toFrontendSettings(settingsRows, operatingDays)
      },
      message: 'Settings retrieved successfully.'
    });
  } catch (error) {
    console.error('Get settings error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve settings.'
    });
  }
});

// PUT /api/settings
// Only the Owner can update settings.
router.put('/', authorizeRoles('Owner'), async (req, res) => {
  const settings = req.body?.settings;

  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    return res.status(400).json({
      success: false,
      message: 'A valid settings object is required.'
    });
  }

  const values = {
    appointment_duration_minutes: settings.appointmentDuration,
    booking_min_advance_hours: settings.cutoff,
    cancellation_deadline_hours: settings.cancelHours,
    booking_window_days: settings.bookingDays,
    clinic_opening_time: settings.open,
    clinic_closing_time: settings.close,
    clinic_timezone: settings.timezone,
    retention_years: settings.retentionYears,
    loyalty_enabled: settings.loyalty?.enabled,
    loyalty_min_visits_per_year: settings.loyalty?.visitsRequired,
    loyalty_reward_type: settings.loyalty?.rewardType,
    loyalty_reward_value: settings.loyalty?.rewardValue,
    loyalty_expiry_days: settings.loyalty?.expiryDays,
    loyalty_max_rewards: settings.loyalty?.maxRewards,
    loyalty_conditions: settings.loyalty?.conditions
  };

  const numericRules = [
    ['appointment_duration_minutes', false],
    ['booking_min_advance_hours', true],
    ['cancellation_deadline_hours', true],
    ['booking_window_days', false],
    ['retention_years', false],
    ['loyalty_min_visits_per_year', false],
    ['loyalty_expiry_days', true],
    ['loyalty_max_rewards', true]
  ];

  for (const [key, allowZero] of numericRules) {
    if (
      values[key] !== undefined &&
      !isValidPositiveNumber(values[key], allowZero)
    ) {
      return res.status(400).json({
        success: false,
        message: `Invalid value for ${key}.`
      });
    }
  }

  if (
    values.loyalty_min_visits_per_year !== undefined &&
    Number(values.loyalty_min_visits_per_year) < 10
  ) {
    return res.status(400).json({
      success: false,
      message: 'Loyalty visits required must be at least 10.'
    });
  }

  if (
    values.clinic_opening_time !== undefined &&
    !validTime(values.clinic_opening_time)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Opening time must use HH:mm format.'
    });
  }

  if (
    values.clinic_closing_time !== undefined &&
    !validTime(values.clinic_closing_time)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Closing time must use HH:mm format.'
    });
  }

  if (
    values.clinic_opening_time !== undefined &&
    values.clinic_closing_time !== undefined &&
    values.clinic_opening_time >= values.clinic_closing_time
  ) {
    return res.status(400).json({
      success: false,
      message: 'Closing time must be later than opening time.'
    });
  }

  if (
    values.loyalty_enabled !== undefined &&
    typeof values.loyalty_enabled !== 'boolean'
  ) {
    return res.status(400).json({
      success: false,
      message: 'Loyalty enabled must be true or false.'
    });
  }

  if (
    values.loyalty_reward_type !== undefined &&
    !['Discount', 'Freebie'].includes(values.loyalty_reward_type)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Reward type must be Discount or Freebie.'
    });
  }

  if (
    values.loyalty_reward_value !== undefined &&
    (
      typeof values.loyalty_reward_value !== 'string' ||
      !values.loyalty_reward_value.trim()
    )
  ) {
    return res.status(400).json({
      success: false,
      message: 'A valid loyalty reward value is required.'
    });
  }

  if (
    values.loyalty_conditions !== undefined &&
    typeof values.loyalty_conditions !== 'string'
  ) {
    return res.status(400).json({
      success: false,
      message: 'Loyalty conditions must be text.'
    });
  }

  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) continue;

    if (String(value).length > 100) {
      return res.status(400).json({
        success: false,
        message: `${key} cannot exceed 100 characters because of the current database column limit.`
      });
    }
  }

  const submittedDays = settings.days;

  if (
    submittedDays !== undefined &&
    (
      !Array.isArray(submittedDays) ||
      submittedDays.some(day => !DAY_NAMES.includes(day)) ||
      new Set(submittedDays).size !== submittedDays.length
    )
  ) {
    return res.status(400).json({
      success: false,
      message: 'Operating days must contain valid, non-duplicate day names.'
    });
  }

  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const userId = req.user.userId;

    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) continue;

      await writeSetting(connection, userId, key, value);
    }

    if (submittedDays !== undefined) {
      const [currentDays] = await connection.query(
        `SELECT day_name, is_open
         FROM clinic_operating_day
         ORDER BY day_of_week
         FOR UPDATE`
      );

      for (const dayName of DAY_NAMES) {
        const oldDay = currentDays.find(day => day.day_name === dayName);
        const oldValue = oldDay ? Number(oldDay.is_open) === 1 : false;
        const newValue = submittedDays.includes(dayName);

        if (oldValue === newValue) continue;

        await connection.query(
          `UPDATE clinic_operating_day
           SET is_open = ?
           WHERE day_name = ?`,
          [newValue ? 1 : 0, dayName]
        );

        await connection.query(
          `INSERT INTO audit_log
             (user_id, table_name, record_key, action, old_value, new_value)
           VALUES (?, 'clinic_operating_day', ?, 'UPDATE', ?, ?)`,
          [
            userId,
            dayName,
            JSON.stringify({ is_open: oldValue }),
            JSON.stringify({ is_open: newValue })
          ]
        );
      }
    }

    await connection.commit();

    const [settingsRows] = await db.query(
      'SELECT setting_key, setting_value FROM settings'
    );

    const [operatingDays] = await db.query(
      `SELECT day_of_week, day_name, is_open
       FROM clinic_operating_day
       ORDER BY day_of_week`
    );

    return res.json({
      success: true,
      data: {
        settings: toFrontendSettings(settingsRows, operatingDays)
      },
      message: 'Settings updated successfully.'
    });
    } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error('Update settings error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to update settings.'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// GET /api/settings/logs
// Only the Owner can view the activity log.
router.get('/logs', authorizeRoles('Owner'), async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
         a.audit_id,
         a.table_name,
         a.record_id,
         a.record_key,
         a.action,
         a.old_value,
         a.new_value,
         a.created_at,
         u.full_name,
         u.role
       FROM audit_log a
       LEFT JOIN user u ON u.user_id = a.user_id
       ORDER BY a.created_at DESC, a.audit_id DESC
       LIMIT 500`
    );

    const logs = rows.map(row => {
      const recordName = row.record_key || row.record_id || '';

      return {
        id: row.audit_id,
        ts: row.created_at,
        date: row.created_at,
        user: row.full_name || 'System',
        role: row.role || '',
        action: row.action,
        detail: `${row.table_name}: ${recordName}`,
        before: parseAuditValue(row.old_value),
        after: parseAuditValue(row.new_value)
      };
    });

    return res.json({
      success: true,
      data: { logs },
      message: 'Activity logs retrieved successfully.'
    });
  } catch (error) {
    console.error('Get activity logs error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve activity logs.'
    });
  }
});

module.exports = router;