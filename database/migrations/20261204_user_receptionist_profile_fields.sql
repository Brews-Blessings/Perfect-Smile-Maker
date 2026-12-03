-- =====================================================================
-- PERFECT SMILE MAKER (PSM)
-- Migration: Add receptionist profile fields and user archive support
-- Target: MySQL 8.0.16+
--
-- Apply ONCE to an existing PSM database.
-- BACK UP THE DATABASE FIRST.
--
-- Existing Owner and Receptionist accounts are preserved.
-- New profile fields are nullable for backward compatibility.
-- =====================================================================

USE `psm_db`;

ALTER TABLE `user`
    ADD COLUMN `email` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL
        AFTER `full_name`,
    ADD COLUMN `phone_number` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL
        AFTER `email`,
    ADD COLUMN `birthdate` date DEFAULT NULL
        AFTER `phone_number`,
    ADD COLUMN `is_archived` tinyint(1) NOT NULL DEFAULT '0'
        AFTER `is_active`,
    ADD COLUMN `archived_at` datetime DEFAULT NULL
        AFTER `is_archived`,
    ADD KEY `idx_user_is_archived` (`is_archived`),
    ADD CONSTRAINT `chk_user_archive_consistency`
        CHECK (
            (`is_archived` = 0 AND `archived_at` IS NULL)
            OR
            (`is_archived` = 1 AND `archived_at` IS NOT NULL
                AND `is_active` = 0)
        );

-- Verify after migration:
-- SHOW CREATE TABLE `user`;
-- SELECT user_id, full_name, email, phone_number, birthdate,
--        role, is_active, is_archived, archived_at
-- FROM `user` ORDER BY user_id;

-- =====================================================================
