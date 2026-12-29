// Same columns and order as the Notion "Applications" database (copied from the Job Tracker).
export type App = { id: string; Company: string; Position: string | null; Location: string; date: string | null; 'Closing Date': string | null; Status: string | null; 'Salary Range': string; 'Link(s)': string; 'Interview Date': string | null; Received: string | null; letter_id?: string | null; shortlist_id?: string | null; notes?: string | null };
export type LetterOption = { id: string; name: string; kind: string | null };
export type CourseOption = { id: string; name: string; provider: string };
export const STATUSES = ['Applying', 'Applied', 'Interviewing', 'No Response', 'Accepted', 'Rejected', 'Rejected (unanswered)', 'Pass'];
