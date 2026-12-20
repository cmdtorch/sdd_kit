// The results of a bench run (spec bench/run "Results", "Summary", "Comparing two runs"): `node bench/bench.mjs run`
// on a temporary bench root with the stub agent, a stub npm and session logs written with tests/helpers/session-log.mjs
// under a temporary CLAUDE_CONFIG_DIR; `node bench/bench.mjs compare` on result folders written by the test. No test
// calls a real model or the network.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { sessionLog } from './helpers/session-log.mjs';
import { main as profilerMain } from '../profiler/profile.mjs';
import { cliSkipReason } from './helpers/openspec.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const BENCH = join(REPO, 'bench', 'bench.mjs');
const STUB = join(REPO, 'tests', 'helpers', 'bench-stub-claude.mjs');
const skip = cliSkipReason();
const tmp = (prefix) => mkdtempSync(join(tmpdir(), prefix));

const TRIM = 'openspec/changes/trim-titles/';
const FEATURES = {
  '1-trim-titles': 'Change: trim-titles\nSchema: lean\n\n## Request\n\nTrim task titles.\n',
  '2-due-dates': 'Change: add-due-dates\nSchema: clarify\nDepth: medium\n\n## Request\n\nDue dates.\n',
};
const PASSING = "import { test } from 'node:test';\ntest('titles are trimmed', () => {});\n";

/** A bench root with a copy of bench/project/ and the given features, each with one passing acceptance file. */
function benchRoot(ids) {
  const root = tmp('bench-results-root-');
  cpSync(join(REPO, 'bench', 'project'), join(root, 'project'), { recursive: true, filter: (src) => basename(src) !== 'node_modules' });
  for (const id of ids) {
    const dir = join(root, 'features', id);
    mkdirSync(join(dir, 'acceptance'), { recursive: true });
    writeFileSync(join(dir, 'feature.md'), FEATURES[id]);
    writeFileSync(join(dir, 'acceptance', 'trim.test.mjs'), PASSING);
  }
  return root;
}

/**
 * The session logs of the feature trim-titles in `<config>/projects/-work-a/`: planning `p1` (10:00 to 10:06) and
 * apply `a1` (10:10 to 10:16) with the subagent `x1`; every tool call names the change.
 */
function writeLogs(config) {
  const logs = join(config, 'projects');
  const C = 'trim-titles';
  const write = (id, file) => ({ id, name: 'Write', input: { file_path: `openspec/changes/${C}/${file}` } });
  sessionLog({ id: 'p1', project: '-work-a' })
    .human('10:00:00', `/openspec-new-change ${C} --schema lean`)
    .model('10:00:30', { usage: { input: 100, output: 50 }, tools: [write('t1', 'proposal.md')] })
    .result('10:01:00', 't1')
    .model('10:05:30', { usage: { input: 0, output: 20 }, tools: [write('t3', 'tasks.md')] })
    .result('10:06:00', 't3')
    .write(logs);
  const a1 = sessionLog({ id: 'a1', project: '-work-a' })
    .human('10:10:00', `/openspec-apply-change ${C}`)
    .model('10:10:30', { usage: { input: 200, cacheRead: 1000, output: 300 }, tools: [{ id: 't2', name: 'Read', input: { file_path: `openspec/changes/${C}/tasks.md` } }] })
    .result('10:11:00', 't2')
    .model('10:15:30', { usage: { input: 0, output: 30 }, tools: [write('t4', 'apply-report.md')] })
    .result('10:16:00', 't4');
  a1.subagent({ id: 'x1', type: 'task-implementer', toolUseId: 't9' }).human('10:12:00', 'task').model('10:13:00', { usage: { input: 0, output: 40 } });
  a1.write(logs);
}

