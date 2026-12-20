// Builds synthetic Claude Code session logs for the profiler tests, in the record shapes of Claude Code 2.1.x
// (openspec/changes/session-profiler/sources/D1.md), so every test states its own times instead of sharing a
// large fixture file. Nothing here comes from a real log.
//
//   const log = sessionLog({ id: 's1' })
//     .human('10:00:00', 'add the export')
//     .model(['10:00:05', '10:00:09'], { id: 'm1', usage: { output: 900 }, tools: [{ id: 't1', name: 'Read',
//       input: { file_path: '/p/a.txt' } }] })
//     .result('10:00:13', 't1');
//   const agent = log.subagent({ id: 'a1', type: 'task-implementer', description: 'Group 2', toolUseId: 't2' });
//   agent.human('10:01:00', 'task text').model('10:01:10', { usage: { cacheRead: 21000 } });
//   const file = log.write(logsDir); // <logsDir>/<project>/s1.jsonl, subagents in <logsDir>/<project>/s1/subagents/
//
// `sessionLog({ cwd: '/work/app' })` writes that working folder into every record (and the subagents' records),
// as Claude Code does; without `cwd` no record has one.
//
// Times: a number is epoch ms; `HH:MM[:SS[.mmm]]` is that time of the builder's `day` (UTC); any other string is
// parsed as an ISO date. Every method returns the builder, so calls chain; `subagent()` returns the subagent's
// own builder.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Epoch ms of a time given as epoch ms, `HH:MM[:SS[.mmm]]` of `day`, or an ISO string. */
export function toMs(at, day = '2026-01-01') {
  if (typeof at === 'number') return at;
  if (/^\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/.test(at)) {
    const full = at.length === 5 ? `${at}:00` : at;
    return Date.parse(`${day}T${full}Z`);
  }
  const ms = Date.parse(at);
  if (Number.isNaN(ms)) throw new Error(`session-log: bad time ${at}`);
  return ms;
}

/**
 * A builder of one session log (a main session, or a subagent when made by `subagent()`).
 * @param {{ id?: string, project?: string, day?: string, cwd?: string }} [options]
 */
export function sessionLog({ id = 'session-1', project = 'project-a', day = '2026-01-01', cwd = null } = {}) {
  return new SessionLog({ id, project, day, cwd, sidechain: null });
}

class SessionLog {
  constructor({ id, project, day, cwd = null, sidechain }) {
    this.id = id;
    this.project = project;
    this.day = day;
    this.cwd = cwd;
    this.sidechain = sidechain; // null for a main session, else { agentId, meta } of a subagent
    this.lines = [];
    this.subagents = [];
    this.n = 0;
  }

  base(at) {
    this.n += 1;
    return {
      parentUuid: null,
      isSidechain: Boolean(this.sidechain),
      ...(this.sidechain ? { agentId: this.sidechain.agentId } : {}),
      uuid: `${this.id}-u${this.n}`,
      timestamp: new Date(toMs(at, this.day)).toISOString(),
      ...(this.cwd ? { cwd: this.cwd } : {}),
      sessionId: this.id,
      version: '2.1.334',
    };
  }

  /** Appends any record object as one line, as is. */
  record(obj) {
    this.lines.push(JSON.stringify(obj));
    return this;
  }

  /** Appends a raw line, e.g. a line that is not valid JSON. */
  raw(line = '{"type":"assistant", broken') {
    this.lines.push(line);
    return this;
  }

  /** A user text record typed by a human. */
  human(at, text = 'hello') {
    return this.record({ ...this.base(at), type: 'user', message: { role: 'user', content: [{ type: 'text', text }] } });
  }

  /** A user text record inserted by the tool or a hook: `isMeta: true` unless `{ meta: false }` (then only its
   * text, e.g. `Stop hook feedback: ...`, tells it apart). */
  inserted(at, text = '<system-reminder>x</system-reminder>', { meta = true } = {}) {
    return this.record({
      ...this.base(at),
      type: 'user',
      message: { role: 'user', content: [{ type: 'text', text }] },
      ...(meta ? { isMeta: true } : {}),
    });
  }

  /** A task notification: a user record that tells the agent that background work (a background subagent, a
   * background command or a monitor) ended; the text starts with `<task-notification>`. `toolUseId` adds the
   * `<tool-use-id>` of the call that started a background command; `summary` adds a `<summary>` line. */
  notification(at, taskId = 'task-1', { toolUseId = null, status = 'completed', summary = null } = {}) {
    const lines = ['<task-notification>', `<task-id>${taskId}</task-id>`];
    if (toolUseId) lines.push(`<tool-use-id>${toolUseId}</tool-use-id>`);
    lines.push(`<status>${status}</status>`);
    if (summary) lines.push(`<summary>${summary}</summary>`);
    lines.push('</task-notification>');
    return this.record({ ...this.base(at), type: 'user', message: { role: 'user', content: lines.join('\n') } });
  }

