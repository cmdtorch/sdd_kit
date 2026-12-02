#!/usr/bin/env node
// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// check-e2e — the E2E stage record `e2e.md` of a change (openspec/protocols/e2e.md), on all kit schemas
// (clarify, clarify-ai-qa, clarify-qa, lean).
//
// --mode format (default; run after e2e.md is written): the format of e2e.md — the mode is real backend,
//   stubbed backend or skipped; unless skipped, the E2E test folder ("Tests:") and how the application is
//   started ("Start: command <cmd>" or "Start: developer at <url>") are recorded; every accepted case has a
//   reason; every screens row has a known result and an accepted difference has a reason; list items of
//   "## Scenarios" and "## No new run needed" are well formed; a "## Pruning" section (written after the archive,
//   e2e.md §13) has the status done or postponed, and its entries are keep, delete or later, each deleted test
//   with "covered by <file>:<line>", "not covered — consent: <words>" or "snapshot step". A change without e2e.md
//   has nothing to check.
// --change archive/<name> checks an archived change, in format mode only (the pruning record); archive mode
//   there is a usage error. Nothing else of the kit looks at archived changes.
// --mode archive (run by the archive gate): the decision — on clarify-ai-qa / clarify-qa e2e.md is
//   required (the E2E decision is missing without it); on clarify / lean a change without e2e.md does not
//   use E2E; then the format checks, plus, unless E2E is skipped:
//   coverage — on clarify-ai-qa / clarify-qa every test case labelled `e2e` (test-cases.md), on clarify /
//     lean every scenario under "## Scenarios" (which must exist in the delta specs), has a test in the E2E
//     test folder that references it (@case / @scenario); tests outside the folder do not count;
//   runs — at least one run recorded by e2e-run.mjs in e2e-runs.json; a run used for a result has
//     retries 0; project files did not change after the latest run (unless that state is listed under
//     "## No new run needed");
//   results — every covered case or scenario that is not under "## Accepted cases" has a valid passed
//     latest result. A result is valid while project files outside the test folder are unchanged since its
//     run (or the current state is listed under "## No new run needed"), its own test file is unchanged, and
//     every shared file of the test folder is unchanged. A file some test lives or lived in, recorded by a run
//     of any change, active or archived, is a test's own file, not a shared one: deleting or tagging the tests
//     of an archived change in the pruning invalidates no result of a test elsewhere;
//   screens — in UI mode (a screenshot in sources/ui/), every screenshot has a "## Screens" row, and no row
//     has the result `differences` (an open difference); `accepted` with a reason passes. Without
//     screenshots there is no visual check.
// Meta-repository changes (x-sdd-kit-metarepo: true; openspec/protocols/metarepo.md), both modes: the E2E test
//   folder is a folder of the root outside every clone of openspec/clones. Archive mode: every plan row with
//   the level `e2e` counts like a scenario listed under "## Scenarios" (on every kit schema, the test-case
//   schemas included), and such a row in a change without e2e.md is an error. With `Mode: skipped` the archive
//   gate asks for an agreed entry of "Not verified automatically" for each of them (e2ePlanRows).
// Skipped for schemas outside the kit.
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseE2eRecord, E2E_FILE, MODES, SKIPPED, SCREEN_RESULTS, ACCEPTED, DIFFERENCES, PRUNING_STATUSES, PRUNING_KINDS } from '../lib/e2e-record.mjs';
import { RUNS_FILE, normFolder, projectState, readRuns, recordedTestFiles, stateId } from '../lib/e2e-runs.mjs';
import { collectCaseRefs, collectMarkers } from '../lib/markers.mjs';
import { parseTestCases, TEST_CASES_FILE } from '../lib/test-cases.mjs';
import { loadChangeDeltas, changeScenarios } from '../lib/spec-parser.mjs';
import { scanUiFolder, isUiMode, UI_DIR } from '../lib/ui-inventory.mjs';
import { changeDir, changeSchema, readChangeFile, isKitSchema, hasTestCases, KIT_SCHEMAS } from '../lib/project.mjs';
import { parsePlan, E2E_LEVEL } from '../lib/plan.mjs';
import { readClones, followsMetarepo } from '../lib/clones.mjs';
import { makeReport, skippedReport, findingsFor, runCli, isMain, UsageError } from '../lib/report.mjs';

const CHECK = 'check-e2e';
export const E2E_CHECK_MODES = ['format', 'archive'];
const USAGE = `Usage: check-e2e --change <name> [--mode format|archive] [--root <dir>] [--json]

Checks openspec/changes/<name>/${E2E_FILE}, the E2E stage record: the mode, the E2E test folder, how the
application is started, reasons of accepted cases and differences, results of the screenshot comparison, the
pruning record. --mode archive runs the checks of the archive gate. --change archive/<name> checks an archived
change, in format mode only.`;
const ARCHIVED = /^archive\//;

