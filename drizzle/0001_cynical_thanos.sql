CREATE TYPE "public"."translation_provider_type" AS ENUM('openai_compatible', 'anthropic', 'gemini', 'deepl');--> statement-breakpoint
CREATE TABLE "translation_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"type" "translation_provider_type" NOT NULL,
	"base_url" text,
	"model" text,
	"encrypted_api_key" text,
	"key_mask" text,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "translation_context" text;--> statement-breakpoint
ALTER TABLE "translations" ADD COLUMN "is_machine_translated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "translation_providers_default_uq" ON "translation_providers" USING btree ("is_default") WHERE "translation_providers"."is_default";