  /**
   * One model call (one `message.id`), split over one record per time in `at`. Every record carries the same
   * usage, as real logs do. The tool_use blocks go into the last records; the others hold a text block.
   * @param {string|number|Array<string|number>} at
   * @param {{ id?: string, usage?: { input?: number, cacheRead?: number, cacheWrite?: number, output?: number },
   *   tools?: Array<{ id: string, name: string, input?: object }>, stopReason?: string }} [options]
   */
  model(at, { id, usage = {}, tools = [], stopReason } = {}) {
    const times = Array.isArray(at) ? at : [at];
    const messageId = id ?? `msg_${this.id}_${this.n + 1}`;
    const u = {
      input_tokens: usage.input ?? 2,
      cache_creation_input_tokens: usage.cacheWrite ?? 0,
      cache_read_input_tokens: usage.cacheRead ?? 0,
      output_tokens: usage.output ?? 10,
    };
    const toolBlocks = tools.map((t) => ({ type: 'tool_use', id: t.id, name: t.name, input: t.input ?? {} }));
    const reason = stopReason ?? (tools.length ? 'tool_use' : 'end_turn');
    // records [0, textCount) hold text; the rest one tool_use each, the last one every remaining tool_use
    const textCount = times.length - Math.min(toolBlocks.length, times.length);
    times.forEach((t, i) => {
      let content;
      if (i < textCount) content = [{ type: 'text', text: 'model text' }];
      else if (i === times.length - 1) content = toolBlocks.slice(i - textCount);
      else content = [toolBlocks[i - textCount]];
      this.record({
        ...this.base(t),
        type: 'assistant',
        message: {
          model: 'claude-test',
          id: messageId,
          type: 'message',
          role: 'assistant',
          content,
          stop_reason: reason,
          usage: u,
        },
      });
    });
    return this;
  }

  /** The result of a tool call, as a user record with a tool_result block. */
  result(at, toolUseId, { isError = false, text = 'ok' } = {}) {
    const block = { type: 'tool_result', tool_use_id: toolUseId, content: text };
    if (isError) block.is_error = true;
    return this.record({
      ...this.base(at),
      type: 'user',
      message: { role: 'user', content: [block] },
      toolUseResult: isError ? `Error: ${text}` : { stdout: text },
    });
  }

  /** A hook run record (an attachment with `durationMs`), e.g. `{ name: 'PostToolUse:Write', durationMs: 1200 }`. */
  hook(at, { name = 'PostToolUse:Write', event, durationMs = 100, type = 'hook_success', toolUseId = 'x' } = {}) {
    return this.record({
      ...this.base(at),
      type: 'attachment',
      attachment: {
        type,
        hookName: name,
        toolUseID: toolUseId,
        hookEvent: event ?? name.split(':')[0],
        content: '',
        stdout: '',
        stderr: '',
        exitCode: 0,
        command: 'node hook.mjs',
        durationMs,
      },
    });
  }

  /** A hook that blocked: a `hook_blocking_error` attachment (`Stop` keeps a turn going, `PreToolUse` blocks a call). */
  hookBlock(at, { name = 'Stop', event, toolUseId = 'x' } = {}) {
    return this.record({
      ...this.base(at),
      type: 'attachment',
      attachment: {
        type: 'hook_blocking_error',
        hookName: name,
        toolUseID: toolUseId,
        hookEvent: event ?? name.split(':')[0],
        blockingError: { blockingError: 'blocked', command: 'node hook.mjs' },
      },
    });
  }

  /** A failed API request that is retried after `retryInMs`. */
  apiError(at, retryInMs = 1000) {
    return this.record({
      ...this.base(at),
      type: 'system',
      subtype: 'api_error',
      level: 'error',
      error: { message: '529 overloaded', status: 529 },
      retryInMs,
      retryAttempt: 1,
      maxRetries: 10,
    });
  }

  /**
   * Starts a subagent log of this session and returns its builder. `type`, `description` and `toolUseId` go into
   * its description file `agent-<id>.meta.json`; `meta: false` writes no description file.
   */
  subagent({ id = `a${this.subagents.length + 1}`, type = 'general-purpose', description = 'a task', toolUseId = null, meta = true } = {}) {
    const child = new SessionLog({
      id: this.id,
      project: this.project,
      day: this.day,
      cwd: this.cwd,
      sidechain: { agentId: id, meta: meta ? { agentType: type, description, toolUseId } : null },
    });
    this.subagents.push(child);
    return child;
  }

  /** The log as JSONL text. */
  text() {
    return this.lines.length ? `${this.lines.join('\n')}\n` : '';
  }

  /** Writes the session (and its subagents) under `logsDir` and returns the path of the main file. */
  write(logsDir) {
    const dir = join(logsDir, this.project);
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${this.id}.jsonl`);
    writeFileSync(file, this.text());
    if (this.subagents.length) {
      const subDir = join(dir, this.id, 'subagents');
      mkdirSync(subDir, { recursive: true });
      for (const s of this.subagents) {
        const { agentId, meta } = s.sidechain;
        writeFileSync(join(subDir, `agent-${agentId}.jsonl`), s.text());
        if (meta) writeFileSync(join(subDir, `agent-${agentId}.meta.json`), JSON.stringify(meta));
      }
    }
    return file;
  }
}
