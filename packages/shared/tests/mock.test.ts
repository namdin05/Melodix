import { ApiError } from "../src/api-client";
import { parseLrc } from "../src/lrc";
import { createMockBackend, DEMO_ROOM_CODE, DEMO_USERS, normalizeSearchText, type MockEvent, type MockStorage } from "../src/mock";

function memoryStorage(): MockStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); }
  };
}

/** One person on their own device: shared data, separate session. */
async function signedIn(user: keyof typeof DEMO_USERS = "admin", storage = memoryStorage()) {
  const backend = createMockBackend({ storage, sessionStorage: memoryStorage(), now: () => new Date("2026-12-19T12:00:00Z") });
  await backend.auth.signInAs(DEMO_USERS[user].id);
  return backend;
}

async function rejects(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error("Expected the call to fail");
}

describe("mock backend: auth", () => {
  it("requires a session like the real API", async () => {
    const backend = createMockBackend();
    expect((await rejects(backend.api.me())).status).toBe(401);
  });

  it("signs in demo accounts by email and registers new people", async () => {
    const backend = createMockBackend();
    const profile = await backend.auth.signIn("AN@melodix.demo", "anything");
    expect(profile).toMatchObject({ displayName: "An", role: "admin" });
    expect((await backend.api.me()).data.id).toBe(DEMO_USERS.admin.id);
    await expect(backend.auth.signIn("nobody@melodix.demo", "x")).rejects.toThrow("incorrect");

    const created = await backend.auth.register({ email: "new@example.test", password: "secret123", displayName: "Mai" });
    expect(created).toMatchObject({ role: "user", displayName: "Mai", isAnonymous: false });
    await expect(backend.auth.register({ email: "new@example.test", password: "x" })).rejects.toThrow("already exists");

    const guest = await backend.auth.signInAsGuest("Khách");
    expect(guest).toMatchObject({ email: null, isAnonymous: true, displayName: "Khách" });
    await backend.auth.signOut();
    expect(backend.auth.currentUser()).toBeNull();
  });
});

describe("mock backend: catalog and library", () => {
  it("searches without accents, tolerates typos and filters like the SQL search", async () => {
    const { api } = await signedIn();
    const all = await api.songs.catalog({});
    expect(all.meta.total).toBe(27);

    const accentless = await api.songs.catalog({ q: "noi nay" });
    expect(accentless.data[0]?.title).toBe("Nơi Này Có Anh");

    const typo = await api.songs.catalog({ q: "son tug" });
    expect(typo.data.length).toBeGreaterThan(0);
    expect(typo.data.every((s) => normalizeSearchText(s.artist).includes("son tung"))).toBe(true);

    const playable = await api.songs.catalog({ playable: true, limit: 100 });
    expect(playable.meta.total).toBe(8);
    expect(playable.data.every((s) => s.youtubeVideoId)).toBe(true);

    const duet = await api.songs.catalog({ tags: ["song ca"], language: "English" });
    expect(duet.data.map((s) => s.title).sort()).toEqual(["Perfect", "Shallow"]);

    const page = await api.songs.catalog({ sort: "name_asc", limit: 5, page: 2 });
    expect(page.meta).toEqual({ page: 2, limit: 5, total: 27, totalPages: 6 });
    const names = (await api.songs.catalog({ sort: "name_asc", limit: 100 })).data.map((s) => s.title);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "vi", { sensitivity: "base" })));
  });

  it("serves demo lyrics that are labelled as such", async () => {
    const { api } = await signedIn();
    const id = (await api.songs.catalog({ q: "Nàng Thơ" })).data[0]!.id;
    const song = (await api.songs.detail(id)).data;
    expect(song.hasSyncedLyrics).toBe(true);
    const { lines } = parseLrc(song.lyricsLrc);
    expect(lines[0]?.text).toContain("demo");
    expect((await rejects(api.songs.detail("999"))).code).toBe("SONG_NOT_FOUND");
  });

  it("keeps personal library data per person", async () => {
    const storage = memoryStorage();
    const { api } = await signedIn("admin", storage);
    const mine = await api.library.list({ sort: "most_sung" });
    expect(mine.meta.total).toBe(8);
    expect(mine.data[0]?.title).toBe("Nơi Này Có Anh");
    expect((await api.library.list({ favorite: true })).meta.total).toBe(4);

    const counting = (await api.songs.catalog({ q: "counting stars" })).data[0]!;
    expect(counting.inLibrary).toBe(false);
    await api.library.add(counting.id);
    await api.library.update(counting.id, { favorite: true, preferredKey: "-1", personalNote: "  Thử tông thấp  " });
    const sung = (await api.library.markSung(counting.id)).data as { timesSung: number; personalNote: string };
    expect(sung).toMatchObject({ timesSung: 1, personalNote: "Thử tông thấp" });
    expect((await api.songs.detail(counting.id)).data.inLibrary).toBe(true);
    expect((await rejects(api.library.update(counting.id, { preferredKey: "+5" }))).status).toBe(400);

    const lan = await signedIn("lan", storage);
    expect((await lan.api.library.list({})).meta.total).toBe(4);
  });
});

