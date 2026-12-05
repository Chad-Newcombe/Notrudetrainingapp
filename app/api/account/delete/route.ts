import { getAccountServices } from "@/lib/account/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Deletes the signed-in account and everything saved with it. Sessions, sign-in links, coaching records,
 * usage counts and Strava tokens all reference the user with ON DELETE CASCADE, so one delete removes them.
 * The body must say {"confirm":"DELETE"} so a stray request can't do it.
 */
export async function POST(request: Request) {
  const services = await getAccountServices();
  if (!services) return Response.json({ error: "Accounts aren't set up on this server." }, { status: 404 });
  if (request.headers.get("origin") !== services.origin) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const session = await services.auth.api.getSession({ headers: request.headers }).catch(() => null);
  if (!session) return Response.json({ error: "Sign in to delete your account." }, { status: 401 });
  const body = await request.json().catch(() => null) as { confirm?: string } | null;
  if (body?.confirm !== "DELETE") return Response.json({ error: "Type DELETE to confirm." }, { status: 400 });
  // Signing out first clears the session cookies, including the cached copy that would outlive the delete.
  const signedOut = await services.auth.api.signOut({ headers: request.headers, asResponse: true }).catch(() => null);
  await services.db.query(`DELETE FROM "user" WHERE id = $1`, [session.user.id]);
  const headers = new Headers({ "Cache-Control": "no-store" });
  for (const cookie of signedOut?.headers.getSetCookie() ?? []) headers.append("Set-Cookie", cookie);
  return Response.json({ deleted: true }, { headers });
}
