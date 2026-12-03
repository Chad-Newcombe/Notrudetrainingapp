import { getAccountServices } from "@/lib/account/server";
import { appBase, cronAllowed } from "@/lib/email/cron";
import { weeklyEmail } from "@/lib/email/render";
import { listRunners } from "@/lib/email/runners";
import { emailConfigured, sendEmail } from "@/lib/email/send";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Sunday evening: the weekly catch-up for everyone who has a plan and hasn't turned it off. */
export async function GET(request: Request) {
  if (!cronAllowed(request)) return new Response("Unauthorized", { status: 401 });
  const services = await getAccountServices();
  if (!services || !emailConfigured()) return Response.json({ sent: 0, reason: "off" });
  let sent = 0;
  // shortcut: one at a time inside one function call; batch or queue once there are hundreds of runners.
  for (const runner of await listRunners(services.db)) {
    if (!runner.plan || runner.record.emailPrefs?.weekly === false) continue;
    if (await sendEmail(runner.email, weeklyEmail(runner.record, runner.plan, runner.logs, appBase()))) sent++;
  }
  return Response.json({ sent });
}
