// YouTube helpers. Self-contained: no imports.

const ID = /^[A-Za-z0-9_-]{11}$/;

/** Extracts the 11-character video id from common YouTube URL shapes, or returns null. */
export function extractYoutubeVideoId(input: string | null | undefined): string | null {
  if (!input) return null;
  const value = input.trim();
  if (ID.test(value)) return value;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^www\.|^m\.|^music\./, "");
  let candidate: string | null = null;

  if (host === "youtu.be") {
    candidate = url.pathname.split("/")[1] ?? null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") candidate = url.searchParams.get("v");
    else {
      const [, kind, id] = url.pathname.split("/");
      if (kind && ["embed", "shorts", "live", "v"].includes(kind)) candidate = id ?? null;
    }
  }
  return candidate && ID.test(candidate) ? candidate : null;
}

export const youtubeThumbnail = (videoId: string, quality: "default" | "mqdefault" | "hqdefault" | "maxresdefault" = "hqdefault") =>
  `https://i.ytimg.com/vi/${videoId}/${quality}.jpg`;

export const youtubeWatchUrl = (videoId: string) => `https://www.youtube.com/watch?v=${videoId}`;

/** Search link to help admins find a karaoke version of a song. */
export const youtubeKaraokeSearchUrl = (title: string, artist: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} ${artist} karaoke`)}`;

/** YouTube IFrame player states. */
export const YT_STATE = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } as const;