const list = (values) => values.join(', ');

/**
 * The plan rows with the level `e2e` of a meta-repository change, one per scenario:
 * [{capability, scenario, line}]; [] for any other change.
 */
export function e2ePlanRows(root, change) {
  if (!followsMetarepo(root, change)) return [];
  const out = new Map();
  for (const r of parsePlan(readChangeFile(root, change, 'verification-plan.md') || '').coverage.rows) {
    const k = `${r.capability}\0${r.scenario}`;
    if (r.level === E2E_LEVEL && !out.has(k)) out.set(k, { capability: r.capability, scenario: r.scenario, line: r.line });
  }
  return [...out.values()];
}

/** Meta-repository change: the E2E test folder is a folder of the root, outside every clone. */
function checkRootFolder({ root, change, file, record: r, f }) {
  if (!r.tests || !followsMetarepo(root, change)) return;
  const folder = normFolder(r.tests);
  const clone = readClones(root).clones.find((c) => folder === c.path || folder.startsWith(`${c.path}/`) || c.path.startsWith(`${folder}/`));
  if (!clone) return;
  const where = folder === clone.path || folder.startsWith(`${clone.path}/`) ? `is inside the clone \`${clone.name}\`` : `holds the clone \`${clone.name}\``;
  f.error(file, r.testsLine, `the E2E test folder "${r.tests}" ${where}: in a meta-repository it must be a folder of the root, outside every clone`, 'write the E2E tests in a root folder such as e2e/ and name it in "Tests:" (openspec/protocols/metarepo.md)');
}

/** Format of the stage record (design D4, "always"). `ctx`: { record, file, f }. */
function checkFormat({ record: r, file, f }) {
  for (const p of r.problems) f.error(file, p.line, p.message);

  if (r.modeLine === null) {
    f.error(file, null, `${E2E_FILE} has no "Mode:" line (allowed: ${list(MODES)})`, 'write "Mode: real backend", "Mode: stubbed backend" or "Mode: skipped" under the title');
  } else if (r.mode === null) {
    f.error(file, r.modeLine, `the E2E mode is empty (allowed: ${list(MODES)})`);
  } else if (!MODES.includes(r.mode)) {
    f.error(file, r.modeLine, `unknown E2E mode "${r.modeRaw}" (allowed: ${list(MODES)})`);
  }

  if (r.mode !== SKIPPED) {
    if (r.tests === null) {
      f.error(file, r.testsLine, `the E2E test folder is missing (no "Tests:" value)`, 'write "Tests: <folder>", the project folder that holds the E2E tests of the change');
    }
    const s = r.start;
    if (!s) {
      f.error(file, null, `how the application is started is missing (no "Start:" value)`, 'write "Start: command <cmd>" or "Start: developer at <url>"');
    } else if (s.kind === null) {
      f.error(file, s.line, `the start "${s.raw}" is neither \`command <cmd>\` nor \`developer at <url>\``);
    } else if (s.kind === 'command' && !s.command) {
      f.error(file, s.line, 'the start command is missing', 'write "Start: command <cmd>"');
    } else if (s.kind === 'developer' && !s.url) {
      f.error(file, s.line, 'the developer starts the application, but the application address is missing', 'ask the developer for the address and write "Start: developer at <url>"');
    }
  }

  for (const a of r.accepted) {
    if (!a.reason) f.error(file, a.line, `accepted case "${a.name}" (${a.capability}): the reason is missing`, 'write "- <capability-path> :: <name> — <reason>" with the reason the developer gave');
  }

  for (const row of r.screens) {
    if (!row.result) {
      f.error(file, row.line, `screenshot \`${row.screenshot}\` has no result (allowed: ${list(SCREEN_RESULTS)})`);
    } else if (!SCREEN_RESULTS.includes(row.result)) {
      f.error(file, row.line, `screenshot \`${row.screenshot}\` has unknown result "${row.resultRaw}" (allowed: ${list(SCREEN_RESULTS)})`);
    } else if (row.result === ACCEPTED && !row.reason) {
      f.error(file, row.line, `the difference of screenshot \`${row.screenshot}\` is accepted, but the reason is missing`, 'write the reason the developer gave in the Reason column');
    }
  }
}

