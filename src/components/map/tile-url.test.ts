import { describe, expect, it } from "vitest";
import { buildTilesUrl } from "@/components/map/tile-url";

const MARTIN_URL = "http://localhost:3002";

describe("buildTilesUrl", () => {
  it("keeps the {z}/{x}/{y} template and adds the version", () => {
    expect(buildTilesUrl(MARTIN_URL, "entity_points", {}, 3)).toBe(
      "http://localhost:3002/entity_points/{z}/{x}/{y}?v=3",
    );
  });

  it("adds category and status filters", () => {
    expect(buildTilesUrl(MARTIN_URL, "entity_polygons", { category: "park", status: "active" }, 0)).toBe(
      "http://localhost:3002/entity_polygons/{z}/{x}/{y}?category=park&status=active&v=0",
    );
  });
});
