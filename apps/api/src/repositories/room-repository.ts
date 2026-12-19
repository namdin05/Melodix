import type { SupabaseClient } from "@supabase/supabase-js";
import type { QueueItemDto, RoomDto, RoomMemberDto } from "../types/karaoke.js";
import { throwDatabaseError } from "../utils/supabase-error.js";

const QUEUE_COLUMNS = "id,room_id,song_id,requested_by,singer_name,position,status,created_at,songs(id,title,artist,youtube_video_id,has_synced_lyrics)";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
/** PostgREST embeds a to-one relation as an object, but some joins come back as a one-item array. */
const one = (v: unknown) => ((Array.isArray(v) ? v[0] : v) ?? null) as Row | null;

export interface Membership {
  room: RoomDto;
  me: RoomMemberDto;
  memberCount: number;
}

export function mapRoom(row: Row): RoomDto {
  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    hostId: String(row.host_id),
    status: row.status === "closed" ? "closed" : "open",
    nowPlayingItemId: str(row.now_playing_item_id),
    createdAt: String(row.created_at),
    closedAt: str(row.closed_at)
  };
}

export function mapMember(row: Row): RoomMemberDto {
  return {
    roomId: String(row.room_id),
    userId: String(row.user_id),
    displayName: String(row.display_name),
    role: row.role === "host" ? "host" : "guest",
    joinedAt: String(row.joined_at)
  };
}

export function mapQueueItem(row: Row): QueueItemDto {
  const song = (Array.isArray(row.songs) ? row.songs[0] : row.songs) as Row | null | undefined;
  return {
    id: String(row.id),
    roomId: String(row.room_id),
    songId: String(row.song_id),
    requestedBy: String(row.requested_by),
    singerName: String(row.singer_name),
    position: Number(row.position),
    status: String(row.status) as QueueItemDto["status"],
    createdAt: String(row.created_at),
    song: {
      id: String(song?.id ?? row.song_id),
      title: String(song?.title ?? ""),
      artist: String(song?.artist ?? ""),
      youtubeVideoId: str(song?.youtube_video_id),
      hasSyncedLyrics: Boolean(song?.has_synced_lyrics)
    }
  };
}

export class RoomRepository {
  constructor(private readonly db: SupabaseClient) {}

  async create(name: string, displayName: string): Promise<RoomDto> {
    const result = await this.db.rpc("create_room", { p_name: name, p_display_name: displayName });
    throwDatabaseError(result.error, "Unable to create room");
    return mapRoom(result.data as Row);
  }

  async join(code: string, displayName: string): Promise<RoomDto> {
    const result = await this.db.rpc("join_room", { p_code: code, p_display_name: displayName });
    throwDatabaseError(result.error, "Unable to join room");
    return mapRoom(result.data as Row);
  }

  /**
   * Rooms the caller has joined, latest first, each with its member count. RLS would also
   * return the other members of those rooms, so the caller's own rows are picked by user id.
   */
  async memberships(userId: string, limit: number): Promise<Membership[]> {
    const result = await this.db
      .from("room_members")
      .select("room_id,user_id,display_name,role,joined_at,rooms!inner(*,room_members(count))")
      .eq("user_id", userId)
      .order("joined_at", { ascending: false })
      .limit(limit);
    throwDatabaseError(result.error, "Unable to load your rooms");
    return ((result.data ?? []) as Row[]).flatMap((row) => {
      const room = one(row.rooms);
      if (!room) return [];
      return [{ room: mapRoom(room), me: mapMember(row), memberCount: Number(one(room.room_members)?.count ?? 0) }];
    });
  }

  /** Playing and queued items of several rooms at once, unordered. */
  async activeItems(roomIds: string[]): Promise<QueueItemDto[]> {
    if (roomIds.length === 0) return [];
    const result = await this.db.from("queue_items").select(QUEUE_COLUMNS).in("room_id", roomIds).in("status", ["playing", "queued"]);
    throwDatabaseError(result.error, "Unable to load queues");
    return ((result.data ?? []) as Row[]).map(mapQueueItem);
  }

  /** RLS hides rooms the caller has not joined, so null means "not found or not a member". */
  async findByCode(code: string): Promise<RoomDto | null> {
    const result = await this.db.from("rooms").select("*").eq("code", code).maybeSingle();
    throwDatabaseError(result.error, "Unable to load room");
    return result.data ? mapRoom(result.data as Row) : null;
  }

  async members(roomId: string): Promise<RoomMemberDto[]> {
    const result = await this.db.from("room_members").select("*").eq("room_id", roomId).order("joined_at");
    throwDatabaseError(result.error, "Unable to load room members");
    return ((result.data ?? []) as Row[]).map(mapMember);
  }

  /** The playing item followed by queued items in order. */
  async activeQueue(roomId: string): Promise<QueueItemDto[]> {
    const result = await this.db
      .from("queue_items")
      .select(QUEUE_COLUMNS)
      .eq("room_id", roomId)
      .in("status", ["playing", "queued"])
      .order("position")
      .order("created_at");
    throwDatabaseError(result.error, "Unable to load queue");
    const items = ((result.data ?? []) as Row[]).map(mapQueueItem);
    return [...items.filter((i) => i.status === "playing"), ...items.filter((i) => i.status === "queued")];
  }

  async queueItem(id: string): Promise<QueueItemDto | null> {
    const result = await this.db.from("queue_items").select(QUEUE_COLUMNS).eq("id", id).maybeSingle();
    throwDatabaseError(result.error, "Unable to load queue item");
    return result.data ? mapQueueItem(result.data as Row) : null;
  }

  async enqueue(roomId: string, songId: string, singerName: string): Promise<string> {
    const result = await this.db.rpc("enqueue_song", { p_room_id: roomId, p_song_id: songId, p_singer_name: singerName });
    throwDatabaseError(result.error, "Unable to add song to the queue");
    return String((result.data as Row).id);
  }

  async move(roomId: string, itemId: string, position: number): Promise<void> {
    const result = await this.db.rpc("reorder_queue", { p_room_id: roomId, p_item_id: itemId, p_new_index: position });
    throwDatabaseError(result.error, "Unable to reorder the queue");
  }

  /** Returns false when RLS prevented the delete (not yours, already playing, or missing). */
  async remove(roomId: string, itemId: string): Promise<boolean> {
    const result = await this.db.from("queue_items").delete().eq("room_id", roomId).eq("id", itemId).select("id").maybeSingle();
    throwDatabaseError(result.error, "Unable to remove queue item");
    return Boolean(result.data);
  }

  async advance(roomId: string, fromItemId: string | null, skip: boolean): Promise<string | null> {
    const result = await this.db.rpc("advance_queue", { p_room_id: roomId, p_from_item_id: fromItemId, p_skip: skip });
    throwDatabaseError(result.error, "Unable to advance the queue");
    const row = result.data as Row | null;
    return row && row.id ? String(row.id) : null;
  }

  async close(roomId: string): Promise<RoomDto> {
    const result = await this.db.rpc("close_room", { p_room_id: roomId });
    throwDatabaseError(result.error, "Unable to close room");
    return mapRoom(result.data as Row);
  }
}
