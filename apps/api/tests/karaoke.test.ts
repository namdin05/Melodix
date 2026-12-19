import type { RequestHandler } from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { lookupLyrics } from "../src/services/lyrics-service.js";
import { MY_ROOMS_LIMIT } from "../src/services/room-service.js";

const ROOM_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "22222222-2222-4222-8222-222222222222";
const OLD_ROOM_ID = "33333333-3333-4333-8333-333333333333";

type RpcResult = { data: unknown; error: { code: string; message: string } | null };

/** Minimal stand-in for the request-scoped Supabase client. */
function fakeDb(options: { rpc?: (fn: string, args: Record<string, unknown>) => RpcResult; tables?: Record<string, unknown[]> } = {}) {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  /** Every query-builder call, so tests can check filters. The fake itself ignores them. */
  const queries: Array<{ table: string; method: string; args: unknown[] }> = [];
  const query = (table: string, rows: unknown[]) => {
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "order", "range", "limit", "insert", "delete"]) {
      builder[method] = (...args: unknown[]) => {
        queries.push({ table, method, args });
        return builder;
      };
    }
    builder.maybeSingle = async () => ({ data: rows[0] ?? null, error: null });
    builder.single = async () => ({ data: rows[0] ?? null, error: null });
    builder.then = (resolve: (v: unknown) => void) => resolve({ data: rows, error: null, count: rows.length });
    return builder;
  };
  return {
    calls,
    queries,
    db: {
      rpc: async (fn: string, args: Record<string, unknown>) => {
        calls.push({ fn, args });
        return options.rpc?.(fn, args) ?? { data: null, error: null };
      },
      from: (table: string) => query(table, options.tables?.[table] ?? []),
      storage: {
        from: () => ({
          createSignedUploadUrl: async (path: string) => ({ data: { path, signedUrl: `https://storage.test/${path}?token=t`, token: "t" }, error: null })
        })
      }
    }
  };
}

function authAs(db: unknown, id = "user-a"): RequestHandler {
  return (req, _res, next) => {
    req.auth = { accessToken: "t", db: db as never, user: { id, email: null, displayName: "Lan", role: "user", isAnonymous: true } };
    next();
  };
}

