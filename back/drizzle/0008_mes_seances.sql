CREATE TABLE "saved_workout_exercises" (
	"saved_workout_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"exercise_id" integer NOT NULL,
	CONSTRAINT "saved_workout_exercises_saved_workout_id_position_pk" PRIMARY KEY("saved_workout_id","position")
);
--> statement-breakpoint
CREATE TABLE "saved_workouts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"is_favorite" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workouts" ADD COLUMN "saved_workout_id" uuid;--> statement-breakpoint
ALTER TABLE "saved_workout_exercises" ADD CONSTRAINT "saved_workout_exercises_saved_workout_id_saved_workouts_id_fk" FOREIGN KEY ("saved_workout_id") REFERENCES "public"."saved_workouts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_workout_exercises" ADD CONSTRAINT "saved_workout_exercises_exercise_id_exercises_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_workouts" ADD CONSTRAINT "saved_workouts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "saved_workout_exercises_exercise_idx" ON "saved_workout_exercises" USING btree ("exercise_id");--> statement-breakpoint
CREATE INDEX "saved_workouts_user_idx" ON "saved_workouts" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_saved_workout_id_saved_workouts_id_fk" FOREIGN KEY ("saved_workout_id") REFERENCES "public"."saved_workouts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workouts_saved_idx" ON "workouts" USING btree ("saved_workout_id");