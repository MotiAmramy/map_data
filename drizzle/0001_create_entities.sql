CREATE TABLE "entities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"category" varchar(100) NOT NULL,
	"status" varchar(100) NOT NULL,
	"address" text,
	"description" text,
	"geometry" geometry(Geometry, 4326) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entities_geometry_type_check" CHECK (GeometryType("entities"."geometry") IN ('POINT', 'POLYGON')),
	CONSTRAINT "entities_geometry_valid_check" CHECK (ST_IsValid("entities"."geometry"))
);
--> statement-breakpoint
CREATE INDEX "entities_geometry_gist" ON "entities" USING gist ("geometry");--> statement-breakpoint
CREATE INDEX "entities_category_idx" ON "entities" USING btree ("category");--> statement-breakpoint
CREATE INDEX "entities_status_idx" ON "entities" USING btree ("status");--> statement-breakpoint
CREATE INDEX "entities_name_idx" ON "entities" USING btree ("name");--> statement-breakpoint
CREATE INDEX "entities_created_at_idx" ON "entities" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "entities_name_trgm_idx" ON "entities" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "entities_address_trgm_idx" ON "entities" USING gin ("address" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "entities_description_trgm_idx" ON "entities" USING gin ("description" gin_trgm_ops);