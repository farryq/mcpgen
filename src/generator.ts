export interface McpToolSpec {
  name: string;
  description: string;
  method: string;
  path: string;
  pathParams: string[];
  queryParams: string[];
  hasBody: boolean;
  inputSchema: {
    type: "object";
    properties: Record<string, Record<string, unknown>>;
    required?: string[];
    additionalProperties: false;
  };
}

export interface OpenApiSpec {
  openapi?: string;
  info?: { title?: string; version?: string };
  servers?: Array<{ url?: string }>;
  paths?: Record<string, Record<string, unknown>>;
}

export interface GeneratedMcpBundle {
  serverName: string;
  baseUrl: string;
  tools: McpToolSpec[];
}

const HTTP_METHODS = new Set(["get", "post", "put", "patch", "delete"]);

function sanitizeToolName(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .toLowerCase()
    .slice(0, 64);
}

export function generateToolsFromOpenApi(
  spec: OpenApiSpec,
  options: { baseUrl?: string; serverName?: string; filterTags?: string[]; excludeMethods?: string[] } = {}
): GeneratedMcpBundle {
  const serverName = sanitizeToolName(options.serverName ?? spec.info?.title ?? "openapi_mcp") || "openapi_mcp";
  const baseUrl = (options.baseUrl ?? spec.servers?.[0]?.url ?? "https://api.example.com").replace(/\/+$/, "");
  const allowedTags = options.filterTags && options.filterTags.length > 0
    ? new Set(options.filterTags.map((t) => t.trim().toLowerCase()).filter(Boolean))
    : null;
  const blockedMethods = new Set((options.excludeMethods ?? []).map((m) => m.trim().toLowerCase()).filter(Boolean));
  const tools: McpToolSpec[] = [];

  for (const [routePath, pathItem] of Object.entries(spec.paths ?? {})) {
    if (!pathItem || typeof pathItem !== "object") continue;
    const sharedParams = Array.isArray(pathItem.parameters) ? (pathItem.parameters as Array<Record<string, unknown>>) : [];

    for (const [methodKey, opRaw] of Object.entries(pathItem)) {
      const method = methodKey.toLowerCase();
      if (!HTTP_METHODS.has(method) || blockedMethods.has(method) || !opRaw || typeof opRaw !== "object") continue;
      const op = opRaw as Record<string, unknown>;
      if (allowedTags) {
        const opTags = Array.isArray(op.tags) ? (op.tags as string[]).map((t) => String(t).toLowerCase()) : [];
        if (!opTags.some((t) => allowedTags.has(t))) continue;
      }
      const rawName = typeof op.operationId === "string" && op.operationId.trim()
        ? op.operationId
        : `${method}_${routePath}`;
      const name = sanitizeToolName(rawName);
      const description =
        (typeof op.summary === "string" && op.summary.trim()) ||
        (typeof op.description === "string" && op.description.trim()) ||
        `${method.toUpperCase()} ${routePath}`;

      const properties: Record<string, Record<string, unknown>> = {};
      const required: string[] = [];
      const pathParams: string[] = [];
      const queryParams: string[] = [];

      const opParams = Array.isArray(op.parameters) ? (op.parameters as Array<Record<string, unknown>>) : [];
      for (const p of [...sharedParams, ...opParams]) {
        const pName = typeof p.name === "string" ? p.name : "";
        const pIn = typeof p.in === "string" ? p.in : "";
        if (!pName || (pIn !== "path" && pIn !== "query")) continue;
        const schema = (p.schema && typeof p.schema === "object" ? p.schema : { type: "string" }) as Record<string, unknown>;
        properties[pName] = {
          ...schema,
          ...(typeof p.description === "string" ? { description: p.description } : {}),
        };
        if (p.required === true || pIn === "path") required.push(pName);
        if (pIn === "path") pathParams.push(pName);
        if (pIn === "query") queryParams.push(pName);
      }

      let hasBody = false;
      const reqBody = op.requestBody as { content?: Record<string, { schema?: Record<string, unknown> }>; required?: boolean } | undefined;
      const jsonSchema = reqBody?.content?.["application/json"]?.schema;
      if (jsonSchema && typeof jsonSchema === "object") {
        hasBody = true;
        properties.body = jsonSchema;
        if (reqBody?.required) required.push("body");
      }

      tools.push({
        name,
        description,
        method: method.toUpperCase(),
        path: routePath,
        pathParams,
        queryParams,
        hasBody,
        inputSchema: {
          type: "object",
          properties,
          ...(required.length > 0 ? { required: [...new Set(required)] } : {}),
          additionalProperties: false,
        },
      });
    }
  }

  return { serverName, baseUrl, tools };
}

