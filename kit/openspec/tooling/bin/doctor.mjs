#!/usr/bin/env node
// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// One command that tells a developer whether this machine and this repository are ready for sdd-kit work,
// and how to fix what is not. Read-only, except one case: in a terminal (without --yes / --json) it asks whether
// to add each undeclared nested repository of a meta-repository to openspec/clones.
//   node openspec/tooling/bin/doctor.mjs [--json] [--yes]
// Project tools: `openspec/project-tools` (a project file the kit never overwrites; openspec/protocols/apply.md)
// lists the commands the project's checks need, one per line: `<command> — <checks it is needed for>`, or the
// single line `none`. A listed command that is not on the path is a warning, never an error.
// Meta-repository (`openspec/clones` exists; openspec/protocols/metarepo.md): a clone list error is an error, a
// declared clone whose folder is missing is a warning, and a folder up to three levels below the root with its
// own `.git` that the list does not declare is offered (hidden, dependency and build folders and declared clones
// are skipped; a taken name becomes `<parent>-<folder>`). The offer never changes "Ready.". Without the list
// nothing is said about clones. Nothing is ever written inside a clone.
// Subagent model (`x-sdd-kit-subagent-model` in openspec/config.yaml): an unknown value is a warning; without the
// key nothing is said.
// Hub (openspec/changes/hub-client-answers): the `hub` line is `off` unless SDD_HUB_URL and SDD_HUB_TOKEN are set;
// with them one `GET /api/v1/answers/pending` (at most 5 s, in a child process so the check stays synchronous) tells
// whether the Hub answers and takes the token; a failure is a warning, never with the token. The `.mcp.json` line
// warns when the project's `.mcp.json` is missing, not valid JSON or lacks the Hub MCP server `sdd-hub`; the fix is
// the kit update, which registers it. An unknown SDD_HUB_CLIENT_LANGUAGE is a warning (`hub language`) with the Hub on or
// off; without the variable, or with a known value, nothing is said.
// Node: 22.12.0 or newer (the minimum of the OpenSpec 2 npm package), compared by the full version.
// Skills: the drift check of lib/skills.mjs (OpenSpec's `update --dry-run` with the pinned CLI, the file check
// otherwise); drift and a check that could not run are warnings. Every file left in `.claude/commands/opsx/` (OpenSpec
// 1.x wrote them; OpenSpec 2 has none) is a warning naming it.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findRoot, subagentModel, subagentModelWarning, versionAtLeast } from '../lib/project.mjs';
import { skillDrift, openspecBin, SKILLS_FIX, SKILLS_CHECK_COMMAND } from '../lib/skills.mjs';
import { parseArgs, isMain } from '../lib/report.mjs';
import { CLONES_FILE, readClones, mergeEntries, cloneLine } from '../lib/clones.mjs';
import { hubConfig, readClientLanguage, clientLanguageWarning } from '../lib/hub-client.mjs';

const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', timeout: 15000, ...opts, env: { ...process.env, OPENSPEC_TELEMETRY: '0', ...(opts.env || {}) } });
const has = (cmd) => run('sh', ['-c', `command -v '${cmd.replace(/'/g, '')}'`]).status === 0;

export const PROJECT_TOOLS = 'openspec/project-tools';

