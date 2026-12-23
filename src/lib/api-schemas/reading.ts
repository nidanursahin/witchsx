import { z } from "zod/v4";

export const Reading = z.object({
  id: z.uuid(),
  kind: z.string(),
  question: z.string().nullable(),
  content: z.string(),
  // True when this was a short free answer and the detailed reading needs PRO.
  short: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
  followups: z.array(z.object({
    id: z.uuid(),
    question: z.string(),
    answer: z.string().nullable(),
    createdAt: z.iso.datetime({ offset: true }),
  })).default([]),
  followupsRemaining: z.number().int().min(0).max(3).default(3),
  canFollowup: z.boolean().default(false),
});

export const toReading = (row: { id: string; kind: string; question: string | null; content: string; tier: string; created_at: string }) => ({
  id: row.id,
  kind: row.kind,
  question: row.question,
  content: row.content,
  short: row.tier === "free" && ["tarot", "katina"].includes(row.kind),
  canFollowup: row.tier === "pro",
  createdAt: new Date(row.created_at).toISOString(),
});