/** The pruning record of an archived change (design D3); no "## Pruning" section is fine. */
function checkPruning({ record: r, file, f }) {
  const p = r.pruning;
  if (!p) return;
  if (p.statusLine === null) {
    f.error(file, p.line, `the pruning has no "Status:" line (allowed: ${list(PRUNING_STATUSES)})`, 'write "Status: done" after the pruning, or "Status: postponed" when the developer declined it (openspec/protocols/e2e.md §13)');
  } else if (p.status === null) {
    f.error(file, p.statusLine, `the pruning status is empty (allowed: ${list(PRUNING_STATUSES)})`);
  } else if (!PRUNING_STATUSES.includes(p.status)) {
    f.error(file, p.statusLine, `unknown pruning status "${p.statusRaw}" (allowed: ${list(PRUNING_STATUSES)})`);
  }
  for (const m of p.malformed) {
    f.error(file, m.line, `pruning entry "${m.text}" is not \`<kind>: <file> :: <title>\` (kinds: ${list(PRUNING_KINDS)})`);
  }
  for (const e of p.entries) {
    const test = `"${e.title}" (${e.file})`;
    if (!PRUNING_KINDS.includes(e.kind)) {
      f.error(file, e.line, `unknown pruning entry "${e.kind}" for test ${test} (allowed: ${list(PRUNING_KINDS)})`);
      continue;
    }
    if (e.kind !== 'delete') continue;
    if (!e.ending.type) {
      f.error(file, e.line, `deleted test ${test} does not say how it is covered: end it with "covered by <file>:<line>", "not covered — consent: <the developer's words>" or "snapshot step"`);
    } else if (e.ending.type === 'not covered' && !e.ending.consent) {
      f.error(file, e.line, `deleted test ${test} is not covered below the interface and has no consent of the developer`, 'write "not covered — consent: <the developer\'s words>", or keep the test (openspec/protocols/e2e.md §13)');
    }
  }
}

/** True when the archive steps apply: a known mode other than skipped, and a test folder. */
const needsE2e = ({ record: r }) => MODES.includes(r.mode) && r.mode !== SKIPPED && r.tests !== null;
const RUN_HINT = (change) => `run the E2E tests with \`node openspec/tooling/bin/e2e-run.mjs --change ${change}\``;

/**
 * The cases or scenarios that need an E2E test (design D4) and their tests in the test folder. Sets
 * ctx.folder and ctx.items: [{kind: 'case'|'scenario', capability, name, label}] (only items with a test).
 */
function checkCoverage(ctx) {
  ctx.items = [];
  if (!needsE2e(ctx)) return;
  const { root, change, dir, schema, file, record: r, f } = ctx;
  const folder = (ctx.folder = normFolder(r.tests));
  const abs = join(root, folder);
  if (!folder || !existsSync(abs) || !statSync(abs).isDirectory()) {
    f.error(file, r.testsLine, `the E2E test folder "${r.tests}" does not exist`, 'write the E2E tests of the change in that folder, or fix "Tests:"');
  }
  const items = [];
  if (hasTestCases(schema)) {
    const content = readChangeFile(root, change, TEST_CASES_FILE);
    if (content !== null) {
      for (const c of parseTestCases(content).capabilities) {
        for (const s of c.scenarios) {
          for (const k of s.cases) {
            if ((k.labels || []).includes('e2e')) items.push({ kind: 'case', capability: c.name, name: k.name, label: `E2E case "${k.name}" (${c.name})` });
          }
        }
      }
    }
  } else {
    const known = new Set(changeScenarios(loadChangeDeltas(root, dir)).map((s) => `${s.capability}\0${s.scenario}`));
    for (const s of r.scenarios) {
      if (!known.has(`${s.capability}\0${s.scenario}`)) {
        f.error(file, s.line, `listed scenario "${s.scenario}" (${s.capability}) is not a scenario of the change's delta specs`, 'use the exact capability path and scenario name of a delta spec, or remove the line');
        continue;
      }
      items.push({ kind: 'scenario', capability: s.capability, name: s.scenario, label: `E2E scenario "${s.scenario}" (${s.capability})` });
    }
  }
  // meta-repository: `e2e` plan rows count like listed scenarios
  for (const row of e2ePlanRows(root, change)) {
    if (items.some((i) => i.kind === 'scenario' && i.capability === row.capability && i.name === row.scenario)) continue;
    items.push({ kind: 'scenario', capability: row.capability, name: row.scenario, label: `E2E scenario "${row.scenario}" (${row.capability})` });
  }
  const refs = {};
  const referenced = (item) => {
    if (!refs[item.kind]) {
      const found = item.kind === 'case' ? collectCaseRefs(root, { under: folder }).map((m) => [m.capability, m.name]) : collectMarkers(root, { under: folder }).map((m) => [m.capability, m.scenario]);
      refs[item.kind] = new Set(found.map(([c, n]) => `${c}\0${n}`));
    }
    return refs[item.kind].has(`${item.capability}\0${item.name}`);
  };
  const keyword = (kind) => (kind === 'case' ? '@case' : '@scenario');
  for (const item of items) {
    if (referenced(item)) {
      ctx.items.push(item);
      continue;
    }
    f.error(file, null, `${item.label} has no E2E test: no test in ${folder}/ references it (tests outside the E2E test folder do not count)`, `write its E2E test in ${folder}/ with "${keyword(item.kind)} ${item.capability} :: ${item.name}" above it`);
  }
}

