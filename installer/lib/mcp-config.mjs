// The kit's MCP server in the project's `.mcp.json` (change hub-client-answers, design §7–§8): install and update
// merge the `sdd-hub` entry into the project's servers, uninstall removes only that entry. Like settings-merge.mjs
// for the hooks, every other server and key stays exactly as it is.
//
//   - An `.mcp.json` that is not valid JSON, or whose `mcpServers` is not an object, is an McpConfigError: the
//     installer stops before any write.
//   - The entry holds references (`${SDD_HUB_URL:-}`), never a value: Claude Code expands them when it starts the
//     server, so the token stays in the environment.
//   - Uninstall removes the file when the kit created it and nothing but `sdd-hub` is in it (`removeMcpEntry` →
//     `empty`); the kit records in its manifest that it created the file (`mcpCreated`).

export const MCP_FILE = '.mcp.json';
export const MCP_SERVER = 'sdd-hub';

/** The kit's entry: the server of openspec/tooling/bin/hub-mcp.mjs with the three Hub variables passed through. */
export function mcpEntry() {
  return {
    command: 'node',
    args: ['${CLAUDE_PROJECT_DIR:-.}/openspec/tooling/bin/hub-mcp.mjs'],
    env: {
      SDD_HUB_URL: '${SDD_HUB_URL:-}',
      SDD_HUB_TOKEN: '${SDD_HUB_TOKEN:-}',
      SDD_HUB_CLIENT_LANGUAGE: '${SDD_HUB_CLIENT_LANGUAGE:-}',
    },
  };
}

export class McpConfigError extends Error {}

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** Parses the text of `.mcp.json` (null or blank: no file yet → {}). Throws McpConfigError. */
export function parseMcp(text) {
  if (text === null || text === undefined || !String(text).trim()) return {};
  let value;
  try {
    value = JSON.parse(text);
  } catch (e) {
    throw new McpConfigError(`${MCP_FILE} is not valid JSON (${e.message}); fix it first — nothing was changed`);
  }
  if (!isObject(value)) throw new McpConfigError(`${MCP_FILE} must hold a JSON object; fix it first — nothing was changed`);
  if (value.mcpServers !== undefined && !isObject(value.mcpServers)) {
    throw new McpConfigError(`"mcpServers" in ${MCP_FILE} must be an object; fix it first — nothing was changed`);
  }
  return value;
}

const clone = (x) => JSON.parse(JSON.stringify(x));

/** A copy of the parsed file with the kit's entry added or replaced; other servers keep their place. */
export function mergeMcp(config) {
  const out = clone(config ?? {});
  out.mcpServers = { ...(out.mcpServers ?? {}), [MCP_SERVER]: mcpEntry() };
  return out;
}

/** True when the parsed file registers the kit's server. */
export function hasMcpEntry(config) {
  return isObject(config?.mcpServers) && Object.hasOwn(config.mcpServers, MCP_SERVER);
}

/**
 * A copy of the parsed file without the kit's entry; `empty` is true when nothing else is left in it (no other server,
 * no other key), so a file the kit created can be removed.
 */
export function removeMcpEntry(config) {
  const out = clone(config ?? {});
  if (isObject(out.mcpServers)) delete out.mcpServers[MCP_SERVER];
  const empty = Object.keys(out).every((k) => k === 'mcpServers') && (!isObject(out.mcpServers) || !Object.keys(out.mcpServers).length);
  return { config: out, empty };
}

export const formatMcp = (config) => `${JSON.stringify(config, null, 2)}\n`;
