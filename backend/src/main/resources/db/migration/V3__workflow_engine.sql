-- ==============================================================================
-- FormFlow: V3 Sequential Visual Workflow Engine Migration (MySQL 8+)
-- Preserves all existing data; legacy forms default to workflow_enabled = 0.
-- ==============================================================================

ALTER TABLE `forms`
    ADD COLUMN `workflow_enabled` BIT(1) NOT NULL DEFAULT 0 AFTER `public_slug`;

CREATE TABLE `workflow_definitions` (
    `id`              BINARY(16)   NOT NULL,
    `form_id`         BINARY(16)   NOT NULL,
    `organization_id` BINARY(16)   NOT NULL,
    `name`            VARCHAR(255) NOT NULL,
    `created_by`      BINARY(16)   NOT NULL,
    `created_at`      DATETIME(6)  NOT NULL,
    `updated_at`      DATETIME(6)  NOT NULL,

    PRIMARY KEY (`id`),
    CONSTRAINT `uk_workflow_def_form` UNIQUE (`form_id`),
    CONSTRAINT `fk_workflow_def_form`
        FOREIGN KEY (`form_id`) REFERENCES `forms` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_workflow_def_org`
        FOREIGN KEY (`organization_id`) REFERENCES `organizations` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_workflow_def_created_by`
        FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT,

    INDEX `idx_workflow_def_org` (`organization_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `workflow_versions` (
    `id`                     BINARY(16)  NOT NULL,
    `workflow_definition_id` BINARY(16)  NOT NULL,
    `version_number`         INT         NOT NULL,
    `graph_json`             JSON        NOT NULL,
    `status`                 VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    `published_at`           DATETIME(6) NULL,
    `created_at`             DATETIME(6) NOT NULL,
    `updated_at`             DATETIME(6) NOT NULL,

    PRIMARY KEY (`id`),
    CONSTRAINT `uk_workflow_version_num` UNIQUE (`workflow_definition_id`, `version_number`),
    CONSTRAINT `fk_workflow_version_def`
        FOREIGN KEY (`workflow_definition_id`) REFERENCES `workflow_definitions` (`id`)
        ON DELETE RESTRICT,

    INDEX `idx_workflow_version_def_status` (`workflow_definition_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `workflow_instances` (
    `id`                  BINARY(16)   NOT NULL,
    `submission_id`       BINARY(16)   NOT NULL,
    `workflow_version_id` BINARY(16)   NOT NULL,
    `current_node_id`     VARCHAR(100) NULL,
    `status`              VARCHAR(20)  NOT NULL DEFAULT 'RUNNING',
    `started_at`          DATETIME(6)  NOT NULL,
    `completed_at`        DATETIME(6)  NULL,

    PRIMARY KEY (`id`),
    CONSTRAINT `uk_workflow_instance_submission` UNIQUE (`submission_id`),
    CONSTRAINT `fk_workflow_instance_submission`
        FOREIGN KEY (`submission_id`) REFERENCES `submissions` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_workflow_instance_version`
        FOREIGN KEY (`workflow_version_id`) REFERENCES `workflow_versions` (`id`)
        ON DELETE RESTRICT,

    INDEX `idx_workflow_instance_version` (`workflow_version_id`),
    INDEX `idx_workflow_instance_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `workflow_tasks` (
    `id`                   BINARY(16)   NOT NULL,
    `workflow_instance_id` BINARY(16)   NOT NULL,
    `node_id`              VARCHAR(100) NOT NULL,
    `reviewer_id`          BINARY(16)   NOT NULL,
    `status`               VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
    `active_instance_id`   BINARY(16)   NULL,
    `assigned_at`          DATETIME(6)  NOT NULL,
    `completed_at`         DATETIME(6)  NULL,
    `rejection_reason`     TEXT         NULL,

    PRIMARY KEY (`id`),
    CONSTRAINT `uk_workflow_task_active_instance` UNIQUE (`active_instance_id`),
    CONSTRAINT `fk_workflow_task_instance`
        FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_workflow_task_reviewer`
        FOREIGN KEY (`reviewer_id`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT,

    INDEX `idx_workflow_task_reviewer_status` (`reviewer_id`, `status`),
    INDEX `idx_workflow_task_instance` (`workflow_instance_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `workflow_execution_logs` (
    `id`                   BINARY(16)   NOT NULL,
    `workflow_instance_id` BINARY(16)   NOT NULL,
    `from_node_id`         VARCHAR(100) NULL,
    `to_node_id`           VARCHAR(100) NULL,
    `event_type`           VARCHAR(50)  NOT NULL,
    `actor_id`             BINARY(16)   NULL,
    `details`              TEXT         NULL,
    `created_at`           DATETIME(6)  NOT NULL,

    PRIMARY KEY (`id`),
    CONSTRAINT `fk_workflow_log_instance`
        FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_workflow_log_actor`
        FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`)
        ON DELETE SET NULL,

    INDEX `idx_workflow_log_instance_created` (`workflow_instance_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
