import { beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ session: null as unknown, query: vi.fn() }));
vi.mock("@/lib/account/server", () => ({ getAccountServices: async () => ({ origin: "https://notrude.vercel.app", auth: { api: { getSession: async () => state.session, signOut: async () => new Response(null, { headers: [["set-cookie", "__Secure-better-auth.session_token=; Max-Age=0"], ["set-cookie", "__Secure-better-auth.session_data=; Max-Age=0"]] }) } }, db: { query: state.query } }) }));
const { POST } = await import("@/app/api/account/delete/route");
const request = (body: unknown, origin = "https://notrude.vercel.app") => new Request("https://notrude.vercel.app/api/account/delete", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });

beforeEach(() => { state.session = { user: { id: "u1" } }; state.query.mockReset().mockResolvedValue({ rows: [] }); });

it("deletes only the signed-in user, and only once they've typed DELETE", async () => {
  expect((await POST(request({ confirm: "delete me" }))).status).toBe(400);
  expect(state.query).not.toHaveBeenCalled();
  const ok = await POST(request({ confirm: "DELETE" }));
  expect(await ok.json()).toEqual({ deleted: true });
  expect(state.query).toHaveBeenCalledWith(`DELETE FROM "user" WHERE id = $1`, ["u1"]);
});

it("refuses a signed-out request and one from another site", async () => {
  expect((await POST(request({ confirm: "DELETE" }, "https://evil.example"))).status).toBe(403);
  state.session = null;
  expect((await POST(request({ confirm: "DELETE" }))).status).toBe(401);
  expect(state.query).not.toHaveBeenCalled();
});

it("signs out as it deletes, so the cached session cookie can't outlive the account", async () => {
  const response = await POST(request({ confirm: "DELETE" }));
  expect(response.headers.getSetCookie()).toEqual(["__Secure-better-auth.session_token=; Max-Age=0", "__Secure-better-auth.session_data=; Max-Age=0"]);
});
