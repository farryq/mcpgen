import { describe, expect, it } from "vitest";
import { buildDemoOpenApi, generateToolsFromOpenApi } from "../src/generator.js";

describe("mcpgen v0.2.0 filtering", () => {
  it("excludes write methods for read-only MCP generation", () => {
    const bundle = generateToolsFromOpenApi(buildDemoOpenApi(), { excludeMethods: ["POST", "DELETE"] });
    expect(bundle.tools.every((t) => t.method === "GET")).toBe(true);
    expect(bundle.tools.length).toBe(2);
  });

  it("filters operations by OpenAPI tag", () => {
    const spec = {
      openapi: "3.1.0",
      info: { title: "Tagged API" },
      paths: {
        "/public": { get: { operationId: "getPublic", tags: ["public"] } },
        "/admin": { delete: { operationId: "deleteAdmin", tags: ["admin"] } },
      },
    };
    const bundle = generateToolsFromOpenApi(spec, { filterTags: ["public"] });
    expect(bundle.tools.map((t) => t.name)).toEqual(["getpublic"]);
  });
});
