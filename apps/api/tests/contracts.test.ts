// Keeps the API's own DTOs in step with the contracts in @melodix/shared that the web and
// mobile clients consume. A mismatch fails `npm run typecheck`.
import { describe, expect, it } from "vitest";
import type * as Shared from "@melodix/shared/types";
import { MY_ROOMS_LIMIT as SHARED_MY_ROOMS_LIMIT } from "@melodix/shared/types";
import { extractYoutubeVideoId as sharedExtract } from "@melodix/shared/youtube";
import { MY_ROOMS_LIMIT } from "../src/services/room-service.js";
import type { LyricsLookupDto, PerformanceDto, QueueItemDto, RoomStateDto, RoomSummaryDto } from "../src/types/karaoke.js";
import type { LibrarySongDto, SongDetailDto, SongDto } from "../src/types/songs.js";
import type { RequestUser } from "../src/types/auth.js";
import { extractYoutubeVideoId } from "../src/utils/youtube.js";

type Assignable<From, To> = [From] extends [To] ? true : false;
const checks: Array<true> = [
  true as Assignable<SongDto, Shared.Song>,
  true as Assignable<SongDetailDto, Shared.SongDetail>,
  true as Assignable<LibrarySongDto, Shared.LibrarySong>,
  true as Assignable<RoomStateDto, Shared.RoomState>,
  true as Assignable<QueueItemDto, Shared.QueueItem>,
  true as Assignable<RoomSummaryDto, Shared.RoomSummary>,
  true as Assignable<PerformanceDto, Shared.Performance>,
  true as Assignable<LyricsLookupDto, Shared.LyricsLookupResult>,
  true as Assignable<RequestUser, Shared.Profile>
];

describe("shared contracts", () => {
  it("compile-time DTO checks are present", () => expect(checks.every(Boolean)).toBe(true));

  it("lists as many rooms as the clients expect", () => expect(MY_ROOMS_LIMIT).toBe(SHARED_MY_ROOMS_LIMIT));

  it.each([
    "https://www.youtube.com/watch?v=FN7ALfpGxiI&t=1", "https://youtu.be/FN7ALfpGxiI", "https://www.youtube.com/shorts/FN7ALfpGxiI",
    "https://m.youtube.com/watch?v=FN7ALfpGxiI", "FN7ALfpGxiI", "https://vimeo.com/1", "https://youtube.com/watch?v=bad", ""
  ])("API and shared YouTube parsers agree on %s", (url) => {
    expect(extractYoutubeVideoId(url)).toBe(sharedExtract(url));
  });
});
