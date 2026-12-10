DROP INDEX "entities_category_idx";--> statement-breakpoint
DROP INDEX "entities_status_idx";--> statement-breakpoint
DROP INDEX "entities_name_idx";--> statement-breakpoint
DROP INDEX "entities_created_at_idx";--> statement-breakpoint
CREATE INDEX "entities_name_id_idx" ON "entities" USING btree ("name","id");--> statement-breakpoint
CREATE INDEX "entities_category_id_idx" ON "entities" USING btree ("category","id");--> statement-breakpoint
CREATE INDEX "entities_status_id_idx" ON "entities" USING btree ("status","id");--> statement-breakpoint
CREATE INDEX "entities_created_at_id_idx" ON "entities" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "entities_updated_at_id_idx" ON "entities" USING btree ("updated_at","id");--> statement-breakpoint
CREATE INDEX "entities_category_status_idx" ON "entities" USING btree ("category","status");