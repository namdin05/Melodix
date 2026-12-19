import { z } from "zod";

const uuid = z.uuid();
const displayName = z.string().trim().min(1).max(40);
const roomCode = z.string().trim().toUpperCase().regex(/^[A-HJ-NP-Z2-9]{6}$/, "Room code must be 6 letters/digits");
const positiveId = z.union([z.string(), z.number()]).transform(String).pipe(z.string().regex(/^[1-9]\d*$/, "ID must be a positive integer"));

export const roomCreateSchema = z.object({ name: z.string().trim().min(1).max(80), displayName }).strict();
export const roomJoinSchema = z.object({ code: roomCode, displayName }).strict();
export const roomCodeParamsSchema = z.object({ code: roomCode });
export const roomIdParamsSchema = z.object({ roomId: uuid });
export const queueItemParamsSchema = z.object({ roomId: uuid, itemId: uuid });
export const enqueueSchema = z.object({ songId: positiveId, singerName: displayName.optional() }).strict();
export const queueMoveSchema = z.object({ position: z.number().int().min(1).max(10_000) }).strict();
export const advanceSchema = z.object({
  fromItemId: uuid.nullable().optional(),
  skip: z.boolean().optional()
}).strict().default({});

const unit = z.number().min(0).max(1);
export const performanceCreateSchema = z.object({
  songId: positiveId,
  roomId: uuid.nullable().optional(),
  score: z.number().int().min(0).max(100),
  scoreBreakdown: z.object({ coverage: unit, stability: unit, timing: unit, voicedRatio: unit }).strict(),
  durationMs: z.number().int().min(0).max(1_800_000),
  withRecording: z.boolean(),
  recordingMimeType: z.enum(["audio/webm", "audio/ogg", "audio/mp4", "audio/m4a", "audio/x-m4a", "audio/aac", "audio/mpeg", "audio/wav"]).optional()
}).strict();
export const performanceListQuerySchema = z.object({
  page: z.coerce.number().int().positive().max(100_000).default(1),
  limit: z.coerce.number().int().positive().max(50).default(20)
});
export const performanceIdParamsSchema = z.object({ id: uuid });

export const lyricsLookupQuerySchema = z.object({
  title: z.string().trim().min(1).max(200),
  artist: z.string().trim().max(200).default(""),
  duration: z.coerce.number().int().positive().max(3600).optional()
});
