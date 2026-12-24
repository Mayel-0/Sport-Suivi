CREATE TYPE "public"."goal" AS ENUM('muscle', 'strength', 'fat_loss', 'fitness');--> statement-breakpoint
CREATE TYPE "public"."intensity" AS ENUM('light', 'normal', 'hard');--> statement-breakpoint
CREATE TYPE "public"."training_level" AS ENUM('beginner', 'intermediate', 'advanced');--> statement-breakpoint
CREATE TABLE "body_weights" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"measured_on" date NOT NULL,
	"weight_kg" numeric(4, 1) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "body_weights_range" CHECK ("body_weights"."weight_kg" between 20 and 300)
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "goal" "goal";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "intensity" "intensity";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "level" "training_level";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "height_cm" integer;--> statement-breakpoint
ALTER TABLE "body_weights" ADD CONSTRAINT "body_weights_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "body_weights_user_idx" ON "body_weights" USING btree ("user_id","measured_on");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_height_range" CHECK ("users"."height_cm" is null or "users"."height_cm" between 100 and 250);