// The run limit of the spec-reviewer subagent (hook review-run-limit).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import * as runLimitHook from '../kit/openspec/tooling/hooks/review-run-limit.mjs';

const { gate: runLimit, SPEC_RUNS_FILE, MAX_SPEC_RUNS, specsLockEntry } = runLimitHook;

// The gate resolves the project from CLAUDE_PROJECT_DIR first; tests pass the project as cwd instead.
delete process.env.CLAUDE_PROJECT_DIR;

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('spec-reviewer run limit of a new-rules change (the hook run as a process)', () => {
  const NEW = 'add-sales-export';
  const NC = `openspec/changes/${NEW}`;
  const HOOK = join(REPO, 'kit', 'openspec', 'tooling', 'hooks', 'review-run-limit.mjs');
  const HASH_A = 'a'.repeat(64);
  const HASH_B = 'b'.repeat(64);

  function newRulesProject({ stamp = '0.6.0', schema = 'clarify', lock = HASH_A } = {}) {
    const root = mkdtempSync(join(tmpdir(), 'sdd-kit-spec-runs-'));
    cpSync(join(REPO, 'fixtures', 'projects', 'checks-good'), root, { recursive: true });
    cpSync(join(REPO, 'kit', 'openspec'), join(root, 'openspec'), { recursive: true });
    const meta = [`schema: ${schema}`, 'created: 2026-10-03', stamp ? `x-sdd-kit: ${stamp}` : null].filter(Boolean).join('\n') + '\n';
    writeFileSync(join(root, NC, '.openspec.yaml'), meta);
    if (lock) setSpecsLock(root, lock);
    return root;
  }
  function setSpecsLock(root, hash) {
    const lock = { proposal: { round: 'Main', hash: 'c'.repeat(64) }, specs: { round: 'Technical', hash } };
    writeFileSync(join(root, NC, 'answers-lock.json'), JSON.stringify(lock, null, 2) + '\n');
  }
  function specReview(root, rows) {
    const verdict = rows.some((r) => /\| (blocker|major) \|/.test(r)) ? 'NOT-READY' : 'READY';
    const text = [`# Spec review — ${NEW}`, '', `Verdict: ${verdict}`, '', '| ID | Severity | Where | Finding | Evidence | Suggested action |', '|---|---|---|---|---|---|', ...rows, ''].join('\n');
    writeFileSync(join(root, NC, 'reviews', 'spec-review.md'), text);
  }
  function fixSpecs(root) {
    const spec = join(root, NC, 'specs', 'inventory', 'sale-export', 'spec.md');
    if (existsSync(spec)) writeFileSync(spec, readFileSync(spec, 'utf8') + '\n');
  }
  function reviewer(root, subagent_type = 'spec-reviewer') {
    const r = spawnSync('node', [HOOK], {
      input: JSON.stringify({ hook_event_name: 'PreToolUse', cwd: root, tool_name: 'Agent', tool_input: { subagent_type, description: 'Review specs', prompt: `Review the specs of the change ${NEW}.` } }),
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: '' },
    });
    return { blocked: r.status === 2, status: r.status, message: r.stderr };
  }
  const runsOf = (root) => JSON.parse(readFileSync(join(root, NC, SPEC_RUNS_FILE), 'utf8'));
  const TWO_FINDINGS = [
    '| S1 | major | inventory/sale-export › "Successful export" | THEN says "the file is correct" | spec.md:14 | state the columns |',
    '| S2 | minor | inventory/sale-export › "Empty period" | Scenario name says "works" | spec.md:20 | rename the scenario |',
  ];
  const ONE_WORDING = ['| S1 | minor | inventory/sale-export › "Empty period" | Scenario name says "works" | spec.md:20 | rename the scenario |'];

  // @scenario workflow/planning-flow :: Second run after fixes
  test('after the first review reported findings and the agent fixed them, a second run is allowed', () => {
    const root = newRulesProject();
    assert.equal(SPEC_RUNS_FILE, 'reviews/spec-review-runs.json');
    assert.equal(MAX_SPEC_RUNS, 2);
    assert.equal(reviewer(root).status, 0, 'first run');
    specReview(root, TWO_FINDINGS);
    fixSpecs(root);
    const second = reviewer(root);
    assert.equal(second.status, 0, `second run must be allowed: ${second.message}`);
    assert.equal(runsOf(root).runs, 2);
  });

  // @scenario workflow/planning-flow :: No third run
  test('a third run for the same specs is blocked and the agent is told to go on', () => {
    const root = newRulesProject();
    assert.equal(reviewer(root).status, 0);
    specReview(root, TWO_FINDINGS);
    fixSpecs(root);
    assert.equal(reviewer(root).status, 0);
    specReview(root, ONE_WORDING);
    const third = reviewer(root);
    assert.ok(third.blocked, 'the third run must be blocked');
    assert.match(third.message, /spec-reviewer has already run 2 times/);
    assert.match(third.message, new RegExp(NEW));
    assert.match(third.message, /do not run it again/i);
    assert.match(third.message, /fix the remaining findings yourself/i);
    assert.match(third.message, /digest/);
    assert.match(third.message, /next artifact/i);
    assert.equal(runsOf(root).runs, 2, 'a blocked run is not counted');
  });

  // @scenario workflow/planning-flow :: First review without findings
  test('after a first review without findings a second run is blocked', () => {
    const root = newRulesProject();
    specReview(root, ['| S1 | minor | x | stale review of an earlier draft | spec.md:1 | y |']);
    assert.equal(reviewer(root).status, 0, 'first run');
    specReview(root, []);
    const second = reviewer(root);
    assert.ok(second.blocked, 'no second run after a review without findings');
    assert.match(second.message, /reported no finding/);
    assert.match(second.message, /do not run it again/i);
    assert.equal(runsOf(root).runs, 1);
  });

  test('a review left from before the first run does not count as its result', () => {
    const root = newRulesProject();
    specReview(root, []);
    assert.equal(reviewer(root).status, 0, 'first run');
    // the reviewer has not written its report yet (the call was refused or failed): a retry is allowed
    assert.equal(reviewer(root).status, 0, 'second run');
    assert.ok(reviewer(root).blocked, 'third run');
  });

  // @scenario workflow/planning-flow :: Specs rewritten after a changed answer
  test('after the specs lock entry is rewritten, one more run is allowed and then none', () => {
    const root = newRulesProject();
    assert.equal(reviewer(root).status, 0);
    specReview(root, TWO_FINDINGS);
    assert.equal(reviewer(root).status, 0);
    specReview(root, ONE_WORDING);
    assert.ok(reviewer(root).blocked, 'the two runs of the first specs are used up');
    // the developer changed a Technical answer and asked for the update; the rewritten specs get a new lock entry
    setSpecsLock(root, HASH_B);
    fixSpecs(root);
    const again = reviewer(root);
    assert.equal(again.status, 0, `one run on the rewritten specs: ${again.message}`);
    specReview(root, ONE_WORDING);
    fixSpecs(root);
    const after = reviewer(root);
    assert.ok(after.blocked, 'not started again after the agent fixed the findings');
    assert.match(after.message, /already run once on the rewritten specs/);
    assert.equal(runsOf(root).specsLock, HASH_B);
  });

  test('the same lock entry does not reset the count, and a lock written after the first run is not a rewrite', () => {
    const root = newRulesProject({ lock: null });
    assert.equal(reviewer(root).status, 0);
    specReview(root, TWO_FINDINGS);
    setSpecsLock(root, HASH_A);
    assert.equal(reviewer(root).status, 0);
    specReview(root, ONE_WORDING);
    assert.ok(reviewer(root).blocked);
    setSpecsLock(root, HASH_A);
    assert.ok(reviewer(root).blocked);
  });

  test('older, unstamped and lean changes are not counted for the spec reviewer', () => {
    for (const opts of [{ stamp: '0.5.0' }, { stamp: null }, { schema: 'lean' }]) {
      const root = newRulesProject(opts);
      for (let i = 0; i < 4; i++) {
        assert.equal(reviewer(root).status, 0, JSON.stringify(opts));
        specReview(root, []);
      }
      assert.equal(existsSync(join(root, NC, SPEC_RUNS_FILE)), false, JSON.stringify(opts));
    }
  });

  test('a change stamped with a pre-release of 0.6.0 or a later version is counted', () => {
    for (const opts of [{ stamp: '0.6.0-beta.1' }, { stamp: '0.7.0' }]) {
      const root = newRulesProject(opts);
      assert.equal(reviewer(root).status, 0);
      specReview(root, TWO_FINDINGS);
      assert.equal(reviewer(root).status, 0);
      assert.ok(reviewer(root).blocked, JSON.stringify(opts));
    }
  });

  test('the specs lock entry is read from the shapes the lock may take', () => {
    const root = newRulesProject({ lock: null });
    const write = (obj) => writeFileSync(join(root, NC, 'answers-lock.json'), typeof obj === 'string' ? obj : JSON.stringify(obj));
    assert.equal(specsLockEntry(root, NEW), null, 'no lock');
    write({ specs: HASH_A });
    assert.equal(specsLockEntry(root, NEW), HASH_A);
    write({ specs: { hash: HASH_B, round: 'Technical' } });
    assert.equal(specsLockEntry(root, NEW), HASH_B);
    write({ artifacts: { specs: { sha256: HASH_A } } });
    assert.equal(specsLockEntry(root, NEW), HASH_A);
    write({ proposal: HASH_A });
    assert.equal(specsLockEntry(root, NEW), null, 'no specs entry');
    write('{ not json');
    assert.equal(specsLockEntry(root, NEW), null, 'unreadable lock');
  });
});

