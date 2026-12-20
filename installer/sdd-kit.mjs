#!/usr/bin/env node
// sdd-kit installer. Zero dependencies (D3).
//
//   sdd-kit install   [--target <dir>] [--questions-language <lang>] [--keep-default-schema]
//                     [--metarepo [<entries>]] [--skip-openspec] [--force] [--dry-run] [--yes] [--json]
//   sdd-kit update    (same as install; safe to re-run)
//   sdd-kit status    [--target <dir>] [--json]
//   sdd-kit uninstall [--target <dir>] [--force] [--dry-run] [--json]
//
// What install does (CLAUDE.md "Installer", D6, D9, D10, D12, D20, D22):
//   1. runs `openspec init --scope project --tools claude` with the kit profile when the project has no openspec/
//      yet: the OpenSpec skills go to .agents/skills/ with links in .claude/skills/, never machine-wide
//   2. copies kit/openspec/** into openspec/ (protocols, schemas, tooling); files edited locally
//      are never overwritten (manifest of hashes; --force backs them up and replaces them)
//   3. adds the kit block to openspec/config.yaml context, sets `schema: clarify` as the default and
//      `skillsScope: project` (so `openspec update` never asks where to keep the skills)
//   4. merges the kit hooks into .claude/settings.json (project hooks are kept) and copies the thin
//      agents and commands into .claude/
//   5. patches .gitignore (openspec/ and the shared parts of .claude/ are versioned) and merges the Hub MCP server
//      `sdd-hub` into .mcp.json (lib/mcp-config.mjs; the project's servers are kept, an invalid file stops the
//      install before any write; uninstall removes only the entry, and the file when the kit created it)
//   6. runs `openspec update` through the kit wrapper, then lint-kit as a self-check
//   7. on an update from a kit pinned to OpenSpec 1.x (the project's old kit.json, read before files are written),
//      lists the active changes and names the skills that continue them (/openspec-continue-change,
//      /openspec-apply-change): OpenSpec 2 has no /opsx commands
//   8. meta-repository (openspec/protocols/metarepo.md): `--metarepo [<entries>]`, or the answers in a terminal
//      (install only, never update), merge clone entries into `openspec/clones`. That list is a project file
//      outside the kit manifest: update and uninstall never change it, and nothing is written inside a clone.
//   9. `update` only, before any question and any write: an active change on a removed test-case schema
//      (clarify-ai-qa, clarify-qa) stops it with exit code 1, also with --yes; the message names each such change
//      and says how to go on (archive it, or switch it to clarify and delete its test-cases.md)
// Everything is planned and validated first; nothing is written when a step cannot be done safely.
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync, readdirSync, rmdirSync, statSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { listFiles, readManifest, planFiles, nextManifest, sha256, MANIFEST } from './lib/manifest.mjs';
import { patchGitignore, unpatchGitignore } from './lib/gitignore.mjs';
import { MCP_FILE, McpConfigError, parseMcp, mergeMcp, removeMcpEntry, hasMcpEntry, formatMcp } from './lib/mcp-config.mjs';
import { kitBlock, upsertKitBlock, removeKitBlock, currentQuestionsLanguage, currentSchema, setSchema, currentSkillsScope, setSkillsScope, removeSkillsScope, ConfigEditError } from './lib/config-edit.mjs';
import { mergeSettings, removeKitHooks, formatSettings } from '../kit/openspec/tooling/lib/settings-merge.mjs';
import { parseArgs } from '../kit/openspec/tooling/lib/report.mjs';
import { KIT_SCHEMAS, runOpenspec } from '../kit/openspec/tooling/lib/project.mjs';
import { CLONES_FILE, mergeEntries } from '../kit/openspec/tooling/lib/clones.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const USAGE = `sdd-kit — Spec-Driven Development kit for OpenSpec + Claude Code

Usage:
  sdd-kit install   [options]   install or update the kit in a project (safe to re-run)
  sdd-kit update    [options]   same as install
  sdd-kit status    [options]   show what is installed and what was edited locally
  sdd-kit uninstall [options]   remove the kit (keeps your changes, specs and edited files)

