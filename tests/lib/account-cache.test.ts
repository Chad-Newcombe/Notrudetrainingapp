// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { readRecord, readRecords, setStorageAccount, writeRecord } from "@/lib/store/storage";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const server = { log: "first", fail: false };
const request = vi.fn(async (_url: string, init?: RequestInit) => {
  if (server.fail) return reply({ error: "down" }, 500);
  if (init?.method === "POST") { server.log = "second"; return reply({ ok: true }); }
  return reply({ values: [{ id: server.log }] });
});
const logs = async () => (await readRecords("logs")).map((log) => log.id);

beforeEach(() => {
  Object.assign(server, { log: "first", fail: false });
  request.mockClear();
  vi.stubGlobal("fetch", request);
  setStorageAccount(null);
  setStorageAccount("u1");
});

it("downloads a list once, even when two screens ask together", async () => {
  expect(await Promise.all([logs(), logs()])).toEqual([["first"], ["first"]]);
  await logs();
  expect(request).toHaveBeenCalledTimes(1);
});

it("shows a saved change straight away", async () => {
  await logs();
  await writeRecord("logs", "second", { id: "second" } as never);
  expect(await logs()).toEqual(["second"]);
});

it("reads fresh when the app comes back or the account changes", async () => {
  await logs();
  server.log = "from another phone";
  document.dispatchEvent(new Event("visibilitychange"));
  expect(await logs()).toEqual(["from another phone"]);
  server.log = "someone else";
  setStorageAccount("u2");
  expect(await logs()).toEqual(["someone else"]);
});

it("tries again after a failed download", async () => {
  server.fail = true;
  await expect(logs()).rejects.toThrow("down");
  server.fail = false;
  expect(await logs()).toEqual(["first"]);
});

it("hands out copies, so one screen can't change another's data", async () => {
  const first = await readRecord("meta", "running") as unknown as { id: string };
  first.id = "changed";
  expect((await readRecord("meta", "running") as unknown as { id: string }).id).toBe("first");
});