/** Lines of openspec/project-tools: [{ command, checks }]; [] for `none`, blank lines and `#` comments. */
export function parseProjectTools(content) {
  const out = [];
  for (const raw of String(content).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || /^none\.?$/i.test(line)) continue;
    const m = line.match(/^(\S+)\s*(?:[—–:]|\s-\s)\s*(.*)$/);
    out.push({ command: (m ? m[1] : line.split(/\s+/)[0]).replace(/`/g, ''), checks: m ? m[2].trim() : '' });
  }
  return out;
}

/** Doctor items about the project tools (none when the list is missing or `none`). */
function projectTools(root, add) {
  const file = join(root, PROJECT_TOOLS);
  if (!existsSync(file)) return;
  const tools = parseProjectTools(readFileSync(file, 'utf8'));
  if (!tools.length) return;
  const missing = tools.filter((t) => !has(t.command));
  for (const t of missing) {
    add('warning', 'project tools', `${t.command} is not on the path — needed for: ${t.checks || 'the project\'s checks'}`, `install ${t.command}, or tell the agent how the project runs without it; the agent does not install programs into the system on its own`);
  }
  if (!missing.length) add('ok', 'project tools', `${tools.map((t) => t.command).join(', ')} found`);
}

// Folders never searched for nested repositories: dependencies, build output, caches.
const SKIPPED = new Set(['node_modules', 'bower_components', 'jspm_packages', 'vendor', 'venv', '__pycache__', 'dist', 'build', 'out', 'target', 'coverage', 'tmp', 'openspec']);
const MAX_DEPTH = 3;

/** Undeclared folders with their own `.git`, up to three levels below the root: ['repos/frontend', ...]. */
export function nestedRepositories(root, declaredPaths) {
  const found = [];
  const walk = (rel, depth) => {
    let entries;
    try {
      entries = readdirSync(rel ? join(root, rel) : root, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith('.') || SKIPPED.has(e.name)) continue;
      const path = rel ? `${rel}/${e.name}` : e.name;
      if (declaredPaths.includes(path)) continue;
      if (existsSync(join(root, path, '.git'))) {
        found.push(path);
        continue;
      }
      if (depth < MAX_DEPTH) walk(path, depth + 1);
    }
  };
  walk('', 1);
  return found.sort();
}

/** The line offered for an undeclared repository: its path, or `<parent>-<folder>=<path>` for a taken name. */
export function offeredLine(path, takenNames) {
  const parts = path.split('/');
  const name = parts[parts.length - 1];
  if (!takenNames.includes(name)) return cloneLine({ name, path });
  const alt = parts.length > 1 ? `${parts[parts.length - 2]}-${name}` : `${name}-2`;
  return cloneLine({ name: alt, path });
}

/** Doctor items about the clone list (none without openspec/clones). */
function clones(root, add) {
  const list = readClones(root);
  if (!list.present) return;
  for (const e of list.errors) add('error', 'clones', `${CLONES_FILE}:${e.line}: ${e.message}`, `fix the line in ${CLONES_FILE}: <path> or <name>=<path>, a path inside the root, names from letters, digits, -, _, .`);
  for (const c of list.clones.filter((x) => !x.exists)) add('warning', 'clones', `the clone \`${c.name}\` at ${c.path} is missing`, `clone the repository into ${c.path}, or remove its line from ${CLONES_FILE}`);
  const present = list.clones.filter((x) => x.exists);
  if (!list.errors.length) add('ok', 'clones', present.length ? `${present.length} clone(s) declared and present: ${present.map((c) => c.name).join(', ')}` : `${CLONES_FILE} declares no present clone`);
  const taken = list.clones.map((c) => c.name);
  for (const path of nestedRepositories(root, list.clones.map((c) => c.path))) {
    const line = offeredLine(path, taken);
    taken.push(line.includes('=') ? line.split('=')[0] : path.split('/').pop());
    const item = add('warning', 'clones', `${path} has its own git but is not declared in ${CLONES_FILE}`, `add the line \`${line}\` to ${CLONES_FILE} if it is a clone of this meta-repository`);
    item.offer = { path, line };
  }
}

const HUB_CLIENT = pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'hub-client.mjs')).href;
/** Waits this long for the Hub in the reachability check. */
export const HUB_CHECK_MS = 5000;

/** Doctor item about the Hub: off without the variables, else whether `GET /api/v1/answers/pending` answers. */
function hub(add, update) {
  const cfg = hubConfig(process.env);
  if (!cfg) {
    add('ok', 'hub', 'off (SDD_HUB_URL and SDD_HUB_TOKEN are not both set)');
    return;
  }
  const script = `import { pendingAnswers } from ${JSON.stringify(HUB_CLIENT)};
const cfg = JSON.parse(process.env.SDD_DOCTOR_HUB);
try { await pendingAnswers(cfg, { timeoutMs: ${HUB_CHECK_MS} }); console.log(JSON.stringify({ ok: true })); }
catch (e) { console.log(JSON.stringify({ ok: false, kind: e.kind ?? 'other', message: String(e.message) })); }`;
  const r = run(process.execPath, ['--input-type=module', '-e', script], { timeout: HUB_CHECK_MS * cfg.timeScale + 10000, env: { SDD_DOCTOR_HUB: JSON.stringify(cfg) } });
  let out = null;
  try {
    out = JSON.parse(String(r.stdout).trim().split('\n').pop());
  } catch {
    out = null;
  }
  const scrub = (text) => String(text).split(cfg.token).join('***');
  if (out?.ok) {
    add('ok', 'hub', `the Hub at ${scrub(cfg.url)} is reachable and takes the token`);
    return;
  }
  const message = out ? scrub(out.message) : 'the Hub check could not run';
  const fix = {
    unreachable: 'check SDD_HUB_URL and the network; until the Hub answers, the hooks skip it and the Hub tools answer with an error',
    token: 'set SDD_HUB_TOKEN to a token of this project from the Hub',
    'too-old': update,
  }[out?.kind] ?? 'check SDD_HUB_URL and SDD_HUB_TOKEN';
  add('warning', 'hub', message, fix);
}

/** Doctor item about SDD_HUB_CLIENT_LANGUAGE: a warning for an unknown value, with the Hub on or off. */
function hubLanguage(add) {
  const { unknownLanguage } = readClientLanguage(process.env);
  if (unknownLanguage) add('warning', 'hub language', clientLanguageWarning(unknownLanguage), 'set SDD_HUB_CLIENT_LANGUAGE to az, ru or en, or remove it');
}

