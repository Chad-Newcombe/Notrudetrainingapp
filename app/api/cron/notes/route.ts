import { getAccountServices } from "@/lib/account/server";
import { appBase, cronAllowed } from "@/lib/email/cron";
import { noteEmail } from "@/lib/email/render";
import { markRunning, listRunners } from "@/lib/email/runners";
import { emailConfigured, sendEmail } from "@/lib/email/send";
import { signals } from "@/lib/running/loop";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Once a day: a note only when something matters (a spike, a comeback streak, something for a pro), each one once. */
export async function GET(request: Request) {
  if (!cronAllowed(request)) return new Response("Unauthorized", { status: 401 });
  const services = await getAccountServices();
  if (!services || !emailConfigured()) return Response.json({ sent: 0, reason: "off" });
  let sent = 0;
  for (const runner of await listRunners(services.db)) {
    if (!runner.plan || runner.record.emailPrefs?.notes === false) continue;
    const emailed = new Set(runner.record.emailed ?? []);
    const fresh = signals(runner.record, runner.plan, runner.logs).filter((s) => s.level !== "note" && !emailed.has(s.id));
    // One email a day at most; the most serious goes first.
    const signal = fresh.find((s) => s.level === "pro") ?? fresh[0];
    if (!signal || !(await sendEmail(runner.email, noteEmail(signal, appBase())))) continue;
    await markRunning(services.db, runner.userId, (r) => ({ ...r, emailed: [...(r.emailed ?? []), signal.id].slice(-200) }));
    sent++;
  }
  return Response.json({ sent });
}
