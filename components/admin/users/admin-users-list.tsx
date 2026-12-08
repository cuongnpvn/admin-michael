"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CheckSquare, Square } from "lucide-react";
import { AdminUsersPagination } from "@/components/admin/users/admin-users-pagination";
import { AdminUsersTableHeader } from "@/components/admin/users/admin-users-table-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import {
  downgradeUsersToFree,
  fetchAllMatchingUserIds,
  setUserSubscriptionPlan,
  upgradeUsersToPro,
} from "@/lib/admin/users/actions";
import {
  adminUsersHref,
  hasAdminUsersFilters,
  type AdminUsersQuery,
} from "@/lib/admin/users/admin-users-query";
import type { AdminUserRow } from "@/lib/admin/users/types";
import type { SubscriptionPlan } from "@/lib/entitlements/types";
import { copy } from "@/lib/copy/vi";

const COURSE_LABELS: Record<string, string> = {
  "350-plus": copy.admin.users.filters.types.course350,
  "550-plus": copy.admin.users.filters.types.course550,
};

interface AdminUsersListProps {
  users: AdminUserRow[];
  total: number;
  page: number;
  pageSize: number;
  query: AdminUsersQuery;
}

function formatDate(value: string): string {
  try {
    return new Date(value).toLocaleDateString("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
    });
  } catch {
    return value;
  }
}

function formatPeriodEnd(value: string | null): string {
  return value ? formatDate(value) : copy.admin.users.noExpiry;
}

