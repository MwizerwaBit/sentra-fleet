import type { Context, MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { sign, verify } from "hono/jwt";
import type { Role, UserStore } from "../ports";
import { can, type Permission } from "../domain/rbac";

export interface SessionUser { id: string; email: string; role: Role; devices: string[] }

const TTL_S = 12 * 3600;

export async function issueToken(u: SessionUser, secret: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return sign({ sub: u.id, email: u.email, role: u.role, dev: u.devices, iat: now, exp: now + TTL_S }, secret, "HS256");
}

/** Reads "Authorization: Bearer <jwt>" (or ?token= for WebSockets) and re-checks the user is active. */
export function requireUser(getSecret: (c: Context) => string, users: (c: Context) => UserStore): MiddlewareHandler {
  return async (c, next) => {
    const h = c.req.header("Authorization");
    const token = h?.startsWith("Bearer ") ? h.slice(7) : c.req.query("token");
    if (!token) throw new HTTPException(401, { message: "login required" });
    let p: Record<string, unknown>;
    try { p = (await verify(token, getSecret(c), "HS256")) as Record<string, unknown>; }
    catch { throw new HTTPException(401, { message: "session expired" }); }
    const u = await users(c).byId(String(p.sub));
    if (!u || !u.active) throw new HTTPException(401, { message: "account disabled" });
    c.set("user", { id: u.id, email: u.email, role: u.role, devices: u.devices } satisfies SessionUser);
    await next();
  };
}

export function requirePermission(p: Permission): MiddlewareHandler {
  return async (c, next) => {
    const u = c.get("user") as SessionUser | undefined;
    if (!u || !can(u.role, p)) throw new HTTPException(403, { message: `missing permission ${p}` });
    await next();
  };
}