export function renderToolsMarkdown(bundle: GeneratedMcpBundle): string {
  const lines = [
    `### 🛠️ mcpgen Tool Surface — \`${bundle.serverName}\` (${bundle.tools.length} tools)`,
    "",
    `Base URL: \`${bundle.baseUrl}\``,
    "",
    `| Tool | Method | Path | Required Params | Description |`,
    `| :--- | :---: | :--- | :--- | :--- |`,
    ...bundle.tools.map((t) => {
      const req = t.inputSchema.required?.join(", ") || "—";
      return `| \`${t.name}\` | \`${t.method}\` | \`${t.path}\` | ${req} | ${t.description} |`;
    }),
  ];
  return lines.join("\n");
}

export function renderMcpServerCode(bundle: GeneratedMcpBundle): string {
  const routesJson = JSON.stringify(bundle.tools, null, 2);
  return `#!/usr/bin/env node
// Generated by @farryq/mcpgen — zero-dependency stdio MCP server
import readline from "node:readline";

const BASE_URL = (process.env.MCP_API_BASE_URL || ${JSON.stringify(bundle.baseUrl)}).replace(/\\/+$/, "");
const API_KEY = process.env.MCP_API_KEY || "";
const TOOLS = ${routesJson};

const send = (msg) => process.stdout.write(JSON.stringify(msg) + "\\n");

async function callTool(name, args = {}) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(\`Unknown tool: \${name}\`);
  let urlPath = tool.path;
  for (const p of tool.pathParams) {
    urlPath = urlPath.replace(\`{\${p}}\`, encodeURIComponent(String(args[p] ?? "")));
  }
  const url = new URL(BASE_URL + urlPath);
  for (const q of tool.queryParams) {
    if (args[q] !== undefined) url.searchParams.set(q, String(args[q]));
  }
  const headers = { accept: "application/json" };
  if (API_KEY) headers.authorization = \`Bearer \${API_KEY}\`;
  if (tool.hasBody) headers["content-type"] = "application/json";
  const res = await fetch(url, {
    method: tool.method,
    headers,
    body: tool.hasBody && args.body !== undefined ? JSON.stringify(args.body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(\`HTTP \${res.status}: \${text.slice(0, 300)}\`);
  return text;
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try { req = JSON.parse(trimmed); } catch { return; }
  if (req.id === undefined) return;
  try {
    if (req.method === "initialize") {
      send({ jsonrpc: "2.0", id: req.id, result: { protocolVersion: "2024-11-05", serverInfo: { name: ${JSON.stringify(bundle.serverName)}, version: "0.1.0" }, capabilities: { tools: {} } } });
    } else if (req.method === "tools/list") {
      send({ jsonrpc: "2.0", id: req.id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
    } else if (req.method === "tools/call") {
      const text = await callTool(req.params?.name, req.params?.arguments);
      send({ jsonrpc: "2.0", id: req.id, result: { content: [{ type: "text", text }] } });
    } else {
      send({ jsonrpc: "2.0", id: req.id, error: { code: -32601, message: \`Method not found: \${req.method}\` } });
    }
  } catch (err) {
    send({ jsonrpc: "2.0", id: req.id, error: { code: -32000, message: err instanceof Error ? err.message : String(err) } });
  }
});
`;
}

export function buildDemoOpenApi(): OpenApiSpec {
  return {
    openapi: "3.1.0",
    info: { title: "Demo Tasks API", version: "1.0.0" },
    servers: [{ url: "https://api.demo-tasks.example" }],
    paths: {
      "/tasks": {
        get: {
          operationId: "listTasks",
          summary: "List tasks filtered by status",
          parameters: [
            { name: "status", in: "query", schema: { type: "string", enum: ["open", "done"] } },
          ],
        },
        post: {
          operationId: "createTask",
          summary: "Create a new task",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { title: { type: "string" }, priority: { type: "integer" } },
                  required: ["title"],
                },
              },
            },
          },
        },
      },
      "/tasks/{id}": {
        get: {
          operationId: "getTask",
          summary: "Get a single task by ID",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        },
      },
    },
  };
}
