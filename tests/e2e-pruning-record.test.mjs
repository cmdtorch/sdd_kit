// The pruning record (openspec/changes/fewer-e2e-tests, design D3 and D4): the `## Pruning` section of an archived
// change's `e2e.md`, parsed by lib/e2e-record.mjs and checked by check-e2e in format mode on
// `--change archive/<name>`; artifact-feedback runs that check when an archived e2e.md is written.
// Every test builds a temp project with one archived change; the hook and the command line run as processes.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseE2eRecord, PRUNING_STATUSES, PRUNING_KINDS } from '../kit/openspec/tooling/lib/e2e-record.mjs';
import { checkE2e } from '../kit/openspec/tooling/checks/check-e2e.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK_E2E = join(REPO, 'kit', 'openspec', 'tooling', 'checks', 'check-e2e.mjs');
const ARCHIVED = '2026-11-20-sale-export';
const CHANGE = `archive/${ARCHIVED}`;
const A = `openspec/changes/archive/${ARCHIVED}`;

const HEAD = '# E2E Stage\n\nMode: real backend\nTests: e2e/\nStart: command `npm run e2e:serve`\n';
const KEEP = 'keep: e2e/export.spec.ts :: exports the two paid sales of March 2026';
const COVERED = 'delete: e2e/export-errors.spec.ts :: rejects an empty month — covered by api/tests/export.test.ts:41';
const CONSENTED = 'delete: e2e/export-errors.spec.ts :: rejects a second export — not covered — consent: delete it, QA checks it by hand';
const SNAPSHOT = 'delete: e2e/screens.spec.ts :: snapshot of the orders list — snapshot step';
const LATER = 'later: e2e/export.spec.ts :: exports a refunded sale — open change add-refunds';

/** An archived e2e.md with a `## Pruning` section of `status` (null: no Status line) and `entries`. */
const pruned = (status, entries) => `${HEAD}\n## Pruning\n${status === null ? '' : `Status: ${status}\n`}${entries.map((e) => `- ${e}`).join('\n')}\n`;

