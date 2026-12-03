-- ============================================================
-- Perfect Smile Maker (PSM)
-- Reference and Configuration Data
-- MySQL 8.0+
--
-- IMPORTANT:
-- This file inserts reference/configuration data only.
-- It does NOT insert patients, doctors, users, appointments,
-- loyalty redemptions, or clinic closures.
-- ============================================================

USE `psm_db`;

-- ------------------------------------------------------------
-- 1. APPOINTMENT STATUSES
-- ------------------------------------------------------------

INSERT INTO `appointment_status`
    (`status_name`, `description`, `is_final`, `occupies_slot`, `sort_order`)
VALUES
    ('Scheduled', 'Appointment is scheduled and occupies a clinic slot.', 0, 1, 1),
    ('Completed', 'Appointment has been completed.', 1, 0, 2),
    ('Cancelled', 'Appointment has been cancelled and no longer occupies a slot.', 1, 0, 3)
ON DUPLICATE KEY UPDATE
    `description` = VALUES(`description`),
    `is_final` = VALUES(`is_final`),
    `occupies_slot` = VALUES(`occupies_slot`),
    `sort_order` = VALUES(`sort_order`);

-- ------------------------------------------------------------
-- 2. ALLOWED APPOINTMENT STATUS TRANSITIONS
-- ------------------------------------------------------------

INSERT IGNORE INTO `status_transition`
    (`from_status`, `to_status`)
VALUES
    ('Scheduled', 'Cancelled'),
    ('Scheduled', 'Completed');

-- ------------------------------------------------------------
-- 3. CANCELLATION REASONS
-- ------------------------------------------------------------

INSERT INTO `cancellation_reason`
    (`reason_name`, `is_active`, `is_no_show`, `sort_order`)
VALUES
    ('No-show', 1, 1, 1)
ON DUPLICATE KEY UPDATE
    `is_active` = VALUES(`is_active`),
    `is_no_show` = VALUES(`is_no_show`),
    `sort_order` = VALUES(`sort_order`);

-- ------------------------------------------------------------
-- 4. CLINIC OPERATING DAYS
-- Monday = 1, Sunday = 7
-- All days are initially configured as open.
-- ------------------------------------------------------------

INSERT INTO `clinic_operating_day`
    (`day_of_week`, `day_name`, `is_open`)
VALUES
    (1, 'Monday', 1),
    (2, 'Tuesday', 1),
    (3, 'Wednesday', 1),
    (4, 'Thursday', 1),
    (5, 'Friday', 1),
    (6, 'Saturday', 1),
    (7, 'Sunday', 1)
ON DUPLICATE KEY UPDATE
    `day_name` = VALUES(`day_name`),
    `is_open` = VALUES(`is_open`);

-- ------------------------------------------------------------
-- 5. CLINIC TIME SLOTS
-- All listed time slots are initially active.
-- ------------------------------------------------------------

INSERT INTO `clinic_slot`
    (`slot_time`, `is_active`)
VALUES
    ('09:00:00', 1),
    ('10:00:00', 1),
    ('10:30:00', 1),
    ('11:00:00', 1),
    ('13:00:00', 1),
    ('14:00:00', 1),
    ('15:00:00', 1)
ON DUPLICATE KEY UPDATE
    `is_active` = VALUES(`is_active`),
    `is_archived` = 0,
    `archived_at` = NULL;

-- ------------------------------------------------------------
-- 6. SYSTEM SETTINGS
-- updated_by is left NULL because no user account is seeded.
-- ------------------------------------------------------------

INSERT INTO `settings`
    (`setting_key`, `setting_value`, `description`)
VALUES
    (
        'appointment_duration_minutes',
        '60',
        'Default appointment duration in minutes (Owner-editable in Maintenance).'
    ),
    (
        'booking_min_advance_hours',
        '2',
        'Minimum number of hours required before an appointment can be booked.'
    ),
    (
        'cancellation_deadline_hours',
        '3',
        'Minimum number of hours before an appointment for permitted cancellation.'
    ),
    (
        'clinic_closing_time',
        '18:00',
        'Configured clinic closing time.'
    ),
    (
        'clinic_opening_time',
        '09:00',
        'Configured clinic opening time.'
    ),
    (
        'clinic_timezone',
        'Asia/Manila',
        'Timezone used for clinic appointment dates and times.'
    ),
    (
        'loyalty_min_visits_per_year',
        '10',
        'Minimum completed visits within a rolling 12-month period to qualify for a loyalty gift.'
    ),
    (
        'retention_years',
        '5',
        'Maximum number of years a patient record is retained before it becomes eligible for archiving (Owner-editable in Maintenance).'
    )
ON DUPLICATE KEY UPDATE
    `setting_value` = VALUES(`setting_value`),
    `description` = VALUES(`description`);

-- ============================================================
-- END OF REFERENCE AND CONFIGURATION DATA
-- ============================================================
