import { getAccountServices } from "@/lib/account/server";
import { appBase } from "@/lib/email/cron";
import { firstReadEmail } from "@/lib/email/render";
import { markRunning, listRunners } from "@/lib/email/runners";
import { emailConfigured, sendEmail } from "@/lib/email/send";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Sends the signed-in runner their first read once, to their own account email, from runs saved on the server. */
export async function POST(request: Request) {
  const services = await getAccountServices();
  if (!services) return Response.json({ sent: false, reason: "accounts-off" });
  const session = await services.auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ sent: false, reason: "signed-out" }, { status: 401 });
  if (request.headers.get("origin") !== services.origin) return Response.json({ sent: false }, { status: 403 });
  if (!emailConfigured()) return Response.json({ sent: false, reason: "email-off" });
  const [runner] = await listRunners(services.db, session.user.id);
  if (!runner) return Response.json({ sent: false, reason: "no-runs" });
  if (runner.record.firstReadSentAt) return Response.json({ sent: false, reason: "already-sent" });
  const sent = await sendEmail(runner.email, firstReadEmail(runner.record, appBase()));
  if (sent) await markRunning(services.db, runner.userId, (r) => ({ ...r, firstReadSentAt: new Date().toISOString() }));
  return Response.json({ sent });
}