/** The stub turns of trim-titles through every stage: planning in `p1`, apply, verify and archive in `a1`. */
const TRIM_TURNS = [
  {
    session: 'p1',
    cost: 0.5,
    write: {
      [`${TRIM}.openspec.yaml`]: 'schema: lean\n',
      [`${TRIM}proposal.md`]: '# Proposal\n',
      [`${TRIM}specs/tasks/titles/spec.md`]: '# Spec\n',
      [`${TRIM}verification-plan.md`]: '# Verification plan\n',
      [`${TRIM}tasks.md`]: '# Tasks\n\n- [ ] 1.1 Trim\n',
    },
  },
  { session: 'a1', cost: 0.5, write: { [`${TRIM}tasks.md`]: '# Tasks\n\n- [x] 1.1 Trim\n', [`${TRIM}apply-report.md`]: '# Apply report\n' } },
  // a resumed session reports its running total: 0.5 USD more per turn
  { cost: 1 },
  { cost: 1.5, rename: [[TRIM.slice(0, -1), 'openspec/changes/archive/2026-12-20-trim-titles']] },
];

/** Runs `node bench/bench.mjs run <args>` with the stub agent playing `turns` and the session logs of writeLogs. */
function runBench(args, { root, turns }) {
  const stubDir = tmp('bench-results-stub-');
  const script = join(stubDir, 'script.json');
  writeFileSync(script, JSON.stringify({ calls: join(stubDir, 'calls.jsonl'), turns }));
  const npm = join(stubDir, 'npm.mjs');
  writeFileSync(npm, "console.log('npm stub');\n");
  const config = tmp('bench-results-config-');
  writeLogs(config);
  const out = join(tmp('bench-results-out-'), 'out');
  const r = spawnSync(
    process.execPath,
    [BENCH, 'run', ...args, '--claude', `${process.execPath} ${STUB}`, '--out', out, '--work', tmp('bench-results-work-')],
    {
      cwd: REPO,
      encoding: 'utf8',
      env: { ...process.env, BENCH_ROOT: root, BENCH_NPM: `${process.execPath} ${npm}`, BENCH_STUB_SCRIPT: script, CLAUDE_CONFIG_DIR: config, OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1' },
      timeout: 300_000,
    },
  );
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, out };
}

// --- results ---------------------------------------------------------------------------------------------------------

describe('results of a finished feature', { skip }, () => {
  let r;
  before(() => {
    r = runBench(['--features', '1-trim-titles'], { root: benchRoot(['1-trim-titles']), turns: [...TRIM_TURNS, { exit: 1 }] });
  });

  // @scenario bench/run :: Results of a finished feature
  test('the folder of an archived feature holds run.log, the session logs, grade.json, profile.md and profile.json', () => {
    assert.equal(r.status, 0, r.stderr);
    const dir = join(r.out, '1-trim-titles');
    assert.match(readFileSync(join(dir, 'run.log'), 'utf8'), /^end: archived$/m);
    // the session logs, with the subagent log of a1
    assert.equal(readFileSync(join(dir, 'sessions', '-work-a', 'p1.jsonl'), 'utf8').includes('"sessionId":"p1"'), true);
    assert.equal(readFileSync(join(dir, 'sessions', '-work-a', 'a1.jsonl'), 'utf8').includes('"sessionId":"a1"'), true);
    assert.equal(existsSync(join(dir, 'sessions', '-work-a', 'a1', 'subagents', 'agent-x1.jsonl')), true);
    assert.equal(existsSync(join(dir, 'sessions', '-work-a', 'a1', 'subagents', 'agent-x1.meta.json')), true);
    // the grade
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'grade.json'), 'utf8')), {
      feature: '1-trim-titles',
      change: 'trim-titles',
      archived: true,
      tasks: { done: 1, total: 1 },
      stopped: 'none',
      acceptance: { passed: 1, total: 1, failed: [] },
      verdict: 'pass',
    });
    // the profile of the change
    const profile = JSON.parse(readFileSync(join(dir, 'profile.json'), 'utf8'));
    assert.equal(profile.change, 'trim-titles');
    assert.deepEqual(profile.sessions.map((s) => s.id), ['p1', 'a1']);
    assert.deepEqual(profile.tokens.total, { input: 300, cacheRead: 1000, cacheWrite: 0, output: 440 });
    assert.match(readFileSync(join(dir, 'profile.md'), 'utf8'), /trim-titles/);
  });

  test('a feature without session logs gets no profile, and run.log says so', () => {
    const root = benchRoot(['2-due-dates']);
    const res = runBench(['--features', '2-due-dates'], { root, turns: [{ session: 'zz-none', cost: 0.25 }, { exit: 1 }] });
    assert.equal(res.status, 0, res.stderr);
    const dir = join(res.out, '2-due-dates');
    assert.equal(existsSync(join(dir, 'profile.json')), false);
    assert.equal(existsSync(join(dir, 'profile.md')), false);
    assert.match(readFileSync(join(dir, 'run.log'), 'utf8'), /^profile: no session log found for zz-none$/m);
    assert.equal(existsSync(join(dir, 'grade.json')), true);
  });
});

