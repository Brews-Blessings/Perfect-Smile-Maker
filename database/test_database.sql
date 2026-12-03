
-- =====================================================================
-- PERFECT SMILE MAKER (PSM) DATABASE VALIDATION TESTS
--
-- Target: psm_db_archive_validation
-- These tests are READ-ONLY.
--
-- Run each SELECT statement separately or run the complete file.
-- Do not change the target to the main psm_db database.
-- No physical DELETE, destructive statements, or intentional failures.
-- =====================================================================

USE psm_db_archive_validation;

-- =====================================================================
-- TEST 1: VERIFY DATABASE TABLE COUNT
-- Expected: 14
-- =====================================================================

SELECT COUNT(*) AS total_tables
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_TYPE = 'BASE TABLE';


-- =====================================================================
-- TEST 2: VERIFY REFERENCE DATA COUNTS
-- Expected:
-- appointment_status = 3
-- status_transition = 2
-- cancellation_reason = 1
-- clinic_operating_day = 7
-- clinic_slot = 7
-- settings = 8
-- =====================================================================

SELECT
    (SELECT COUNT(*) FROM appointment_status) AS appointment_status_rows,
    (SELECT COUNT(*) FROM status_transition) AS transition_rows,
    (SELECT COUNT(*) FROM cancellation_reason) AS cancellation_reason_rows,
    (SELECT COUNT(*) FROM clinic_operating_day) AS operating_day_rows,
    (SELECT COUNT(*) FROM clinic_slot) AS clinic_slot_rows,
    (SELECT COUNT(*) FROM settings) AS settings_rows;


-- =====================================================================
-- TEST 3: VERIFY APPOINTMENT STATUS CONFIGURATION
-- Expected:
-- Scheduled: is_final = 0, occupies_slot = 1
-- Completed: is_final = 1, occupies_slot = 0
-- Cancelled: is_final = 1, occupies_slot = 0
-- =====================================================================

SELECT
    status_name,
    is_final,
    occupies_slot,
    sort_order
FROM appointment_status
ORDER BY sort_order;


-- =====================================================================
-- TEST 4: VERIFY ALLOWED STATUS TRANSITIONS
-- Expected:
-- Scheduled -> Cancelled
-- Scheduled -> Completed
-- No other transitions.
-- =====================================================================

SELECT
    from_status,
    to_status
FROM status_transition
ORDER BY from_status, to_status;


-- =====================================================================
-- TEST 5: VERIFY CANCELLATION REASONS
-- No-show must be a cancellation reason, not an appointment status.
-- Expected: No-show, active = 1, archived = 0, is_no_show = 1.
-- =====================================================================

SELECT
    reason_name,
    is_active,
    is_archived,
    is_no_show
FROM cancellation_reason
ORDER BY reason_name;


-- =====================================================================
-- TEST 6: CHECK FOR INVALID APPOINTMENT STATUS REFERENCES
-- Expected: 0 rows.
-- =====================================================================

SELECT
    a.appointment_id,
    a.appointment_status
FROM appointment a
LEFT JOIN appointment_status s
    ON s.status_name = a.appointment_status
WHERE s.status_name IS NULL;


-- =====================================================================
-- TEST 7: CHECK APPOINTMENT CANCELLATION REASON CONSISTENCY
-- Expected: 0 rows.
--
-- Cancelled appointments require a cancellation reason.
-- Scheduled and Completed appointments must not have one.
-- =====================================================================

SELECT
    appointment_id,
    appointment_status,
    cancellation_reason_id
FROM appointment
WHERE
    (appointment_status = 'Cancelled'
        AND cancellation_reason_id IS NULL)
    OR
    (appointment_status IN ('Scheduled', 'Completed')
        AND cancellation_reason_id IS NOT NULL);


-- =====================================================================
-- TEST 8: CHECK ARCHIVE FIELD CONSISTENCY
-- Expected: 0 rows.
--
-- All seven archive-managed tables must follow:
-- is_archived = 0 -> archived_at IS NULL
-- is_archived = 1 -> archived_at IS NOT NULL
-- =====================================================================

SELECT 'cancellation_reason' AS table_name, COUNT(*) AS invalid_rows
FROM cancellation_reason
WHERE (is_archived = 0 AND archived_at IS NOT NULL)
   OR (is_archived = 1 AND archived_at IS NULL)

UNION ALL

SELECT 'clinic_closure', COUNT(*)
FROM clinic_closure
WHERE (is_archived = 0 AND archived_at IS NOT NULL)
   OR (is_archived = 1 AND archived_at IS NULL)

UNION ALL

SELECT 'clinic_slot', COUNT(*)
FROM clinic_slot
WHERE (is_archived = 0 AND archived_at IS NOT NULL)
   OR (is_archived = 1 AND archived_at IS NULL)

UNION ALL

SELECT 'doctor', COUNT(*)
FROM doctor
WHERE (is_archived = 0 AND archived_at IS NOT NULL)
   OR (is_archived = 1 AND archived_at IS NULL)

