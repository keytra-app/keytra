CREATE TYPE "public"."revision_action" AS ENUM('create', 'update', 'delete', 'restore');--> statement-breakpoint
CREATE TYPE "public"."revision_entity" AS ENUM('key', 'translation');--> statement-breakpoint
CREATE TYPE "public"."revision_source" AS ENUM('editor', 'import', 'api', 'ai', 'bulk', 'rollback');--> statement-breakpoint
CREATE TABLE "revisions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"entity_type" "revision_entity" NOT NULL,
	"key_id" uuid,
	"namespace" text NOT NULL,
	"key_name" text NOT NULL,
	"locale" text,
	"action" "revision_action" NOT NULL,
	"before_state" jsonb,
	"after_state" jsonb,
	"source" "revision_source" NOT NULL,
	"actor_id" uuid,
	"actor_label" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "avatar_data" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "avatar_mime" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "avatar_color" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "avatar_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "avatar_data" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "avatar_mime" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "avatar_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "revisions" ADD CONSTRAINT "revisions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revisions" ADD CONSTRAINT "revisions_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "revisions_project_created_idx" ON "revisions" USING btree ("project_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "revisions_project_key_created_idx" ON "revisions" USING btree ("project_id","namespace","key_name","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "revisions_batch_idx" ON "revisions" USING btree ("batch_id");