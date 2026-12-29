import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { isEdu } from './variant.ts';

const id = z.string().min(1).max(60);

/** Education: brings the Application tracker and the Shortlist in line (runs when either page opens). */
export const syncShortlist = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => (isEdu ? (await import('./app-link.server')).syncApplications(context.userId) : { changed: 0 }));

/** Education: `course` links the row to that shortlisted course (application null = add a new row for it); without
 *  `course`, the row's own course is put on the Shortlist first. */
export const joinShortlist = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.union([z.object({ application: id.nullable(), course: id }), z.object({ application: id })]).parse(d))
  .handler(async ({ data, context }) => {
    try {
      if (!isEdu) throw new Error('Only in the education version.');
      const m = await import('./app-link.server');
      return { ok: true as const, app: 'course' in data ? await m.linkApplication(context.userId, data.application, data.course) : await m.shortlistApplication(context.userId, data.application) };
    } catch (e) { return { ok: false as const, error: (e as Error).message }; }
  });
