import { beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ services: null as unknown, session: null as unknown, count: 1 }));
vi.mock("@/lib/account/server", () => ({ getAccountServices: async () => state.services }));
const { aiAccessDenied, DAILY_AI_LIMIT } = await import("@/lib/ai/access");
const request = () => new Request("https://notrude.vercel.app/api/coach", { method: "POST" });

beforeEach(() => {
  state.session = { user: { id: "u1" } };
  state.count = 1;
  state.services = {
    auth: { api: { getSession: async () => state.session } },
    db: { query: vi.fn(async () => ({ rows: [{ payload: String(state.count) }] })) },
  };
});

it("lets every call through when accounts aren't set up, as in local development", async () => {
  state.services = null;
  expect(await aiAccessDenied(request())).toBeNull();
});

it("refuses anyone who isn't signed in", async () => {
  state.session = null;
  const denied = await aiAccessDenied(request());
  expect(denied?.status).toBe(401);
});

it("counts each call per user per day and stops at the cap", async () => {
  expect(await aiAccessDenied(request())).toBeNull();
  const db = (state.services as { db: { query: ReturnType<typeof vi.fn> } }).db;
  expect(db.query.mock.calls[0]![1]).toEqual(["u1", `ai-${new Date().toISOString().slice(0, 10)}`]);
  state.count = DAILY_AI_LIMIT + 1;
  expect((await aiAccessDenied(request()))?.status).toBe(429);
});