Options:
  --target <dir>               project root (default: current directory)
  --questions-language <lang>  language of clarifying questions (default: keep current, else English)
  --keep-default-schema        do not make "clarify" the default schema for new changes
  --metarepo [<entries>]       a meta-repository: application clones in sub-folders, each with its own git;
                               entries are comma-separated, "<path>" or "<name>=<path>" (repos/backend,
                               web=repos/frontend), merged into openspec/clones; alone it creates the list
  --skip-openspec              do not run the openspec CLI (no init/update of skills)
  --allow-version-mismatch     accept an openspec CLI other than the pinned version (not recommended)
  --force                      replace locally edited kit files (a .sdd-kit-backup copy is kept);
                               uninstall: remove the kit even if changes still use its schemas
  --dry-run                    show the plan, write nothing
  --yes                        never ask questions
  --json                       machine-readable output
  --version                    print the kit version and the pinned OpenSpec version
  --help                       show this help`;

class InstallError extends Error {}


function kitPaths(kitDir) {
  return {
    openspecSrc: join(kitDir, 'openspec'),
    claudeSrc: join(kitDir, 'claude'),
    configFragment: join(kitDir, 'config-fragment.yaml'),
    settingsFragment: join(kitDir, 'claude-settings.fragment.json'),
    kitJson: join(kitDir, 'openspec', 'tooling', 'kit.json'),
  };
}

function readText(p) {
  return existsSync(p) ? readFileSync(p, 'utf8') : null;
}

function writeFileEnsured(p, content) {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
}

// every OpenSpec process runs with the kit profile and an empty temporary HOME (runOpenspec in lib/project.mjs),
// so nothing outside the project is read or written
function openspecRun(args, { xdg, bin, cwd }) {
  const r = runOpenspec(bin, args, { xdg, cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (r.error) throw new InstallError(`cannot run "${bin}": ${r.error.message}`);
  if (r.status !== 0) throw new InstallError(`"openspec ${args.join(' ')}" failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

function checkOpenspec(bin, pinned, allowMismatch, xdg) {
  const r = runOpenspec(bin, ['--version'], { xdg, encoding: 'utf8' });
  if (r.error || r.status !== 0) {
    throw new InstallError(`the openspec CLI was not found. Install the pinned version first:\n  npm i -g @fission-ai/openspec@${pinned}\n(or pass --skip-openspec)`);
  }
  const v = r.stdout.trim();
  if (v !== pinned && !allowMismatch) {
    throw new InstallError(`openspec ${v} is installed, the kit is pinned to ${pinned} (D12):\n  npm i -g @fission-ai/openspec@${pinned}\n(or pass --allow-version-mismatch)`);
  }
  return v;
}