/** A temp project with one archived clarify-ai-qa change holding `record`; `kit`: copy the kit's openspec/ too. */
function project(record, { kit = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-pruning-'));
  if (kit) cpSync(join(REPO, 'kit', 'openspec'), join(root, 'openspec'), { recursive: true });
  mkdirSync(join(root, A), { recursive: true });
  mkdirSync(join(root, 'openspec', 'specs'), { recursive: true });
  writeFileSync(join(root, 'openspec', 'config.yaml'), 'schema: spec-driven\n');
  writeFileSync(join(root, A, '.openspec.yaml'), 'schema: clarify-ai-qa\ncreated: 2026-11-10\n');
  writeFileSync(join(root, A, 'e2e.md'), record);
  return root;
}
const check = (root, mode) => checkE2e({ root, change: CHANGE, ...(mode ? { mode } : {}) });
const errors = (report) => report.findings.filter((f) => f.level === 'error').map((f) => f.message);
const ok = (report) => assert.equal(report.ok, true, errors(report).join('\n'));
function assertError(report, re) {
  assert.equal(report.ok, false, `expected an error matching ${re}, got none`);
  assert.ok(errors(report).some((m) => re.test(m)), `no error matches ${re}:\n${errors(report).join('\n')}`);
}
/** check-e2e as a process, as the AI and the pruning script run it. */
const cli = (root, ...args) => spawnSync(process.execPath, [CHECK_E2E, '--change', CHANGE, '--root', root, ...args], { encoding: 'utf8' });

describe('the pruning record: parser', () => {
  test('constants', () => {
    assert.deepEqual(PRUNING_STATUSES, ['done', 'postponed']);
    assert.deepEqual(PRUNING_KINDS, ['keep', 'delete', 'later']);
  });

  test('reads the status and every entry with its ending', () => {
    const r = parseE2eRecord(pruned('done', [KEEP, COVERED, CONSENTED, SNAPSHOT, LATER]));
    assert.deepEqual(r.problems, []);
    assert.equal(r.pruning.status, 'done');
    assert.equal(r.pruning.statusLine, 8);
    const view = r.pruning.entries.map(({ kind, file, title, ending }) => ({ kind, file, title, ending }));
    assert.deepEqual(view, [
      { kind: 'keep', file: 'e2e/export.spec.ts', title: 'exports the two paid sales of March 2026', ending: { type: null, places: [], consent: '' } },
      { kind: 'delete', file: 'e2e/export-errors.spec.ts', title: 'rejects an empty month', ending: { type: 'covered', places: ['api/tests/export.test.ts:41'], consent: '' } },
      { kind: 'delete', file: 'e2e/export-errors.spec.ts', title: 'rejects a second export', ending: { type: 'not covered', places: [], consent: 'delete it, QA checks it by hand' } },
      { kind: 'delete', file: 'e2e/screens.spec.ts', title: 'snapshot of the orders list', ending: { type: 'snapshot step', places: [], consent: '' } },
      { kind: 'later', file: 'e2e/export.spec.ts', title: 'exports a refunded sale', ending: { type: null, places: [], consent: '' } },
    ]);
    assert.equal(r.pruning.entries[4].note, 'open change add-refunds');
    assert.equal(r.pruning.entries[0].line, 9);
  });

  test('a record without the section has no pruning', () => {
    assert.equal(parseE2eRecord(HEAD).pruning, null);
  });

  test('several places after "covered by"', () => {
    const r = parseE2eRecord(pruned('done', ['delete: e2e/a.spec.ts :: a — covered by api/a.test.ts:3, web/a.test.tsx:12']));
    assert.deepEqual(r.pruning.entries[0].ending.places, ['api/a.test.ts:3', 'web/a.test.tsx:12']);
  });
});

describe('the pruning record: check-e2e on an archived change', () => {
  // @scenario e2e/pruning :: Finished pruning recorded
  test('one kept test and two deleted tests, one not covered with the consent, pass the format check', () => {
    const root = project(pruned('done', [KEEP, COVERED, CONSENTED]));
    ok(check(root));
    ok(check(root, 'format'));
    const r = cli(root);
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    const rec = parseE2eRecord(readFileSync(join(root, A, 'e2e.md'), 'utf8'));
    assert.deepEqual(rec.pruning.entries.map((e) => `${e.kind} ${e.title}`), ['keep exports the two paid sales of March 2026', 'delete rejects an empty month', 'delete rejects a second export']);
    assert.equal(rec.pruning.entries[2].ending.consent, 'delete it, QA checks it by hand');
  });

  // @scenario e2e/pruning :: Postponed pruning recorded
  test('a postponed pruning passes the format check, with or without its list', () => {
    ok(check(project(pruned('postponed', []))));
    ok(check(project(pruned('postponed', [KEEP, COVERED]))));
    assert.equal(parseE2eRecord(pruned('postponed', [])).pruning.status, 'postponed');
  });

  // @scenario e2e/pruning :: Uncovered deletion without consent is reported
  test('a deleted "not covered" test without a consent is an error that names the test', () => {
    for (const entry of [
      'delete: e2e/export-errors.spec.ts :: rejects a second export — not covered',
      'delete: e2e/export-errors.spec.ts :: rejects a second export — not covered — consent: —',
      'delete: e2e/export-errors.spec.ts :: rejects a second export — not covered — consent:',
    ]) {
      const root = project(pruned('done', [KEEP, entry]));
      assertError(check(root), /"rejects a second export" \(e2e\/export-errors\.spec\.ts\).*not covered.*consent/);
    }
    const r = cli(project(pruned('done', ['delete: e2e/export-errors.spec.ts :: rejects a second export — not covered'])));
    assert.equal(r.status, 1, `${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout, /rejects a second export/);
  });

  // @scenario e2e/pruning :: Archive from before the pruning
  test('an archived e2e.md without "## Pruning" has no error about the pruning', () => {
    const root = project(HEAD);
    const r = check(root);
    ok(r);
    assert.equal(r.findings.filter((f) => /prun/i.test(f.message)).length, 0);
    assert.equal(cli(root).status, 0);
  });

  // @scenario e2e/pruning :: Unknown status is reported
  test('the status "later" is an error that names it and lists done and postponed', () => {
    const r = check(project(pruned('later', [KEEP])));
    assertError(r, /unknown pruning status "later".*done, postponed/);
  });

  test('a missing status is reported', () => {
    assertError(check(project(pruned(null, [KEEP]))), /pruning has no "Status:" line.*done, postponed/);
  });

  test('an unknown entry kind is reported with the allowed kinds', () => {
    const r = check(project(pruned('done', ['drop: e2e/a.spec.ts :: a — covered by api/a.test.ts:3'])));
    assertError(r, /unknown pruning entry "drop".*keep, delete, later/);
  });

  test('an entry that is not `<kind>: <file> :: <title>` is reported', () => {
    assertError(check(project(pruned('done', ['keep the export test']))), /pruning entry "keep the export test" is not `<kind>: <file> :: <title>`/);
  });

  test('a deleted test without one of the three endings is reported', () => {
    for (const entry of ['delete: e2e/a.spec.ts :: rejects a month', 'delete: e2e/a.spec.ts :: rejects a month — duplicated', 'delete: e2e/a.spec.ts :: rejects a month — covered by']) {
      assertError(check(project(pruned('done', [entry]))), /deleted test "rejects a month" \(e2e\/a\.spec\.ts\).*covered by <file>:<line>.*not covered — consent.*snapshot step/);
    }
  });

  test('archive mode on an archived change is a usage error', () => {
    const root = project(pruned('done', [KEEP]));
    assert.throws(() => check(root, 'archive'), /archive mode.*not.*archived change/);
    const r = cli(root, '--mode', 'archive');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /archive mode/);
  });

  test('the format checks of the record header still run on an archived change', () => {
    assertError(check(project(pruned('done', [KEEP]).replace('Mode: real backend', 'Mode: staging server'))), /unknown E2E mode "staging server"/);
  });
});

describe('the pruning record: artifact-feedback on an archived e2e.md', () => {
  /** artifact-feedback of the project's copy of the kit, as Claude Code runs it after a Write. */
  function post(root, rel) {
    const r = spawnSync(process.execPath, [join(root, 'openspec', 'tooling', 'hooks', 'artifact-feedback.mjs')], {
      cwd: root,
      input: JSON.stringify({ session_id: 's', cwd: root, hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: join(root, rel), content: '' } }),
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: root },
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : '';
  }

  // @scenario e2e/pruning :: Uncovered deletion without consent is reported
  test('writing an archived e2e.md with a deletion without consent hands the error back', () => {
    const root = project(pruned('done', [KEEP, 'delete: e2e/export-errors.spec.ts :: rejects a second export — not covered']), { kit: true });
    const ctx = post(root, `${A}/e2e.md`);
    assert.match(ctx, new RegExp(`check-e2e found 1 problem\\(s\\) after writing e2e\\.md \\(change "archive/${ARCHIVED}"\\)`));
    assert.match(ctx, /"rejects a second export".*not covered.*consent/);
  });

  // @scenario e2e/pruning :: Finished pruning recorded
  test('writing a good archived record is silent and stamps nothing', () => {
    const root = project(pruned('done', [KEEP, COVERED, CONSENTED, SNAPSHOT, LATER]), { kit: true });
    const meta = readFileSync(join(root, A, '.openspec.yaml'), 'utf8');
    assert.equal(post(root, `${A}/e2e.md`), '');
    assert.equal(readFileSync(join(root, A, '.openspec.yaml'), 'utf8'), meta, 'the archived change was stamped');
  });

  test('other files of an archived change get no feedback', () => {
    const root = project(pruned('later', [KEEP]), { kit: true });
    writeFileSync(join(root, A, 'proposal.md'), '# Proposal\n');
    assert.equal(post(root, `${A}/proposal.md`), '');
    assert.match(post(root, `${A}/e2e.md`), /unknown pruning status "later"/);
  });
});
