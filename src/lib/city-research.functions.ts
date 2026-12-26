import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { CRITERION_KEYS, type About } from './cities.ts';
import { CITY_KEYS, JOB_KIND_KEYS } from './city-score.ts';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const Ask = z.object({
  about: z.object({
    citizenship: z.string().trim().max(200), home: z.string().trim().max(200),
    weights: z.record(z.enum(CRITERION_KEYS as [string, ...string[]]), z.number().min(0).max(100)),
    compare: z.array(z.string().max(120)).max(8),
    city_weights: z.record(z.enum(CITY_KEYS as [string, ...string[]]), z.number().min(0).max(100)),
    stress: z.object({ loss: z.number().min(0).max(100), employers: z.number().int().min(1).max(50) }), test: z.boolean(),
    job_kinds: z.array(z.enum(JOB_KIND_KEYS as [string, ...string[]])).min(1),
  }).partial().optional(),
  start: z.array(z.string().max(120)).min(1).max(200).optional(),
  count: z.array(z.string().max(120)).min(1).max(200).optional(),
});

// Compare places (education version): every shortlisted city with what is known about it; saves the person's settings,
// starts research, or shows how far it is.
export const cityGuide = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => Ask.parse(d))
  .handler(async ({ data, context }) => {
    try {
      const c = await import('./city-research.server');
      const s = await import('./study-research.server');
      if (data.about) await s.saveAbout(context.userId, data.about as Partial<About>);
      if (data.start) {
        const a = await s.aboutOf(context.userId);
        if (a.citizenship.length < 2 || a.home.length < 2) return { ok: false as const, error: 'Fill in your citizenship and nearest airport under "About you" first: fees, rights and travel depend on them.' };
        await (await import('./demo.server')).allowDemo('research');
        await c.startCities(context.userId, data.start);
      }
      const n = await import('./city-count.server');
      if (data.count) {
        await (await import('./demo.server')).allowDemo('research');
        await n.startCount(context.userId, data.count);
      }
      return { ok: true as const, ...(await c.cityGuideOf(context.userId)), counting: n.countRun(context.userId) };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });
