import { describe, expect, it } from "vitest";
import { parseContract } from "../contracts/parser";
import { compareContracts } from "./engine";

function contract(required: boolean, type = "string") {
  return parseContract(JSON.stringify({
    openapi: "3.1.0",
    info: { title: "Test", version: "1" },
    paths: {
      "/pets": {
        get: {
          parameters: [{ name: "limit", in: "query", required, schema: { type } }],
          responses: {
            "200": {
              description: "ok",
              content: { "application/json": { schema: { type: "object", required: required ? ["id"] : [], properties: { id: { type: "string" } } } } },
            },
          },
        },
      },
    },
  }), "json");
}

describe("comparison engine", () => {
  it("classifies required parameter and schema property changes", () => {
    const result = compareContracts(contract(true), contract(false));
    expect(result.summary.breaking).toBeGreaterThan(0);
    expect(result.findings.some((finding) => finding.rule === "parameter.required")).toBe(true);
    expect(result.findings.some((finding) => finding.rule === "schema.property.optional")).toBe(true);
  });

  it("returns deterministic stable finding ids", () => {
    const a = compareContracts(contract(true), contract(false));
    const b = compareContracts(contract(true), contract(false));
    expect(a).toEqual(b);
    expect(new Set(a.findings.map((finding) => finding.id)).size).toBe(a.findings.length);
  });
});
