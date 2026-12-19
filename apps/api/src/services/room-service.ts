import type { RoomRepository } from "../repositories/room-repository.js";
import type { QueueItemDto, RoomStateDto } from "../types/karaoke.js";
import { AppError } from "../utils/app-error.js";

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
