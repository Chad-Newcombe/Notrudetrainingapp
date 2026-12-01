import "server-only";

/** Vercel Cron sends the project's CRON_SECRET as a bearer token; anything else is refused. */
export function cronAllowed(request: Request) {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
}

export const appBase = () => process.env.BETTER_AUTH_URL?.replace(/\/$/, "") ?? "https://notrude.vercel.app";
