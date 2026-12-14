import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { TOOL_DEFS, runTool } from "./tools/logistics-tools.js";

/**
 * Serveur MCP : expose les mêmes outils métier à Claude Desktop, Claude Code
 * ou n'importe quel client MCP. Les outils de lecture sont annotés readOnly.
 */
const server = new McpServer({ name: "fretpilot", version: "1.0.0" });

for (const def of TOOL_DEFS) {
  server.registerTool(
    def.name,
    {
      description: def.description,
      inputSchema: def.schema.shape,
      annotations: { readOnlyHint: def.name !== "prepare_email_draft", openWorldHint: false }
    },
    async (args: unknown) => {
      const { ok, result } = runTool(def.name, args);
      return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }], isError: !ok };
    }
  );
}

await server.connect(new StdioServerTransport());
