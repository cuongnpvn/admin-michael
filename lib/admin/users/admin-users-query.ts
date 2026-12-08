import { adminUsersPath } from "@/lib/admin/admin-paths";

export const ADMIN_USERS_PAGE_SIZE = 50;

export const ADMIN_USERS_COLUMN_SORT_KEYS = [
  "user",
  "plan",
  "periodEnd",
  "joined",
] as const;

export type AdminUsersColumnSortKey =
  (typeof ADMIN_USERS_COLUMN_SORT_KEYS)[number];

export type AdminUsersSortKey = AdminUsersColumnSortKey | "created_at";
export type AdminUsersSortDir = "asc" | "desc";

export const ADMIN_USERS_TYPES = [
  "free",
  "pro",
  "course350",
  "course550",
] as const;
export type AdminUsersType = (typeof ADMIN_USERS_TYPES)[number];

export type AdminUsersQuery = {
  page: number;
  pageSize: number;
  sort: AdminUsersSortKey;
  dir: AdminUsersSortDir;
  /** Selected subscription types (OR). Empty = all. */
  types: AdminUsersType[];
  q: string;
  /** Inclusive YYYY-MM-DD, or "" for open-ended. */
  joinedFrom: string;
  joinedTo: string;
  expiresFrom: string;
  expiresTo: string;
};

export type AdminUsersSearchParams = {
  page?: string;
  sort?: string;
  dir?: string;
  types?: string;
  q?: string;
  joinedFrom?: string;
  joinedTo?: string;
  expiresFrom?: string;
  expiresTo?: string;
};

const TYPE_SET = new Set<string>(ADMIN_USERS_TYPES);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDate(value: string | undefined): string {
  const v = value?.trim() ?? "";
  if (!DATE_RE.test(v) || Number.isNaN(Date.parse(v))) return "";
  return v;
}

function parseTypes(value: string | undefined): AdminUsersType[] {
  const parts = (value ?? "").split(",").map((t) => t.trim());
  return ADMIN_USERS_TYPES.filter((t) => parts.includes(t) && TYPE_SET.has(t));
}

export function hasAdminUsersFilters(query: AdminUsersQuery): boolean {
  return (
    query.types.length > 0 ||
    query.q.length > 0 ||
    Boolean(
      query.joinedFrom ||
        query.joinedTo ||
        query.expiresFrom ||
        query.expiresTo,
    )
  );
}

const COLUMN_SORT_SET = new Set<string>(ADMIN_USERS_COLUMN_SORT_KEYS);

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return parsed;
}

export function parseAdminUsersQuery(
  params: AdminUsersSearchParams,
): AdminUsersQuery {
  const sortParam = params.sort?.trim() ?? "";
  const sort: AdminUsersSortKey = COLUMN_SORT_SET.has(sortParam)
    ? (sortParam as AdminUsersColumnSortKey)
    : "created_at";

  return {
    page: parsePositiveInt(params.page, 1),
    pageSize: ADMIN_USERS_PAGE_SIZE,
    sort,
    dir: params.dir === "asc" ? "asc" : "desc",
    types: parseTypes(params.types),
    q: params.q?.trim() ?? "",
    joinedFrom: parseDate(params.joinedFrom),
    joinedTo: parseDate(params.joinedTo),
    expiresFrom: parseDate(params.expiresFrom),
    expiresTo: parseDate(params.expiresTo),
  };
}

export function serializeAdminUsersQuery(
  query: AdminUsersQuery,
): URLSearchParams {
  const params = new URLSearchParams();
  if (query.page > 1) params.set("page", String(query.page));
  if (query.sort !== "created_at") params.set("sort", query.sort);
  if (query.dir === "asc") params.set("dir", "asc");
  if (query.types.length > 0) params.set("types", query.types.join(","));
  if (query.q) params.set("q", query.q);
  if (query.joinedFrom) params.set("joinedFrom", query.joinedFrom);
  if (query.joinedTo) params.set("joinedTo", query.joinedTo);
  if (query.expiresFrom) params.set("expiresFrom", query.expiresFrom);
  if (query.expiresTo) params.set("expiresTo", query.expiresTo);
  return params;
}

export function adminUsersHref(query: AdminUsersQuery): string {
  const params = serializeAdminUsersQuery(query);
  const search = params.toString();
  return search ? `${adminUsersPath()}?${search}` : adminUsersPath();
}

export function nextAdminUsersSort(
  current: AdminUsersQuery,
  key: AdminUsersColumnSortKey,
): Pick<AdminUsersQuery, "sort" | "dir" | "page"> {
  if (current.sort !== key) {
    return { sort: key, dir: "desc", page: 1 };
  }
  return {
    sort: key,
    dir: current.dir === "desc" ? "asc" : "desc",
    page: 1,
  };
}
