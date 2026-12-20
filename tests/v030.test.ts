import { describe, expect, it } from "vitest";
import { buildDemoOpenApi, generateToolsFromOpenApi, renderToolsMarkdown } from "../src/generator.js";

describe("mcpgen v0.3.0 markdown inventory", () => {
  it("renders a Markdown PR summary table of generated MCP tools", () => {
    const bundle = generateToolsFromOpenApi(buildDemoOpenApi());
    const md = renderToolsMarkdown(bundle);
    expect(md).toContain("### 🛠️ mcpgen Tool Surface");
    expect(md).toContain("`listtasks`");
    expect(md).toContain("`createtask`");
    expect(md).toContain("`gettask`");
  });
});
