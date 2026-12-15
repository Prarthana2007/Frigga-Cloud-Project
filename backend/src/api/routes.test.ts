import { describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../app";

const baseline = JSON.stringify({
  openapi: "3.1.0",
  info: { title: "Pets", version: "1" },
  paths: { "/pets": { get: { responses: { "200": { description: "ok" } } } } },
});
const candidate = JSON.stringify({
  openapi: "3.1.0",
  info: { title: "Pets", version: "2" },
  paths: { "/pets": { post: { responses: { "201": { description: "created" } } } } },
});

describe("comparison API", () => {
  it("creates and reopens a comparison", async () => {
    const created = await request(app)
      .post("/api/comparisons")
      .send({ baseline: { source: baseline, format: "json" }, candidate: { source: candidate, format: "json" }, name: "API test" })
      .expect(201);
    expect(created.body.id).toBeTruthy();
    expect(created.body.summary.total).toBeGreaterThan(0);
    await request(app).get(`/api/comparisons/${created.body.id}`).expect(200);
  });

  it("returns a consistent validation error envelope", async () => {
    const response = await request(app)
      .post("/api/contracts/validate")
      .send({ source: "{}", format: "json" })
      .expect(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(response.body.error.details)).toBe(true);
  });
});
