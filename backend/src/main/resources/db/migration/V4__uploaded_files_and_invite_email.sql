-- ==============================================================================
-- FormFlow: V4 Uploaded Files & One-Time Admin Invite Email Tracking (MySQL 8+)
-- ==============================================================================

CREATE TABLE `uploaded_files` (
    `id`                BINARY(16)   NOT NULL,
    `organization_id`   BINARY(16)   NOT NULL,
    `form_id`           BINARY(16)   NOT NULL,
    `submission_id`     BINARY(16)   NULL,
    `field_id`          VARCHAR(120) NOT NULL,
    `original_filename` VARCHAR(255) NOT NULL,
    `content_type`      VARCHAR(150) NOT NULL,
    `file_size`         BIGINT       NOT NULL,
    `sha256_hash`       VARCHAR(64)  NOT NULL,
    `storage_path`      VARCHAR(500) NOT NULL,
    `created_at`        DATETIME(6)  NOT NULL,

    PRIMARY KEY (`id`),
    CONSTRAINT `fk_uploaded_files_org`
        FOREIGN KEY (`organization_id`) REFERENCES `organizations` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_uploaded_files_form`
        FOREIGN KEY (`form_id`) REFERENCES `forms` (`id`)
        ON DELETE CASCADE,
    CONSTRAINT `fk_uploaded_files_submission`
        FOREIGN KEY (`submission_id`) REFERENCES `submissions` (`id`)
        ON DELETE CASCADE,

    INDEX `idx_uploaded_files_submission` (`submission_id`),
    INDEX `idx_uploaded_files_org` (`organization_id`),
    INDEX `idx_uploaded_files_hash` (`sha256_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `admin_invitations`
    ADD COLUMN `invited_email` VARCHAR(255) NULL AFTER `created_by`;

ALTER TABLE `admin_invitations`
    ADD CONSTRAINT `uk_admin_invitations_invited_email` UNIQUE (`invited_email`);
