// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// The facts of the pruning after the archive (openspec/protocols/e2e.md §13), read by bin/e2e-prune.mjs. It only
// reads: the keep / delete split, the deletion and the record are the AI's, after the developer's consent.
//
//   listPruning(root, 'archive/<name>')   the E2E tests of an archived change:
//     tests   the distinct (file, title) pairs its e2e-runs.json recorded whose file lies in the "Tests:" folder,
//             still exists and still holds the title text (every part of a "describe › title"); each with
//             kind      `snapshot step` (no @case / @scenario reference: a step of the visual check),
//                       `accepted` (a reference under "## Accepted cases": left as it is), otherwise `test`;
//             refs      its recorded references (latest run), each with its coverage below the interface: the
//                       tests outside the test folder carrying the same @case / @scenario reference
//                       (lib/markers.mjs), with file, line and the first code line below the reference;
//             covered   true when every reference has coverage;
//     later   the tests whose file holds a reference to a case (test-cases.md) or scenario (delta specs) of an
//             active change, with those changes: in neither group, their file is not changed;
//     a `done` pruning offers only its `later` entries that are now free.
//   pendingPruning(root)                  the archived changes to prune: recorded runs, an e2e.md that is not
//     skipped and names a test folder, a test still listed, and no "## Pruning" with "Status: done" — or a done
//     one whose `later` tests are now free.
// Errors (PruneError): an unknown name, an active change, a change already pruned, a change without E2E tests.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseE2eRecord, E2E_FILE, MODES, SKIPPED, ACCEPTED } from './e2e-record.mjs';
import { normFolder, readRuns } from './e2e-runs.mjs';
import { collectCaseRefs, collectMarkers, isUnder, parseCaseRefs, parseMarkers } from './markers.mjs';
import { parseTestCases, TEST_CASES_FILE } from './test-cases.mjs';
import { changeScenarios, loadChangeDeltas, normName } from './spec-parser.mjs';
import { changeDir, listChanges, readChangeFile } from './project.mjs';

export const SNAPSHOT_STEP = 'snapshot step';
export const TEST_KINDS = ['test', SNAPSHOT_STEP, ACCEPTED];
const DONE = 'done';
const ARCHIVE_PREFIX = 'archive/';

export class PruneError extends Error {}

const key = (type, capability, name) => `${type}\0${capability}\0${normName(name)}`;
const testKey = (file, title) => `${file}\0${title}`;

/** Archived change folders: ['archive/<name>', ...] sorted by name. */
export function archivedChanges(root) {
  const dir = join(root, 'openspec', 'changes', 'archive');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => statSync(join(dir, n)).isDirectory())
    .sort()
    .map((n) => `${ARCHIVE_PREFIX}${n}`);
}

/**
 * The archived change a name means: `archive/<name>` or a bare `<name>` of the archive. Throws PruneError for an
 * active change or a name no archived change has.
 */
export function resolveArchived(root, name) {
  const raw = String(name ?? '').trim().replace(/\/+$/, '');
  const bare = raw.startsWith(ARCHIVE_PREFIX) ? raw.slice(ARCHIVE_PREFIX.length) : raw;
  if (!bare || bare.includes('/')) throw new PruneError(`no archived change is named "${raw}"`);
  const archivedDir = changeDir(root, `${ARCHIVE_PREFIX}${bare}`);
  if (!raw.startsWith(ARCHIVE_PREFIX) && listChanges(root).includes(bare)) {
    throw new PruneError(`"${bare}" is an open change: only archived changes are pruned (openspec/changes/archive/<name>)`);
  }
  if (!existsSync(archivedDir) || !statSync(archivedDir).isDirectory()) {
    const open = listChanges(root).includes(bare) ? ` ("${bare}" is an open change: only archived changes are pruned)` : '';
    throw new PruneError(`no archived change is named "${raw}" in openspec/changes/archive/${open}`);
  }
  return `${ARCHIVE_PREFIX}${bare}`;
}

/**
 * The cases and scenarios of every active change: Map key → [change names]. Cases from its test-cases.md, scenarios
 * from its delta specs (ADDED and MODIFIED).
 */
