import "server-only";
import { getAccountServices } from "@/lib/account/server";

// Every coach reply is one or two model calls; this is far above real use and caps a runaway or abusive client.
export const DAILY_AI_LIMIT = 150;

/**
 * Lets a model call through only for a signed-in account under its daily cap, so nobody can spend the
 * Anthropic balance from outside the app. Without accounts configured (local development) every call is allowed.
 * Returns null to go ahead, or the response to send instead.
 */
export async function aiAccessDenied(request: Request): Promise<Response | null> {
  const services = await getAccountServices();
  if (!services) return null;
  const session = await services.auth.api.getSession({ headers: request.headers }).catch(() => null);
  if (!session) return Response.json({ error: "Sign in to talk with your coach." }, { status: 401 });
  const day = new Date().toISOString().slice(0, 10);
  // One row per user per day, counted atomically; the usage collection isn't readable or writable from the app.
  const { rows } = await services.db.query(
    `INSERT INTO coaching_record (user_id, collection, record_key, payload) VALUES ($1, 'usage', $2, '1')
     ON CONFLICT (user_id, collection, record_key) DO UPDATE SET payload = (coaching_record.payload::int + 1)::text
     RETURNING payload`, [session.user.id, `ai-${day}`]);
  if (Number(rows[0]?.payload ?? 0) > DAILY_AI_LIMIT) {
    return Response.json({ error: "That's a lot of coaching for one day. Your coach is back tomorrow." }, { status: 429 });
  }
  return null;
}
