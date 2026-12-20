# mcpgen

[![npm version](https://img.shields.io/npm/v/@farryq/mcpgen.svg)](https://www.npmjs.com/package/@farryq/mcpgen)
[![CI](https://github.com/farryq/mcpgen/actions/workflows/ci.yml/badge.svg)](https://github.com/farryq/mcpgen/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Zero-dependency **OpenAPI 3.x JSON → MCP tool manifest & runnable stdio JSON-RPC 2.0 server generator** — turn REST APIs into Claude Code / Cursor MCP servers in 1 second with built-in `AbortSignal.timeout(10_000)` and `MCP_API_KEY` bearer auth.

## Quick Start

```bash
# Preview generated MCP tools/list JSON manifest
npx @farryq/mcpgen openapi.json --format manifest --out mcp-tools.json

# Generate a runnable zero-dependency stdio MCP server
npx @farryq/mcpgen openapi.json --format server --out server.mjs
MCP_API_KEY=your_token node server.mjs

# Run built-in demo
npx @farryq/mcpgen --demo
```

## License

MIT © farryq
