import type { SupabaseClient } from "@supabase/supabase-js";
import { throwDatabaseError } from "../utils/supabase-error.js";
import { mapSong } from "./mappers.js";

export class AdminRepository {
  constructor(private readonly db: SupabaseClient) {}

  async dashboard(): Promise<Record<string, unknown>> {
    const [songs, tags, recent] = await Promise.all([
      this.db.from("songs").select("id", { count: "exact", head: true }),
      this.db.from("tags").select("id", { count: "exact", head: true }),
      this.db
        .from("songs")
        .select("id,title,artist,genre,language,default_key,difficulty,youtube_url,created_at,updated_at,song_tags(tags(id,name))")
        .order("created_at", { ascending: false })
        .limit(5)
    ]);
    throwDatabaseError(songs.error, "Unable to load song count");
    throwDatabaseError(tags.error, "Unable to load tag count");
    throwDatabaseError(recent.error, "Unable to load recent songs");
    return {
      totalSongs: songs.count ?? 0,
      totalTags: tags.count ?? 0,
      recentlyAdded: (recent.data ?? []).map(mapSong)
    };
  }
}