UNION ALL

SELECT 'patient', COUNT(*)
FROM patient
WHERE (is_archived = 0 AND archived_at IS NOT NULL)
   OR (is_archived = 1 AND archived_at IS NULL)

UNION ALL

SELECT 'service', COUNT(*)
FROM service
WHERE (is_archived = 0 AND archived_at IS NOT NULL)
   OR (is_archived = 1 AND archived_at IS NULL)

UNION ALL

SELECT 'user', COUNT(*)
FROM `user`
WHERE (is_archived = 0 AND archived_at IS NOT NULL)
   OR (is_archived = 1 AND archived_at IS NULL);


-- =====================================================================
-- TEST 9: CHECK THAT ARCHIVED RECORDS ARE INACTIVE
-- Expected: 0 rows.
-- =====================================================================

SELECT 'cancellation_reason' AS table_name, COUNT(*) AS invalid_rows
FROM cancellation_reason
WHERE is_archived = 1 AND is_active <> 0

UNION ALL

SELECT 'clinic_closure', COUNT(*)
FROM clinic_closure
WHERE is_archived = 1 AND is_active <> 0

UNION ALL

SELECT 'clinic_slot', COUNT(*)
FROM clinic_slot
WHERE is_archived = 1 AND is_active <> 0

UNION ALL

SELECT 'doctor', COUNT(*)
FROM doctor
WHERE is_archived = 1 AND is_active <> 0

UNION ALL

SELECT 'patient', COUNT(*)
FROM patient
WHERE is_archived = 1 AND is_active <> 0

UNION ALL

SELECT 'service', COUNT(*)
FROM service
WHERE is_archived = 1 AND is_active <> 0

UNION ALL

SELECT 'user', COUNT(*)
FROM `user`
WHERE is_archived = 1 AND is_active <> 0;


-- =====================================================================
-- TEST 10: CHECK ACTIVE DEFAULT DOCTOR COUNT
-- Expected: 0 or 1.
-- The actual application setup must provide one active default doctor.
-- =====================================================================

SELECT COUNT(*) AS active_default_doctors
FROM doctor
WHERE is_default = 1
  AND is_active = 1
  AND is_archived = 0;


-- =====================================================================
-- TEST 11: CHECK FOR DOUBLE-BOOKED DOCTOR SLOTS
-- Expected: 0 rows.
--
-- Only appointments whose configured status occupies a slot are counted.
-- =====================================================================

SELECT
    a.doctor_id,
    a.appointment_datetime,
    COUNT(*) AS conflicting_appointments
FROM appointment a
JOIN appointment_status s
    ON s.status_name = a.appointment_status
WHERE s.occupies_slot = 1
GROUP BY
    a.doctor_id,
    a.appointment_datetime
HAVING COUNT(*) > 1;


-- =====================================================================
-- TEST 12: VERIFY IMPORTED SAMPLE DATA
-- Expected: reference data exists.
-- Sample data intentionally does not create patients, doctors, users,
-- or appointments.
-- =====================================================================

SELECT
    (SELECT COUNT(*) FROM patient) AS patient_rows,
    (SELECT COUNT(*) FROM doctor) AS doctor_rows,
    (SELECT COUNT(*) FROM `user`) AS user_rows,
    (SELECT COUNT(*) FROM appointment) AS appointment_rows;


-- =====================================================================
-- TEST 13: VERIFY AUDIT LOG IDENTIFIER COLUMNS AND INDEXES
-- Expected: record_id and record_key both exist; both lookup indexes exist.
-- =====================================================================

SELECT
    COLUMN_NAME,
    IS_NULLABLE,
    COLUMN_TYPE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'audit_log'
  AND COLUMN_NAME IN ('record_id', 'record_key')
ORDER BY COLUMN_NAME;

SELECT
    INDEX_NAME,
    GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS indexed_columns
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'audit_log'
  AND INDEX_NAME IN ('idx_audit_record_id', 'idx_audit_record_key')
GROUP BY INDEX_NAME
ORDER BY INDEX_NAME;

SELECT
    CONSTRAINT_NAME,
    CONSTRAINT_TYPE
FROM information_schema.TABLE_CONSTRAINTS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'audit_log'
  AND CONSTRAINT_NAME = 'chk_audit_record_identifier'
  AND CONSTRAINT_TYPE = 'CHECK';


-- =====================================================================
-- TEST 14: CHECK AUDIT LOG RECORD IDENTIFIER CONSISTENCY
-- Expected: 0 rows. Every audit event must have exactly one identifier.
-- =====================================================================

SELECT
    audit_id,
    table_name,
    record_id,
    record_key
FROM audit_log
WHERE NOT (
    (record_id IS NOT NULL AND record_key IS NULL)
    OR
    (record_id IS NULL AND record_key IS NOT NULL AND record_key <> '')
);


-- =====================================================================
-- END OF READ-ONLY DATABASE VALIDATION TESTS
-- =====================================================================
