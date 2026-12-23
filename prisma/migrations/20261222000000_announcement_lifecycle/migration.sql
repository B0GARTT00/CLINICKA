ALTER TABLE `Announcement`
  ADD COLUMN `scheduledAt` DATETIME(3) NULL,
  ADD COLUMN `departmentId` VARCHAR(191) NULL,
  ADD COLUMN `programId` VARCHAR(191) NULL,
  ADD INDEX `Announcement_status_publishedAt_scheduledAt_idx` (`status`, `publishedAt`, `scheduledAt`);

ALTER TABLE `Notification`
  ADD COLUMN `announcementId` VARCHAR(191) NULL,
  ADD UNIQUE INDEX `Notification_userId_announcementId_key` (`userId`, `announcementId`);
