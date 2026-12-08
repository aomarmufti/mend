import { insertPublic, rateLimiter, supabaseConfigured } from "@/lib/server/supabase";

/**
 * Anonymous product events from the app (see src/lib/analytics.ts). Each is
 * checked and trimmed here: a known shape, a random install id, short scalar
 * properties only. No account, email, health score or free text is accepted.
 */
const limited = rateLimiter(120, 60_000);
const NAME = /^[a-z0-9_]{1,48}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Scalar = string | number | boolean;

function cleanProps(raw: unknown): Record<string, Scalar> {
  const out: Record<string, Scalar> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw).slice(0, 20)) {
    if (!/^[a-zA-Z0-9_]{1,32}$/.test(k)) continue;
    if (typeof v === "string") out[k] = v.slice(0, 80);
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    else if (typeof v === "boolean") out[k] = v;
  }
  return out;
}

export async function POST(req: Request) {
  if (limited(req)) return new Response(null, { status: 429 });
  if (!supabaseConfigured()) return new Response(null, { status: 204 });
  let body: { installId?: unknown; events?: unknown };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return new Response(null, { status: 400 });
  }
  const installId = typeof body.installId === "string" && UUID.test(body.installId) ? body.installId : null;
  if (!installId || !Array.isArray(body.events)) return new Response(null, { status: 400 });
  const rows = body.events
    .slice(0, 25)
    .filter((e): e is { name: string; props?: unknown; path?: unknown } => !!e && typeof e.name === "string" && NAME.test(e.name))
    .map((e) => ({
      install_id: installId,
      name: e.name,
      props: cleanProps(e.props),
      // The route only, never a query string (which could carry anything).
      path: typeof e.path === "string" ? e.path.split("?")[0].slice(0, 200) : null,
    }));
  if (rows.length === 0) return new Response(null, { status: 204 });
  const res = await insertPublic("events", rows);
  return new Response(null, { status: res.ok ? 204 : 502 });
}