describe("mock backend: admin", () => {
  it("is admin-only and validates songs like the API", async () => {
    const storage = memoryStorage();
    const lan = await signedIn("lan", storage);
    expect((await rejects(lan.api.admin.dashboard())).status).toBe(403);

    const { api } = await signedIn("admin", storage);
    const created = (await api.admin.createSong({
      title: "  Bài Mới  ", artist: "Ca sĩ", genre: "Pop", language: "Vietnamese", defaultKey: null,
      difficulty: "easy", youtubeUrl: "https://youtu.be/FN7ALfpGxiI?si=x", lyricsLrc: null, lyricsOffsetMs: 0, tagIds: ["1"]
    })).data;
    expect(created).toMatchObject({
      title: "Bài Mới", youtubeUrl: "https://www.youtube.com/watch?v=FN7ALfpGxiI", youtubeVideoId: "FN7ALfpGxiI"
    });
    expect((await api.admin.dashboard()).data.recentlyAdded[0]?.id).toBe(created.id);

    const bad = await rejects(api.admin.updateSong(created.id, { youtubeUrl: "https://www.youtube.com/playlist?list=PL1" }));
    expect(bad).toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
    expect(bad.details).toEqual([{ path: "body.youtubeUrl", message: "Must be a YouTube video link" }]);

    expect((await rejects(api.admin.createTag("de HAT"))).status).toBe(409);
    const results = (await api.admin.lookupLyrics({ title: "Yellow", artist: "Coldplay" })).data;
    expect(results[0]?.syncedLyrics).toContain("demo");
  });
});

