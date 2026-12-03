import type { EntityCategory, EntityGeometryType, EntityStatus } from "@/types/entity";

export const CATEGORY_LABELS: Record<EntityCategory, string> = {
  building: "בניין",
  park: "פארק",
  school: "בית ספר",
  hospital: "בית חולים",
  business: "עסק",
  infrastructure: "תשתית",
};

export const STATUS_LABELS: Record<EntityStatus, string> = {
  active: "פעיל",
  inactive: "לא פעיל",
  planned: "מתוכנן",
  archived: "בארכיון",
};

export const GEOMETRY_TYPE_LABELS: Record<EntityGeometryType, string> = {
  Point: "נקודה",
  Polygon: "פוליגון",
};
