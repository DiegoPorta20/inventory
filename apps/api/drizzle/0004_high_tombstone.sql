CREATE TABLE `audit_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`company_id` int NOT NULL,
	`user_id` int,
	`user_name` varchar(120),
	`action` varchar(120) NOT NULL,
	`entity_type` varchar(40),
	`entity_id` int,
	`summary` varchar(255),
	`changes` json,
	`ip` varchar(64),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `product_stock` (
	`product_id` int NOT NULL,
	`warehouse_id` int NOT NULL,
	`quantity` int NOT NULL DEFAULT 0,
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `product_stock_product_id_warehouse_id_pk` PRIMARY KEY(`product_id`,`warehouse_id`)
);
--> statement-breakpoint
CREATE TABLE `warehouses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`company_id` int NOT NULL,
	`name` varchar(120) NOT NULL,
	`code` varchar(20),
	`address` varchar(255),
	`is_default` boolean NOT NULL DEFAULT false,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `warehouses_id` PRIMARY KEY(`id`),
	CONSTRAINT `warehouses_company_name_uq` UNIQUE(`company_id`,`name`)
);
--> statement-breakpoint
ALTER TABLE `products` ADD `barcode` varchar(64);--> statement-breakpoint
ALTER TABLE `stock_counts` ADD `warehouse_id` int;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD `warehouse_id` int;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD `client_request_id` varchar(64);--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_company_barcode_uq` UNIQUE(`company_id`,`barcode`);--> statement-breakpoint
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_company_request_uq` UNIQUE(`company_id`,`client_request_id`);--> statement-breakpoint
ALTER TABLE `product_stock` ADD CONSTRAINT `product_stock_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_stock` ADD CONSTRAINT `product_stock_warehouse_id_warehouses_id_fk` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `audit_logs_company_created_idx` ON `audit_logs` (`company_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_entity_idx` ON `audit_logs` (`company_id`,`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `audit_logs_user_idx` ON `audit_logs` (`company_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `product_stock_warehouse_idx` ON `product_stock` (`warehouse_id`);--> statement-breakpoint
ALTER TABLE `stock_counts` ADD CONSTRAINT `stock_counts_warehouse_id_warehouses_id_fk` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_warehouse_id_warehouses_id_fk` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `stock_movements_warehouse_idx` ON `stock_movements` (`warehouse_id`);
--> statement-breakpoint
-- Data backfill: every company that already has data gets one default warehouse holding all its stock.
INSERT INTO `warehouses` (`company_id`, `name`, `is_default`, `is_active`)
SELECT DISTINCT c.`company_id`, 'Principal', true, true
FROM (
	SELECT `company_id` FROM `products`
	UNION SELECT `company_id` FROM `stock_movements`
	UNION SELECT `company_id` FROM `users`
) c;--> statement-breakpoint
INSERT INTO `product_stock` (`product_id`, `warehouse_id`, `quantity`)
SELECT p.`id`, w.`id`, p.`stock`
FROM `products` p
JOIN `warehouses` w ON w.`company_id` = p.`company_id` AND w.`is_default` = true
WHERE p.`stock` <> 0;--> statement-breakpoint
UPDATE `stock_movements` m
JOIN `warehouses` w ON w.`company_id` = m.`company_id` AND w.`is_default` = true
SET m.`warehouse_id` = w.`id`
WHERE m.`warehouse_id` IS NULL;