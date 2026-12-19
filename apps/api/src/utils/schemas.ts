import { z } from "zod";
import { canonicalYoutubeUrl, extractYoutubeVideoId } from "./youtube.js";

export const genres = ["Pop", "Ballad", "Rock", "R&B", "Rap", "Indie"] as const;
export const languages = ["Vietnamese", "English", "Korean", "Chinese", "Japanese", "Other"] as const;
export const songKeys = ["Original", "Male", "Female", "-1", "-2", "+1", "+2"] as const;
export const difficulties = ["easy", "medium", "hard"] as const;

export const idParamsSchema = z.object({
  id: z.string().regex(/^[1-9]\d*$/, "ID must be a positive integer")
});

export const songIdParamsSchema = z.object({
  songId: z.string().regex(/^[1-9]\d*$/, "Song ID must be a positive integer")
});

const listParam = (maxLength = 80) => z.preprocess((value) => {
  if (value === undefined || value === null || value === "") return undefined;
  const values = Array.isArray(value) ? value : [value];
  return values.flatMap((item) => String(item).split(",")).map((item) => item.trim()).filter(Boolean);
}, z.array(z.string().min(1).max(maxLength)).max(20).optional());

const booleanParam = z.preprocess((value) => {
  if (value === undefined || value === "") return undefined;
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return value;
}, z.boolean().optional());

const baseSearchShape = {
  q: z.string().trim().max(200).optional(),
  genre: listParam(),
  language: listParam(),
  difficulty: listParam(),
  tags: listParam(),
  playable: booleanParam,
  page: z.coerce.number().int().positive().max(100_000).default(1),
  limit: z.coerce.number().int().positive().max(100).default(20)
};

export const catalogQuerySchema = z.object({
  ...baseSearchShape,
  sort: z.enum(["recently_added", "name_asc", "artist_asc"]).default("recently_added")
}).transform((value) => ({
  q: value.q,
  genres: value.genre,
  languages: value.language,
  difficulties: value.difficulty,
  tags: value.tags,
  playable: value.playable,
  sort: value.sort,
  page: value.page,
  limit: value.limit
}));

export const libraryQuerySchema = z.object({
  ...baseSearchShape,
  key: listParam(),
  favorite: booleanParam,
  sort: z.enum([
    "recently_added", "name_asc", "artist_asc", "most_sung", "recently_sung", "favorites_first"
  ]).default("recently_added")
}).transform((value) => ({
  q: value.q,
  genres: value.genre,
  languages: value.language,
  difficulties: value.difficulty,
  tags: value.tags,
  keys: value.key,
  favorite: value.favorite,
  playable: value.playable,
  sort: value.sort,
  page: value.page,
  limit: value.limit
}));

// Accepts any common YouTube link (or a bare video id) and stores a canonical watch URL.
const optionalYoutubeUrl = z.string().trim().max(500).optional().nullable().transform((value, ctx) => {
  if (!value) return null;
  const id = extractYoutubeVideoId(value);
  if (!id) {
    ctx.addIssue({ code: "custom", message: "Must be a YouTube video link" });
    return z.NEVER;
  }
  return canonicalYoutubeUrl(id);
});

const optionalLrc = z.string().max(100_000).optional().nullable()
  .transform((value) => (value && value.trim() ? value.replace(/\r\n/g, "\n").trim() : null));

export const songCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  artist: z.string().trim().min(1).max(200),
  genre: z.enum(genres).optional().nullable(),
  language: z.enum(languages).optional().nullable(),
  defaultKey: z.enum(songKeys).optional().nullable(),
  difficulty: z.enum(difficulties).optional().nullable(),
  youtubeUrl: optionalYoutubeUrl,
  lyricsLrc: optionalLrc,
  lyricsOffsetMs: z.number().int().min(-30_000).max(30_000).optional(),
  tagIds: z.array(z.string().regex(/^[1-9]\d*$/)).max(30).default([])
}).strict();

export const songUpdateSchema = songCreateSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "At least one field is required"
);

export const libraryUpdateSchema = z.object({
  favorite: z.boolean().optional(),
  preferredKey: z.enum(songKeys).optional().nullable(),
  personalNote: z.string().trim().max(2000).optional().nullable()
}).strict().refine((value) => Object.keys(value).length > 0, "At least one field is required");

export const tagCreateSchema = z.object({
  name: z.string().trim().min(1).max(80)
}).strict();

export const tagUpdateSchema = tagCreateSchema;
