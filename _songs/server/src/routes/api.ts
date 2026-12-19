import { Router, type RequestHandler } from "express";
import { getAdminDashboard } from "../controllers/admin-controller.js";
import {
  addToLibrary, markAsSung, removeFromLibrary, searchLibrary, updateLibrarySong
} from "../controllers/library-controller.js";
import { getMe } from "../controllers/me-controller.js";
import { createSong, deleteSong, getSong, searchSongs, updateSong } from "../controllers/song-controller.js";
import { createTag, deleteTag, listTags, updateTag } from "../controllers/tag-controller.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  catalogQuerySchema, idParamsSchema, libraryQuerySchema, libraryUpdateSchema,
  songCreateSchema, songIdParamsSchema, songUpdateSchema, tagCreateSchema, tagUpdateSchema
} from "../utils/schemas.js";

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

  router.use("/admin", requireRole("admin"));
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
