// The one list of sectors, used everywhere: Discover's tickboxes and Sources pop-ups, Shortlist tags and filter, the
// Search terms table and every source read. Firms and sources store the key; people see the label (Shortlist tags
// are labels). Add or rename a sector here only; nothing else keeps its own list.
// In the education version the categories are types of opportunity (EDU_TYPES), and this list becomes the subjects.
import { isEdu } from './variant.ts';

export const SUBJECT_LIST = [
  { key: 'engineering', label: 'Civil & structural engineering design', aliases: ['engineering'] },
  { key: 'architecture', label: 'Architecture', aliases: [] },
  { key: 'planning', label: 'Town/urban planning & landscape architecture', aliases: ['town/urban planning', 'landscape architecture', 'planning'] },
  { key: 'surveying', label: 'Testing, surveying & other technical', aliases: [] },
  { key: 'surveyor', label: 'Surveyors', aliases: ['surveyor'] },
  { key: 'civil_contractor', label: 'Civil engineering contractors', aliases: [] },
  { key: 'builder', label: 'Building & specialist contractors', aliases: [] },
  { key: 'conservation', label: 'Conservation', aliases: [] },
  { key: 'forestry', label: 'Forestry', aliases: [] },
  { key: 'humanitarian', label: 'Humanitarian & development', aliases: ['humanitarian'] },
  { key: 'gis', label: 'GIS, LiDAR & geospatial survey', aliases: ['gis & lidar', 'gis', 'lidar'] },
  { key: 'misc', label: 'Miscellaneous', aliases: ['misc'] },
] as const;

/** Education version: what is on offer. Each source belongs to one type; its subject is a second filter. */
export const EDU_TYPES = [
  { key: 'masters', label: "Master's degrees", aliases: ['masters', 'master', 'msc', 'ma', 'meng'] },
  { key: 'phd', label: 'PhD & research', aliases: ['phd', 'doctorate', 'research'] },
  { key: 'short', label: 'Short courses & certificates', aliases: ['course', 'courses', 'short courses', 'cpd', 'certificate'] },
  { key: 'grant', label: 'Grants & scholarships', aliases: ['grant', 'grants', 'scholarship', 'scholarships', 'funding', 'bursary'] },
] as const;

export type SubjectKey = (typeof SUBJECT_LIST)[number]['key'];
export type SectorKey = SubjectKey | (typeof EDU_TYPES)[number]['key'];
export const SECTOR_LIST: readonly { key: SectorKey; label: string; aliases: readonly string[] }[] = isEdu ? EDU_TYPES : SUBJECT_LIST;
/** Where a row without a (known) sector goes, and where an added firm with no tag goes. */
export const DEFAULT_SECTOR = SECTOR_LIST[0]!.key;
export const OTHER_SECTOR = SECTOR_LIST.at(-1)!.key;
export const SUBJECTS = Object.fromEntries(SUBJECT_LIST.map((s) => [s.key, s.label])) as Record<SubjectKey, string>;
export const SECTOR_KEYS = SECTOR_LIST.map((s) => s.key);
export const SECTORS = Object.fromEntries(SECTOR_LIST.map((s) => [s.key, s.label])) as Record<SectorKey, string>;
export const isSectorKey = (k: string): k is SectorKey => (SECTOR_KEYS as string[]).includes(k);

/** The sector a key, label or older tag name refers to ("Engineering", "GIS & LiDAR", "Surveyors", "planning"...), else null. */
export function sectorKeyOf(text: string): SectorKey | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  const hit = SECTOR_LIST.find((s) => s.key === t || s.label.toLowerCase() === t || s.aliases.includes(t));
  return hit ? hit.key : null;
}
