import "server-only";

/**
 * Server-side calls to Supabase over its REST API, with no SDK: who is
 * calling (from their access token), queries run as that user (so row-level
 * security still applies), and the few writes only the server may make
 * (subscription state), which need the service key.
 */

const URL = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUBLIC_KEY = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
/** The service role key (or a newer sb_secret_ key). Never sent to the browser. */
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? "";

export function supabaseConfigured(): boolean {
  return Boolean(URL && PUBLIC_KEY);
}

export function serviceConfigured(): boolean {
  return Boolean(URL && SERVICE_KEY);
}

export interface AuthUser {
  id: string;
  email: string | null;
}

export function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1] : null;
}

/** The user an access token belongs to, checked with Supabase. */
export async function userFromToken(token: string | null): Promise<AuthUser | null> {
  if (!token || !supabaseConfigured()) return null;
  const res = await fetch(`${URL}/auth/v1/user`, {
    headers: { apikey: PUBLIC_KEY, authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const u = (await res.json()) as { id?: string; email?: string };
  return u.id ? { id: u.id, email: u.email ?? null } : null;
}

/** A PostgREST call made as the signed-in user. */
export function restAsUser(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: PUBLIC_KEY,
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
}

/** A PostgREST call with the service key: bypasses row-level security. */
export function restAsService(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      authorization: `Bearer ${SERVICE_KEY}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
}

/** Insert rows with the publishable key into a table that allows anonymous inserts only. */
export function insertPublic(table: string, rows: unknown): Promise<Response> {
  return fetch(`${URL}/rest/v1/${table}`, {
    method: "POST",
    headers: { apikey: PUBLIC_KEY, "content-type": "application/json", prefer: "return=minimal" },
    body: JSON.stringify(rows),
    cache: "no-store",
  });
}

/** A crude per-instance rate limit, keyed by the caller's address. */
export function rateLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; start: number }>();
  return (req: Request): boolean => {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
    const now = Date.now();
    const h = hits.get(ip);
    if (!h || now - h.start > windowMs) {
      if (hits.size > 5000) hits.clear();
      hits.set(ip, { n: 1, start: now });
      return false;
    }
    h.n += 1;
    return h.n > max;
  };
}
