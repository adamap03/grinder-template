import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { FEE_FILTERS } from './course-search';

// Course search (education version), see course-search.ts.
const Basis = z.enum(['eu', 'noneu', 'unknown']);
const failed = (e: unknown) => ({ ok: false as const, error: (e as Error).message });

/** Plain words into search words, with the small model. */
export const planCourseSearch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().trim().min(2).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    try { return { ok: true as const, ...(await (await import('./course-search.server')).planSearches(context.userId, data.text)) }; } catch (e) { return failed(e); }
  });
export const runCourseSearch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ q: z.string().trim().min(2).max(500), fee: z.enum(FEE_FILTERS), basis: Basis, page: z.number().int().min(1).max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    try { return { ok: true as const, ...(await (await import('./course-search.server')).searchCourses(context.userId, { q: data.q, fee: data.fee }, data.basis, data.page)) }; } catch (e) { return failed(e); }
  });
export const shortlistFound = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().regex(/^\d{1,12}$/), basis: Basis }).parse(d))
  .handler(async ({ data, context }) => {
    try { return { ok: true as const, ...(await (await import('./course-search.server')).shortlistCourse(context.userId, data.id, data.basis)) }; } catch (e) { return failed(e); }
  });
/** The university's own page of a shortlisted course, with the small model (about half a minute). */
export const readCoursePage = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ number: z.string().min(1).max(200), basis: Basis }).parse(d))
  .handler(async ({ data, context }) => {
    try { return { ok: true as const, ...(await (await import('./course-search.server')).readOwnPage(context.userId, data.number, data.basis)) }; } catch (e) { return failed(e); }
  });
/** The overview of the last AI research, from before the search replaced it. */
export const lastResearch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => (await import('./study-research.server')).lastResearch(context.userId));
