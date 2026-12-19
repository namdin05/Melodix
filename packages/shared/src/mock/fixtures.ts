// Demo data for Melodix mock mode.
// The catalog mirrors supabase/seed.sql. The YouTube links point to public karaoke uploads
// that allow embedding (checked with YouTube oEmbed). Lyrics are original placeholder lines
// written for this demo, never the songs' real lyrics, and say so in their first line.
import type { QueueStatus, RoomMember, RoomStatus, ScoreBreakdown } from "../types";

export const DB_VERSION = 2;
export const DEMO_ROOM_CODE = "K7M2QX";

export interface MockUser {
  id: string;
  email: string | null;
  displayName: string;
  role: "user" | "admin";
  isAnonymous: boolean;
}

export interface MockTagRow { id: string; name: string; createdAt: string; }

export interface MockSongRow {
  id: string;
  title: string;
  artist: string;
  genre: string | null;
  language: string | null;
  defaultKey: string | null;
  difficulty: string | null;
  youtubeUrl: string | null;
  lyricsLrc: string | null;
  lyricsOffsetMs: number;
  tagIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface MockUserSongRow {
  id: string;
  userId: string;
  songId: string;
  favorite: boolean;
  preferredKey: string | null;
  personalNote: string | null;
  timesSung: number;
  lastSungAt: string | null;
  addedAt: string;
}

export interface MockRoomRow {
  id: string;
  code: string;
  name: string;
  hostId: string;
  status: RoomStatus;
  nowPlayingItemId: string | null;
  createdAt: string;
  closedAt: string | null;
}

export interface MockQueueRow {
  id: string;
  roomId: string;
  songId: string;
  requestedBy: string;
  singerName: string;
  position: number;
  status: QueueStatus;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface MockPerformanceRow {
  id: string;
  userId: string;
  songId: string;
  roomId: string | null;
  score: number;
  scoreBreakdown: ScoreBreakdown;
  durationMs: number;
  recordingPath: string | null;
  createdAt: string;
}

export interface MockDb {
  version: typeof DB_VERSION;
  /** Counter for generated ids. */
  seq: number;
  users: MockUser[];
  tags: MockTagRow[];
  songs: MockSongRow[];
  library: MockUserSongRow[];
  rooms: MockRoomRow[];
  members: RoomMember[];
  queue: MockQueueRow[];
  performances: MockPerformanceRow[];
}

/** Deterministic UUID-shaped ids, so generated rows look like the real ones. */
export const mockId = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

export const DEMO_USERS = {
  admin: { id: mockId(0xa1), email: "an@melodix.demo", displayName: "An", role: "admin", isAnonymous: false },
  lan: { id: mockId(0xa2), email: "lan@melodix.demo", displayName: "Lan", role: "user", isAnonymous: false },
  thao: { id: mockId(0xa3), email: "thao@melodix.demo", displayName: "Thảo", role: "user", isAnonymous: false },
  bao: { id: mockId(0xa4), email: null, displayName: "Bảo", role: "user", isAnonymous: true }
} as const satisfies Record<string, MockUser>;

const TAGS = [
  "Dễ hát", "Giọng nam", "Giọng nữ", "Song ca", "High note", "Chill",
  "Buồn", "Sôi động", "Mở màn", "Cuối buổi", "Hát cùng bạn bè"
] as const;
type TagName = (typeof TAGS)[number];

interface SongSeed {
  title: string;
  artist: string;
  genre: string;
  language: string;
  defaultKey: string;
  difficulty: string;
  daysAgo: number;
  tags: TagName[];
  videoId?: string;
  lyrics?: "vi" | "en";
}

const SONGS: SongSeed[] = [
  { title: "Nơi Này Có Anh", artist: "Sơn Tùng M-TP", genre: "Pop", language: "Vietnamese", defaultKey: "Male", difficulty: "easy", daysAgo: 60, tags: ["Dễ hát", "Giọng nam", "Mở màn"], videoId: "eoxh_pVmoao", lyrics: "vi" },
  { title: "Chúng Ta Của Tương Lai", artist: "Sơn Tùng M-TP", genre: "Pop", language: "Vietnamese", defaultKey: "-1", difficulty: "medium", daysAgo: 55, tags: ["Giọng nam", "High note", "Buồn"] },
  { title: "Em Của Ngày Hôm Qua", artist: "Sơn Tùng M-TP", genre: "Pop", language: "Vietnamese", defaultKey: "Male", difficulty: "medium", daysAgo: 52, tags: ["Giọng nam", "Hát cùng bạn bè"] },
  { title: "Có Chàng Trai Viết Lên Cây", artist: "Phan Mạnh Quỳnh", genre: "Ballad", language: "Vietnamese", defaultKey: "Male", difficulty: "medium", daysAgo: 48, tags: ["Giọng nam", "Buồn"] },
  { title: "Bước Qua Mùa Cô Đơn", artist: "Vũ.", genre: "Indie", language: "Vietnamese", defaultKey: "Male", difficulty: "easy", daysAgo: 45, tags: ["Giọng nam", "Chill", "Dễ hát"], videoId: "tavYWa5JFIY", lyrics: "vi" },
  { title: "Nàng Thơ", artist: "Hoàng Dũng", genre: "Ballad", language: "Vietnamese", defaultKey: "Male", difficulty: "medium", daysAgo: 43, tags: ["Giọng nam", "Chill"], videoId: "Tqv0x1_QJlo", lyrics: "vi" },
  { title: "Tháng Tư Là Lời Nói Dối Của Em", artist: "Hà Anh Tuấn", genre: "Ballad", language: "Vietnamese", defaultKey: "-1", difficulty: "hard", daysAgo: 40, tags: ["High note", "Buồn"] },
  { title: "Sau Tất Cả", artist: "Erik", genre: "Ballad", language: "Vietnamese", defaultKey: "Male", difficulty: "medium", daysAgo: 38, tags: ["Cuối buổi", "Buồn"] },
  { title: "Một Nhà", artist: "Da LAB", genre: "Rap", language: "Vietnamese", defaultKey: "Original", difficulty: "easy", daysAgo: 35, tags: ["Dễ hát", "Hát cùng bạn bè", "Sôi động"] },
  { title: "Ngày Mai", artist: "Tóc Tiên", genre: "Pop", language: "Vietnamese", defaultKey: "Female", difficulty: "medium", daysAgo: 34, tags: ["Giọng nữ", "Sôi động", "Mở màn"] },
  { title: "Bèo Dạt Mây Trôi", artist: "Dân ca Việt Nam", genre: "Ballad", language: "Vietnamese", defaultKey: "Female", difficulty: "medium", daysAgo: 31, tags: ["Giọng nữ", "Song ca"] },
  { title: "Cơn Mưa Tình Yêu", artist: "Hà Anh Tuấn & Phương Linh", genre: "Ballad", language: "Vietnamese", defaultKey: "Original", difficulty: "medium", daysAgo: 29, tags: ["Song ca", "High note"] },
  { title: "Cắt Đôi Nỗi Sầu", artist: "Tăng Duy Tân", genre: "Pop", language: "Vietnamese", defaultKey: "Male", difficulty: "easy", daysAgo: 27, tags: ["Dễ hát", "Sôi động"], videoId: "6udWx0lJ_sU" },
  { title: "Vùng Ký Ức", artist: "Chillies", genre: "Indie", language: "Vietnamese", defaultKey: "Male", difficulty: "medium", daysAgo: 25, tags: ["Chill", "Buồn"] },
  { title: "Chuyện Đôi Ta", artist: "Emcee L & Muộii", genre: "Rap", language: "Vietnamese", defaultKey: "Original", difficulty: "easy", daysAgo: 23, tags: ["Song ca", "Dễ hát"] },
  { title: "Perfect", artist: "Ed Sheeran", genre: "Pop", language: "English", defaultKey: "Male", difficulty: "easy", daysAgo: 50, tags: ["Giọng nam", "Dễ hát", "Song ca"], videoId: "ZCiOhLPOptY", lyrics: "en" },
  { title: "Someone Like You", artist: "Adele", genre: "Ballad", language: "English", defaultKey: "Female", difficulty: "hard", daysAgo: 47, tags: ["Giọng nữ", "High note", "Buồn"], videoId: "SKu-jtFvgGk", lyrics: "en" },
  { title: "Hello", artist: "Adele", genre: "Ballad", language: "English", defaultKey: "Female", difficulty: "hard", daysAgo: 44, tags: ["Giọng nữ", "High note"] },
  { title: "Hello", artist: "Lionel Richie", genre: "Ballad", language: "English", defaultKey: "Male", difficulty: "medium", daysAgo: 42, tags: ["Giọng nam", "Cuối buổi"] },
  { title: "Shallow", artist: "Lady Gaga & Bradley Cooper", genre: "Rock", language: "English", defaultKey: "Original", difficulty: "hard", daysAgo: 39, tags: ["Song ca", "High note"] },
  { title: "Counting Stars", artist: "OneRepublic", genre: "Pop", language: "English", defaultKey: "Male", difficulty: "medium", daysAgo: 36, tags: ["Sôi động", "Mở màn"] },
  { title: "Yellow", artist: "Coldplay", genre: "Rock", language: "English", defaultKey: "Male", difficulty: "easy", daysAgo: 33, tags: ["Dễ hát", "Hát cùng bạn bè"], videoId: "4hzi7X5cNo4", lyrics: "en" },
  { title: "Until I Found You", artist: "Stephen Sanchez", genre: "Pop", language: "English", defaultKey: "Male", difficulty: "easy", daysAgo: 28, tags: ["Chill", "Dễ hát"] },
  { title: "Love Story", artist: "Taylor Swift", genre: "Pop", language: "English", defaultKey: "Female", difficulty: "easy", daysAgo: 22, tags: ["Giọng nữ", "Dễ hát", "Hát cùng bạn bè"] },
  { title: "Just the Way You Are", artist: "Bruno Mars", genre: "R&B", language: "English", defaultKey: "Male", difficulty: "medium", daysAgo: 19, tags: ["Giọng nam", "High note"] },
  { title: "Viva La Vida", artist: "Coldplay", genre: "Rock", language: "English", defaultKey: "Male", difficulty: "easy", daysAgo: 15, tags: ["Dễ hát", "Sôi động", "Hát cùng bạn bè"] },
  { title: "Dancing Queen", artist: "ABBA", genre: "Pop", language: "English", defaultKey: "Female", difficulty: "medium", daysAgo: 10, tags: ["Giọng nữ", "Sôi động", "Cuối buổi"], videoId: "ir14kJwqaus" }
];

// Original placeholder lyrics. The first line labels them as demo text.
const VI_LINES = [
  "♪ Lời demo của Melodix ♪",
  "Đèn sân khấu vừa bật lên rồi",
  "Cầm micro, hít một hơi thật sâu",
  "Bạn bè ngồi quanh đang vỗ tay theo",
  "Câu đầu tiên hơi run một chút thôi",
  "Nhịp trống dẫn mình đi qua đoạn này",
  "Giữ hơi dài cho nốt cao sắp tới",
  "Chữ chạy tới đâu mình hát tới đó",
  "Điệp khúc đây, cả phòng cùng hát nào",
  "Hát sai lời cũng chẳng sao đâu",
  "Miễn là đêm nay ai cũng cười thật tươi",
  "Thêm một bài nữa rồi mới về nhé"
];
const EN_LINES = [
  "♪ Melodix demo lyrics ♪",
  "The stage lights flicker on",
  "Take the mic and breathe in slow",
  "Your friends are clapping on the beat",
  "The first line shakes a little, that's fine",
  "Follow the drums into the verse",
  "Hold your breath for the high note",
  "Sing each word as the marker reaches it",
  "Here's the chorus, everybody sing",
  "Wrong words? Nobody minds tonight",
  "Keep the room smiling till the end",
  "One more song before we go"
];

function lrcTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `[${String(minutes).padStart(2, "0")}:${rest.toFixed(2).padStart(5, "0")}]`;
}

/** Timed placeholder lyrics: a label line, then one line every few seconds. */
export function demoLyrics(language: "vi" | "en", { start = 12, step = 5, end = 210 } = {}): string {
  const lines = language === "vi" ? VI_LINES : EN_LINES;
  const out = ["[by:Melodix demo]", `${lrcTime(1)}${lines[0]}`];
  let index = 1;
  for (let t = start; t <= end; t += step) {
    out.push(`${lrcTime(t)}${lines[index]}`);
    index = (index % (lines.length - 1)) + 1;
  }
  return out.join("\n");
}

/** Same weights as the scorer in voice.ts. */
const scoreOf = (b: ScoreBreakdown) => Math.round((0.45 * b.coverage + 0.3 * b.stability + 0.25 * b.timing) * 100);

export function createSeedDb(now: Date): MockDb {
  const at = (days: number, hours = 0, minutes = 0) =>
    new Date(now.getTime() - ((days * 24 + hours) * 60 + minutes) * 60_000).toISOString();
  const users: MockUser[] = Object.values(DEMO_USERS).map((u) => ({ ...u }));
  const tags: MockTagRow[] = TAGS.map((name, i) => ({ id: String(i + 1), name, createdAt: at(70) }));
  const tagId = (name: TagName) => String(TAGS.indexOf(name) + 1);

  const songs: MockSongRow[] = SONGS.map((s, i) => ({
    id: String(i + 1),
    title: s.title,
    artist: s.artist,
    genre: s.genre,
    language: s.language,
    defaultKey: s.defaultKey,
    difficulty: s.difficulty,
    youtubeUrl: s.videoId ? `https://www.youtube.com/watch?v=${s.videoId}` : null,
    lyricsLrc: s.lyrics ? demoLyrics(s.lyrics) : null,
    lyricsOffsetMs: 0,
    tagIds: s.tags.map(tagId),
    createdAt: at(s.daysAgo),
    updatedAt: at(s.daysAgo)
  }));
  const song = (title: string, artist?: string) => {
    const found = songs.find((s) => s.title === title && (!artist || s.artist === artist));
    if (!found) throw new Error(`Unknown demo song ${title}`);
    return found.id;
  };

  const { admin, lan, thao, bao } = DEMO_USERS;
  let n = 0x100;
  const next = () => mockId(n++);

  const entry = (userId: string, songId: string, data: Partial<MockUserSongRow> & { addedDaysAgo: number }): MockUserSongRow => ({
    id: next(),
    userId,
    songId,
    favorite: data.favorite ?? false,
    preferredKey: data.preferredKey ?? null,
    personalNote: data.personalNote ?? null,
    timesSung: data.timesSung ?? 0,
    lastSungAt: data.lastSungAt ?? null,
    addedAt: at(data.addedDaysAgo)
  });
  const library: MockUserSongRow[] = [
    entry(admin.id, song("Nơi Này Có Anh"), { favorite: true, preferredKey: "Male", personalNote: "Bài mở màn quen thuộc của cả nhóm", timesSung: 6, lastSungAt: at(3), addedDaysAgo: 40 }),
    entry(admin.id, song("Nàng Thơ"), { favorite: true, preferredKey: "-1", personalNote: "Hạ 1 tông là vừa giọng", timesSung: 4, lastSungAt: at(10), addedDaysAgo: 38 }),
    entry(admin.id, song("Yellow"), { favorite: true, personalNote: "Hát cùng Lan", timesSung: 3, lastSungAt: at(5), addedDaysAgo: 30 }),
    entry(admin.id, song("Perfect"), { preferredKey: "Original", timesSung: 2, lastSungAt: at(20), addedDaysAgo: 28 }),
    entry(admin.id, song("Bước Qua Mùa Cô Đơn"), { preferredKey: "Male", timesSung: 1, lastSungAt: at(30), addedDaysAgo: 25 }),
    entry(admin.id, song("Tháng Tư Là Lời Nói Dối Của Em"), { preferredKey: "-2", personalNote: "Nốt cao cuối bài, nhớ khởi động giọng trước", addedDaysAgo: 18 }),
    entry(admin.id, song("Someone Like You"), { preferredKey: "-2", personalNote: "Thử song ca với Thảo", timesSung: 1, lastSungAt: at(12), addedDaysAgo: 14 }),
    entry(admin.id, song("Viva La Vida"), { favorite: true, timesSung: 2, lastSungAt: at(15), addedDaysAgo: 9 }),
    entry(lan.id, song("Nơi Này Có Anh"), { favorite: true, preferredKey: "Female", timesSung: 3, lastSungAt: at(3), addedDaysAgo: 20 }),
    entry(lan.id, song("Dancing Queen"), { favorite: true, timesSung: 2, lastSungAt: at(7), addedDaysAgo: 15 }),
    entry(lan.id, song("Love Story"), { preferredKey: "Original", addedDaysAgo: 12 }),
    entry(lan.id, song("Ngày Mai"), { personalNote: "Cần người hát bè", addedDaysAgo: 6 })
  ];

  const roomId = next();
  const rooms: MockRoomRow[] = [{
    id: roomId,
    code: DEMO_ROOM_CODE,
    name: "Sinh nhật Lan",
    hostId: admin.id,
    status: "open",
    nowPlayingItemId: null,
    createdAt: at(0, 1),
    closedAt: null
  }];
  const members: RoomMember[] = [
    { roomId, userId: admin.id, displayName: admin.displayName, role: "host", joinedAt: at(0, 1) },
    { roomId, userId: lan.id, displayName: lan.displayName, role: "guest", joinedAt: at(0, 0, 55) },
    { roomId, userId: thao.id, displayName: thao.displayName, role: "guest", joinedAt: at(0, 0, 50) },
    { roomId, userId: bao.id, displayName: bao.displayName, role: "guest", joinedAt: at(0, 0, 40) }
  ];
  const item = (songId: string, by: MockUser, singerName: string, position: number, status: QueueStatus, minutesAgo: number): MockQueueRow => ({
    id: next(),
    roomId,
    songId,
    requestedBy: by.id,
    singerName,
    position,
    status,
    createdAt: at(0, 0, minutesAgo),
    startedAt: status === "playing" || status === "done" ? at(0, 0, Math.max(0, minutesAgo - 30)) : null,
    finishedAt: status === "done" ? at(0, 0, Math.max(0, minutesAgo - 34)) : null
  });
  const queue: MockQueueRow[] = [
    item(song("Cắt Đôi Nỗi Sầu"), admin, "An", 1, "done", 48),
    item(song("Nơi Này Có Anh"), lan, "Lan", 2, "playing", 45),
    item(song("Yellow"), admin, "An", 3, "queued", 40),
    item(song("Nàng Thơ"), bao, "Bảo", 4, "queued", 35),
    item(song("Dancing Queen"), thao, "Thảo & Lan", 5, "queued", 30),
    item(song("Perfect"), admin, "An", 6, "queued", 20)
  ];
  const playing = queue.find((q) => q.status === "playing");
  rooms[0]!.nowPlayingItemId = playing ? playing.id : null;

  // Last weekend's room, hosted by Lan and closed since, so "Your rooms" has some history.
  const weekendId = next();
  rooms.push({
    id: weekendId,
    code: "WKND24",
    name: "Hát cuối tuần",
    hostId: lan.id,
    status: "closed",
    nowPlayingItemId: null,
    createdAt: at(7, 3),
    closedAt: at(7, 0, 30)
  });
  members.push(
    { roomId: weekendId, userId: lan.id, displayName: lan.displayName, role: "host", joinedAt: at(7, 3) },
    { roomId: weekendId, userId: admin.id, displayName: admin.displayName, role: "guest", joinedAt: at(7, 2, 50) },
    { roomId: weekendId, userId: thao.id, displayName: thao.displayName, role: "guest", joinedAt: at(7, 2, 40) }
  );

  const perf = (songId: string, days: number, coverage: number, stability: number, timing: number, roomIdValue: string | null = null): MockPerformanceRow => {
    const scoreBreakdown = { coverage, stability, timing, voicedRatio: Math.min(1, coverage * 0.7) };
    return { id: next(), userId: admin.id, songId, roomId: roomIdValue, score: scoreOf(scoreBreakdown), scoreBreakdown, durationMs: 214_000, recordingPath: null, createdAt: at(days) };
  };
  const performances: MockPerformanceRow[] = [
    perf(song("Nơi Này Có Anh"), 3, 0.94, 0.81, 0.86),
    perf(song("Yellow"), 5, 0.97, 0.88, 0.9),
    perf(song("Nàng Thơ"), 10, 0.82, 0.7, 0.74),
    perf(song("Someone Like You"), 12, 0.71, 0.52, 0.66),
    perf(song("Nơi Này Có Anh"), 21, 0.88, 0.74, 0.8)
  ];

  return { version: DB_VERSION, seq: 0x1000, users, tags, songs, library, rooms, members, queue, performances };
}
