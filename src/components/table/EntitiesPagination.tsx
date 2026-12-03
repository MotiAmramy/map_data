"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatNumber } from "@/lib/format";
import { PAGE_SIZE_OPTIONS, type EntityListQuery } from "@/lib/validation/search-params";

type EntitiesPaginationProps = {
  query: EntityListQuery;
  total: number;
  onQueryChange: (changes: Partial<EntityListQuery>) => void;
};

export function EntitiesPagination({ query, total, onQueryChange }: EntitiesPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
  const firstRow = (query.page - 1) * query.pageSize + 1;
  const lastRow = Math.min(query.page * query.pageSize, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <p aria-live="polite">
        מציג {formatNumber(firstRow)}–{formatNumber(lastRow)} מתוך {formatNumber(total)}
      </p>

      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <span>שורות בעמוד</span>
          <Select
            value={String(query.pageSize)}
            onValueChange={(value) => {
              const pageSize = PAGE_SIZE_OPTIONS.find((option) => String(option) === value);
              if (pageSize) onQueryChange({ pageSize });
            }}
          >
            <SelectTrigger size="sm" className="w-20" aria-label="שורות בעמוד">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZE_OPTIONS.map((option) => (
                <SelectItem key={option} value={String(option)}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <span className="tabular-nums">
          עמוד {formatNumber(query.page)} מתוך {formatNumber(totalPages)}
        </span>

        <div className="flex gap-1">
          {/* RTL: "previous" points right, "next" points left. */}
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="העמוד הקודם"
            disabled={query.page <= 1}
            onClick={() => onQueryChange({ page: query.page - 1 })}
          >
            <ChevronRightIcon />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="העמוד הבא"
            disabled={query.page >= totalPages}
            onClick={() => onQueryChange({ page: query.page + 1 })}
          >
            <ChevronLeftIcon />
          </Button>
        </div>
      </div>
    </div>
  );
}