// @scenario bench/run :: Results folder not in git
test('a file under bench/results/ is ignored by git', () => {
  const r = spawnSync('git', ['check-ignore', 'bench/results/x/summary.md'], { cwd: REPO, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'bench/results/x/summary.md');
});

// --- summary ---------------------------------------------------------------------------------------------------------

describe('summary', { skip }, () => {
  // @scenario bench/run :: Summary row
  test('summary.md and summary.json name the kit label and the model and hold a row per feature', () => {
    const version = JSON.parse(execFileSync('git', ['show', 'HEAD:kit/openspec/tooling/kit.json'], { cwd: REPO, encoding: 'utf8' })).kitVersion;
    const label = `${version}-${execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim()}`;
    const root = benchRoot(['1-trim-titles', '2-due-dates']);
    const r = runBench(['--kit', 'HEAD'], { root, turns: [...TRIM_TURNS, { exit: 1, session: 'q1' }] });
    assert.equal(r.status, 0, r.stderr);
    const summary = JSON.parse(readFileSync(join(r.out, 'summary.json'), 'utf8'));
    assert.deepEqual(summary, {
      kit: label,
      model: 'opus',
      features: [
        { id: '1-trim-titles', verdict: 'pass', minutes: 11, cost: 2, tokens: 1740, stopped: 'none' },
        { id: '2-due-dates', verdict: 'fail', minutes: null, cost: 0, tokens: null, stopped: 'agent-error' },
      ],
    });
    const md = readFileSync(join(r.out, 'summary.md'), 'utf8');
    assert.match(md, new RegExp(`^Kit: ${label.replace(/\./g, '\\.')}$`, 'm'));
    assert.match(md, /^Model: opus$/m);
    assert.match(md, /^\| Feature \| Verdict \| Minutes \| Cost \(USD\) \| Tokens \| Stopped \|$/m);
    assert.match(md, /^\| 1-trim-titles \| pass \| 11\.0 \| 2\.00 \| 1740 \| none \|$/m);
    assert.match(md, /^\| 2-due-dates \| fail \| — \| 0\.00 \| — \| agent-error \|$/m);
  });
});

// --- compare ---------------------------------------------------------------------------------------------------------

/** A profile.json of the change `add-due-dates` from a session of `minutes` minutes, written into `dir`. */
function writeProfile(dir, { id, minutes, output }) {
  const logs = tmp('bench-results-logs-');
  const end = `10:${String(minutes).padStart(2, '0')}:00`;
  const file = sessionLog({ id, project: '-w' })
    .human('10:00:00', '/openspec-apply-change add-due-dates')
    .model('10:00:30', { usage: { input: 10, output }, tools: [{ id: 't1', name: 'Read', input: { file_path: 'openspec/changes/add-due-dates/tasks.md' } }] })
    .result('10:01:00', 't1')
    .model(`10:${String(minutes - 1).padStart(2, '0')}:30`, { usage: { input: 0, output: 5 }, tools: [{ id: 't2', name: 'Read', input: { file_path: 'openspec/changes/add-due-dates/design.md' } }] })
    .result(end, 't2')
    .write(logs);
  const sink = { write() {} };
  assert.equal(profilerMain(['report', '--change', 'add-due-dates', '--out', dir, file], { stdout: sink, stderr: sink }), 0);
  return join(dir, 'profile.json');
}

/** A result folder with summary.json of `model` and `features` ([{ id, verdict }]). */
function resultFolder(model, features) {
  const dir = tmp('bench-results-run-');
  const rows = features.map(({ id, verdict }) => ({ id, verdict, minutes: null, cost: 0, tokens: null, stopped: 'none' }));
  writeFileSync(join(dir, 'summary.json'), `${JSON.stringify({ kit: '0.13.1-abc1234', model, features: rows }, null, 2)}\n`);
  for (const { id } of features) mkdirSync(join(dir, id), { recursive: true });
  return dir;
}

const compare = (...args) => spawnSync(process.execPath, [BENCH, 'compare', ...args], { cwd: REPO, encoding: 'utf8' });

describe('comparing two runs', () => {
  // @scenario bench/run :: Two runs compared
  test('the output has the verdicts and the comparison table of a common feature and names the features of one run only', () => {
    const base = resultFolder('opus', [{ id: '1-trim-titles', verdict: 'pass' }, { id: '2-due-dates', verdict: 'pass' }, { id: '3-done-toggle', verdict: 'fail' }]);
    const next = resultFolder('opus', [{ id: '2-due-dates', verdict: 'fail' }, { id: '3-done-toggle', verdict: 'pass' }]);
    const baseProfile = writeProfile(join(base, '2-due-dates'), { id: 'b1', minutes: 20, output: 100 });
    const nextProfile = writeProfile(join(next, '2-due-dates'), { id: 'n1', minutes: 30, output: 400 });
    writeProfile(join(base, '3-done-toggle'), { id: 'b3', minutes: 10, output: 50 });
    const table = spawnSync(process.execPath, [join(REPO, 'profiler', 'profile.mjs'), 'compare', baseProfile, nextProfile], { encoding: 'utf8' });
    assert.equal(table.status, 0, table.stderr);
    assert.match(table.stdout, /^\| metric \|/m);

    const r = compare(base, next);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(
      r.stdout,
      [
        '# Bench comparison',
        '',
        `Base: ${base} (kit 0.13.1-abc1234, model opus)`,
        `New: ${next} (kit 0.13.1-abc1234, model opus)`,
        '',
        '## 2-due-dates',
        '',
        'Verdict: pass (base), fail (new)',
        '',
        table.stdout.trimEnd(),
        '',
        '## 3-done-toggle',
        '',
        'Verdict: fail (base), pass (new)',
        '',
        'no profile',
        '',
        'Only in the base: 1-trim-titles',
        'Only in the new run: none',
        '',
      ].join('\n'),
    );
  });

  // @scenario bench/run :: Different models
  test('two runs of different models are refused with exit code 1 naming both models', () => {
    const base = resultFolder('opus', [{ id: '2-due-dates', verdict: 'pass' }]);
    const next = resultFolder('sonnet', [{ id: '2-due-dates', verdict: 'pass' }]);
    const r = compare(base, next);
    assert.equal(r.status, 1);
    assert.equal(r.stdout, '');
    assert.equal(r.stderr, `bench: the runs used different models: opus (base) and sonnet (new)\n`);
  });

  test('a folder without summary.json is refused with exit code 1 naming the folder', () => {
    const base = resultFolder('opus', [{ id: '2-due-dates', verdict: 'pass' }]);
    const next = tmp('bench-results-empty-');
    const r = compare(base, next);
    assert.equal(r.status, 1);
    assert.equal(r.stderr, `bench: ${next} has no summary.json\n`);
  });
});
