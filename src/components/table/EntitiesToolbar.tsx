"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CATEGORY_LABELS, STATUS_LABELS } from "@/lib/entity-labels";
import {
  ENTITY_CATEGORIES,
  ENTITY_STATUSES,
  entityCategorySchema,
  entityStatusSchema,
} from "@/lib/validation/entity-schema";
import { MAX_SEARCH_LENGTH, type EntityListQuery } from "@/lib/validation/search-params";
import type { QueryChangeHandler } from "@/components/table/EntitiesSection";

const SEARCH_DEBOUNCE_MS = 300;
// Radix Select forbids an empty-string item value, so "no filter" needs a sentinel.
const ALL_VALUE = "all";

type EntitiesToolbarProps = {
  query: EntityListQuery;
  onQueryChange: QueryChangeHandler;
};

/** No search update in flight. Distinct from `undefined`, which is a valid (empty) search. */
const NO_PENDING_SEARCH = null;

const normalizeSearch = (value: string) => value.trim() || undefined;

export function EntitiesToolbar({ query, onQueryChange }: EntitiesToolbarProps) {
  const [searchInput, setSearchInput] = useState(query.search ?? "");
  const [pendingSearch, setPendingSearch] = useState<string | undefined | null>(NO_PENDING_SEARCH);
  const [lastQuerySearch, setLastQuerySearch] = useState(query.search);

  // When the URL's search changes: if it is the echo of our own update, keep the input as is
  // (the user may have typed more meanwhile); otherwise (Back/Forward) adopt the URL value.
  if (query.search !== lastQuerySearch) {
    setLastQuerySearch(query.search);
    if (pendingSearch === NO_PENDING_SEARCH || query.search !== pendingSearch) {
      setSearchInput(query.search ?? "");
    }
    setPendingSearch(NO_PENDING_SEARCH);
  }

  useEffect(() => {
    const search = normalizeSearch(searchInput);
    if (search === query.search) return;

    const timeoutId = setTimeout(() => {
      setPendingSearch(search);
      // Typing replaces the history entry so Back doesn't step through every keystroke.
      onQueryChange({ search }, "replace");
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timeoutId);
  }, [searchInput, query.search, onQueryChange]);

  const hasFilters = Boolean(query.search || query.category || query.status);

  const clearFilters = () => {
    setSearchInput("");
    if (query.search !== undefined) setPendingSearch(undefined);
    onQueryChange({ search: undefined, category: undefined, status: undefined });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative w-full sm:w-72">
        <SearchIcon className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          maxLength={MAX_SEARCH_LENGTH}
          placeholder="חיפוש לפי שם, כתובת או תיאור"
          aria-label="חיפוש"
          className="ps-8"
        />
      </div>

      <Select
        value={query.category ?? ALL_VALUE}
        onValueChange={(value) =>
          onQueryChange({ category: entityCategorySchema.safeParse(value).data })
        }
      >
        <SelectTrigger className="w-40" aria-label="סינון לפי קטגוריה">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_VALUE}>כל הקטגוריות</SelectItem>
          {ENTITY_CATEGORIES.map((category) => (
            <SelectItem key={category} value={category}>
              {CATEGORY_LABELS[category]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={query.status ?? ALL_VALUE}
        onValueChange={(value) => onQueryChange({ status: entityStatusSchema.safeParse(value).data })}
      >
        <SelectTrigger className="w-36" aria-label="סינון לפי סטטוס">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_VALUE}>כל הסטטוסים</SelectItem>
          {ENTITY_STATUSES.map((status) => (
            <SelectItem key={status} value={status}>
              {STATUS_LABELS[status]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {hasFilters && (
        <Button variant="ghost" onClick={clearFilters}>
          <XIcon data-icon="inline-start" />
          נקה סינון
        </Button>
      )}
    </div>
  );
}
