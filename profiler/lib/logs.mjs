// Finds and reads Claude Code session logs (Claude Code 2.1.x layout):
//   <logs>/<encoded project folder>/<session id>.jsonl                      a main session
//   <logs>/<encoded project folder>/<session id>/subagents/agent-<id>.jsonl a subagent of that session
//   <logs>/<encoded project folder>/<session id>/subagents/agent-<id>.meta.json  its description file
//                                                                          (agentType, description, toolUseId)
// One JSON record per line. Lines that are not valid JSON, and records of a type not listed in KNOWN_TYPES, are
// counted as unrecognised and skipped, so a new record type of a Claude Code update never fails a run.
//
// One session can lie in two or more files with the same session id (the file name), e.g. in two project folders.
// mergeSessions reads such copies as one session (spec "One session in two files"): every record once, the same by
// its `uuid` or, without one, by its JSON text; the subagents of the copies joined by subagent id the same way.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

/** Record types the profiler knows: the ones it reads and the bookkeeping types it skips on purpose. */
export const KNOWN_TYPES = new Set([
  // read by session.mjs
  'assistant',
  'user',
  'system',
  'attachment',
  // bookkeeping records of Claude Code, known and skipped
  'api-request',
  'api-request-blob',
  'api-request-shape',
  'data-flow-records',
  'data-flow-incomplete',
  'last-prompt',
  'session-owner',
  'atis-latch',
  'ai-title',
  'custom-title',
  'agent-name',
  'mode',
  'repl-mode',
  'permission-mode',
  'queue-operation',
  'pr-link',
  'frame-link',
  'tools-used',
  'cost-state',
  'derived-from',
  'fork-context-ref',
  'summary',
  'file-history-snapshot',
]);

/** The default logs folder: `$CLAUDE_CONFIG_DIR/projects`, otherwise `~/.claude/projects`. */
export function defaultLogsDir() {
  const config = process.env.CLAUDE_CONFIG_DIR;
  return config ? join(config, 'projects') : join(homedir(), '.claude', 'projects');
}

/** Whether `path` (a link followed) is a folder; false for a broken link. */
function isDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** Whether `path` (a link followed) is a file; false for a broken link. */
function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/**
 * Every main session file `<logsDir>/<project>/<id>.jsonl`, sorted. Subagent files (one level deeper) and files
 * directly in `logsDir` are not sessions. A project folder may be a symbolic link (a logs folder that holds only
 * one project's logs); a broken link is skipped. Throws when `logsDir` cannot be read (the caller checks it first).
 * @param {string} logsDir
 * @returns {string[]}
 */
export function listSessionFiles(logsDir) {
  const files = [];
  for (const project of readdirSync(logsDir, { withFileTypes: true })) {
    const dir = join(logsDir, project.name);
    if (!project.isDirectory() && !(project.isSymbolicLink() && isDirectory(dir))) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.endsWith('.jsonl') && (entry.isFile() || (entry.isSymbolicLink() && isFile(join(dir, entry.name))))) {
        files.push(join(dir, entry.name));
      }
    }
  }
  return files.sort();
}

/**
 * Parses JSONL text.
 * @param {string} text
 * @returns {{ records: object[], total: number, unrecognised: number }} `total` counts the non-blank lines,
 *   `unrecognised` the lines that are not a JSON object or whose `type` is not in KNOWN_TYPES; `records` holds
 *   the recognised records in file order.
 */
export function parseJsonl(text) {
  const records = [];
  let total = 0;
  let unrecognised = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    total += 1;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      unrecognised += 1;
      continue;
    }
    if (!record || typeof record !== 'object' || Array.isArray(record) || !KNOWN_TYPES.has(record.type)) {
      unrecognised += 1;
      continue;
    }
    records.push(record);
  }
  return { records, total, unrecognised };
}

/**
 * Reads one session file. Throws when the file cannot be read.
 * @param {string} file
 * @returns {{ id: string, file: string, records: object[], total: number, unrecognised: number }}
 *   `id` is the file name without `.jsonl`.
 */
