import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Where scripts/outlook-sync.ps1 hands over new emails (see src/lib/mail.server.ts). Off unless MAIL_SYNC_KEY is set.
const Body = z.object({
  mails: z.array(z.object({ id: z.string().min(1).max(500), from: z.string().max(300), address: z.string().max(320), subject: z.string().max(1000), body: z.string().max(12_000), received: z.string().datetime() })).max(100),
  dry: z.boolean(), done: z.boolean(),
});
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

async function owner(request: Request): Promise<string | Response> {
  const { clientKey, hit } = await import("@/lib/rate-limit");
  const { isMailKey } = await import("@/lib/mail-key.server");
  if (!isMailKey((request.headers.get("authorization") ?? "").replace(/^Bearer /, "")))
    return hit(`mail:${clientKey(request)}`, 20, 15 * 60_000) ? json({ error: "Not allowed." }, 401) : json({ error: "Too many attempts." }, 429);
  return (await (await import("@/lib/mail.server")).ownerId()) ?? json({ error: "No account yet: sign up in the app first." }, 409);
}

export const Route = createFileRoute("/api/mail")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const uid = await owner(request);
        if (uid instanceof Response) return uid;
        return json({ last: await (await import("@/lib/mail.server")).lastSync(uid) });
      },
      POST: async ({ request }) => {
        const uid = await owner(request);
        if (uid instanceof Response) return uid;
        const b = Body.safeParse(await request.json().catch(() => null));
        if (!b.success) return json({ error: "Invalid request" }, 400);
        try {
          const m = await import("@/lib/mail.server");
          const results = await m.ingest(uid, b.data.mails, b.data.dry);
          const unanswered = b.data.done && !b.data.dry ? await m.finishSync(uid) : [];
          return json({ results, unanswered: unanswered.length });
        } catch (e) {
          console.error("api/mail:", (e as Error).message);
          return json({ error: "The emails could not be processed. They will be tried again next time." }, 500);
        }
      },
    },
  },
});
