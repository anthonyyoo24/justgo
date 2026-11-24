ALTER TABLE "justgo"."attempts" DROP CONSTRAINT "attempts_challenge_id_challenges_id_fk";
--> statement-breakpoint
ALTER TABLE "justgo"."attempts" ALTER COLUMN "challenge_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "justgo"."attempts" ADD CONSTRAINT "attempt_logged_approach_instruction" CHECK ("justgo"."attempts"."challenge_id" is not null or ("justgo"."attempts"."instruction_snapshot" is not null and btrim("justgo"."attempts"."instruction_snapshot") <> ''));