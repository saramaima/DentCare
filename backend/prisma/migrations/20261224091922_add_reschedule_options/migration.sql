-- CreateTable
CREATE TABLE `closure_reschedule_options` (
    `option_id` INTEGER NOT NULL AUTO_INCREMENT,
    `proposal_id` INTEGER NOT NULL,
    `option_order` INTEGER NOT NULL,
    `start_at` DATETIME(3) NOT NULL,
    `end_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `closure_reschedule_options_proposal_id_idx`(`proposal_id`),
    UNIQUE INDEX `closure_reschedule_options_proposal_id_option_order_key`(`proposal_id`, `option_order`),
    PRIMARY KEY (`option_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `closure_reschedule_options` ADD CONSTRAINT `closure_reschedule_options_proposal_id_fkey` FOREIGN KEY (`proposal_id`) REFERENCES `closure_reschedule_proposals`(`proposal_id`) ON DELETE RESTRICT ON UPDATE CASCADE;
