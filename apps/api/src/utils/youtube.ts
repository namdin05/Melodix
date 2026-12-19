// Mirrors packages/shared/src/youtube.ts (kept separate so the compiled API has no
// runtime dependency on TypeScript sources). tests/contracts.test.ts checks they agree.
const ID = /^[A-Za-z0-9_-]{11}$/;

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

/** Canonical watch URL stored in the database, so the SQL extractor always agrees. */
export const canonicalYoutubeUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
