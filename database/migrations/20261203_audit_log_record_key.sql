-- =====================================================================
-- PERFECT SMILE MAKER (PSM)
-- Migration: audit_log support for non-integer record identifiers
-- Target: MySQL 8.0.16+
--
-- Apply ONCE to a database created from the previous PSM schema.
-- BACK UP THE DATABASE FIRST.
--
-- Preconditions:
--   * audit_log exists.
--   * audit_log has record_id INT NOT NULL.
--   * The old index is named idx_audit_record.
--   * Existing audit rows use integer record_id values.
--
-- This migration preserves existing audit rows. Existing integer IDs
-- remain in record_id; record_key is NULL for those rows.
-- =====================================================================

USE `psm_db`;

ALTER TABLE `audit_log`
    MODIFY COLUMN `table_name` varchar(64)
        CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
    MODIFY COLUMN `record_id` int DEFAULT NULL,
    ADD COLUMN `record_key` varchar(255)
        CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL
        AFTER `record_id`,
    DROP INDEX `idx_audit_record`,
    ADD KEY `idx_audit_record_id` (`table_name`, `record_id`),
    ADD KEY `idx_audit_record_key` (`table_name`, `record_key`),
    ADD CONSTRAINT `chk_audit_record_identifier`
        CHECK (
            (`record_id` IS NOT NULL AND `record_key` IS NULL)
            OR
            (`record_id` IS NULL AND `record_key` IS NOT NULL
                AND `record_key` <> '')
        );

-- Verify after migration:
-- SHOW CREATE TABLE audit_log;
-- SELECT COUNT(*) FROM audit_log
-- WHERE NOT (
--   (record_id IS NOT NULL AND record_key IS NULL)
--   OR
--   (record_id IS NULL AND record_key IS NOT NULL AND record_key <> '')
-- );
-- The count must be 0.
-- =====================================================================
