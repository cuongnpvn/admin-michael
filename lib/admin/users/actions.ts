"use server";

import { revalidatePath } from "next/cache";
import {
  AdminAccessError,
  requireAdminSession,
} from "@/lib/admin/auth/require-admin";
import {
  parseAdminUsersQuery,
  type AdminUsersQuery,
} from "@/lib/admin/users/admin-users-query";
import { createServiceRoleClient } from "@/lib/supabase/service";
import { copy } from "@/lib/copy/vi";
import type { SubscriptionPlan } from "@/lib/entitlements/types";

export type AdminUserActionResult = { ok: true } | { ok: false; error: string };

function accessError(code: string): string {
  if (code === "not_signed_in") return copy.admin.users.errors.notSignedIn;
  if (code === "not_admin") return copy.admin.users.errors.notAdmin;
  return copy.admin.users.errors.generic;
}

/** PostgREST puts `.in()` values in the URL, so large id lists are chunked. */
const ID_CHUNK_SIZE = 200;

function chunk<T>(items: T[], size = ID_CHUNK_SIZE): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

export type AdminUserIdsResult =
  | { ok: true; users: Array<{ id: string; plan: SubscriptionPlan }> }
  | { ok: false; error: string };

/** Every user matching the current filters (ignores paging), for select-all. */
export async function fetchAllMatchingUserIds(
  filters: Pick<
    AdminUsersQuery,
    "types" | "q" | "joinedFrom" | "joinedTo" | "expiresFrom" | "expiresTo"
  >,
): Promise<AdminUserIdsResult> {
  try {
    const { supabase } = await requireAdminSession();
    const query = parseAdminUsersQuery({
      types: filters.types.join(","),
      q: filters.q,
      joinedFrom: filters.joinedFrom,
      joinedTo: filters.joinedTo,
      expiresFrom: filters.expiresFrom,
      expiresTo: filters.expiresTo,
    });

    // PostgREST caps each response (1000 rows by default), so page through.
    const PAGE = 1000;
    const rows: Array<{ id: string; plan: SubscriptionPlan }> = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .rpc("admin_list_user_ids", {
          p_types: query.types,
          p_query: query.q,
          p_joined_from: query.joinedFrom || null,
          p_joined_to: query.joinedTo || null,
          p_expires_from: query.expiresFrom || null,
          p_expires_to: query.expiresTo || null,
        })
        .range(from, from + PAGE - 1);
      if (error) throw error;
      const batch = data ?? [];
      rows.push(...batch);
      if (batch.length < PAGE) break;
    }

    return {
      ok: true,
      users: rows.map((row) => ({
        id: row.id,
        plan: row.plan === "pro" ? "pro" : "free",
      })),
    };
  } catch (error) {
    if (error instanceof AdminAccessError) {
      return { ok: false, error: accessError(error.message) };
    }
    console.error("fetchAllMatchingUserIds failed", error);
    return { ok: false, error: copy.admin.users.errors.generic };
  }
}

function revalidateUserPlanPaths() {
  revalidatePath("/users");
}

async function applySubscriptionPlan(
  userId: string,
  plan: SubscriptionPlan,
  currentPeriodEnd?: string | null,
): Promise<void> {
  const service = createServiceRoleClient();
  const now = new Date().toISOString();

  const { error: cancelError } = await service
    .from("subscriptions")
    .update({ status: "canceled", updated_at: now })
    .eq("user_id", userId)
    .eq("status", "active");

  if (cancelError) throw cancelError;

  if (plan === "pro") {
    const { error: insertError } = await service.from("subscriptions").insert({
      user_id: userId,
      plan: "pro",
      status: "active",
      provider: "manual",
      current_period_end: currentPeriodEnd?.trim() || null,
      metadata: {},
    });
    if (insertError) throw insertError;
  }
}

export async function setUserSubscriptionPlan(
  userId: string,
  plan: SubscriptionPlan,
  currentPeriodEnd?: string | null,
): Promise<AdminUserActionResult> {
  try {
    await requireAdminSession();

    const trimmedUserId = userId.trim();
    if (!trimmedUserId) {
      return { ok: false, error: copy.admin.users.errors.userRequired };
    }

    if (plan !== "free" && plan !== "pro") {
      return { ok: false, error: copy.admin.users.errors.invalidPlan };
    }

    await applySubscriptionPlan(trimmedUserId, plan, currentPeriodEnd);
    revalidateUserPlanPaths();
    return { ok: true };
  } catch (error) {
    if (error instanceof AdminAccessError) {
      return { ok: false, error: accessError(error.message) };
    }
    console.error("setUserSubscriptionPlan failed", error);
    return { ok: false, error: copy.admin.users.errors.generic };
  }
}

