ALTER TABLE `DoctorAvailability`
  ADD COLUMN `recursWeekly` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `recurrenceEndsAt` DATETIME(3) NULL,
  ADD INDEX `DoctorAvailability_doctorId_recursWeekly_isActive_idx` (`doctorId`, `recursWeekly`, `isActive`);

CREATE TABLE `ClinicClosure` (
  `id` VARCHAR(191) NOT NULL,
  `title` VARCHAR(191) NOT NULL,
  `type` ENUM('HOLIDAY', 'CLINIC_CLOSURE') NOT NULL,
  `startsAt` DATETIME(3) NOT NULL,
  `endsAt` DATETIME(3) NOT NULL,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `ClinicClosure_startsAt_endsAt_isActive_idx` (`startsAt`, `endsAt`, `isActive`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
