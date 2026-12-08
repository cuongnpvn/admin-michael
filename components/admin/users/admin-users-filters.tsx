"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ADMIN_USERS_TYPES,
  adminUsersHref,
  hasAdminUsersFilters,
  type AdminUsersQuery,
  type AdminUsersType,
} from "@/lib/admin/users/admin-users-query";
import { copy } from "@/lib/copy/vi";

const SEARCH_DEBOUNCE_MS = 400;

function DateRange({
  label,
  from,
  to,
  onChange,
}: {
  label: string;
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
}) {
  const t = copy.admin.users.filters;
  return (
    <fieldset className="min-w-0 space-y-1.5">
      <legend className="text-xs font-medium text-muted-foreground">
        {label}
      </legend>
      <div className="flex items-center gap-2">
        <Input
          type="date"
          value={from}
          max={to || undefined}
          onChange={(event) => onChange({ from: event.target.value, to })}
          aria-label={`${label} – ${t.from}`}
          className="h-9 w-36"
        />
        <span aria-hidden className="text-muted-foreground">
          –
        </span>
        <Input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(event) => onChange({ from, to: event.target.value })}
          aria-label={`${label} – ${t.to}`}
          className="h-9 w-36"
        />
      </div>
    </fieldset>
  );
}

export function AdminUsersFilters({
  query,
  total,
}: {
  query: AdminUsersQuery;
  total: number;
}) {
  const router = useRouter();
  const t = copy.admin.users.filters;
  const [search, setSearch] = useState(query.q);

  const [syncedQ, setSyncedQ] = useState(query.q);
  if (syncedQ !== query.q) {
    setSyncedQ(query.q);
    setSearch(query.q);
  }

  useEffect(() => {
    if (search.trim() === query.q) return;
    const timeout = window.setTimeout(() => {
      router.replace(adminUsersHref({ ...query, q: search.trim(), page: 1 }));
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timeout);
  }, [search, query, router]);

  function apply(patch: Partial<AdminUsersQuery>) {
    router.replace(
      adminUsersHref({ ...query, q: search.trim(), ...patch, page: 1 }),
    );
  }

  function toggleType(type: AdminUsersType, checked: boolean) {
    const next = new Set(query.types);
    if (checked) next.add(type);
    else next.delete(type);
    apply({ types: ADMIN_USERS_TYPES.filter((item) => next.has(item)) });
  }

  function clearAll() {
    setSearch("");
    router.replace(
      adminUsersHref({
        ...query,
        page: 1,
        q: "",
        types: [],
        joinedFrom: "",
        joinedTo: "",
        expiresFrom: "",
        expiresTo: "",
      }),
    );
  }

  return (
    <div className="space-y-4 rounded-[16px] border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={copy.admin.users.searchPlaceholder}
            aria-label={copy.admin.users.searchPlaceholder}
            className="pl-9"
          />
        </div>
        <span className="text-sm text-muted-foreground">
          {copy.admin.users.resultCount(total)}
        </span>
        {hasAdminUsersFilters(query) ? (
          <Button type="button" variant="ghost" size="sm" onClick={clearAll}>
            <X className="size-4" />
            {t.clear}
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <fieldset className="space-y-1.5">
          <legend className="text-xs font-medium text-muted-foreground">
            {t.subscriptionType}
          </legend>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {ADMIN_USERS_TYPES.map((type) => (
              <label
                key={type}
                className="flex cursor-pointer items-center gap-2 text-sm"
              >
                <input
                  type="checkbox"
                  checked={query.types.includes(type)}
                  onChange={(event) => toggleType(type, event.target.checked)}
                  className="size-4 rounded border-border"
                />
                {t.types[type]}
              </label>
            ))}
          </div>
        </fieldset>

        <DateRange
          label={t.joinedRange}
          from={query.joinedFrom}
          to={query.joinedTo}
          onChange={({ from, to }) => apply({ joinedFrom: from, joinedTo: to })}
        />
        <DateRange
          label={t.expiresRange}
          from={query.expiresFrom}
          to={query.expiresTo}
          onChange={({ from, to }) =>
            apply({ expiresFrom: from, expiresTo: to })
          }
        />
      </div>
    </div>
  );
}
