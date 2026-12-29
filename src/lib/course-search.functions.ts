import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

// Course search (education version), see course-search.ts. Both use the small model once.
export const planCourseSearch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().trim().min(2).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    try {
      return { ok: true as const, ...(await (await import('./course-search.server')).planSearches(context.userId, data.text)) };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });
export const saveFoundCourse = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().trim().min(5).max(12000) }).parse(d))
  .handler(async ({ data, context }) => {
    try {
      return { ok: true as const, courses: await (await import('./course-search.server')).saveCourses(context.userId, data.text) };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });
/** The overview of the last AI research, from before the search replaced it. */
export const lastResearch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => (await import('./study-research.server')).lastResearch(context.userId));
