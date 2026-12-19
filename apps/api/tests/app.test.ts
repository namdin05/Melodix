import type { RequestHandler } from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const userAuth: RequestHandler = (req, _res, next) => {
  req.auth = {
    accessToken: "test-token",
    db: {} as never,
    user: { id: "user-a", email: "user@example.com", displayName: "User", role: "user", isAnonymous: false }
  };
  next();
};

const adminAuth: RequestHandler = (req, _res, next) => {
  req.auth = {
    accessToken: "test-token",
    db: {} as never,
    user: { id: "admin-a", email: "admin@example.com", displayName: "Admin", role: "admin", isAnonymous: false }
  };
  next();
};

describe("HTTP security boundaries", () => {
  it("serves the public health endpoint", async () => {
    const response = await request(createApp()).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("ok");
  });

  it("returns 401 for unauthenticated library requests", async () => {
    const response = await request(createApp()).get("/api/library");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns 403 when a user calls an admin API", async () => {
    const response = await request(createApp({ authMiddleware: userAuth }))
      .post("/api/admin/songs")
      .send({ title: "Blocked", artist: "Blocked" });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("validates admin payloads before calling the repository", async () => {
    const response = await request(createApp({ authMiddleware: adminAuth }))
      .post("/api/admin/songs")
      .send({ title: "", artist: "" });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});