export function activeRefs(root) {
  const out = new Map();
  const add = (k, change) => {
    const list = out.get(k) ?? [];
    if (!list.includes(change)) list.push(change);
    out.set(k, list);
  };
  for (const change of listChanges(root)) {
    const content = readChangeFile(root, change, TEST_CASES_FILE);
    if (content !== null) {
      for (const c of parseTestCases(content).capabilities) for (const s of c.scenarios) for (const k of s.cases) add(key('case', c.name, k.name), change);
    }
    try {
      for (const s of changeScenarios(loadChangeDeltas(root, changeDir(root, change)))) add(key('scenario', s.capability, s.scenario), change);
    } catch {
      // an unreadable delta spec is reported by check-specs; it holds no scenario here
    }
  }
  return out;
}

/** The active changes a test file holds a reference of: [names] ([] when none or the file is gone). */
function openChangesOf(root, file, active, cache) {
  if (cache.has(file)) return cache.get(file);
  let changes = [];
  const content = readText(join(root, file));
  if (content !== null) {
    const found = new Set();
    for (const r of parseCaseRefs(content)) for (const c of active.get(key('case', r.capability, r.name)) ?? []) found.add(c);
    for (const r of parseMarkers(content)) for (const c of active.get(key('scenario', r.capability, r.scenario)) ?? []) found.add(c);
    changes = [...found].sort();
  }
  cache.set(file, changes);
  return changes;
}

function readText(p) {
  try {
    return statSync(p).isFile() ? readFileSync(p, 'utf8') : null;
  } catch {
    return null;
  }
}

/** True when the content still holds every part of a recorded title (`describe › title`). */
function holdsTitle(content, title) {
  return String(title)
    .split(' › ')
    .map((s) => s.trim())
    .filter(Boolean)
    .every((part) => content.includes(part));
}

/** The first code line below line `line` (1-based) of a file: the test a reference stands above. */
function testBelow(root, file, line, contents) {
  if (!contents.has(file)) contents.set(file, readText(join(root, file)));
  const content = contents.get(file);
  if (content === null) return '';
  const lines = content.split(/\r?\n/);
  for (let i = line; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*$/.test(l) || parseCaseRefs(l).length || parseMarkers(l).length || /^\s*(\/\/|#|\/\*|\*|<!--|--|;|%|@)/.test(l)) continue;
    return l.trim();
  }
  return '';
}

/** The archived record and runs: { record, folder, runs } or a PruneError for a change without E2E tests. */
function e2eOf(root, change) {
  const content = readChangeFile(root, change, E2E_FILE);
  const noTests = (why) => new PruneError(`${change} has no E2E tests to prune: ${why}`);
  if (content === null) throw noTests(`it has no ${E2E_FILE}`);
  const record = parseE2eRecord(content);
  if (record.mode === SKIPPED) throw noTests(`E2E was skipped (${E2E_FILE}: "Mode: ${SKIPPED}")`);
  if (!MODES.includes(record.mode) || !record.tests) throw noTests(`${E2E_FILE} names no E2E mode and test folder`);
  const { runs, error } = readRuns(root, change);
  if (error) throw noTests(error);
  if (!runs.some((run) => (run.tests ?? []).length)) throw noTests('no E2E run was recorded (e2e-runs.json)');
  return { record, folder: normFolder(record.tests), runs };
}

/** The recorded tests of the runs that still exist in the folder: [{file, title, line, recorded refs}], latest run wins. */
function recordedTests(root, folder, runs) {
  const byKey = new Map();
  for (const run of runs) {
    for (const t of run.tests ?? []) {
      if (!t || typeof t.file !== 'string' || typeof t.title !== 'string') continue;
      byKey.delete(testKey(t.file, t.title));
      byKey.set(testKey(t.file, t.title), t);
    }
  }
  const contents = new Map();
  const out = [];
  for (const t of [...byKey.values()].sort((a, b) => a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0))) {
    if (!isUnder(t.file, folder)) continue;
    if (!contents.has(t.file)) contents.set(t.file, readText(join(root, t.file)));
    const content = contents.get(t.file);
    if (content === null || !holdsTitle(content, t.title)) continue;
    out.push(t);
  }
  return out;
}

