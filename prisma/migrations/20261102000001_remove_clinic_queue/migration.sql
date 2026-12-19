DROP INDEX `ClinicVisit_queueNumber_idx` ON `ClinicVisit`;
DROP INDEX `ClinicVisit_status_visitDate_queueNumber_idx` ON `ClinicVisit`;
ALTER TABLE `ClinicVisit` DROP COLUMN `queueNumber`;