export function AdminUsersList({
  users,
  total,
  page,
  pageSize,
  query,
}: AdminUsersListProps) {
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);
  const [isSelectingAll, setIsSelectingAll] = useState(false);
  // id -> plan at the time it was selected; survives paging and sorting.
  const [selected, setSelected] = useState<Map<string, SubscriptionPlan>>(
    new Map(),
  );
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const hasFilters = hasAdminUsersFilters(query);

  const selectedFreeCount = useMemo(() => {
    let count = 0;
    for (const plan of selected.values()) if (plan === "free") count += 1;
    return count;
  }, [selected]);

  const selectedProCount = selected.size - selectedFreeCount;
  // Viewing paid users only (Pro / course filters, no Free) -> bulk action is Down Free.
  const showDownFree = query.types.length > 0 && !query.types.includes("free");

  const allPageSelected =
    users.length > 0 && users.every((user) => selected.has(user.id));
  const allMatchingSelected = total > 0 && selected.size >= total;

  function navigate(next: AdminUsersQuery) {
    router.replace(adminUsersHref(next));
  }

  async function handleSetPlan(userId: string, plan: "free" | "pro") {
    setIsBusy(true);
    try {
      const result = await setUserSubscriptionPlan(userId, plan);
      if (!result.ok) {
        window.alert(result.error);
        return;
      }
      setSelected((previous) =>
        previous.has(userId) ? new Map(previous).set(userId, plan) : previous,
      );
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  }

  function toggleRow(user: AdminUserRow, checked: boolean) {
    setSelected((previous) => {
      const next = new Map(previous);
      if (checked) next.set(user.id, user.plan);
      else next.delete(user.id);
      return next;
    });
  }

  function toggleSelectPage(checked: boolean) {
    setSelected((previous) => {
      const next = new Map(previous);
      for (const user of users) {
        if (checked) next.set(user.id, user.plan);
        else next.delete(user.id);
      }
      return next;
    });
  }

  /** Select (or clear) every user matching the filters, across all pages. */
  async function handleToggleSelectAllMatching() {
    if (allMatchingSelected) {
      setSelected(new Map());
      return;
    }
    setIsSelectingAll(true);
    try {
      const result = await fetchAllMatchingUserIds(query);
      if (!result.ok) {
        window.alert(result.error);
        return;
      }
      setSelected(new Map(result.users.map((user) => [user.id, user.plan])));
    } finally {
      setIsSelectingAll(false);
    }
  }

  async function handleUpgradeSelected() {
    const freeIds = [...selected]
      .filter(([, plan]) => plan === "free")
      .map(([id]) => id);

    if (freeIds.length === 0) {
      window.alert(copy.admin.users.errors.noFreeSelected);
      return;
    }

    setIsBusy(true);
    try {
      const result = await upgradeUsersToPro(freeIds);
      if (!result.ok) {
        window.alert(result.error);
        return;
      }
      setSelected(new Map());
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDowngradeSelected() {
    const proIds = [...selected]
      .filter(([, plan]) => plan === "pro")
      .map(([id]) => id);

    if (proIds.length === 0) {
      window.alert(copy.admin.users.errors.noProSelected);
      return;
    }
    if (!window.confirm(copy.admin.users.confirmDownFree(proIds.length))) {
      return;
    }

    setIsBusy(true);
    try {
      const result = await downgradeUsersToFree(proIds);
      if (!result.ok) {
        window.alert(result.error);
        return;
      }
      setSelected(new Map());
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  }

  if (total === 0 && !hasFilters) {
    return (
      <p className="rounded-[12px] border border-dashed border-border px-4 py-8 text-sm text-muted-foreground">
        {copy.admin.emptyTable}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isSelectingAll || total === 0}
          onClick={handleToggleSelectAllMatching}
        >
          {allMatchingSelected ? (
            <Square className="size-4" />
          ) : (
            <CheckSquare className="size-4" />
          )}
          {isSelectingAll
            ? copy.admin.users.selectingAll
            : allMatchingSelected
              ? copy.admin.users.deselectAll
              : copy.admin.users.selectAllMatching(total)}
        </Button>
        <div className="flex items-center gap-3">
          {selected.size > 0 ? (
            <>
              <span className="text-sm text-muted-foreground">
                {copy.admin.users.selectedCount(selected.size)}
              </span>
              {!allMatchingSelected ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelected(new Map())}
                >
                  {copy.admin.users.deselectAll}
                </Button>
              ) : null}
            </>
          ) : null}
          {selected.size > 1 ? (
            showDownFree ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBusy || selectedProCount === 0}
                onClick={handleDowngradeSelected}
              >
                {copy.admin.users.downFree}
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled={isBusy || selectedFreeCount === 0}
                onClick={handleUpgradeSelected}
              >
                {copy.admin.users.upPro}
              </Button>
            )
          ) : null}
        </div>
      </div>

      <div className="min-w-0 overflow-x-auto rounded-[16px] border border-border">
        <Table className="min-w-max">
          <colgroup>
            <col className="w-12" />
            <col />
            <col className="w-40" />
            <col className="w-36" />
            <col className="w-40" />
            <col className="w-36" />
          </colgroup>
          <AdminUsersTableHeader
            query={query}
            allPageSelected={allPageSelected}
            hasRows={users.length > 0}
            onToggleSelectAll={toggleSelectPage}
            onQueryChange={navigate}
          />
          <TableBody>
            {users.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-sm text-muted-foreground"
                >
                  {copy.admin.emptyTable}
                </TableCell>
              </TableRow>
            ) : (
              users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <input
                      type="checkbox"
                      checked={selected.has(user.id)}
                      onChange={(event) =>
                        toggleRow(user, event.target.checked)
                      }
                      className="size-4 rounded border-border"
                      aria-label={copy.admin.users.selectRow}
                    />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="font-medium">{user.displayName}</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {user.email ?? user.id}
                    </div>
                    {user.isAdmin ? (
                      <Badge variant="outline" className="mt-2 text-xs">
                        {copy.admin.users.adminBadge}
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={user.plan === "pro" ? "success" : "secondary"}
                    >
                      {user.plan === "pro"
                        ? copy.admin.users.planPro
                        : copy.admin.users.planFree}
                    </Badge>
                    {user.courses.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {user.courses.map((course) => (
                          <Badge
                            key={course.slug}
                            variant="outline"
                            className="text-xs"
                          >
                            {COURSE_LABELS[course.slug] ?? course.slug}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDate(user.joinedAt)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    <div>
                      {user.plan === "pro"
                        ? formatPeriodEnd(user.currentPeriodEnd)
                        : "—"}
                    </div>
                    {user.courses.map((course) => (
                      <div key={course.slug} className="text-xs">
                        {copy.admin.users.courseExpiry(
                          COURSE_LABELS[course.slug] ?? course.slug,
                          formatDate(course.endsAt),
                        )}
                      </div>
                    ))}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <div className="flex justify-end gap-2">
                      {user.plan === "pro" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy || user.isAdmin}
                          onClick={() => handleSetPlan(user.id, "free")}
                        >
                          {copy.admin.users.setFree}
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleSetPlan(user.id, "pro")}
                        >
                          {copy.admin.users.setPro}
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <AdminUsersPagination
        page={page}
        pageCount={pageCount}
        onPageChange={(nextPage) => navigate({ ...query, page: nextPage })}
      />
    </div>
  );
}
