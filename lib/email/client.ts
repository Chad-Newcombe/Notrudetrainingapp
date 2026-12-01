/** Asks the server to email the first read. It sends once, only to a signed-in runner with real runs saved. */
export function requestFirstReadEmail() {
  void fetch("/api/email/first-read", { method: "POST" }).catch(() => undefined);
}
