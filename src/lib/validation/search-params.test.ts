import { describe, expect, it } from "vitest";
import { parseEntitySearchParams } from "@/lib/validation/search-params";

describe("parseEntitySearchParams", () => {
  it("returns defaults for empty params", () => {
    expect(parseEntitySearchParams({})).toEqual({
      page: 1,
      pageSize: 25,
      search: undefined,
      category: undefined,
      status: undefined,
      sortBy: "createdAt",
      sortDir: "desc",
    });
  });

  it("parses valid params", () => {
    expect(
      parseEntitySearchParams({
        page: "3",
        pageSize: "50",
        search: "  פארק  ",
        category: "park",
        status: "active",
        sortBy: "name",
        sortDir: "asc",
      }),
    ).toEqual({
      page: 3,
      pageSize: 50,
      search: "פארק",
      category: "park",
      status: "active",
      sortBy: "name",
      sortDir: "asc",
    });
  });

  it("falls back to defaults per field for invalid values", () => {
    const query = parseEntitySearchParams({
      page: "-2",
      pageSize: "33",
      category: "zoo",
      status: "deleted",
      sortBy: "geometry",
      sortDir: "sideways",
    });
    expect(query).toMatchObject({
      page: 1,
      pageSize: 25,
      category: undefined,
      status: undefined,
      sortBy: "createdAt",
      sortDir: "desc",
    });
  });

  it("rejects non-integer pages", () => {
    expect(parseEntitySearchParams({ page: "2.5" }).page).toBe(1);
    expect(parseEntitySearchParams({ page: "abc" }).page).toBe(1);
  });

  it("uses the first value of repeated params", () => {
    expect(parseEntitySearchParams({ status: ["planned", "active"] }).status).toBe("planned");
  });

  it("treats blank search as no search and caps its length", () => {
    expect(parseEntitySearchParams({ search: "   " }).search).toBeUndefined();
    expect(parseEntitySearchParams({ search: "a".repeat(500) }).search).toHaveLength(200);
  });
});