describe("mock backend: rooms", () => {
  it("follows the queue rules of the SQL functions", async () => {
    const storage = memoryStorage();
    const host = await signedIn("admin", storage);
    const state = (await host.api.rooms.state(DEMO_ROOM_CODE.toLowerCase())).data;
    expect(state.me.role).toBe("host");
    expect(state.queue[0]?.status).toBe("playing");
    expect(state.queue.slice(1).map((q) => q.position)).toEqual([...state.queue.slice(1).map((q) => q.position)].sort((a, b) => a - b));
    const roomId = state.room.id;
    const playing = state.queue[0]!;

    // Guests cannot control playback or reorder.
    const thao = await signedIn("thao", storage);
    expect((await rejects(thao.api.rooms.advance(roomId))).status).toBe(403);
    expect((await rejects(thao.api.rooms.move(roomId, state.queue[1]!.id, 1))).status).toBe(403);
    // A guest removes only their own queued song.
    const thaoItem = state.queue.find((q) => q.requestedBy === DEMO_USERS.thao.id)!;
    const hostItem = state.queue.find((q) => q.requestedBy === DEMO_USERS.admin.id && q.status === "queued")!;
    expect((await rejects(thao.api.rooms.remove(roomId, hostItem.id))).code).toBe("QUEUE_ITEM_NOT_FOUND");
    await thao.api.rooms.remove(roomId, thaoItem.id);

    // Only playable songs, at most 10 queued per guest.
    const unplayable = (await thao.api.songs.catalog({ q: "Hello", language: "English" })).data[0]!;
    expect((await rejects(thao.api.rooms.enqueue(roomId, { songId: unplayable.id }))).message).toBe("Song is not available for karaoke");
    const playable = (await thao.api.songs.catalog({ playable: true })).data[0]!;
    for (let i = 0; i < 10; i++) await thao.api.rooms.enqueue(roomId, { songId: playable.id });
    expect((await rejects(thao.api.rooms.enqueue(roomId, { songId: playable.id }))).status).toBe(409);

    // Host: stale advance changes nothing, a real advance starts the next song.
    const stale = (await host.api.rooms.advance(roomId, { fromItemId: hostItem.id })).data;
    expect(stale?.id).toBe(playing.id);
    const next = (await host.api.rooms.advance(roomId, { fromItemId: playing.id, skip: true })).data;
    expect(next?.status).toBe("playing");
    expect(next?.id).not.toBe(playing.id);

    // Host moves the last queued song to the front.
    const queued = (await host.api.rooms.state(DEMO_ROOM_CODE)).data.queue.filter((q) => q.status === "queued");
    const moved = (await host.api.rooms.move(roomId, queued[queued.length - 1]!.id, 1)).data;
    expect(moved[0]?.id).toBe(queued[queued.length - 1]!.id);

    // Closing ends the queue; nobody can join a closed room.
    await host.api.rooms.close(roomId);
    expect((await host.api.rooms.state(DEMO_ROOM_CODE)).data.queue).toEqual([]);
    const lan = await signedIn("lan", storage);
    expect((await rejects(lan.api.rooms.join({ code: DEMO_ROOM_CODE, displayName: "Lan" }))).status).toBe(404);
  });

  it("lets a new guest join by code and hides rooms from outsiders", async () => {
    const storage = memoryStorage();
    const guest = createMockBackend({ storage, sessionStorage: memoryStorage() });
    await guest.auth.signInAsGuest("Khoa");
    expect((await rejects(guest.api.rooms.state(DEMO_ROOM_CODE))).code).toBe("ROOM_NOT_FOUND");
    const joined = (await guest.api.rooms.join({ code: " k7m2qx ", displayName: "Khoa" })).data;
    expect(joined.me).toMatchObject({ role: "guest", displayName: "Khoa" });
    const created = (await guest.api.rooms.create({ name: "Phòng của Khoa", displayName: "Khoa" })).data;
    expect(created.room.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(created.queue).toEqual([]);
  });

  it("lists the rooms someone has joined, open rooms first", async () => {
    const storage = memoryStorage();
    const an = await signedIn("admin", storage);
    const mine = (await an.api.rooms.mine()).data;
    expect(mine.map((r) => [r.room.code, r.me.role, r.room.status])).toEqual([
      [DEMO_ROOM_CODE, "host", "open"],
      ["WKND24", "guest", "closed"]
    ]);
    expect(mine[0]).toMatchObject({ memberCount: 4, queuedCount: 4, nowPlaying: { singerName: "Lan", song: { title: "Nơi Này Có Anh" } } });
    expect(mine[0]!.room.closedAt).toBeNull();
    expect(mine[1]).toMatchObject({ memberCount: 3, queuedCount: 0, nowPlaying: null });
    expect(mine[1]!.room.closedAt).toEqual(expect.any(String));

    const lan = await signedIn("lan", storage);
    expect((await lan.api.rooms.mine()).data.map((r) => [r.room.code, r.me.role])).toEqual([[DEMO_ROOM_CODE, "guest"], ["WKND24", "host"]]);
    const newcomer = createMockBackend({ storage, sessionStorage: memoryStorage() });
    await newcomer.auth.signInAsGuest("Khoa");
    expect((await newcomer.api.rooms.mine()).data).toEqual([]);

    // A new room comes first; a closed room drops below the open ones and loses its queue.
    const created = (await an.api.rooms.create({ name: "Phòng mới", displayName: "An" })).data;
    await an.api.rooms.close(mine[0]!.room.id);
    const after = (await an.api.rooms.mine()).data;
    expect(after.map((r) => r.room.code)).toEqual([created.room.code, DEMO_ROOM_CODE, "WKND24"]);
    expect(after[1]).toMatchObject({ queuedCount: 0, nowPlaying: null, room: { status: "closed" } });
    expect(after[1]!.room.closedAt).toEqual(expect.any(String));
    expect((await rejects(createMockBackend({ storage, sessionStorage: memoryStorage() }).api.rooms.mine())).status).toBe(401);
  });

  it("broadcasts room changes locally and to other tabs", async () => {
    const posted: MockEvent[] = [];
    let deliver: (event: MockEvent) => void = () => {};
    const backend = createMockBackend({
      transport: { post: (e) => posted.push(e), subscribe: (fn) => { deliver = fn; return () => {}; } }
    });
    await backend.auth.signInAs(DEMO_USERS.admin.id);
    const seen: MockEvent[] = [];
    backend.events.subscribe((e) => seen.push(e));
    const { room } = (await backend.api.rooms.state(DEMO_ROOM_CODE)).data;
    await backend.api.rooms.advance(room.id);
    expect(seen).toContainEqual({ type: "room", roomId: room.id });
    expect(posted).toContainEqual({ type: "room", roomId: room.id });

    deliver({ type: "control", roomId: room.id, origin: "other-tab", message: { type: "pause" } });
    expect(seen.at(-1)).toEqual({ type: "control", roomId: room.id, origin: "other-tab", message: { type: "pause" } });
  });
});

describe("mock backend: performances and persistence", () => {
  it("saves scores, counts the song as sung and keeps recordings through the adapter", async () => {
    const urls = new Map<string, string>();
    const storage = memoryStorage();
    const backend = createMockBackend({
      storage,
      recordings: { put: (path) => { urls.set(path, `blob:${path}`); }, url: (path) => urls.get(path) ?? null, remove: (path) => { urls.delete(path); } }
    });
    await backend.auth.signInAs(DEMO_USERS.admin.id);
    const song = (await backend.api.library.list({ q: "Nàng Thơ" })).data[0]!;
    const created = (await backend.api.performances.create({
      songId: song.id, score: 77, scoreBreakdown: { coverage: 0.8, stability: 0.7, timing: 0.75, voicedRatio: 0.5 },
      durationMs: 200_000, withRecording: true, recordingMimeType: "audio/webm;codecs=opus"
    })).data;
    expect(created.upload?.path).toBe(`${DEMO_USERS.admin.id}/${created.performance.id}.webm`);
    expect((await backend.api.library.list({ q: "Nàng Thơ" })).data[0]?.timesSung).toBe(song.timesSung + 1);

    expect((await rejects(backend.api.performances.recordingUrl(created.performance.id))).code).toBe("RECORDING_NOT_FOUND");
    urls.set(created.upload!.path, "blob:demo");
    expect((await backend.api.performances.recordingUrl(created.performance.id)).data.url).toBe("blob:demo");
    await backend.api.performances.remove(created.performance.id);
    expect(urls.size).toBe(0);
    expect((await rejects(backend.api.performances.create({
      songId: song.id, score: 120, scoreBreakdown: { coverage: 1, stability: 1, timing: 1, voicedRatio: 1 }, durationMs: 1, withRecording: false
    }))).status).toBe(400);
  });

  it("works with an async recordings store such as IndexedDB and clears it on reset", async () => {
    const blobs = new Map<string, string>();
    const later = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 1));
    let cleared = 0;
    const backend = createMockBackend({
      recordings: {
        put: async (path) => { await later(blobs.set(path, `blob:${path}`)); },
        url: (path) => later(blobs.get(path) ?? null),
        remove: async (path) => { await later(blobs.delete(path)); },
        clear: async () => { cleared += 1; await later(blobs.clear()); }
      }
    });
    await backend.auth.signInAs(DEMO_USERS.lan.id);
    const song = (await backend.api.songs.catalog({ q: "Yellow" })).data[0]!;
    const created = (await backend.api.performances.create({
      songId: song.id, score: 64, scoreBreakdown: { coverage: 0.6, stability: 0.7, timing: 0.6, voicedRatio: 0.4 },
      durationMs: 90_000, withRecording: true, recordingMimeType: "audio/mp4"
    })).data;
    expect(created.upload?.path).toMatch(/\.m4a$/);
    blobs.set(created.upload!.path, "blob:lan");
    expect((await backend.api.performances.recordingUrl(created.performance.id)).data.url).toBe("blob:lan");

    backend.reset();
    await later(null);
    expect(cleared).toBe(1);
    expect(blobs.size).toBe(0);
    expect((await backend.api.performances.mine()).meta.total).toBe(0);
  });

  it("shares data between instances on the same storage and resets to the seed", async () => {
    const storage = memoryStorage();
    const tabA = createMockBackend({ storage });
    await tabA.auth.signInAs(DEMO_USERS.admin.id);
    const tabB = createMockBackend({ storage });
    expect(tabB.auth.currentUser()?.id).toBe(DEMO_USERS.admin.id);

    const song = (await tabA.api.songs.catalog({ q: "Shallow" })).data[0]!;
    await tabA.api.library.add(song.id);
    expect((await tabB.api.library.list({})).meta.total).toBe(9);

    tabB.reset();
    expect((await tabA.api.library.list({})).meta.total).toBe(8);
    expect(tabA.auth.currentUser()?.id).toBe(DEMO_USERS.admin.id);
  });
});
