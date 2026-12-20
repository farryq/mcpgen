import fs from "node:fs";
import path from "node:path";
import {
  buildDemoOpenApi,
  generateToolsFromOpenApi,
  renderMcpServerCode,
  renderToolsMarkdown,
  type OpenApiSpec,
} from "./generator.js";

function argVal(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    console.log(`mcpgen v0.3.0 — OpenAPI 3.x JSON to MCP tool manifest & runnable stdio server generator

Usage:
  mcpgen <openapi.json> [--format manifest|server|markdown] [--base-url <url>] [--name <serverName>] [--filter-tag <tags>] [--exclude-method DELETE,PUT] [--out <file>]
  mcpgen --demo [--format manifest|server|markdown] [--exclude-method DELETE] [--out <file>]`);
    return;
  }

  const format = (argVal(args, "--format") ?? (args.includes("--markdown") ? "markdown" : "manifest")).toLowerCase();
  const baseUrl = argVal(args, "--base-url");
  const serverName = argVal(args, "--name");
  const filterTagRaw = argVal(args, "--filter-tag");
  const excludeMethodRaw = argVal(args, "--exclude-method");
  const filterTags = filterTagRaw ? filterTagRaw.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
  const excludeMethods = excludeMethodRaw ? excludeMethodRaw.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
  const outPath = argVal(args, "--out");
  const flagsWithValues = new Set(["--format", "--base-url", "--name", "--filter-tag", "--exclude-method", "--out"]);

  let spec: OpenApiSpec;
  if (args.includes("--demo")) {
    spec = buildDemoOpenApi();
  } else {
    const fileArg = args.find((a, i) => !a.startsWith("-") && !flagsWithValues.has(args[i - 1] ?? ""));
    if (!fileArg) {
      console.error("Error: provide <openapi.json> or --demo");
      process.exitCode = 2;
      return;
    }
    spec = JSON.parse(fs.readFileSync(path.resolve(fileArg), "utf8")) as OpenApiSpec;
  }

  const bundle = generateToolsFromOpenApi(spec, { baseUrl, serverName, filterTags, excludeMethods });
  const rendered =
    format === "server"
      ? renderMcpServerCode(bundle)
      : format === "markdown"
        ? renderToolsMarkdown(bundle)
        : JSON.stringify(
            {
              serverName: bundle.serverName,
              baseUrl: bundle.baseUrl,
              tools: bundle.tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
            },
            null,
            2
          );

  if (outPath) {
    const dest = path.resolve(outPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, rendered + "\n", "utf8");
    console.log(`Generated ${bundle.tools.length} MCP tool(s) (${format}) -> ${outPath}`);
  } else {
    console.log(rendered);
  }
}

main();