export function readSession(file) {
  return { id: basename(file, '.jsonl'), file, ...parseJsonl(readFileSync(file, 'utf8')) };
}

/**
 * Reads the subagents of a main session: `<id>/subagents/agent-*.jsonl` next to the main file, each with its
 * description file. A missing or broken description file gives type `unknown` and no description.
 * @param {string} mainFile
 * @returns {Array<{ id: string, file: string, records: object[], total: number, unrecognised: number,
 *   type: string, description: string|null, toolUseId: string|null }>} sorted by file name; `id` is the part
 *   after `agent-`.
 */
export function readSubagents(mainFile) {
  const dir = join(mainFile.replace(/\.jsonl$/, ''), 'subagents');
  if (!existsSync(dir)) return [];
  const result = [];
  for (const name of readdirSync(dir).sort()) {
    const match = /^agent-(.+)\.jsonl$/.exec(name);
    if (!match) continue;
    const file = join(dir, name);
    let meta = {};
    try {
      meta = JSON.parse(readFileSync(join(dir, `agent-${match[1]}.meta.json`), 'utf8')) ?? {};
    } catch {
      meta = {};
    }
    result.push({
      id: match[1],
      file,
      ...parseJsonl(readFileSync(file, 'utf8')),
      type: typeof meta.agentType === 'string' && meta.agentType ? meta.agentType : 'unknown',
      description: typeof meta.description === 'string' ? meta.description : null,
      toolUseId: typeof meta.toolUseId === 'string' ? meta.toolUseId : null,
    });
  }
  return result;
}

/** The key that makes two records the same: their `uuid`, or their JSON text when they have none. */
function recordKey(record) {
  return typeof record.uuid === 'string' && record.uuid ? `uuid:${record.uuid}` : `json:${JSON.stringify(record)}`;
}

/**
 * Joins copies of one log: the records of the longest copy (most lines) in its file order, then the records of the
 * other copies that it lacks, each in its file order. The longest copy's other fields are kept (its `file` too);
 * `total` and `unrecognised` count the joined records and the most unrecognised lines of one copy.
 * @param {object[]} copies from readSession or readSubagents, with the same id
 */
function joinCopies(copies) {
  const ordered = [...copies].sort((a, b) => b.total - a.total);
  const seen = new Set();
  const records = [];
  for (const copy of ordered) {
    for (const record of copy.records) {
      const key = recordKey(record);
      if (seen.has(key)) continue;
      seen.add(key);
      records.push(record);
    }
  }
  const unrecognised = Math.max(...ordered.map((c) => c.unrecognised));
  return { ...ordered[0], records, total: records.length + unrecognised, unrecognised };
}

/** Groups items by `id`, in the order of the first item of each id. */
function byId(items) {
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.id)) groups.set(item.id, []);
    groups.get(item.id).push(item);
  }
  return [...groups.values()];
}

/**
 * Reads the sessions with the same session id as one session (spec "One session in two files"). A session found
 * once is returned as it is. Copies are joined by joinCopies, which keeps the `file` of the longest copy; `files`
 * lists every copy. The subagents of every copy (`session.subagents`, otherwise readSubagents next to its file) are
 * joined by subagent id the same way, a missing type or description taken from another copy, and given as
 * `subagents`, so session.mjs buildEvents reads no subagent file again.
 * @param {object[]} sessions from readSession, in the order to keep (by the first copy of each id)
 * @returns {object[]}
 */
export function mergeSessions(sessions) {
  return byId(sessions).map((copies) => {
    if (copies.length === 1) return copies[0];
    const joined = joinCopies(copies);
    const subagents = byId(copies.flatMap((c) => c.subagents ?? (c.file ? readSubagents(c.file) : []))).map((same) => {
      const sub = joinCopies(same);
      const known = same.find((c) => c.type !== 'unknown');
      return known ? { ...sub, type: known.type, description: known.description, toolUseId: known.toolUseId } : sub;
    });
    return { ...joined, files: copies.map((c) => c.file), subagents: subagents.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) };
  });
}
