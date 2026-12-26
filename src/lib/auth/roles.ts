import type { userRole } from "@/db/schema";

export type Role = (typeof userRole.enumValues)[number];

// Sesuai docs/ROLES.md
export const ALL_SCOPE_ROLES: readonly Role[] = ["superadmin", "admin_all"];
export const VENUE_SCOPE_ROLES: readonly Role[] = ["admin_cabang", "head_coach", "coach"];

export const VENUE_READ_ROLES: readonly Role[] = [...ALL_SCOPE_ROLES, ...VENUE_SCOPE_ROLES];
export const VENUE_WRITE_ROLES: readonly Role[] = ALL_SCOPE_ROLES;