/** Upgrade selected free-tier users to Pro. Skips users already on Pro. */
export async function upgradeUsersToPro(
  userIds: string[],
): Promise<AdminUserActionResult> {
  try {
    await requireAdminSession();

    const uniqueIds = [
      ...new Set(userIds.map((id) => id.trim()).filter((id) => id.length > 0)),
    ];
    if (uniqueIds.length === 0) {
      return { ok: false, error: copy.admin.users.errors.userRequired };
    }

    const service = createServiceRoleClient();
    const nowMs = Date.now();
    const now = new Date().toISOString();

    type ActiveSubscription = {
      user_id: string;
      plan: SubscriptionPlan;
      status: string;
      current_period_end: string | null;
    };
    const subscriptions: ActiveSubscription[] = [];
    for (const ids of chunk(uniqueIds)) {
      const { data, error } = await service
        .from("subscriptions")
        .select("user_id, plan, status, current_period_end")
        .eq("status", "active")
        .in("user_id", ids);
      if (error) throw error;
      subscriptions.push(...((data ?? []) as ActiveSubscription[]));
    }

    const proUserIds = new Set(
      subscriptions
        .filter((sub) => {
          if (sub.plan !== "pro" || sub.status !== "active") return false;
          if (!sub.current_period_end) return true;
          return new Date(sub.current_period_end).getTime() > nowMs;
        })
        .map((sub) => sub.user_id),
    );

    const profiles: Array<{ id: string; is_admin: boolean }> = [];
    for (const ids of chunk(uniqueIds)) {
      const { data, error } = await service
        .from("profiles")
        .select("id, is_admin")
        .in("id", ids);
      if (error) throw error;
      profiles.push(
        ...((data ?? []) as Array<{ id: string; is_admin: boolean }>),
      );
    }

    const adminIds = new Set(
      profiles
        .filter((profile) => profile.is_admin)
        .map((profile) => profile.id),
    );

    const freeUserIds = uniqueIds.filter(
      (id) => !proUserIds.has(id) && !adminIds.has(id),
    );

    if (freeUserIds.length === 0) {
      return { ok: false, error: copy.admin.users.errors.noFreeSelected };
    }

    for (const ids of chunk(freeUserIds)) {
      const { error: cancelError } = await service
        .from("subscriptions")
        .update({ status: "canceled", updated_at: now })
        .in("user_id", ids)
        .eq("status", "active");
      if (cancelError) throw cancelError;
    }

    const { error: insertError } = await service.from("subscriptions").insert(
      freeUserIds.map((userId) => ({
        user_id: userId,
        plan: "pro" as const,
        status: "active" as const,
        provider: "manual",
        current_period_end: null,
        metadata: {},
      })),
    );

    if (insertError) throw insertError;

    revalidateUserPlanPaths();
    return { ok: true };
  } catch (error) {
    if (error instanceof AdminAccessError) {
      return { ok: false, error: accessError(error.message) };
    }
    console.error("upgradeUsersToPro failed", error);
    return { ok: false, error: copy.admin.users.errors.generic };
  }
}

/**
 * Downgrade selected users to Free by cancelling their active subscription.
 * Admins are skipped (they are always Pro). Mirrors the per-row "Hạ Free".
 */
export async function downgradeUsersToFree(
  userIds: string[],
): Promise<AdminUserActionResult> {
  try {
    await requireAdminSession();

    const uniqueIds = [
      ...new Set(userIds.map((id) => id.trim()).filter((id) => id.length > 0)),
    ];
    if (uniqueIds.length === 0) {
      return { ok: false, error: copy.admin.users.errors.userRequired };
    }

    const service = createServiceRoleClient();
    const now = new Date().toISOString();

    const adminIds = new Set<string>();
    for (const ids of chunk(uniqueIds)) {
      const { data, error } = await service
        .from("profiles")
        .select("id, is_admin")
        .in("id", ids);
      if (error) throw error;
      for (const profile of (data ?? []) as Array<{
        id: string;
        is_admin: boolean;
      }>) {
        if (profile.is_admin) adminIds.add(profile.id);
      }
    }

    const targetIds = uniqueIds.filter((id) => !adminIds.has(id));
    if (targetIds.length === 0) {
      return { ok: false, error: copy.admin.users.errors.noProSelected };
    }

    for (const ids of chunk(targetIds)) {
      const { error } = await service
        .from("subscriptions")
        .update({ status: "canceled", updated_at: now })
        .in("user_id", ids)
        .eq("status", "active");
      if (error) throw error;
    }

    revalidateUserPlanPaths();
    return { ok: true };
  } catch (error) {
    if (error instanceof AdminAccessError) {
      return { ok: false, error: accessError(error.message) };
    }
    console.error("downgradeUsersToFree failed", error);
    return { ok: false, error: copy.admin.users.errors.generic };
  }
}
