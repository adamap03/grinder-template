import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

/** Application tracker: emails that need an answer and changes made from emails; also closes overdue applications. */
export const mailOverview = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const m = await import('./mail.server');
    const closed = await m.closeUnanswered(context.userId);
    return { ...(await m.overview(context.userId)), closed };
  });

export const mailAct = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().max(500), action: z.enum(['undo', 'dismiss', 'apply']), application: z.string().max(60).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    try {
      await (await import('./mail.server')).act(context.userId, data.id, data.action, data.application);
      return { ok: true as const };
    } catch (e) { return { ok: false as const, error: (e as Error).message }; }
  });
