ALTER TABLE `VaccinationRecord`
  ADD COLUMN `vaccineType` VARCHAR(191) NULL,
  ADD COLUMN `doseNumber` INTEGER NULL,
  ADD COLUMN `nextDueAt` DATETIME(3) NULL,
  ADD COLUMN `scheduleId` VARCHAR(191) NULL;

CREATE TABLE `HepatitisVaccineSchedule` (
  `id` VARCHAR(191) NOT NULL,
  `patientId` VARCHAR(191) NULL,
  `name` VARCHAR(191) NOT NULL,
  `vaccineType` VARCHAR(191) NOT NULL,
  `doseCount` INTEGER NOT NULL,
  `intervals` JSON NOT NULL,
  `active` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `HepatitisVaccineSchedule_vaccineType_active_idx` (`vaccineType`, `active`),
  INDEX `HepatitisVaccineSchedule_patientId_active_idx` (`patientId`, `active`),
  CONSTRAINT `HepatitisVaccineSchedule_patientId_fkey` FOREIGN KEY (`patientId`) REFERENCES `Patient` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX `VaccinationRecord_patientId_vaccineType_receivedAt_idx`
  ON `VaccinationRecord` (`patientId`, `vaccineType`, `administeredAt`);

ALTER TABLE `VaccinationRecord`
  ADD INDEX `VaccinationRecord_scheduleId_idx` (`scheduleId`),
  ADD CONSTRAINT `VaccinationRecord_scheduleId_fkey`
    FOREIGN KEY (`scheduleId`) REFERENCES `HepatitisVaccineSchedule` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
