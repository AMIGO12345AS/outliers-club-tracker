CREATE TABLE `membership_changes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`person` text NOT NULL,
	`day` text NOT NULL,
	`status` text NOT NULL,
	`expiry` text,
	`enabled` integer NOT NULL,
	FOREIGN KEY (`person`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `member_timeline` ON `membership_changes` (`person`,`day`);