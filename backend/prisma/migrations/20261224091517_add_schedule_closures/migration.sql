-- CreateTable
CREATE TABLE `schedule_closures` (
    `closure_id` INTEGER NOT NULL AUTO_INCREMENT,
    `doctor_id` INTEGER NOT NULL,
    `created_by_user_id` INTEGER NOT NULL,
    `start_at` DATETIME(3) NOT NULL,
    `end_at` DATETIME(3) NOT NULL,
    `reason` VARCHAR(255) NULL,
    `status` ENUM('ACTIVE', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `schedule_closures_doctor_id_start_at_end_at_idx`(`doctor_id`, `start_at`, `end_at`),
    INDEX `schedule_closures_status_start_at_idx`(`status`, `start_at`),
    PRIMARY KEY (`closure_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `closure_reschedule_proposals` (
    `proposal_id` INTEGER NOT NULL AUTO_INCREMENT,
    `closure_id` INTEGER NOT NULL,
    `appointment_id` INTEGER NOT NULL,
    `proposed_start_at` DATETIME(3) NULL,
    `proposed_end_at` DATETIME(3) NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'RESCHEDULED', 'NO_SUGGESTION') NOT NULL DEFAULT 'PENDING',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `closure_reschedule_proposals_appointment_id_status_idx`(`appointment_id`, `status`),
    UNIQUE INDEX `closure_reschedule_proposals_closure_id_appointment_id_key`(`closure_id`, `appointment_id`),
    PRIMARY KEY (`proposal_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `schedule_closures` ADD CONSTRAINT `schedule_closures_doctor_id_fkey` FOREIGN KEY (`doctor_id`) REFERENCES `doctors`(`doctor_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `schedule_closures` ADD CONSTRAINT `schedule_closures_created_by_user_id_fkey` FOREIGN KEY (`created_by_user_id`) REFERENCES `users`(`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `closure_reschedule_proposals` ADD CONSTRAINT `closure_reschedule_proposals_closure_id_fkey` FOREIGN KEY (`closure_id`) REFERENCES `schedule_closures`(`closure_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `closure_reschedule_proposals` ADD CONSTRAINT `closure_reschedule_proposals_appointment_id_fkey` FOREIGN KEY (`appointment_id`) REFERENCES `appointments`(`appointment_id`) ON DELETE RESTRICT ON UPDATE CASCADE;