/** Whether a recorded test references an item. */
function references(test, item) {
  const refs = test.refs ?? {};
  if (item.kind === 'case') return (refs.cases ?? []).some((c) => c.capability === item.capability && c.name === item.name);
  return (refs.scenarios ?? []).some((s) => s.capability === item.capability && s.scenario === item.name);
}

/** The recorded runs, retries 0, and the validity of the latest result of every covered item (design D4). */
function checkRuns(ctx) {
  if (!needsE2e(ctx)) return;
  const { root, change, dir, record: r, f } = ctx;
  const folder = ctx.folder ?? normFolder(r.tests);
  const runsPath = join(dir, RUNS_FILE);
  const { runs, error } = readRuns(root, change);
  if (error) {
    f.error(runsPath, null, error, `${RUNS_FILE} is written only by e2e-run.mjs; ${RUN_HINT(change)}`);
    return;
  }
  if (!runs.length) {
    f.error(ctx.file, null, `the E2E stage has not run: no run is recorded in ${RUNS_FILE}`, RUN_HINT(change));
    return;
  }

  const current = projectState(root, folder);
  const currentId = stateId(current.appState);
  const decided = r.noNewRun.some((d) => current.appState.startsWith(d.state));
  const appValid = (run) => run.appState === current.appState || decided;
  const latest = runs.at(-1);
  if (!appValid(latest)) {
    f.error(
      ctx.file,
      null,
      `project files changed after the latest E2E run (${latest.at}, state ${stateId(latest.appState)}; now ${currentId})`,
      `${RUN_HINT(change)} again, or, when the developer decides no new run is needed, add "- ${currentId} — <what changed>" under "## No new run needed"`,
    );
  }

  // a test file is a file some test recorded by any change's run lives or lived in; every other file of the
  // folder is shared (design D5: the pruning of another change invalidates no result here)
  const testFiles = new Set([...runs.flatMap((run) => (run.tests ?? []).map((t) => t.file)), ...recordedTestFiles(root)]);
  const accepted = new Set(r.accepted.map((a) => `${a.capability}\0${a.name}`));
  const retryRuns = new Set();
  for (const item of ctx.items ?? []) {
    if (accepted.has(`${item.capability}\0${item.name}`)) continue;
    let run = null;
    let tests = [];
    for (const candidate of runs) {
      const found = (candidate.tests ?? []).filter((t) => references(t, item));
      if (found.length) [run, tests] = [candidate, found];
    }
    if (!run) {
      f.error(ctx.file, null, `${item.label} has no recorded E2E result`, RUN_HINT(change));
      continue;
    }
    const before = run.testFiles ?? {};
    if (!appValid(run)) {
      f.error(ctx.file, null, `${item.label} has no valid E2E result after the latest application change: project files outside ${folder}/ changed after its run (${run.at})`, `${RUN_HINT(change)} again for every E2E test`);
      continue;
    }
    const own = [...new Set(tests.map((t) => t.file))].filter((p) => before[p] !== current.testFiles[p]);
    if (own.length) {
      f.error(ctx.file, null, `${item.label} has no valid E2E result after the change of its test file ${own.join(', ')} (run of ${run.at})`, `${RUN_HINT(change)} again for this test`);
      continue;
    }
    const shared = [...new Set([...Object.keys(before), ...Object.keys(current.testFiles)])]
      .filter((p) => !testFiles.has(p) && before[p] !== current.testFiles[p])
      .sort();
    if (shared.length) {
      f.error(ctx.file, null, `${item.label} has no valid E2E result after the change of the shared E2E file(s) ${shared.join(', ')} (run of ${run.at})`, `${RUN_HINT(change)} again for every E2E test`);
      continue;
    }
    if (run.retries !== 0) retryRuns.add(run);
    const failed = tests.filter((t) => t.status === 'failed');
    if (failed.length) {
      const where = failed.map((t) => `${t.file}:${t.line}`).join(', ');
      f.error(ctx.file, null, `${item.label}: the latest E2E result is failed (${where}, run of ${run.at})`, 'fix it (at most three attempts), or the developer accepts it under "## Accepted cases" with a reason');
    } else if (tests.every((t) => t.status === 'skipped')) {
      f.error(ctx.file, null, `${item.label}: its E2E test was skipped (run of ${run.at}) and it is not under "## Accepted cases"`, 'run it, or the developer accepts it under "## Accepted cases" with a reason');
    }
  }
  for (const run of retryRuns) {
    f.error(runsPath, null, `the E2E run of ${run.at} was made with retries: ${run.retries ?? 'unknown'}; retries must be 0`, 'set "retries: 0" in the Playwright config and run the E2E tests again');
  }
}

