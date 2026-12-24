CREATE TYPE "public"."set_scheme" AS ENUM('progressif', 'constant', 'degressif');--> statement-breakpoint
ALTER TABLE "workout_exercises" ADD COLUMN "set_scheme" "set_scheme";