import { Router, type RequestHandler } from "express";
import { getAdminDashboard } from "../controllers/admin-controller.js";
import {
  addToLibrary, markAsSung, removeFromLibrary, searchLibrary, updateLibrarySong
} from "../controllers/library-controller.js";
import { lookupLyricsHandler } from "../controllers/lyrics-controller.js";
import { getMe } from "../controllers/me-controller.js";
import {
  createPerformance, deletePerformance, getRecordingUrl, listPerformances
} from "../controllers/performance-controller.js";
import {
  advanceQueue, closeRoom, createRoom, enqueue, getRoom, joinRoom, listMyRooms, moveQueueItem, removeQueueItem
} from "../controllers/room-controller.js";
import { createSong, deleteSong, getSong, searchSongs, updateSong } from "../controllers/song-controller.js";
import { createTag, deleteTag, listTags, updateTag } from "../controllers/tag-controller.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  catalogQuerySchema, idParamsSchema, libraryQuerySchema, libraryUpdateSchema,
  songCreateSchema, songIdParamsSchema, songUpdateSchema, tagCreateSchema, tagUpdateSchema
} from "../utils/schemas.js";
import {
  advanceSchema, enqueueSchema, lyricsLookupQuerySchema, performanceCreateSchema, performanceIdParamsSchema,
  performanceListQuerySchema, queueItemParamsSchema, queueMoveSchema, roomCodeParamsSchema, roomCreateSchema,
  roomIdParamsSchema, roomJoinSchema
} from "../utils/karaoke-schemas.js";

export function buildApiRouter(authMiddleware: RequestHandler = requireAuth): Router {
  const router = Router();

  router.get("/health", (_req, res) => res.json({ data: { status: "ok" } }));
  router.use(authMiddleware);

  router.get("/me", asyncHandler(getMe));
  router.get("/songs", validate({ query: catalogQuerySchema }), asyncHandler(searchSongs));
  router.get("/songs/:id", validate({ params: idParamsSchema }), asyncHandler(getSong));
  router.get("/tags", asyncHandler(listTags));

  router.get("/library", validate({ query: libraryQuerySchema }), asyncHandler(searchLibrary));
  router.post("/library/:songId", validate({ params: songIdParamsSchema }), asyncHandler(addToLibrary));
  router.patch(
    "/library/:songId",
    validate({ params: songIdParamsSchema, body: libraryUpdateSchema }),
    asyncHandler(updateLibrarySong)
  );
  router.delete("/library/:songId", validate({ params: songIdParamsSchema }), asyncHandler(removeFromLibrary));
  router.post("/library/:songId/sung", validate({ params: songIdParamsSchema }), asyncHandler(markAsSung));

  router.get("/rooms", asyncHandler(listMyRooms));
  router.post("/rooms", validate({ body: roomCreateSchema }), asyncHandler(createRoom));
  router.post("/rooms/join", validate({ body: roomJoinSchema }), asyncHandler(joinRoom));
  router.get("/rooms/:code", validate({ params: roomCodeParamsSchema }), asyncHandler(getRoom));
  router.post("/rooms/:roomId/close", validate({ params: roomIdParamsSchema }), asyncHandler(closeRoom));
  router.post("/rooms/:roomId/queue", validate({ params: roomIdParamsSchema, body: enqueueSchema }), asyncHandler(enqueue));
  router.patch(
    "/rooms/:roomId/queue/:itemId",
    validate({ params: queueItemParamsSchema, body: queueMoveSchema }),
    asyncHandler(moveQueueItem)
  );
  router.delete("/rooms/:roomId/queue/:itemId", validate({ params: queueItemParamsSchema }), asyncHandler(removeQueueItem));
  router.post("/rooms/:roomId/advance", validate({ params: roomIdParamsSchema, body: advanceSchema }), asyncHandler(advanceQueue));

  router.get("/performances", validate({ query: performanceListQuerySchema }), asyncHandler(listPerformances));
  router.post("/performances", validate({ body: performanceCreateSchema }), asyncHandler(createPerformance));
  router.get("/performances/:id/recording", validate({ params: performanceIdParamsSchema }), asyncHandler(getRecordingUrl));
  router.delete("/performances/:id", validate({ params: performanceIdParamsSchema }), asyncHandler(deletePerformance));

  router.use("/admin", requireRole("admin"));
  router.get("/admin/lyrics/lookup", validate({ query: lyricsLookupQuerySchema }), asyncHandler(lookupLyricsHandler));
  router.get("/admin/dashboard", asyncHandler(getAdminDashboard));
  router.post("/admin/songs", validate({ body: songCreateSchema }), asyncHandler(createSong));
  router.patch(
    "/admin/songs/:id",
    validate({ params: idParamsSchema, body: songUpdateSchema }),
    asyncHandler(updateSong)
  );
  router.delete("/admin/songs/:id", validate({ params: idParamsSchema }), asyncHandler(deleteSong));
  router.post("/admin/tags", validate({ body: tagCreateSchema }), asyncHandler(createTag));
  router.patch(
    "/admin/tags/:id",
    validate({ params: idParamsSchema, body: tagUpdateSchema }),
    asyncHandler(updateTag)
  );
  router.delete("/admin/tags/:id", validate({ params: idParamsSchema }), asyncHandler(deleteTag));

  return router;
}