/** Terminal questions: { ask(question) → answer, say(text) }; tests inject their own answers. */
export function terminalIo() {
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

async function askLanguage(io, defaultLang) {
  const a = String(await io.ask(`Language of the clarifying questions [${defaultLang}]: `)).trim();
  return a || defaultLang;
}

/** Comma-separated `--metarepo` entries ('' or true: the flag alone, no entry). */
export function splitEntries(value) {
  if (value === true || value === undefined || value === null) return [];
  return String(value).split(',').map((e) => e.trim()).filter(Boolean);
}

/** "meta-repository or single repository"; then clone paths until an empty answer (install in a terminal). */
async function askRepositoryKind(io, current) {
  const kind = String(await io.ask('Is this project a meta-repository (application clones in sub-folders, each with its own git) or a single repository? [m]eta-repository / [s]ingle repository [single]: ')).trim().toLowerCase();
  if (!kind.startsWith('m')) return null;
  const entries = [];
  let content = current;
  for (;;) {
    const answer = String(await io.ask('Clone path relative to the root (repos/backend, or name=path); empty to finish: ')).trim();
    if (!answer) return entries;
    const m = mergeEntries(content, [answer]);
    if (m.errors.length) {
      io.say(`  ${m.errors.join('; ')} — enter the path again`);
      continue;
    }
    if (!m.added.length) io.say(`  ${answer} is already declared`);
    entries.push(answer);
    content = m.content;
  }
}

/** Builds the full install plan without writing anything. */
export function planInstall(opts) {
  const { root, kitDir, force = false, keepDefaultSchema = false, questionsLanguage = null, willInitOpenspec = false } = opts;
  const k = kitPaths(kitDir);
  const kit = JSON.parse(readFileSync(k.kitJson, 'utf8'));
  const plan = { root, kitVersion: kit.kitVersion, openspecVersion: kit.openspecVersion, steps: [], warnings: [] };

  // files
  const manifest = readManifest(root);
  const kitFiles = listFiles(k.openspecSrc, 'openspec');
  Object.assign(kitFiles, listFiles(k.claudeSrc, '.claude')); // thin agents and commands (D9)
  delete kitFiles[MANIFEST];
  plan.files = planFiles(root, kitFiles, manifest, { force });
  plan.manifest = nextManifest(kit.kitVersion, plan.files);

  // .mcp.json: the Hub MCP server sdd-hub, merged with the project's servers
  const mcpPath = join(root, MCP_FILE);
  const mcpOld = readText(mcpPath);
  let mcpObj;
  try {
    mcpObj = parseMcp(mcpOld);
  } catch (e) {
    if (e instanceof McpConfigError) throw new InstallError(e.message);
    throw e;
  }
  const mcpMerged = mergeMcp(mcpObj);
  const mcpSame = mcpOld !== null && JSON.stringify(mcpMerged) === JSON.stringify(mcpObj);
  plan.mcp = { path: mcpPath, old: mcpOld, new: mcpSame ? mcpOld : formatMcp(mcpMerged) };
  // uninstall removes the file only when the kit created it
  if (manifest?.mcpCreated === true || mcpOld === null) plan.manifest.mcpCreated = true;

  // config.yaml
  const cfgPath = join(root, 'openspec', 'config.yaml');
  const cfgOld = readText(cfgPath);
  if (cfgOld === null && !willInitOpenspec) plan.warnings.push('openspec/config.yaml does not exist; a minimal one is created');
  let cfgNew = cfgOld ?? 'schema: spec-driven\n';
  const lang = questionsLanguage || (cfgOld && currentQuestionsLanguage(cfgOld)) || 'English';
  try {
    cfgNew = upsertKitBlock(cfgNew, kitBlock(k.configFragment, lang));
    const schema = currentSchema(cfgNew);
    if (!keepDefaultSchema && (schema === null || schema === 'spec-driven')) cfgNew = setSchema(cfgNew, 'clarify');
    else if (!keepDefaultSchema && REMOVED_SCHEMAS.includes(schema)) {
      // a schema the kit removed no longer exists: `openspec new change` would fail on it
      cfgNew = setSchema(cfgNew, 'clarify');
      plan.warnings.push(`default schema "${schema}" was removed from the kit; it is replaced by "clarify" in openspec/config.yaml`);
    } else if (!keepDefaultSchema && !KIT_SCHEMAS.includes(schema)) plan.warnings.push(`default schema "${schema}" is kept (it is not spec-driven); new changes will not use "clarify" unless asked`);
    const scope = currentSkillsScope(cfgNew);
    if (scope !== null && scope !== 'project') plan.warnings.push(`skillsScope "${scope}" in openspec/config.yaml is replaced by "project": the kit keeps the OpenSpec skills in the project`);
    cfgNew = setSkillsScope(cfgNew);
  } catch (e) {
    if (e instanceof ConfigEditError) throw new InstallError(e.message);
    throw e;
  }
  plan.config = { path: cfgPath, old: cfgOld, new: cfgNew, questionsLanguage: lang, deferred: willInitOpenspec };

  // settings.json
  const setPath = join(root, '.claude', 'settings.json');
  const setOld = readText(setPath);
  let setObj;
  try {
    setObj = setOld === null || !setOld.trim() ? {} : JSON.parse(setOld);
  } catch (e) {
    throw new InstallError(`.claude/settings.json is not valid JSON (${e.message}); fix it first — nothing was changed`);
  }
  let merged;
  try {
    merged = mergeSettings(setObj, JSON.parse(readFileSync(k.settingsFragment, 'utf8')));
  } catch (e) {
    throw new InstallError(`cannot merge .claude/settings.json: ${e.message}`);
  }
  // keep the file byte-for-byte when the merge changes nothing (re-runs must not reformat it)
  const sameContent = setOld !== null && JSON.stringify(merged) === JSON.stringify(setObj);
  plan.settings = { path: setPath, old: setOld, new: sameContent ? setOld : formatSettings(merged) };

  // .gitignore
  const giPath = join(root, '.gitignore');
  const giOld = readText(giPath);
  plan.gitignore = { path: giPath, old: giOld, new: patchGitignore(giOld) };
  return plan;
}

function put(src, target) {
  mkdirSync(dirname(target), { recursive: true });
  if (typeof src === 'string') copyFileSync(src, target);
  else writeFileSync(target, src.content);
}

function applyFiles(root, files) {
  const done = [];
  for (const a of files) {
    const target = join(root, a.rel);
    if (['create', 'update', 'restore'].includes(a.op)) {
      put(a.src, target);
    } else if (a.op === 'overwrite') {
      if (existsSync(target)) copyFileSync(target, target + '.sdd-kit-backup');
      put(a.src, target);
    } else if (a.op === 'delete') {
      rmSync(target);
      pruneEmptyDirs(dirname(target), a.rel.startsWith('openspec/') ? join(root, 'openspec') : root);
    }
    done.push(a);
  }
  return done;
}

function pruneEmptyDirs(dir, stopAt) {
  let d = dir;
  while (d.startsWith(stopAt) && d !== stopAt && existsSync(d) && statSync(d).isDirectory() && readdirSync(d).length === 0) {
    rmdirSync(d);
    d = dirname(d);
  }
}

const changed = (s) => s.old !== s.new;

/**
 * The active changes of a project whose installed kit was pinned to OpenSpec 1.x (`openspecVersion` of its old
 * `openspec/tooling/kit.json`): every folder of `openspec/changes/` except `archive/`. Empty for any other project.
 */
export function activeChangesBeforeOpenspec2(root) {
  let old;
  try {
    old = JSON.parse(readFileSync(join(root, 'openspec', 'tooling', 'kit.json'), 'utf8'));
  } catch {
    return [];
  }
  if (String(old?.openspecVersion ?? '').split('.')[0] !== '1') return [];
  const dir = join(root, 'openspec', 'changes');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== 'archive')
    .map((e) => e.name)
    .sort();
}

