CREATE TABLE "exercise_settings" (
	"user_id" uuid NOT NULL,
	"exercise_id" integer NOT NULL,
	"increment_kg" numeric(6, 2) NOT NULL,
	CONSTRAINT "exercise_settings_user_id_exercise_id_pk" PRIMARY KEY("user_id","exercise_id"),
	CONSTRAINT "exercise_settings_increment_positive" CHECK ("exercise_settings"."increment_kg" > 0)
);
--> statement-breakpoint
ALTER TABLE "exercise_settings" ADD CONSTRAINT "exercise_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exercise_settings" ADD CONSTRAINT "exercise_settings_exercise_id_exercises_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "exercise_settings_exercise_idx" ON "exercise_settings" USING btree ("exercise_id");