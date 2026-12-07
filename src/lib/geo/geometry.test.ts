import { describe, expect, it } from "vitest";
import { geometryBounds, toEntityGeometry } from "@/lib/geo/geometry";

describe("toEntityGeometry", () => {
  it("rounds point coordinates to 6 decimals", () => {
    expect(toEntityGeometry({ type: "Point", coordinates: [34.781812345678, 32.085312345678] })).toEqual({
      type: "Point",
      coordinates: [34.781812, 32.085312],
    });
  });

  it("closes an open polygon ring", () => {
    const result = toEntityGeometry({
      type: "Polygon",
      coordinates: [
        [
          [34, 32],
          [34.1, 32],
          [34.1, 32.1],
        ],
      ],
    });
    expect(result).toEqual({
      type: "Polygon",
      coordinates: [
        [
          [34, 32],
          [34.1, 32],
          [34.1, 32.1],
          [34, 32],
        ],
      ],
    });
  });

  it("keeps an already closed ring unchanged", () => {
    const ring = [
      [34, 32],
      [34.1, 32],
      [34.1, 32.1],
      [34, 32],
    ];
    expect(toEntityGeometry({ type: "Polygon", coordinates: [ring] })?.coordinates).toEqual([ring]);
  });

  it("rejects unsupported geometry types", () => {
    expect(
      toEntityGeometry({
        type: "LineString",
        coordinates: [
          [34, 32],
          [35, 33],
        ],
      }),
    ).toBeNull();
  });

  it("rejects out-of-range coordinates and degenerate polygons", () => {
    expect(toEntityGeometry({ type: "Point", coordinates: [200, 32] })).toBeNull();
    expect(
      toEntityGeometry({
        type: "Polygon",
        coordinates: [
          [
            [34, 32],
            [34.1, 32],
          ],
        ],
      }),
    ).toBeNull();
  });
});

describe("geometryBounds", () => {
  it("returns a zero-size box for a point", () => {
    expect(geometryBounds({ type: "Point", coordinates: [34.78, 32.08] })).toEqual([34.78, 32.08, 34.78, 32.08]);
  });

  it("returns the extent of a polygon", () => {
    expect(
      geometryBounds({
        type: "Polygon",
        coordinates: [
          [
            [34, 32],
            [34.2, 32.05],
            [34.1, 32.3],
            [34, 32],
          ],
        ],
      }),
    ).toEqual([34, 32, 34.2, 32.3]);
  });
});
