import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

// Course research (education version): start it, or see how far it is and what the last one found.
export const studyResearch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ start: z.record(z.unknown()).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    try {
      const s = await import('./study-research.server');
      if (data.start) {
        const input = s.ResearchInput.safeParse(data.start);
        if (!input.success) return { ok: false as const, error: 'Fill in what to study and your citizenship, and tick at least one type.' };
        await (await import('./demo.server')).allowDemo('research');
        await s.saveAbout(context.userId, { citizenship: input.data.citizenship });
        s.startResearch(context.userId, input.data);
      }
      return { ok: true as const, ...(await s.researchStatus(context.userId)) };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });
