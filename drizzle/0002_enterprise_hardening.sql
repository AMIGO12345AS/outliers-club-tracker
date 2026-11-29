CREATE TABLE `cohort_unlocks` (
	`cohort` text NOT NULL,
	`day_number` integer NOT NULL,
	PRIMARY KEY(`cohort`, `day_number`),
	FOREIGN KEY (`cohort`) REFERENCES `cohorts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
DROP INDEX IF EXISTS `payments_reference_unique`;
--> statement-breakpoint
CREATE UNIQUE INDEX `payments_reference_active_unique` ON `payments` (`reference`) WHERE `status` != 'Rejected';
--> statement-breakpoint
ALTER TABLE `payments` ADD COLUMN `refund_of` text REFERENCES `payments`(`id`);
--> statement-breakpoint
ALTER TABLE `payments` ADD COLUMN `external_id` text;
--> statement-breakpoint
CREATE UNIQUE INDEX `payments_external_id_unique` ON `payments` (`external_id`) WHERE `external_id` IS NOT NULL;
--> statement-breakpoint
CREATE INDEX `payments_person` ON `payments` (`person`);
--> statement-breakpoint
CREATE INDEX `payments_date` ON `payments` (`date`);
--> statement-breakpoint
CREATE INDEX `events_cohort_date` ON `events` (`cohort`, `date`, `time`);
--> statement-breakpoint
CREATE INDEX `completions_person` ON `completions` (`person`);
--> statement-breakpoint
CREATE INDEX `audit_scope_id` ON `audit` (`scope`, `id`);
--> statement-breakpoint
CREATE INDEX `audit_actor_scope` ON `audit` (`actor`, `scope`);