/** The visual check (design D4, UI mode): every screenshot has a "## Screens" row with no open difference. */
function checkScreens(ctx) {
  if (!needsE2e(ctx)) return;
  const { dir, file, record: r, f } = ctx;
  const scan = scanUiFolder(dir);
  if (!isUiMode(scan)) return;
  const rows = new Map(r.screens.map((row) => [row.screenshot, row]));
  for (const shot of scan.screenshots) {
    const row = rows.get(shot);
    if (!row) {
      f.error(file, r.sections.screens?.line ?? null, `screenshot \`${shot}\` has no result under "## Screens": the built screen is not compared with it`, `compare ${UI_DIR}/${shot} with the built screen at its window size and state, and add its row (${list(SCREEN_RESULTS)})`);
    } else if (row.result === DIFFERENCES) {
      f.error(file, row.line, `screenshot \`${shot}\` has an open difference: ${row.differences || '(not described)'}`, 'fix it (at most three attempts) and compare again, or the developer accepts it with a reason (Result "accepted")');
    }
  }
}

/** Steps of each check mode, in order; every step gets the same context. */
const FORMAT_STEPS = [checkFormat, checkRootFolder, checkPruning];
const ARCHIVE_STEPS = [...FORMAT_STEPS, checkCoverage, checkRuns, checkScreens];
const STEPS = { format: FORMAT_STEPS, archive: ARCHIVE_STEPS };

/** Runs the check. Options: { root, change, mode = 'format' }. */
export function checkE2e({ root, change, mode = 'format' }) {
  if (!change) throw new UsageError('--change is required');
  if (!E2E_CHECK_MODES.includes(mode)) throw new UsageError(`--mode must be one of ${list(E2E_CHECK_MODES)} (got "${mode}")`);
  if (mode === 'archive' && ARCHIVED.test(change)) throw new UsageError(`archive mode does not apply to the archived change "${change}": an archived change is checked in format mode only`);
  const dir = changeDir(root, change);
  if (!existsSync(dir)) throw new UsageError(`change "${change}" not found at ${dir}`);
  const schema = changeSchema(root, change);
  if (!isKitSchema(schema)) {
    return skippedReport(CHECK, `change "${change}" uses schema "${schema}" (the E2E stage exists only in ${KIT_SCHEMAS.map((s) => `"${s}"`).join(', ')})`);
  }

  const f = findingsFor(root);
  const file = join(dir, E2E_FILE);
  const content = readChangeFile(root, change, E2E_FILE);
  if (content === null) {
    if (mode === 'archive' && hasTestCases(schema)) {
      f.error(file, null, `the E2E decision is missing: ${E2E_FILE} does not exist (schema "${schema}" records whether the change needs E2E)`, `write ${E2E_FILE} with "Mode: real backend", "Mode: stubbed backend" or "Mode: skipped" (openspec/protocols/e2e.md)`);
    } else if (mode === 'archive') {
      for (const row of e2ePlanRows(root, change)) {
        f.error(join(dir, 'verification-plan.md'), row.line, `plan row of "${row.scenario}" (${row.capability}) has the level e2e, but the change has no ${E2E_FILE}`, `record the E2E stage in ${E2E_FILE} (openspec/protocols/e2e.md), or plan the scenario at another level`);
      }
    }
    return makeReport(CHECK, f.list, { change, mode });
  }

  const ctx = { root, change, dir, schema, mode, file, record: parseE2eRecord(content), f };
  for (const step of STEPS[mode]) step(ctx);
  return makeReport(CHECK, f.list, { change, mode });
}

if (isMain(import.meta.url)) {
  runCli(CHECK, USAGE, (args, root) => checkE2e({ root, change: args.change, mode: args.mode ?? 'format' }));
}