/** Doctor item about `.mcp.json`: the Hub MCP server `sdd-hub` registered or not. */
function mcpConfig(root, add, update) {
  const file = join(root, '.mcp.json');
  const notRegistered = 'the Hub MCP server sdd-hub is not registered';
  if (!existsSync(file)) {
    add('warning', '.mcp.json', `.mcp.json is missing: ${notRegistered}`, update);
    return;
  }
  let config;
  try {
    config = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    add('warning', '.mcp.json', `.mcp.json is not valid JSON: ${notRegistered}`, `fix the JSON of .mcp.json, then ${update}`);
    return;
  }
  const servers = config && typeof config === 'object' ? config.mcpServers : null;
  if (servers && typeof servers === 'object' && !Array.isArray(servers) && Object.hasOwn(servers, 'sdd-hub')) add('ok', '.mcp.json', 'the Hub MCP server sdd-hub is registered');
  else add('warning', '.mcp.json', `${notRegistered} in .mcp.json`, update);
}

/** Human-readable doctor result: one line per item, the fixes, and "Ready." or the problem count. */
export function formatDoctor(items) {
  const mark = { ok: '✓', warning: '!', error: '✗' };
  const out = [];
  for (const i of items) {
    out.push(`${mark[i.level]} ${i.check}: ${i.message}`);
    if (i.fix) out.push(`    fix: ${i.fix}`);
  }
  const errors = items.filter((i) => i.level === 'error').length;
  out.push(errors ? `\n${errors} problem(s) to fix before working with sdd-kit.` : '\nReady.');
  return out.join('\n');
}

export const NODE_MINIMUM = '22.12.0';

/** Files under .claude/commands/opsx/, relative to the root, sorted. */
function leftoverCommandFiles(root) {
  const out = [];
  const walk = (rel) => {
    let entries;
    try {
      entries = readdirSync(join(root, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.isDirectory()) walk(`${rel}/${e.name}`);
      else out.push(`${rel}/${e.name}`);
    }
  };
  walk('.claude/commands/opsx');
  return out.sort();
}

/** Doctor items about the skills: drift, a check that could not run, or ok. */
function skills(root, kit, version, add) {
  const d = skillDrift(root, kit, { bin: openspecBin(), version });
  if (d.failed) add('warning', 'skills', `the skill check could not run: ${d.failed}`, `run ${SKILLS_CHECK_COMMAND} to see why`);
  else if (d.drift.length) add('warning', 'skills', `OpenSpec skills differ from the kit profile: ${d.drift.join('; ')}`, SKILLS_FIX);
  else add('ok', 'skills', 'OpenSpec skills follow the kit profile');
}

/**
 * The health check items. `nodeVersion` replaces the running Node's version (tests).
 */
export function doctor(root, { nodeVersion = process.versions.node } = {}) {
  const items = []; // {level: ok|warning|error, check, message, fix?}
  const add = (level, check, message, fix) => {
    const item = { level, check, message, ...(fix ? { fix } : {}) };
    items.push(item);
    return item;
  };

  if (versionAtLeast(nodeVersion, NODE_MINIMUM)) add('ok', 'node', `Node ${nodeVersion}`);
  else add('error', 'node', `Node ${nodeVersion} is too old`, 'install Node 22.12 or newer');

  const kitFile = join(root, 'openspec', 'tooling', 'kit.json');
  const kit = existsSync(kitFile) ? JSON.parse(readFileSync(kitFile, 'utf8')) : null;
  if (!kit) {
    add('error', 'kit', 'sdd-kit is not installed in this repository', 'npx github:cmdtorch/sdd_kit install (see the kit README)');
    return items;
  }
  add('ok', 'kit', `sdd-kit ${kit.kitVersion}`);

  const os = run(openspecBin(), ['--version']);
  if (os.status !== 0) add('error', 'openspec', 'the openspec CLI was not found', `npm i -g @fission-ai/openspec@${kit.openspecVersion}`);
  else if (os.stdout.trim() !== kit.openspecVersion) add('error', 'openspec', `openspec ${os.stdout.trim()} is installed, the kit needs ${kit.openspecVersion}`, `npm i -g @fission-ai/openspec@${kit.openspecVersion}`);
  else add('ok', 'openspec', `openspec ${kit.openspecVersion}`);

  if (has('claude')) add('ok', 'claude', `Claude Code ${run('claude', ['--version']).stdout.trim().split(' ')[0]}`);
  else add('warning', 'claude', 'Claude Code was not found on PATH', 'install Claude Code: https://code.claude.com');

  if (run('git', ['rev-parse', '--git-dir'], { cwd: root }).status !== 0) add('warning', 'git', 'not a git repository: test markers are found through git, CI needs it', 'git init');

  const manifestFile = join(root, 'openspec', 'tooling', 'kit-manifest.json');
  if (existsSync(manifestFile)) {
    const m = JSON.parse(readFileSync(manifestFile, 'utf8'));
    const bad = Object.entries(m.files).filter(([rel, hash]) => !existsSync(join(root, rel)) || createHash('sha256').update(readFileSync(join(root, rel))).digest('hex') !== hash);
    if (bad.length) add('warning', 'kit files', `${bad.length} kit file(s) edited or missing: ${bad.slice(0, 5).map(([r]) => r).join(', ')}${bad.length > 5 ? ', …' : ''}`, `kit updates will not touch them; restore with: npx github:cmdtorch/sdd_kit#v${kit.kitVersion} update --force (backups are kept)`);
    else add('ok', 'kit files', `${Object.keys(m.files).length} kit files unchanged`);
  }

  const settings = join(root, '.claude', 'settings.json');
  const st = existsSync(settings) ? readFileSync(settings, 'utf8') : '';
  const hooks = ['session-start', 'answers-gate', 'archive-gate', 'boundary-guard', 'artifact-feedback', 'e2e-prune-reminder', 'schema-starter', 'review-run-limit', 'planning-continue', 'planning-prompt', 'hub-upload', 'hub-answers'].filter((h) => !st.includes(`openspec/tooling/hooks/${h}.mjs`));
  if (hooks.length) add('error', 'hooks', `kit hooks missing in .claude/settings.json: ${hooks.join(', ')}`, `npx github:cmdtorch/sdd_kit#v${kit.kitVersion} update`);
  else add('ok', 'hooks', 'kit hooks registered in .claude/settings.json');

  skills(root, kit, os.status === 0 ? os.stdout.trim() : null, add);
  for (const file of leftoverCommandFiles(root)) add('warning', 'commands', `${file} is left from OpenSpec 1.x`, 'delete it: OpenSpec 2 has no /opsx commands');

  const model = subagentModel(root);
  if (!model.known) add('warning', 'subagent model', subagentModelWarning(model.value), 'fix the value in openspec/config.yaml; until then implementation subagents run on the main chat\'s model');
  else if (model.value) add('ok', 'subagent model', `${model.value} (x-sdd-kit-subagent-model)`);

  const update = `npx github:cmdtorch/sdd_kit#v${kit.kitVersion} update`;
  mcpConfig(root, add, update);
  hub(add, update);
  hubLanguage(add);

  projectTools(root, add);
  clones(root, add);
  return items;
}

/** Terminal questions of the health check: { ask(question) → answer, say(text) }. */
function terminalIo() {
  return {
    async ask(question) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try {
        return await rl.question(question);
      } finally {
        rl.close();
      }
    },
    say: (text) => console.log(text),
  };
}

