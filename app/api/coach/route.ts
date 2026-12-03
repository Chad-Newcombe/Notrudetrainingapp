import { aiAccessDenied } from "@/lib/ai/access";
import {
  convertToModelMessages,
  generateText,
  Output,
  streamText,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { lastUserText } from "@/lib/ai/coach-messages";
import { localDayIndex } from "@/lib/dates";
import { applyPlanEdits, parsePlanEdits, PLAN_EDIT_INSTRUCTIONS, planEditPrompt, planEditSchema, summarizePlanEdits, type PlanEdit } from "@/lib/coach/plan-edit";
import { classifyPlanIntent } from "@/lib/coach/plan-revision";
import { fixtureCoachReply } from "@/lib/ai/fixtures";
import { cachedSystem, getModel, localGenerationOptions } from "@/lib/ai/model";
import { getCoach } from "@/lib/coaches/presets";
import { asksForDetail, coachReplyReminder, coachVoiceInstructions } from "@/lib/coaches/voice";
import type { RunContext } from "@/lib/running/loop";
import { goalText } from "@/lib/running/plan-engine";
import type { CoachRelationship, TrainingPlan, UserProfile, WorkoutLog } from "@/lib/types";

type CoachRequestBody = {
  messages: UIMessage[];
  relationship?: CoachRelationship;
  profile: UserProfile;
  plan?: TrainingPlan | null;
  logs?: WorkoutLog[];
  healthSummary?: string;
  continuationSummary?: string;
  /** The user's local date, YYYY-MM-DD. */
  today?: string;
  /** Their running from Apple Health, summarized on the phone. */
  running?: RunContext;
};

const GOALS = ["race", "consistency", "comeback", "none"] as const;
const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined);
// The phone sends this, so only well-formed numbers get through to the model and the edit.
function cleanRunning(raw: unknown): RunContext {
  const r = (raw ?? {}) as Record<string, unknown>;
  const pace = Array.isArray(r.easyPace) && r.easyPace.length === 2 && r.easyPace.every((v) => num(v, 1800) !== undefined) ? r.easyPace as [number, number] : undefined;
  return {
    goal: GOALS.find((g) => g === r.goal),
    easyPace: pace,
    usualMiles: num(r.usualMiles, 300),
    weeks: Array.isArray(r.weeks) ? r.weeks.slice(-8).map((v) => num(v, 300) ?? 0) : undefined,
  };
}
// The running goal wins over any goal left from the old app.
const goalOf = (body: CoachRequestBody) => (body.running?.goal ? goalText(body.running.goal) : body.profile.goalText ?? "");

// People phrase plan changes too freely for a pattern match, so the model decides and names the exact edit.
async function planRequest(model: NonNullable<ReturnType<typeof getModel>>, text: string, plan: TrainingPlan | null | undefined, goal: string, today: number | undefined, signal: AbortSignal): Promise<{ planChange: boolean; edits: PlanEdit[] }> {
  if (!text.trim()) return { planChange: false, edits: [] };
  try {
    const result = await generateText({
      model, ...localGenerationOptions(signal, 20_000), maxOutputTokens: 600,
      output: Output.object({ schema: z.object({ planChange: z.boolean(), edits: z.array(planEditSchema).max(3) }) }),
      system: cachedSystem(PLAN_EDIT_INSTRUCTIONS),
      prompt: planEditPrompt(text, plan, today, goal),
    });
    return result.output;
  } catch {
    const edits = parsePlanEdits(text);
    return { planChange: edits.length > 0 || classifyPlanIntent(text) === "explicit", edits };
  }
}