describe("rooms API", () => {
  it("validates room codes and ids before touching the database", async () => {
    const { db, calls } = fakeDb();
    const app = createApp({ authMiddleware: authAs(db) });
    expect((await request(app).post("/api/rooms/join").send({ code: "abc", displayName: "Lan" })).status).toBe(400);
    expect((await request(app).post("/api/rooms/join").send({ code: "ABCDE0", displayName: "Lan" })).status).toBe(400); // 0 is ambiguous
    expect((await request(app).post("/api/rooms/not-a-uuid/queue").send({ songId: "1" })).status).toBe(400);
    expect((await request(app).patch(`/api/rooms/${ROOM_ID}/queue/${ITEM_ID}`).send({ position: 0 })).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("normalises the join code and returns room state", async () => {
    const room = { id: ROOM_ID, code: "ABCDEF", name: "Party", host_id: "host", status: "open", now_playing_item_id: null, created_at: "2026-01-01" };
    const { db, calls } = fakeDb({
      rpc: () => ({ data: room, error: null }),
      tables: {
        rooms: [room],
        room_members: [{ room_id: ROOM_ID, user_id: "user-a", display_name: "Lan", role: "guest", joined_at: "2026-01-01" }],
        queue_items: []
      }
    });
    const response = await request(createApp({ authMiddleware: authAs(db) })).post("/api/rooms/join").send({ code: "abcdef", displayName: " Lan " });
    expect(response.status).toBe(200);
    expect(calls[0]).toEqual({ fn: "join_room", args: { p_code: "ABCDEF", p_display_name: "Lan" } });
    expect(response.body.data.me.role).toBe("guest");
    expect(response.body.data.room.code).toBe("ABCDEF");
  });

  it("maps RPC permission errors to 403 with the database message", async () => {
    const { db } = fakeDb({ rpc: () => ({ data: null, error: { code: "42501", message: "Only the host can control playback" } }) });
    const response = await request(createApp({ authMiddleware: authAs(db) })).post(`/api/rooms/${ROOM_ID}/advance`);
    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe("Only the host can control playback");
  });

  it("maps queue limits to 409", async () => {
    const { db } = fakeDb({ rpc: () => ({ data: null, error: { code: "P0001", message: "You already have 10 songs in the queue" } }) });
    const response = await request(createApp({ authMiddleware: authAs(db) })).post(`/api/rooms/${ROOM_ID}/queue`).send({ songId: 3, singerName: "Lan" });
    expect(response.status).toBe(409);
  });

  it("lists the caller's rooms with counts and what is playing, open rooms first", async () => {
    const song = (id: number, title: string) => ({ id, title, artist: "Artist", youtube_video_id: "dQw4w9WgXcQ", has_synced_lyrics: true });
    const item = (id: string, status: string, position: number) => ({
      id, room_id: ROOM_ID, song_id: position, requested_by: "host", singer_name: "Bảo", position, status, created_at: "2026-01-02", songs: song(position, `Song ${position}`)
    });
    const openRoom = {
      id: ROOM_ID, code: "ABCDEF", name: "Party", host_id: "host", status: "open", now_playing_item_id: ITEM_ID,
      created_at: "2026-01-02", closed_at: null, room_members: [{ count: 3 }]
    };
    const oldRoom = {
      id: OLD_ROOM_ID, code: "GHJKLM", name: "Last week", host_id: "user-a", status: "closed", now_playing_item_id: null,
      created_at: "2026-01-01", closed_at: "2026-01-01T23:00:00Z", room_members: [{ count: 2 }]
    };
    const { db, queries } = fakeDb({
      tables: {
        // Newest membership first, as the query orders them: the closed room was joined later.
        room_members: [
          { room_id: OLD_ROOM_ID, user_id: "user-a", display_name: "Lan", role: "host", joined_at: "2026-01-03", rooms: oldRoom },
          { room_id: ROOM_ID, user_id: "user-a", display_name: "Lan", role: "guest", joined_at: "2026-01-02", rooms: [openRoom] }
        ],
        queue_items: [item(ITEM_ID, "playing", 1), item("q2", "queued", 2), item("q3", "queued", 3)]
      }
    });
    const response = await request(createApp({ authMiddleware: authAs(db) })).get("/api/rooms");
    expect(response.status).toBe(200);
    const [first, second] = response.body.data;
    expect(first).toMatchObject({
      room: { code: "ABCDEF", status: "open", closedAt: null },
      me: { role: "guest", displayName: "Lan" },
      memberCount: 3,
      queuedCount: 2,
      nowPlaying: { id: ITEM_ID, singerName: "Bảo", song: { title: "Song 1" } }
    });
    expect(second).toMatchObject({
      room: { code: "GHJKLM", status: "closed", closedAt: "2026-01-01T23:00:00Z" },
      me: { role: "host" },
      memberCount: 2,
      queuedCount: 0,
      nowPlaying: null
    });
    // Only the caller's memberships, capped, and queues only for open rooms.
    expect(queries).toContainEqual({ table: "room_members", method: "eq", args: ["user_id", "user-a"] });
    expect(queries).toContainEqual({ table: "room_members", method: "limit", args: [MY_ROOMS_LIMIT] });
    expect(queries).toContainEqual({ table: "queue_items", method: "in", args: ["room_id", [ROOM_ID]] });
  });

  it("returns an empty list without loading queues when the caller has no rooms", async () => {
    const { db, queries } = fakeDb({ tables: { room_members: [] } });
    const response = await request(createApp({ authMiddleware: authAs(db) })).get("/api/rooms");
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(queries.some((q) => q.table === "queue_items")).toBe(false);
  });

  it("returns 404 when a queue item cannot be removed", async () => {
    const { db } = fakeDb({ tables: { queue_items: [] } });
    const response = await request(createApp({ authMiddleware: authAs(db) })).delete(`/api/rooms/${ROOM_ID}/queue/${ITEM_ID}`);
    expect(response.status).toBe(404);
  });
});

describe("performances API", () => {
  const breakdown = { coverage: 0.9, stability: 0.8, timing: 0.7, voicedRatio: 0.6 };

  it("rejects out-of-range scores", async () => {
    const { db } = fakeDb();
    const response = await request(createApp({ authMiddleware: authAs(db) }))
      .post("/api/performances").send({ songId: "1", score: 120, scoreBreakdown: breakdown, durationMs: 1000, withRecording: false });
    expect(response.status).toBe(400);
  });

  it("creates a performance and a signed upload inside the user's folder", async () => {
    const row = { id: "p1", song_id: 1, room_id: null, score: 80, score_breakdown: breakdown, duration_ms: 1000, recording_path: "user-a/p1.webm", created_at: "x", songs: { id: 1, title: "T", artist: "A" } };
    const { db } = fakeDb({ tables: { performances: [row] } });
    const response = await request(createApp({ authMiddleware: authAs(db) }))
      .post("/api/performances").send({ songId: "1", score: 80, scoreBreakdown: breakdown, durationMs: 1000, withRecording: true, recordingMimeType: "audio/webm" });
    expect(response.status).toBe(201);
    expect(response.body.data.performance.score).toBe(80);
    expect(response.body.data.upload.path).toBe("user-a/p1.webm");
  });
});

describe("admin song payloads", () => {
  const adminAuth: RequestHandler = (req, _res, next) => {
    req.auth = { accessToken: "t", db: {} as never, user: { id: "a", email: "a@x.test", displayName: null, role: "admin", isAnonymous: false } };
    next();
  };
  it("rejects non-YouTube links and bad lyric offsets", async () => {
    const app = createApp({ authMiddleware: adminAuth });
    const bad = await request(app).post("/api/admin/songs").send({ title: "A", artist: "B", youtubeUrl: "https://vimeo.com/1" });
    expect(bad.status).toBe(400);
    const offset = await request(app).post("/api/admin/songs").send({ title: "A", artist: "B", lyricsOffsetMs: 999_999 });
    expect(offset.status).toBe(400);
  });
});

describe("lyrics lookup", () => {
  it("puts synced lyrics and the closest duration first", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([
      { id: 1, trackName: "A", artistName: "X", duration: 300, syncedLyrics: null, plainLyrics: "la" },
      { id: 2, trackName: "A", artistName: "X", duration: 250, syncedLyrics: "[00:01.00]la", plainLyrics: "la" },
      { id: 3, trackName: "A", artistName: "X", duration: 201, syncedLyrics: "[00:01.00]la", plainLyrics: "la" }
    ])));
    const result = await lookupLyrics({ title: "A", artist: "X", duration: 200 }, fetchMock as unknown as typeof fetch);
    expect(result.map((r) => r.id)).toEqual([3, 2, 1]);
    const firstCall = fetchMock.mock.calls[0] as unknown as [string];
    expect(firstCall[0]).toContain("track_name=A");
  });

  it("reports upstream failures as 502", async () => {
    const failing = (async () => new Response("", { status: 500 })) as unknown as typeof fetch;
    await expect(lookupLyrics({ title: "A", artist: "" }, failing)).rejects.toMatchObject({ status: 502 });
  });
});