/** The message of an update from OpenSpec 1.x with active changes. */
export function activeChangesMessage(names) {
  return [
    `active changes made with OpenSpec 1.x: ${names.join(', ')}.`,
    'They go on with the OpenSpec skills: /openspec-continue-change <name> to plan, /openspec-apply-change <name> to implement.',
  ].join('\n  ');
}

/** The test-case schemas removed in kit 0.12.0: a change on one of them has no schema after the update. */
export const REMOVED_SCHEMAS = ['clarify-ai-qa', 'clarify-qa'];

/**
 * The active changes (every folder of `openspec/changes/` except `archive/`) whose `.openspec.yaml` names a removed
 * schema, as { name, schema }. A change without a readable `schema:` line is skipped.
 */
export function changesOnRemovedSchemas(root) {
  const dir = join(root, 'openspec', 'changes');
  if (!existsSync(dir)) return [];
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name === 'archive') continue;
    let text;
    try {
      text = readFileSync(join(dir, e.name, '.openspec.yaml'), 'utf8');
    } catch {
      continue;
    }
    const schema = text.match(/^schema:\s*["']?([^"'\s#]+)["']?\s*(?:#.*)?$/m)?.[1];
    if (REMOVED_SCHEMAS.includes(schema)) out.push({ name: e.name, schema });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** The message of an update stopped by changes on a removed schema. */
export function removedSchemasMessage(changes) {
  return [
    `the update stopped: active changes use a test-case schema that this kit no longer has: ${changes.map((c) => `${c.name} (${c.schema})`).join(', ')}.`,
    'For each of them, archive it first, or switch it to `clarify` (schema: clarify in its .openspec.yaml) and delete its test-cases.md.',
    'Then run the update again. Nothing was changed.',
  ].join('\n  ');
}

export async function install(opts) {
  const root = resolve(opts.target || process.cwd());
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new InstallError(`target ${root} is not a directory`);
  // the update guard: before any question and any write, with or without --yes (install is not guarded)
  if (opts.command === 'update') {
    const stopped = changesOnRemovedSchemas(root);
    if (stopped.length) throw new InstallError(removedSchemasMessage(stopped));
  }
  const kitDir = opts.kitDir || join(HERE, '..', 'kit');
  const k = kitPaths(kitDir);
  const kit = JSON.parse(readFileSync(k.kitJson, 'utf8'));
  const bin = process.env.OPENSPEC_BIN || 'openspec';
  const result = { command: 'install', root, kitVersion: kit.kitVersion, actions: [], warnings: [], dryRun: Boolean(opts.dryRun) };

  if (!opts.skipOpenspec) result.openspecCli = checkOpenspec(bin, kit.openspecVersion, opts.allowVersionMismatch, join(k.openspecSrc, 'tooling', 'xdg'));
  const willInit = !opts.skipOpenspec && !existsSync(join(root, 'openspec'));
  // read before any kit file is written: the old kit.json names the OpenSpec version the project came from
  const activeChanges = activeChangesBeforeOpenspec2(root);
  if (activeChanges.length) result.activeChanges = { names: activeChanges, message: activeChangesMessage(activeChanges) };

  const interactive = !opts.yes && !opts.dryRun && !opts.json && (opts.interactive ?? process.stdin.isTTY);
  const io = opts.io || terminalIo();
  let lang = opts.questionsLanguage || null;
  if (!lang && interactive) {
    const current = currentQuestionsLanguage(readText(join(root, 'openspec', 'config.yaml')) || '');
    if (!current) lang = await askLanguage(io, 'English');
  }

  // meta-repository: the flag, or the questions of an install in a terminal; validated before anything is written
  const clonesPath = join(root, CLONES_FILE);
  const clonesOld = readText(clonesPath);
  let entries = null;
  if (opts.metarepo !== undefined && opts.metarepo !== null && opts.metarepo !== false) entries = splitEntries(opts.metarepo);
  else if (opts.command !== 'update' && interactive && clonesOld === null) entries = await askRepositoryKind(io, clonesOld);
  let clones = null;
  if (entries) {
    const m = mergeEntries(clonesOld, entries);
    if (m.errors.length) throw new InstallError(`${m.errors.map((e) => `--metarepo ${e}`).join('\n')}\nNothing was changed.`);
    clones = { path: clonesPath, old: clonesOld, new: m.content, added: m.added.map((c) => c.name) };
  }

  // validate everything before writing (init changes config, so the plan is rebuilt after it)
  let plan = planInstall({ root, kitDir, force: opts.force, keepDefaultSchema: opts.keepDefaultSchema, questionsLanguage: lang, willInitOpenspec: willInit });
  if (opts.dryRun) {
    result.plan = summarise(plan, willInit, !opts.skipOpenspec);
    if (clones) result.plan.clones = clones.old === null ? 'create' : changed(clones) ? 'update' : 'unchanged';
    return result;
  }
  if (willInit) {
    openspecRun(['init', '--scope', 'project', '--tools', 'claude', '--no-animation'], { xdg: join(k.openspecSrc, 'tooling', 'xdg'), bin, cwd: root });
    result.actions.push({ step: 'openspec init --scope project --tools claude (kit profile)' });
    plan = planInstall({ root, kitDir, force: opts.force, keepDefaultSchema: opts.keepDefaultSchema, questionsLanguage: lang });
  }
  result.files = applyFiles(root, plan.files).map(({ rel, op }) => ({ rel, op }));
  writeFileEnsured(join(root, MANIFEST), JSON.stringify(plan.manifest, null, 2) + '\n');
  for (const [name, s] of [['openspec/config.yaml', plan.config], ['.claude/settings.json', plan.settings], ['.gitignore', plan.gitignore], [MCP_FILE, plan.mcp]]) {
    if (changed(s)) writeFileEnsured(s.path, s.new);
    result.actions.push({ step: name, op: s.old === null ? 'create' : changed(s) ? 'update' : 'unchanged' });
  }
  if (clones) {
    if (changed(clones)) writeFileEnsured(clones.path, clones.new);
    result.actions.push({ step: `${CLONES_FILE}${clones.added.length ? ` (added: ${clones.added.join(', ')})` : ''}`, op: clones.old === null ? 'create' : changed(clones) ? 'update' : 'unchanged' });
  }
  result.questionsLanguage = plan.config.questionsLanguage;
  result.warnings.push(...plan.warnings);
  if (!opts.skipOpenspec) {
    // same as `node openspec/tooling/bin/openspec.mjs update`: the project's committed kit profile
    openspecRun(['update'], { xdg: join(root, 'openspec', 'tooling', 'xdg'), bin, cwd: root });
    result.actions.push({ step: 'openspec update (kit profile)' });
  }
  // self-check with the freshly installed tooling
  const { lintKit } = await import(pathToFileURL(join(root, 'openspec', 'tooling', 'checks', 'lint-kit.mjs')).href);
  result.lint = lintKit({ root });
  // the health check of the installed kit, shown at the end (project tools included)
  const doctorModule = await import(pathToFileURL(join(root, 'openspec', 'tooling', 'bin', 'doctor.mjs')).href);
  result.doctor = doctorModule.doctor(root);
  result.doctorText = doctorModule.formatDoctor(result.doctor);
  return result;
}

function summarise(plan, willInit, runOpenspec) {
  const s = { files: plan.files.map(({ rel, op }) => ({ rel, op })), config: changed(plan.config) ? 'update' : 'unchanged', settings: changed(plan.settings) ? 'update' : 'unchanged', gitignore: changed(plan.gitignore) ? 'update' : 'unchanged', mcp: plan.mcp.old === null ? 'create' : changed(plan.mcp) ? 'update' : 'unchanged', warnings: plan.warnings };
  if (willInit) s.openspec = 'init --scope project --tools claude, then update (kit profile)';
  else if (runOpenspec) s.openspec = 'update (kit profile)';
  return s;
}

export function status(opts) {
  const root = resolve(opts.target || process.cwd());
  const manifest = readManifest(root);
  if (!manifest) return { command: 'status', root, installed: false };
  const files = Object.entries(manifest.files).map(([rel, hash]) => {
    const p = join(root, rel);
    return { rel, state: !existsSync(p) ? 'missing' : sha256(readFileSync(p)) === hash ? 'ok' : 'modified' };
  });
  const settings = readText(join(root, '.claude', 'settings.json')) || '';
  const config = readText(join(root, 'openspec', 'config.yaml')) || '';
  let mcp = false;
  try {
    mcp = hasMcpEntry(parseMcp(readText(join(root, MCP_FILE))));
  } catch {
    mcp = false; // not valid JSON: the server is not registered
  }
  return {
    command: 'status',
    root,
    installed: true,
    kitVersion: manifest.kitVersion,
    files: files.filter((f) => f.state !== 'ok'),
    fileCount: files.length,
    hooks: settings.includes('openspec/tooling/hooks/'),
    mcp,
    configBlock: config.includes('# >>> sdd-kit >>>'),
    questionsLanguage: currentQuestionsLanguage(config),
    defaultSchema: currentSchema(config),
  };
}

export function uninstall(opts) {
  const root = resolve(opts.target || process.cwd());
  const manifest = readManifest(root);
  if (!manifest) throw new InstallError(`sdd-kit is not installed in ${root} (no ${MANIFEST})`);
  const changesDir = join(root, 'openspec', 'changes');
  const users = existsSync(changesDir)
    ? readdirSync(changesDir).filter((n) => n !== 'archive' && existsSync(join(changesDir, n, '.openspec.yaml')) && KIT_SCHEMAS.includes(readFileSync(join(changesDir, n, '.openspec.yaml'), 'utf8').match(/^schema:\s*(\S+)\s*$/m)?.[1]))
    : [];
  if (users.length && !opts.force) {
    throw new InstallError(`active changes still use kit schemas: ${users.join(', ')}. Archive them first, or pass --force (their schema will be missing).`);
  }
  const result = { command: 'uninstall', root, removed: [], kept: [], actions: [], dryRun: Boolean(opts.dryRun) };
  for (const [rel, hash] of Object.entries(manifest.files)) {
    const p = join(root, rel);
    if (!existsSync(p)) continue;
    if (sha256(readFileSync(p)) === hash) result.removed.push(rel);
    else result.kept.push(rel);
  }
  const edits = [];
  const cfgPath = join(root, 'openspec', 'config.yaml');
  const cfg = readText(cfgPath);
  if (cfg !== null) {
    let out = removeSkillsScope(removeKitBlock(cfg));
    if (KIT_SCHEMAS.includes(currentSchema(out))) out = setSchema(out, 'spec-driven');
    edits.push(['openspec/config.yaml', cfgPath, cfg, out]);
  }
  const setPath = join(root, '.claude', 'settings.json');
  const set = readText(setPath);
  if (set !== null) edits.push(['.claude/settings.json', setPath, set, formatSettings(removeKitHooks(JSON.parse(set)))]);
  const giPath = join(root, '.gitignore');
  const gi = readText(giPath);
  if (gi !== null) edits.push(['.gitignore', giPath, gi, unpatchGitignore(gi)]);
  // .mcp.json: only the sdd-hub entry goes; the file goes too when the kit created it and nothing else is left.
  // A file that is no longer valid JSON is left as it is.
  const mcpPath = join(root, MCP_FILE);
  const mcpText = readText(mcpPath);
  let mcpRemove = false;
  if (mcpText !== null) {
    let parsed = null;
    try {
      parsed = parseMcp(mcpText);
    } catch {
      result.actions.push({ step: MCP_FILE, op: 'unchanged (not valid JSON)' });
    }
    if (parsed) {
      const { config: rest, empty } = removeMcpEntry(parsed);
      if (empty && manifest.mcpCreated === true) mcpRemove = true;
      else if (hasMcpEntry(parsed)) edits.push([MCP_FILE, mcpPath, mcpText, formatMcp(rest)]);
      else edits.push([MCP_FILE, mcpPath, mcpText, mcpText]);
    }
  }
  for (const [name, , oldT, newT] of edits) result.actions.push({ step: name, op: oldT === newT ? 'unchanged' : 'update' });
  if (mcpRemove) result.actions.push({ step: MCP_FILE, op: 'remove' });
  if (opts.dryRun) return result;
  for (const rel of result.removed) {
    rmSync(join(root, rel));
    pruneEmptyDirs(dirname(join(root, rel)), join(root, 'openspec'));
  }
  rmSync(join(root, MANIFEST));
  pruneEmptyDirs(dirname(join(root, MANIFEST)), join(root, 'openspec'));
  for (const [, p, oldT, newT] of edits) if (oldT !== newT) writeFileSync(p, newT);
  if (mcpRemove) rmSync(mcpPath);
  result.note = 'OpenSpec skills in .claude/ were left as they are; run a plain "openspec update" to switch them back to your personal profile.';
  return result;
}

function printHuman(r) {
  const out = [];
  if (r.command === 'status') {
    if (!r.installed) return console.log(`sdd-kit is not installed in ${r.root}`);
    out.push(`sdd-kit ${r.kitVersion} in ${r.root}`);
    out.push(`  files: ${r.fileCount} managed, ${r.files.length} edited or missing`);
    for (const f of r.files) out.push(`    ${f.state}: ${f.rel}`);
    out.push(`  hooks in .claude/settings.json: ${r.hooks ? 'yes' : 'NO'}`);
    out.push(`  Hub MCP server sdd-hub in .mcp.json: ${r.mcp ? 'yes' : 'NO'}`);
    out.push(`  kit block in openspec/config.yaml: ${r.configBlock ? 'yes' : 'NO'}; questions language: ${r.questionsLanguage ?? '—'}; default schema: ${r.defaultSchema ?? '—'}`);
    return console.log(out.join('\n'));
  }
  if (r.command === 'uninstall') {
    out.push(`${r.dryRun ? '[dry run] ' : ''}sdd-kit uninstall in ${r.root}`);
    out.push(`  removed ${r.removed.length} kit file(s)`);
    for (const k of r.kept) out.push(`  kept (edited locally): ${k}`);
    for (const a of r.actions) out.push(`  ${a.step}: ${a.op}`);
    if (r.note) out.push(r.note);
    return console.log(out.join('\n'));
  }
  if (r.dryRun) {
    out.push(`[dry run] sdd-kit ${r.kitVersion} → ${r.root}`);
    const counts = {};
    for (const f of r.plan.files) counts[f.op] = (counts[f.op] || 0) + 1;
    out.push(`  kit files: ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')}`);
    for (const f of r.plan.files.filter((x) => !['unchanged', 'create', 'update'].includes(x.op))) out.push(`    ${f.op}: ${f.rel}`);
    out.push(`  openspec/config.yaml: ${r.plan.config}; .claude/settings.json: ${r.plan.settings}; .gitignore: ${r.plan.gitignore}; .mcp.json: ${r.plan.mcp}`);
    if (r.plan.openspec) out.push(`  openspec CLI: ${r.plan.openspec}`);
    for (const w of r.plan.warnings) out.push(`  warning: ${w}`);
    if (r.activeChanges) out.push(`  note: ${r.activeChanges.message}`);
    return console.log(out.join('\n'));
  }
  out.push(`sdd-kit ${r.kitVersion} installed in ${r.root}`);
  const counts = {};
  for (const f of r.files) counts[f.op] = (counts[f.op] || 0) + 1;
  out.push(`  kit files: ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')}`);
  for (const f of r.files.filter((x) => x.op.startsWith('conflict') || x.op === 'keep-modified' || x.op === 'overwrite')) {
    out.push(
      `    ${f.op === 'overwrite' ? 'replaced (backup: .sdd-kit-backup)' : f.op === 'keep-modified' ? 'removed from the kit but edited locally, kept' : f.op === 'conflict-modified' ? 'edited locally, NOT updated' : 'exists and is not a kit file, NOT touched'}: ${f.rel}`,
    );
  }
  for (const a of r.actions) out.push(`  ${a.step}${a.op ? `: ${a.op}` : ''}`);
  out.push(`  questions language: ${r.questionsLanguage}`);
  for (const w of r.warnings) out.push(`  warning: ${w}`);
  if (r.activeChanges) out.push(`  note: ${r.activeChanges.message}`);
  const lintErrors = r.lint.findings.filter((f) => f.level === 'error');
  out.push(`  self-check (lint-kit): ${lintErrors.length ? 'FAILED' : 'OK'}`);
  for (const f of r.lint.findings) out.push(`    ${f.level}: ${f.file ?? ''}${f.line ? `:${f.line}` : ''} ${f.message}`);
  if (r.files.some((f) => f.op.startsWith('conflict'))) out.push('Some kit files were not updated because they differ from what the kit wrote. Review them, or re-run with --force (backups are kept).');
  out.push(
    '\nNext steps:',
    '  1. make sure CLAUDE.md or the README says how to run the tests and quality checks (the kit uses the project\'s own commands)',
    '  2. fix what the health check below reports; run it again with: node openspec/tooling/bin/doctor.mjs',
    '  3. commit openspec/, .claude/settings.json, .claude/agents/, .claude/commands/, the skill links .claude/skills/openspec*, the skills in .agents/skills/, .mcp.json and .gitignore',
    '\nHealth check (node openspec/tooling/bin/doctor.mjs):',
    r.doctorText,
  );
  console.log(out.join('\n'));
}

async function main() {
  // `--metarepo` takes an optional value: alone (last, or before another option) it means "no entry"
  const argv = process.argv.slice(2).map((a, i, all) => (a === '--metarepo' && (i === all.length - 1 || all[i + 1].startsWith('--')) ? '--metarepo=' : a));
  const args = parseArgs(argv, ['json', 'help', 'version', 'force', 'dry-run', 'yes', 'skip-openspec', 'keep-default-schema', 'allow-version-mismatch']);
  const cmd = args._[0];
  if (args.version) {
    const kit = JSON.parse(readFileSync(kitPaths(join(HERE, '..', 'kit')).kitJson, 'utf8'));
    console.log(args.json ? JSON.stringify(kit) : `sdd-kit ${kit.kitVersion} (OpenSpec ${kit.openspecVersion})`);
    return;
  }
  if (args.help || !cmd) {
    console.log(USAGE);
    process.exitCode = cmd || args.help ? 0 : 1;
    return;
  }
  const opts = {
    target: args.target,
    kitDir: args['kit-dir'],
    questionsLanguage: args['questions-language'],
    keepDefaultSchema: args['keep-default-schema'],
    skipOpenspec: args['skip-openspec'],
    allowVersionMismatch: args['allow-version-mismatch'],
    force: args.force,
    dryRun: args['dry-run'],
    yes: args.yes,
    json: args.json,
    metarepo: args.metarepo,
    command: cmd,
  };
  let result;
  try {
    if (cmd === 'install' || cmd === 'update') result = await install(opts);
    else if (cmd === 'status') result = status(opts);
    else if (cmd === 'uninstall') result = uninstall(opts);
    else throw new InstallError(`unknown command "${cmd}"\n\n${USAGE}`);
  } catch (e) {
    if (!(e instanceof InstallError)) throw e;
    if (args.json) console.log(JSON.stringify({ ok: false, error: e.message }, null, 2));
    else console.error(`sdd-kit: ${e.message}`);
    process.exitCode = 1;
    return;
  }
  if (args.json) console.log(JSON.stringify({ ok: true, ...result }, null, 2));
  else printHuman(result);
  if (result.lint && !result.lint.ok) process.exitCode = 1;
}

// entry point (also through the npm bin symlink created by `npx`)
function invokedDirectly() {
  try {
    return Boolean(process.argv[1]) && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url;
  } catch {
    return false; // argv[1] is not a file (e.g. imported from `node -e … args`)
  }
}
if (invokedDirectly()) main();
