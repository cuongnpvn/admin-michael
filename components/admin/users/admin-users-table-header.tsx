"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  nextAdminUsersSort,
  type AdminUsersColumnSortKey,
  type AdminUsersQuery,
} from "@/lib/admin/users/admin-users-query";
import { copy } from "@/lib/copy/vi";
import { cn } from "@/lib/utils";

function sortState(query: AdminUsersQuery, key: AdminUsersColumnSortKey) {
  if (query.sort !== key) return "none" as const;
  return query.dir === "asc" ? "ascending" : "descending";
}

function HeaderIconButton({
  active,
  label,
  onClick,
  children,
}: {
  active?: boolean;
  label: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "size-7 rounded-[8px]",
        active && "bg-muted text-foreground",
      )}
    >
      {children}
    </Button>
  );
}

function SortButton({
  columnKey,
  label,
  query,
  onSort,
}: {
  columnKey: AdminUsersColumnSortKey;
  label: string;
  query: AdminUsersQuery;
  onSort: (key: AdminUsersColumnSortKey) => void;
}) {
  const isActive = query.sort === columnKey;
  const nextDir = isActive && query.dir === "desc" ? "asc" : "desc";
  const Icon = !isActive
    ? ArrowUpDown
    : query.dir === "desc"
      ? ArrowDown
      : ArrowUp;

  return (
    <HeaderIconButton
      active={isActive}
      label={copy.admin.users.sortBy(label, nextDir)}
      onClick={() => onSort(columnKey)}
    >
      <Icon className="size-3.5" />
    </HeaderIconButton>
  );
}

function SortableHead({
  columnKey,
  label,
  className,
  query,
  onSort,
}: {
  columnKey: AdminUsersColumnSortKey;
  label: string;
  className?: string;
  query: AdminUsersQuery;
  onSort: (key: AdminUsersColumnSortKey) => void;
}) {
  return (
    <TableHead className={className} aria-sort={sortState(query, columnKey)}>
      <div className="flex items-center gap-1 py-1">
        <span>{label}</span>
        <SortButton
          columnKey={columnKey}
          label={label}
          query={query}
          onSort={onSort}
        />
      </div>
    </TableHead>
  );
}

export function AdminUsersTableHeader({
  query,
  allPageSelected,
  hasRows,
  onToggleSelectAll,
  onQueryChange,
}: {
  query: AdminUsersQuery;
  allPageSelected: boolean;
  hasRows: boolean;
  onToggleSelectAll: (checked: boolean) => void;
  onQueryChange: (query: AdminUsersQuery) => void;
}) {
  function handleSort(key: AdminUsersColumnSortKey) {
    onQueryChange({ ...query, ...nextAdminUsersSort(query, key) });
  }

  const columns = copy.admin.users.columns;

  return (
    <TableHeader>
      <TableRow>
        <TableHead className="w-12">
          <input
            type="checkbox"
            checked={allPageSelected}
            onChange={(event) => onToggleSelectAll(event.target.checked)}
            className="size-4 rounded border-border"
            aria-label={copy.admin.users.selectAll}
            disabled={!hasRows}
          />
        </TableHead>
        <SortableHead
          query={query}
          onSort={handleSort}
          columnKey="user"
          label={columns.user}
        />
        <SortableHead
          query={query}
          onSort={handleSort}
          columnKey="plan"
          label={columns.plan}
          className="w-40"
        />
        <SortableHead
          query={query}
          onSort={handleSort}
          columnKey="joined"
          label={columns.joined}
          className="w-36"
        />
        <SortableHead
          query={query}
          onSort={handleSort}
          columnKey="periodEnd"
          label={columns.periodEnd}
          className="w-40"
        />
        <TableHead className="w-36 text-right">{columns.actions}</TableHead>
      </TableRow>
    </TableHeader>
  );
}