// The voice and context stay the same through a chat and are cached; the reminder follows the latest message.
function buildCoachSystem(body: CoachRequestBody, planChange: boolean, saved?: string[]) {
  return cachedSystem([
    coachVoiceInstructions(body.profile, body.relationship),
    "Use the approved intakeBrief to tailor suggestions, support after disruptions, and how you recognize progress. Use only the relevant notes and turn them into actions or questions. Do not recite the notes or infer missing preferences.",
    "Context (JSON):",
    JSON.stringify({
      profile: { ...body.profile, goalText: goalOf(body) },
      running: body.running ? {
        goal: goalOf(body),
        milesPerWeekOldestFirst: body.running.weeks,
        usualWeekMiles: body.running.usualMiles,
        easyPacePerMile: body.running.easyPace ? body.running.easyPace.map((sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`).join(" to ") : undefined,
      } : null,
      plan: body.plan ?? null,
      logs: body.logs?.slice(-7) ?? [],
      today: localDayIndex(body.today) === undefined ? null : `${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][localDayIndex(body.today)!]} ${body.today}`,
      healthSummary: body.healthSummary ?? null,
      continuationSummary: typeof body.continuationSummary === "string" && body.messages.filter((message) => message.role === "user").length === 1 ? body.continuationSummary.slice(0, 220) : undefined,
    }),
  ].join("\n\n"), coachReplyReminder(body.profile, lastUserText(body.messages), planChange, saved));
}

export async function POST(req: Request) {
  const denied = await aiAccessDenied(req);
  if (denied) return denied;
  const body = (await req.json()) as CoachRequestBody;
  body.running = cleanRunning(body.running);

  const userText = lastUserText(body.messages);
  const today = localDayIndex(body.today);
  const notes: string[] = [];
  const apply = (edits: PlanEdit[]) => {
    notes.length = 0;
    const edited = applyPlanEdits(body.plan, edits, body.logs, userText, today, notes, body.running);
    return edited ? { edits, edited, saved: summarizePlanEdits(body.plan ?? null, edited, edits, notes) } : null;
  };
  const header = (applied: ReturnType<typeof apply>) => ({ "X-Notrude-Plan-Change": applied ? encodeURIComponent(JSON.stringify(applied.edits)) : "1" });

  const model = getModel();
  if (!model) {
    const applied = apply(parsePlanEdits(userText));
    return Response.json(
      { text: applied ? applied.saved.join(" ") : fixtureCoachReply(userText, body.profile, body.relationship) },
      { status: 200, headers: { "X-Notrude-Fixture": "1", ...(applied ? header(applied) : {}) } },
    );
  }

  const { planChange, edits } = await planRequest(model, userText, body.plan, goalOf(body), today, req.signal);
  // The edit is applied before the reply so the coach confirms what was actually saved.
  const applied = planChange ? apply(edits) ?? apply(parsePlanEdits(userText)) : null;
  const plan = applied?.edited ?? body.plan;
  const reply = {
    model,
    ...localGenerationOptions(req.signal),
    system: buildCoachSystem({ ...body, plan }, planChange, applied?.saved),
    messages: await convertToModelMessages(body.messages.slice(-16)),
  };

  if (applied) {
    // The coach writes the whole reply around the saved change; code checks it names no number or day the change doesn't.
    const confirmation = applied.saved.join(" ");
    const said = await generateText({ ...reply, maxOutputTokens: 220 }).then((result) => result.text.trim(), () => "");
    const facts = confirmation.toLowerCase();
    const numbers = said.match(/\d+(?:[.:]\d+)?/g) ?? [];
    const days = said.toLowerCase().match(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/g) ?? [];
    const safe = said.includes(" ") && numbers.every((n) => facts.includes(n)) && days.every((d) => facts.includes(d))
      && !/^(?:nice|great|good call|love|agreed|sure)\b/i.test(said);
    return Response.json({ text: safe ? said : confirmation }, { headers: header(applied) });
  }

  // Explanations (form, splits, why) need room; everyday replies stay short.
  return streamText({ ...reply, maxOutputTokens: asksForDetail(userText) ? 450 : 220 }).toUIMessageStreamResponse({
    sendReasoning: false,
    headers: planChange ? header(null) : undefined,
    onError: (error) => { console.error("coach reply failed", error); return "Your coach can’t reply right now. Try again in a few minutes."; },
  });
}