describe('review-run-limit: what is counted', () => {
  const NEW = 'add-sales-export';
  function root() {
    const r = mkdtempSync(join(tmpdir(), 'sdd-kit-review-limit-'));
    cpSync(join(REPO, 'fixtures', 'projects', 'checks-good'), r, { recursive: true });
    cpSync(join(REPO, 'kit', 'openspec'), join(r, 'openspec'), { recursive: true });
    writeFileSync(join(r, 'openspec', 'changes', NEW, '.openspec.yaml'), 'schema: clarify\ncreated: 2026-10-03\nx-sdd-kit: 0.6.0\n');
    return r;
  }

  test('other subagents and other tools are not counted and never blocked', () => {
    const r = root();
    for (let i = 0; i < 5; i++) {
      assert.equal(runLimit({ cwd: r, tool_name: 'Agent', tool_input: { subagent_type: 'test-reviewer', prompt: `Review ${NEW}` } }), null);
      assert.equal(runLimit({ cwd: r, tool_name: 'Agent', tool_input: { subagent_type: 'general-purpose', prompt: `Review ${NEW}` } }), null);
    }
    assert.equal(runLimit({ cwd: r, tool_name: 'Bash', tool_input: { command: 'ls' } }), null);
    assert.equal(existsSync(join(r, 'openspec', 'changes', NEW, SPEC_RUNS_FILE)), false);
  });

  test('the hook keeps only the spec-reviewer limit', () => {
    assert.deepEqual(Object.keys(runLimitHook).filter((k) => /^(REVIEWER|RUNS_FILE|MAX_RUNS)$/.test(k)), []);
    const text = readFileSync(join(REPO, 'kit', 'openspec', 'tooling', 'hooks', 'review-run-limit.mjs'), 'utf8');
    assert.doesNotMatch(text, /test-cases|test cases/i);
    assert.match(text, /runHook\('review-run-limit'/);
  });
});

describe('registration in the settings fragment', () => {
  const FRAGMENT = JSON.parse(readFileSync(join(REPO, 'kit', 'claude-settings.fragment.json'), 'utf8'));
  const matcherOf = (name) => FRAGMENT.hooks.PreToolUse.find((g) => g.hooks.some((h) => h.command.includes(`openspec/tooling/hooks/${name}.mjs`)))?.matcher;

  test('review-run-limit is a PreToolUse hook on the subagent tool; the old name and the test-case check are gone', () => {
    assert.deepEqual(matcherOf('review-run-limit')?.split('|').sort(), ['Agent', 'Task']);
    const text = JSON.stringify(FRAGMENT);
    assert.doesNotMatch(text, /test-cases-run-limit/);
    assert.doesNotMatch(text, /check-test-cases/);
  });
});
