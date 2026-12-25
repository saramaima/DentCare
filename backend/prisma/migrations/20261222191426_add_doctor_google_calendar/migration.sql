/*
  Warnings:

  - A unique constraint covering the columns `[google_calendar_id]` on the table `doctors` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE `doctors` ADD COLUMN `google_calendar_id` VARCHAR(255) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `doctors_google_calendar_id_key` ON `doctors`(`google_calendar_id`);
