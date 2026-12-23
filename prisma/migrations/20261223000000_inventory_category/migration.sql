ALTER TABLE `Medicine` ADD COLUMN `category` VARCHAR(191) NULL,
  ADD INDEX `Medicine_category_idx` (`category`);
