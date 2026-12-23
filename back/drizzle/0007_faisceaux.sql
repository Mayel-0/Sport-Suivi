CREATE TYPE "public"."muscle_portion" AS ENUM('chest_upper', 'chest_middle', 'chest_lower', 'shoulders_front', 'shoulders_side', 'shoulders_rear', 'back_width', 'back_thickness');--> statement-breakpoint
CREATE TABLE "exercise_portions" (
	"exercise_id" integer NOT NULL,
	"portion" "muscle_portion" NOT NULL,
	"role" "muscle_role" NOT NULL,
	CONSTRAINT "exercise_portions_exercise_id_portion_pk" PRIMARY KEY("exercise_id","portion")
);
--> statement-breakpoint
ALTER TABLE "exercise_portions" ADD CONSTRAINT "exercise_portions_exercise_id_exercises_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercises"("id") ON DELETE cascade ON UPDATE no action;