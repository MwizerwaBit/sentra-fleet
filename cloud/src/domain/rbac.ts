import type { Role, UserRow } from "../ports";

/** What each role may do. One table, easy to review. */
export const PERMISSIONS = {
  "fleet.view":        ["admin", "operator", "viewer"],
  "device.command":    ["admin", "operator"],
  "device.calibrate":  ["admin", "operator"],
  "device.rename":     ["admin", "operator"],
  "device.configure":  ["admin"],
  "device.approve":    ["admin"],
  "user.manage":       ["admin"],
  "audit.view":        ["admin"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, p: Permission): boolean {
  return (PERMISSIONS[p] as readonly Role[]).includes(role);
}

/** Viewers see only their assigned devices; admins and operators see all. */
export function canSeeDevice(user: Pick<UserRow, "role" | "devices">, dev: string): boolean {
  return user.role !== "viewer" || user.devices.includes(dev);
}
