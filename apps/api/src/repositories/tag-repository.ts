import type { SupabaseClient } from "@supabase/supabase-js";
import type { TagDto } from "../types/songs.js";
import { throwDatabaseError } from "../utils/supabase-error.js";
import { mapTag } from "./mappers.js";

export class TagRepository {
  constructor(private readonly db: SupabaseClient) {}

  async list(): Promise<TagDto[]> {
    const result = await this.db.from("tags").select("id,name").order("name");
    throwDatabaseError(result.error, "Unable to load tags");
    return (result.data ?? []).map(mapTag);
  }

  async create(name: string): Promise<TagDto> {
    const result = await this.db.from("tags").insert({ name }).select("id,name").single();
    throwDatabaseError(result.error, "Unable to create tag");
    return mapTag(result.data);
  }

  async update(id: string, name: string): Promise<TagDto | null> {
    const result = await this.db.from("tags").update({ name }).eq("id", id).select("id,name").maybeSingle();
    throwDatabaseError(result.error, "Unable to update tag");
    return result.data ? mapTag(result.data) : null;
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.db.from("tags").delete().eq("id", id).select("id").maybeSingle();
    throwDatabaseError(result.error, "Unable to delete tag");
    return Boolean(result.data);
  }
}
