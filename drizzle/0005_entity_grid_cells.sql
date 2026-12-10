CREATE TABLE "entity_grid_cells" (
	"grid_zoom" smallint NOT NULL,
	"cell_x" integer NOT NULL,
	"cell_y" integer NOT NULL,
	"category" varchar(100) NOT NULL,
	"status" varchar(100) NOT NULL,
	"entity_count" integer NOT NULL,
	"sum_x" double precision NOT NULL,
	"sum_y" double precision NOT NULL,
	"min_x" double precision NOT NULL,
	"min_y" double precision NOT NULL,
	"max_x" double precision NOT NULL,
	"max_y" double precision NOT NULL,
	CONSTRAINT "entity_grid_cells_grid_zoom_cell_x_cell_y_category_status_pk" PRIMARY KEY("grid_zoom","cell_x","cell_y","category","status")
);
