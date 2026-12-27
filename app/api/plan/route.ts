import { aiAccessDenied } from "@/lib/ai/access";
import { generateText, Output } from "ai";
import { EMPATHY_SYSTEM_RULES } from "@/lib/ai/empathy";
import { fixturePlanForProfile } from "@/lib/ai/fixtures";
import { getModel, localGenerationOptions } from "@/lib/ai/model";
import { getCoach } from "@/lib/coaches/presets";
import { DAY_LABELS } from "@/lib/dates";
import { normalizePlanFromSchema } from "@/lib/ai/normalize-plan";
import { planSchema } from "@/lib/ai/schemas";
import { adjustFixturePlanForConversation, conversationForPlan, enforceLatestTimeConstraint, limitRevisionSessions, preserveLoggedSessions, type PlanConversationTurn } from "@/lib/coach/plan-revision";
import type { TrainingPlan, UserProfile, WorkoutLog } from "@/lib/types";

// What separates a coach's week from a list of activities.
const PROGRAMMING_RULES = [
  "Program like a qualified strength and conditioning coach.",
  "Each session lists its steps in order: a 5 to 8 minute warm-up specific to the session, the main work, and a short cooldown when time allows. Use 3 to 7 steps per session, and make step durationMin add up to roughly the session time the user has.",
  "Each step name is one exercise or block (Goblet squat, Easy run). Its detail gives the prescription and one form cue, for example: 3 x 8-10, stop 2 reps short of failure, rest 90 s. Chest up, knees track over toes. Strength sessions have 3 to 5 main exercises. Cardio steps give minutes and effort: easy enough to talk, steady, or intervals with work and rest times.",
  "Fit the goal: muscle gain uses mostly 6 to 12 reps and enough hard sets per muscle each week; strength uses 3 to 6 reps on the main lifts; fat loss combines strength work with conditioning; endurance is mostly easy aerobic work with one harder session.",
  "Across the week, cover squat, hinge, push, pull and core patterns for strength goals, and never put hard sessions for the same muscles on consecutive days.",
  "Rationales make only well-supported training claims, with no exaggerated fat-burning promises.",
  "Use only the equipment and setting the user has, swap movements that load a stated injury for safe ones, and scale to their level: beginners get simpler movements and fewer sets.",
].join(" ");

export async function POST(req: Request) {
  const denied = await aiAccessDenied(req);
  if (denied) return denied;
  const body = (await req.json()) as {
    profile: UserProfile;
    notes?: string;
    conversation?: PlanConversationTurn[];
    currentPlan?: TrainingPlan | null;
    logs?: WorkoutLog[];
    /** Planning the next week from how the last one went. */
    newWeek?: boolean;
    lastWeek?: TrainingPlan | null;
    training?: unknown;
    /** Today's day in the current plan's week, Monday 0. Missing when that week is over. */
    today?: number | null;
    /** The phone's Monday. The server runs on UTC, so its own week start is hours off. */
    weekStartIso?: string;
  };
  const { profile, notes, currentPlan, logs = [] } = body;
  const conversation = conversationForPlan(body.conversation ?? []);
  const today = DAY_LABELS[body.today ?? -1] ? body.today! : 0;
  const finish = (draft: TrainingPlan) => {
    const dated = typeof body.weekStartIso === "string" && !Number.isNaN(Date.parse(body.weekStartIso)) ? { ...draft, weekStartIso: body.weekStartIso } : draft;
    const constrained = enforceLatestTimeConstraint(dated, currentPlan ?? null, conversation);
    // The session limit goes first, so runs already behind them never crowd out the days ahead.
    return preserveLoggedSessions(limitRevisionSessions(constrained, conversation, logs), currentPlan ?? null, logs, today);
  };

  const model = getModel();
  if (!model) {
    const draft = adjustFixturePlanForConversation(fixturePlanForProfile(profile), conversation);
    return Response.json({ plan: finish(draft), source: "fixture" });
  }

  const result = await generateText({
    model,
    ...localGenerationOptions(req.signal, 360_000),
    maxOutputTokens: 4000,
    output: Output.object({ schema: planSchema }),
    system: `${EMPATHY_SYSTEM_RULES}\nReturn a one-week training plan as JSON matching the schema. Use profile.intakeBrief.trainingApproach, when present, to adapt schedule, setting, and session design. Use progressSignal in the rationale where it fits. When a conversation is provided, revise the current plan using the user's latest stated constraints and preferences. When currentPlan is provided, change only what the user asked for and return every other session exactly as it is in currentPlan, with the same day, title, intensity, and steps. Put an added session on a day that has no session. If the user asks for a harder or easier plan, change intensity, duration, or session count to match, starting from the current plan. User statements are the source of truth; do not treat the assistant's guesses as facts. When today is provided, schedule only today and later days of the week. Keep completed or logged sessions out of the new schedule; the app preserves them. Keep sessions that remain in the week practical for the time the user has. Honor explicit constraints and ask no questions in the plan. Include 3–4 scheduled sessions maximum; rest days need no session. Use dayIndex 0 for Monday through 6 for Sunday. Keep each rationale to one sentence, written in ${getCoach(profile.coachId).name}'s voice: ${getCoach(profile.coachId).core}\n${PROGRAMMING_RULES}`,
    prompt: JSON.stringify(body.newWeek
      ? { task: "Plan the coming week. Build on lastWeek and the training summary: keep what worked, progress gently where sessions felt easy, ease back where they felt hard, and drop load after pain.", profile, lastWeek: body.lastWeek, training: body.training }
      : { profile, notes, conversation, currentPlan, today: DAY_LABELS[body.today ?? -1], logs: logs.slice(-14) }),
  });

  return Response.json({ plan: finish(normalizePlanFromSchema(result.output, profile)), source: "model" });
}
