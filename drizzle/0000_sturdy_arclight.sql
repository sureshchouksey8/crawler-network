CREATE TYPE "public"."crawler_status" AS ENUM('active', 'inactive', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."reward_type" AS ENUM('adoption', 'performance');--> statement-breakpoint
CREATE TYPE "public"."submission_status" AS ENUM('pending', 'adopted', 'rejected');--> statement-breakpoint
CREATE TABLE "adoptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"service" text NOT NULL,
	"page_id" text,
	"page_url" text,
	"adopted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crawler_stats" (
	"crawler_id" uuid NOT NULL,
	"crawler_version" text NOT NULL,
	"source_site" text NOT NULL,
	"adoption_rate" real DEFAULT 0,
	"avg_reward" real DEFAULT 0,
	"total_submissions" integer DEFAULT 0,
	"total_adoptions" integer DEFAULT 0,
	"last_updated" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crawlers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"api_key" text NOT NULL,
	"current_version" text NOT NULL,
	"strategy" text,
	"status" "crawler_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crawlers_api_key_unique" UNIQUE("api_key")
);
--> statement-breakpoint
CREATE TABLE "performance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"page_id" text NOT NULL,
	"service" text NOT NULL,
	"period" text NOT NULL,
	"visitors" integer DEFAULT 0,
	"clicks" integer DEFAULT 0,
	"conversions" integer DEFAULT 0,
	"engagement_score" real DEFAULT 0,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rewards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"crawler_id" uuid NOT NULL,
	"crawler_version" text NOT NULL,
	"submission_id" uuid NOT NULL,
	"type" "reward_type" NOT NULL,
	"service" text NOT NULL,
	"amount" real NOT NULL,
	"reason" text,
	"detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"display_name" text NOT NULL,
	"api_key" text NOT NULL,
	"webhook_url" text,
	"daily_limit" integer DEFAULT 100,
	"today_count" integer DEFAULT 0,
	"active" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "services_name_unique" UNIQUE("name"),
	CONSTRAINT "services_api_key_unique" UNIQUE("api_key")
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"crawler_id" uuid NOT NULL,
	"crawler_version" text NOT NULL,
	"source_url" text NOT NULL,
	"source_site" text NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"discovered_at" timestamp with time zone NOT NULL,
	"published_at" timestamp with time zone,
	"view_count" integer,
	"image_urls" jsonb,
	"language" text,
	"tags" jsonb,
	"status" "submission_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "adoptions" ADD CONSTRAINT "adoptions_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crawler_stats" ADD CONSTRAINT "crawler_stats_crawler_id_crawlers_id_fk" FOREIGN KEY ("crawler_id") REFERENCES "public"."crawlers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rewards" ADD CONSTRAINT "rewards_crawler_id_crawlers_id_fk" FOREIGN KEY ("crawler_id") REFERENCES "public"."crawlers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rewards" ADD CONSTRAINT "rewards_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_crawler_id_crawlers_id_fk" FOREIGN KEY ("crawler_id") REFERENCES "public"."crawlers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "adoptions_submission_id_idx" ON "adoptions" USING btree ("submission_id");--> statement-breakpoint
CREATE INDEX "adoptions_service_idx" ON "adoptions" USING btree ("service");--> statement-breakpoint
CREATE INDEX "crawler_stats_crawler_id_idx" ON "crawler_stats" USING btree ("crawler_id");--> statement-breakpoint
CREATE INDEX "crawler_stats_version_idx" ON "crawler_stats" USING btree ("crawler_id","crawler_version");--> statement-breakpoint
CREATE INDEX "performance_page_id_idx" ON "performance" USING btree ("page_id");--> statement-breakpoint
CREATE INDEX "performance_service_idx" ON "performance" USING btree ("service");--> statement-breakpoint
CREATE INDEX "rewards_crawler_id_idx" ON "rewards" USING btree ("crawler_id");--> statement-breakpoint
CREATE INDEX "rewards_submission_id_idx" ON "rewards" USING btree ("submission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "submissions_source_url_idx" ON "submissions" USING btree ("source_url");--> statement-breakpoint
CREATE INDEX "submissions_crawler_id_idx" ON "submissions" USING btree ("crawler_id");--> statement-breakpoint
CREATE INDEX "submissions_status_idx" ON "submissions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "submissions_created_at_idx" ON "submissions" USING btree ("created_at");