/**
 * The health check with its one question: in a terminal (`interactive`), each undeclared nested repository is
 * offered, and on "yes" its line is appended to openspec/clones. Without a terminal it only reports. Returns the
 * items, an added repository reported as ok.
 */
export async function runDoctor(root, { interactive = false, io = terminalIo() } = {}) {
  const items = doctor(root);
  if (!interactive) return items;
  for (const item of items.filter((i) => i.offer)) {
    const answer = String(await io.ask(`${item.offer.path} has its own git but is not declared in ${CLONES_FILE}. Add the line \`${item.offer.line}\`? [y/N] `)).trim().toLowerCase();
    if (!answer.startsWith('y')) continue;
    const file = join(root, CLONES_FILE);
    const m = mergeEntries(readFileSync(file, 'utf8'), [item.offer.line]);
    if (m.errors.length) {
      io.say(`  not added: ${m.errors.join('; ')}`);
      continue;
    }
    writeFileSync(file, m.content);
    Object.assign(item, { level: 'ok', message: `added \`${item.offer.line}\` to ${CLONES_FILE}` });
    delete item.fix;
    delete item.offer;
  }
  return items;
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), ['json', 'help', 'yes']);
  if (args.help) {
    console.log('Usage: doctor.mjs [--json] [--yes] [--root <dir>]');
    process.exit(0);
  }
  const root = args.root || findRoot();
  if (!root) {
    console.error('sdd-kit doctor: no openspec/ directory found — run it inside a repository that has the kit installed');
    process.exit(1);
  }
  const items = await runDoctor(root, { interactive: Boolean(process.stdin.isTTY) && !args.yes && !args.json });
  const errors = items.filter((i) => i.level === 'error').length;
  if (args.json) console.log(JSON.stringify({ ok: !errors, items }, null, 2));
  else console.log(formatDoctor(items));
  process.exit(errors ? 1 : 0);
}
