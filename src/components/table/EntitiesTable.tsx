"use client";

import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, PencilIcon, Trash2Icon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS, GEOMETRY_TYPE_LABELS, STATUS_LABELS } from "@/lib/entity-labels";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { EntityListQuery, EntitySortField } from "@/lib/validation/search-params";
import { useSelectionStore } from "@/stores/selection-store";
import type { EntityListItem } from "@/types/entity";

type Column = {
  header: string;
  sortField?: EntitySortField;
  className?: string;
  render: (row: EntityListItem) => ReactNode;
};

const COLUMNS: Column[] = [
  { header: "שם", sortField: "name", className: "font-medium", render: (row) => row.name },
  { header: "קטגוריה", sortField: "category", render: (row) => CATEGORY_LABELS[row.category] },
  {
    header: "סטטוס",
    sortField: "status",
    render: (row) => <Badge variant="secondary">{STATUS_LABELS[row.status]}</Badge>,
  },
  {
    header: "כתובת",
    className: "max-w-64 truncate text-muted-foreground",
    render: (row) => row.address ?? "—",
  },
  { header: "סוג", render: (row) => GEOMETRY_TYPE_LABELS[row.geometryType] },
  {
    header: "עודכן",
    sortField: "updatedAt",
    className: "whitespace-nowrap tabular-nums",
    render: (row) => formatDateTime(row.updatedAt),
  },
  {
    header: "נוצר",
    sortField: "createdAt",
    className: "whitespace-nowrap tabular-nums",
    render: (row) => formatDateTime(row.createdAt),
  },
];

type EntitiesTableProps = {
  rows: EntityListItem[];
  query: EntityListQuery;
  onQueryChange: (changes: Partial<EntityListQuery>) => void;
  onEdit: (row: EntityListItem) => void;
  onDelete: (row: EntityListItem) => void;
};

function SortIcon({ isActive, direction }: { isActive: boolean; direction: "asc" | "desc" }) {
  if (!isActive) return <ArrowUpDownIcon className="size-3.5 opacity-40" />;
  return direction === "asc" ? (
    <ArrowUpIcon className="size-3.5" />
  ) : (
    <ArrowDownIcon className="size-3.5" />
  );
}

export function EntitiesTable({ rows, query, onQueryChange, onEdit, onDelete }: EntitiesTableProps) {
  const selectedEntityId = useSelectionStore((state) => state.selectedEntityId);
  const toggleEntityWithFocus = useSelectionStore((state) => state.toggleEntityWithFocus);
  const hoverEntity = useSelectionStore((state) => state.hoverEntity);

  const sortBy = (field: EntitySortField) => {
    const isSameField = query.sortBy === field;
    onQueryChange({
      sortBy: field,
      sortDir: isSameField && query.sortDir === "asc" ? "desc" : "asc",
    });
  };

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            {COLUMNS.map((column) => {
              const isSorted = column.sortField === query.sortBy;
              return (
                <th
                  key={column.header}
                  scope="col"
                  className="h-10 px-3 text-start font-medium"
                  aria-sort={isSorted ? (query.sortDir === "asc" ? "ascending" : "descending") : undefined}
                >
                  {column.sortField ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-foreground"
                      onClick={() => column.sortField && sortBy(column.sortField)}
                    >
                      {column.header}
                      <SortIcon isActive={isSorted} direction={query.sortDir} />
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
            <th scope="col" className="h-10 px-3">
              <span className="sr-only">פעולות</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isSelected = row.id === selectedEntityId;
            return (
              <tr
                key={row.id}
                onClick={() => toggleEntityWithFocus(row.id, row.bbox)}
                onMouseEnter={() => hoverEntity(row.id)}
                onMouseLeave={() => hoverEntity(null)}
                aria-selected={isSelected}
                className={cn(
                  "cursor-pointer border-t transition-colors hover:bg-muted/50",
                  isSelected && "bg-primary/10 outline-2 -outline-offset-2 outline-primary hover:bg-primary/15",
                )}
              >
                {COLUMNS.map((column) => (
                  <td key={column.header} className={cn("h-11 px-3", column.className)}>
                    {column.render(row)}
                  </td>
                ))}
                <td className="px-3">
                  <div className="flex justify-end gap-1" onClick={(event) => event.stopPropagation()}>
                    <Button variant="ghost" size="icon-sm" aria-label={`עריכת ${row.name}`} onClick={() => onEdit(row)}>
                      <PencilIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`מחיקת ${row.name}`}
                      onClick={() => onDelete(row)}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