/** True when a done record's `later` entry is free now: its test still exists and no open change holds its file. */
function freeLater(root, folder, entries, active, cache) {
  return entries.filter((e) => e.kind === 'later').filter((e) => {
    if (!isUnder(e.file, folder)) return false;
    const content = readText(join(root, e.file));
    return content !== null && holdsTitle(content, e.title) && !openChangesOf(root, e.file, active, cache).length;
  });
}

/**
 * The E2E tests of an archived change for pruning (see the header). Returns
 * { change, folder, status (of "## Pruning", null when none), tests: [{file, title, line, kind, covered,
 *   refs: [{type: 'case'|'scenario', capability, name, coverage: [{file, line, test}]}]}],
 *   later: [{file, title, line, changes}] }. Throws PruneError.
 */
export function listPruning(root, name) {
  const change = resolveArchived(root, name);
  const { record, folder, runs } = e2eOf(root, change);
  const status = record.pruning?.status ?? null;
  const active = activeRefs(root);
  const cache = new Map();
  let recorded = recordedTests(root, folder, runs);
  if (status === DONE) {
    const free = new Set(freeLater(root, folder, record.pruning.entries, active, cache).map((e) => testKey(e.file, e.title)));
    if (!free.size) throw new PruneError(`${change} is already pruned ("## Pruning" of its ${E2E_FILE} says "Status: done", and no test left for later is free yet)`);
    recorded = recorded.filter((t) => free.has(testKey(t.file, t.title)));
  }

  const accepted = new Set(record.accepted.map((a) => `${a.capability}\0${normName(a.name)}`));
  const below = (type) => (type === 'case' ? collectCaseRefs(root) : collectMarkers(root)).filter((m) => !isUnder(m.file, folder));
  const coverageOf = { case: null, scenario: null };
  const contents = new Map();
  const coverage = (type, capability, name) => {
    coverageOf[type] ??= below(type);
    return coverageOf[type]
      .filter((m) => m.capability === capability && (type === 'case' ? m.name : m.scenario) === normName(name))
      .map((m) => ({ file: m.file, line: m.line, test: testBelow(root, m.file, m.line, contents) }));
  };

  const tests = [];
  const later = [];
  for (const t of recorded) {
    const changes = openChangesOf(root, t.file, active, cache);
    if (changes.length) {
      later.push({ file: t.file, title: t.title, line: t.line ?? 0, changes });
      continue;
    }
    const refs = [
      ...(t.refs?.cases ?? []).map((r) => ({ type: 'case', capability: r.capability, name: r.name })),
      ...(t.refs?.scenarios ?? []).map((r) => ({ type: 'scenario', capability: r.capability, name: r.scenario })),
    ];
    const kind = !refs.length ? SNAPSHOT_STEP : refs.some((r) => accepted.has(`${r.capability}\0${normName(r.name)}`)) ? ACCEPTED : 'test';
    const withCoverage = kind === 'test' ? refs.map((r) => ({ ...r, coverage: coverage(r.type, r.capability, r.name) })) : refs.map((r) => ({ ...r, coverage: [] }));
    tests.push({ file: t.file, title: t.title, line: t.line ?? 0, kind, covered: kind === 'test' && withCoverage.every((r) => r.coverage.length > 0), refs: withCoverage });
  }
  return { change, folder, status, tests, later };
}

/**
 * The archived changes to prune (see the header): [{change, status (null when no "## Pruning"), reason}], by name.
 * A change whose record cannot be read as one with E2E tests is not pending.
 */
export function pendingPruning(root) {
  const out = [];
  for (const change of archivedChanges(root)) {
    let list;
    try {
      list = listPruning(root, change);
    } catch (e) {
      if (e instanceof PruneError) continue;
      throw e;
    }
    if (!list.tests.length) continue;
    const reason =
      list.status === DONE
        ? 'tests left for later are free now: no open change holds a test in their file'
        : list.status === null
          ? 'not pruned yet'
          : `the pruning is ${list.status}`;
    out.push({ change, status: list.status, reason, tests: list.tests.length });
  }
  return out;
}
