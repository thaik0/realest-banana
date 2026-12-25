CREATE TABLE `tracker_accounts` (
	`user_id` text PRIMARY KEY NOT NULL,
	`legacy_revision` integer NOT NULL,
	`generation` integer DEFAULT 0 NOT NULL,
	`envelope` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tracker_attempts` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`question_id` text NOT NULL,
	`attempted_at` text NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`),
	FOREIGN KEY (`user_id`,`question_id`) REFERENCES `tracker_questions`(`user_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `tracker_attempts_question` ON `tracker_attempts` (`user_id`,`question_id`,`attempted_at`);--> statement-breakpoint
CREATE TABLE `tracker_questions` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`source_key` text NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`),
	FOREIGN KEY (`user_id`) REFERENCES `tracker_accounts`(`user_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tracker_questions_user_id_source_key_unique` ON `tracker_questions` (`user_id`,`source_key`);--> statement-breakpoint
CREATE TABLE `tracker_receipts` (
	`user_id` text NOT NULL,
	`operation_id` text NOT NULL,
	`fingerprint` text NOT NULL,
	PRIMARY KEY(`user_id`, `operation_id`),
	FOREIGN KEY (`user_id`) REFERENCES `tracker_accounts`(`user_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `tracker_zetamac` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`played_at` text NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`),
	FOREIGN KEY (`user_id`) REFERENCES `tracker_accounts`(`user_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TRIGGER tracker_legacy_insert_guard BEFORE INSERT ON tracker_data
WHEN EXISTS (SELECT 1 FROM tracker_accounts WHERE user_id = NEW.user_id)
BEGIN SELECT RAISE(ABORT, 'Tracker has migrated'); END;
--> statement-breakpoint
CREATE TRIGGER tracker_legacy_update_guard BEFORE UPDATE ON tracker_data
WHEN EXISTS (SELECT 1 FROM tracker_accounts WHERE user_id = OLD.user_id)
BEGIN SELECT RAISE(ABORT, 'Tracker has migrated'); END;
