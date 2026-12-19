import type { RoomRepository } from "../repositories/room-repository.js";
import type { QueueItemDto, RoomStateDto, RoomSummaryDto } from "../types/karaoke.js";
import { AppError } from "../utils/app-error.js";

/** How many rooms "Your rooms" lists. Matches MY_ROOMS_LIMIT in @melodix/shared. */
export const MY_ROOMS_LIMIT = 20;

export class RoomService {
  constructor(private readonly rooms: RoomRepository, private readonly userId: string) {}

  async create(name: string, displayName: string): Promise<RoomStateDto> {
    const room = await this.rooms.create(name, displayName);
    return this.state(room.code);
  }

  async join(code: string, displayName: string): Promise<RoomStateDto> {
    const room = await this.rooms.join(code, displayName);
    return this.state(room.code);
  }

  /** The caller's rooms: open rooms first, then by when they joined, latest first. */
  async mine(): Promise<RoomSummaryDto[]> {
    const memberships = await this.rooms.memberships(this.userId, MY_ROOMS_LIMIT);
    const items = await this.rooms.activeItems(memberships.filter((m) => m.room.status === "open").map((m) => m.room.id));
    const summaries = memberships.map(({ room, me, memberCount }): RoomSummaryDto => {
      const queue = room.status === "open" ? items.filter((i) => i.roomId === room.id) : [];
      return {
        room,
        me,
        memberCount,
        queuedCount: queue.filter((i) => i.status === "queued").length,
        nowPlaying: queue.find((i) => i.status === "playing") ?? null
      };
    });
    return summaries.sort((a, b) => Number(b.room.status === "open") - Number(a.room.status === "open"));
  }

  async state(code: string): Promise<RoomStateDto> {
    const room = await this.rooms.findByCode(code);
    if (!room) throw new AppError(404, "ROOM_NOT_FOUND", "Room not found or you have not joined it");
    const [members, queue] = await Promise.all([this.rooms.members(room.id), this.rooms.activeQueue(room.id)]);
    const me = members.find((m) => m.userId === this.userId);
    if (!me) throw new AppError(404, "ROOM_NOT_FOUND", "Room not found or you have not joined it");
    return { room, me, members, queue };
  }

  async enqueue(roomId: string, songId: string, singerName: string | undefined): Promise<QueueItemDto> {
    let name = singerName;
    if (!name) {
      const members = await this.rooms.members(roomId);
      name = members.find((m) => m.userId === this.userId)?.displayName;
      if (!name) throw new AppError(403, "FORBIDDEN", "Join the room first");
    }
    const id = await this.rooms.enqueue(roomId, songId, name);
    const item = await this.rooms.queueItem(id);
    if (!item) throw new AppError(500, "DATABASE_ERROR", "Queued item could not be loaded");
    return item;
  }

  async move(roomId: string, itemId: string, position: number): Promise<QueueItemDto[]> {
    await this.rooms.move(roomId, itemId, position);
    return this.rooms.activeQueue(roomId);
  }

  async remove(roomId: string, itemId: string): Promise<void> {
    const removed = await this.rooms.remove(roomId, itemId);
    if (!removed) {
      throw new AppError(404, "QUEUE_ITEM_NOT_FOUND", "Queue item not found, already playing, or not yours to remove");
    }
  }

  async advance(roomId: string, fromItemId: string | null, skip: boolean): Promise<QueueItemDto | null> {
    const id = await this.rooms.advance(roomId, fromItemId, skip);
    return id ? this.rooms.queueItem(id) : null;
  }

  close(roomId: string) {
    return this.rooms.close(roomId);
  }
}
