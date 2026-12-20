import { describe, expect, it } from "vitest";
import { buildDemoOpenApi, generateToolsFromOpenApi, renderMcpServerCode } from "../src/generator.js";

describe("mcpgen OpenAPI -> MCP generator", () => {
  it("converts OpenAPI 3.x paths, query/path params & requestBody into MCP tools", () => {
    const bundle = generateToolsFromOpenApi(buildDemoOpenApi());
    expect(bundle.serverName).toBe("demo_tasks_api");
    expect(bundle.tools.map((t) => t.name)).toEqual(["listtasks", "createtask", "gettask"]);
    const create = bundle.tools.find((t) => t.name === "createtask")!;
    expect(create.hasBody).toBe(true);
    expect(create.inputSchema.additionalProperties).toBe(false);
    expect(create.inputSchema.required).toEqual(["body"]);
    const getOne = bundle.tools.find((t) => t.name === "gettask")!;
    expect(getOne.pathParams).toEqual(["id"]);
    expect(getOne.inputSchema.required).toEqual(["id"]);
  });

  it("renders a runnable zero-dependency stdio MCP server with AbortSignal.timeout", () => {
    const bundle = generateToolsFromOpenApi(buildDemoOpenApi());
    const code = renderMcpServerCode(bundle);
    expect(code).toContain("AbortSignal.timeout(10000)");
    expect(code).toContain('"tools/list"');
    expect(code).toContain('"tools/call"');
    expect(code).toContain("process.env.MCP_API_KEY");
  });
});
