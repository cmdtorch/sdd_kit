// The bench runner (spec bench/run): `node bench/bench.mjs run` on a temporary bench root (BENCH_ROOT: a copy of
// bench/project/ and test features), with the stub agent tests/helpers/bench-stub-claude.mjs, a stub npm
// (BENCH_NPM) and the real kit installer of the working tree. No test calls a real model or the network.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { cliSkipReason } from './helpers/openspec.mjs';
import { resolveKit } from '../bench/lib/project.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const BENCH = join(REPO, 'bench', 'bench.mjs');
const STUB = join(REPO, 'tests', 'helpers', 'bench-stub-claude.mjs');
const PROJECT = join(REPO, 'bench', 'project');
const skip = cliSkipReason();
const WORKTREE_VERSION = JSON.parse(readFileSync(join(REPO, 'kit/openspec/tooling/kit.json'), 'utf8')).kitVersion;

const tmp = (prefix) => mkdtempSync(join(tmpdir(), prefix));

const FEATURES = {
  '1-trim-titles': 'Change: trim-titles\nSchema: lean\n\n## Request\n\nTrim task titles. An empty title gets 400.\n',
  '2-due-dates': 'Change: add-due-dates\nSchema: clarify\nDepth: medium\n\n## Request\n\nTasks get an optional due date.\nGET /api/tasks?overdue=true lists the overdue ones.\n',
  '3-done-toggle': 'Change: done-toggle\nSchema: clarify\nDepth: medium\n\n## Request\n\nMark a task done on the page.\n',
};
const ANSWERS_2 = '# Answers\n\n## Questions\n\n### due date, format\nAnswer: ISO\n\n## Chat\n\n### mockups\nAnswer text: No mockups.\n';

/** A temporary bench root: `project/` (bench/project/ without node_modules) and `features/<id>/` with the given files. */
function benchRoot(features = { '1-trim-titles': {}, '2-due-dates': { 'answers.md': ANSWERS_2 }, '3-done-toggle': {} }) {
  const root = tmp('bench-root-');
  cpSync(PROJECT, join(root, 'project'), { recursive: true, filter: (src) => basename(src) !== 'node_modules' });
  for (const [id, files] of Object.entries(features)) {
    const dir = join(root, 'features', id);
    mkdirSync(dir, { recursive: true });
    const all = { 'feature.md': FEATURES[id], ...files };
    for (const [name, text] of Object.entries(all)) if (text !== null) writeFileSync(join(dir, name), text);
  }
  return root;
}

/**
 * A stub npm that prints a line and exits 0; with `breakKitFor`, it writes an invalid `.mcp.json` into a project copy
 * whose folder starts with that feature id, so the kit's installer exits with code 1 there.
 */
function npmStub(breakKitFor = null) {
  const file = join(tmp('bench-npm-'), 'npm-stub.mjs');
  writeFileSync(
    file,
    [
      "import { writeFileSync } from 'node:fs';",
      "import { basename } from 'node:path';",
      "console.log('npm stub: ' + process.argv.slice(2).join(' '));",
      breakKitFor ? `if (basename(process.cwd()).startsWith(${JSON.stringify(breakKitFor)})) writeFileSync('.mcp.json', '{broken');` : '',
    ].join('\n'),
  );
  return `${process.execPath} ${file}`;
}

/**
 * Runs `node bench/bench.mjs run <args>` with the stub agent playing `turns`. Unless given, `--out` and `--work` are
 * fresh temporary folders. Returns the exit status, the output, the stub's calls and the folders.
 */
function runBench(args, { root = benchRoot(), turns = [{ exit: 1 }], cwd = REPO, npm = npmStub(), out = join(tmp('bench-out-'), 'out'), work = tmp('bench-work-'), claude = true } = {}) {
  const stubDir = tmp('bench-stub-');
  const calls = join(stubDir, 'calls.jsonl');
  const script = join(stubDir, 'script.json');
  writeFileSync(script, JSON.stringify({ calls, turns }));
  // An empty Claude config folder, so the bench never searches the real ~/.claude/projects for session logs.
  const configDir = join(stubDir, 'claude-config');
  mkdirSync(join(configDir, 'projects'), { recursive: true });
  const full = ['run', ...args];
  if (claude) full.push('--claude', `${process.execPath} ${STUB}`);
  if (out) full.push('--out', out);
  if (work) full.push('--work', work);
  const r = spawnSync(process.execPath, [BENCH, ...full], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_CONFIG_DIR: configDir, BENCH_ROOT: root, BENCH_NPM: npm, BENCH_STUB_SCRIPT: script, OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1' },
    timeout: 300_000,
  });
  const callList = existsSync(calls)
    ? readFileSync(calls, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    : [];
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, calls: callList, root, out, work };
}

const featureOf = (call) => basename(call.cwd).replace(/-[^-]+$/, '');
const runLog = (out, id) => readFileSync(join(out, id, 'run.log'), 'utf8');
const argAfter = (call, flag) => call.argv[call.argv.indexOf(flag) + 1];

// --- planning artifacts the stub writes ---------------------------------------------------------------------------

const ADD = 'openspec/changes/add-due-dates/';
const TRIM = 'openspec/changes/trim-titles/';
const CLARIFICATIONS_BLANK = [
  '# Clarifications',
  '',
  '## Round 1',
  '',
  '### Q1. Which format does the due date use?',
  '- A. Local date',
  '- B. ISO 8601 date (YYYY-MM-DD)',
  '- X. Other (please specify)',
  '',
  'Recommended: A — simple.',
  '',
  '[Answer]:',
  '',
  '### Q2. Do done tasks count as overdue?',
  '- A. Yes',
  '- B. No',
  '',
  'Recommended: B — they are finished.',
  '',
  '[Answer]:',
  '',
].join('\n');
const clarifyPlanning = (tasks = '- [ ] 1.1 Add the field\n- [ ] 1.2 Test it\n') => ({
  [`${ADD}proposal.md`]: '# Proposal\n',
  [`${ADD}specs/tasks/due-dates/spec.md`]: '# Spec\n',
  [`${ADD}design.md`]: '# Design\n',
  [`${ADD}verification-plan.md`]: '# Verification plan\n',
  [`${ADD}tasks.md`]: `# Tasks\n\n${tasks}`,
});
const TASKS_DONE = '- [x] 1.1 Add the field\n- [x] 1.2 Test it\n';
const ARCHIVE_ADD = [[ADD.slice(0, -1), 'openspec/changes/archive/2026-12-20-add-due-dates']];

// --- the command -------------------------------------------------------------------------------------------------

describe('the command', { skip }, () => {
  // @scenario bench/run :: Default run
  test('a run without options runs every feature in name order on opus, into bench/results/<time>-<kit label>', () => {
    const r = runBench([], { out: null, work: null });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.calls.map(featureOf), ['1-trim-titles', '2-due-dates', '3-done-toggle']);
    for (const call of r.calls) assert.equal(argAfter(call, '--model'), 'opus');
    const results = readdirSync(join(r.root, 'results'));
    assert.equal(results.length, 1);
    assert.match(results[0], new RegExp(`^\\d{8}-\\d{6}-${WORKTREE_VERSION.replace(/\./g, '\\.')}-worktree$`));
    assert.deepEqual(readdirSync(join(r.root, 'results', results[0])).sort(), ['1-trim-titles', '2-due-dates', '3-done-toggle', 'summary.json', 'summary.md']);
    assert.match(r.stdout, new RegExp(`kit: ${WORKTREE_VERSION.replace(/\./g, '\\.')}-worktree`));
  });

  // @scenario bench/run :: Chosen features
  test('--features runs only the chosen feature', () => {
    const r = runBench(['--features', '2-due-dates']);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.calls.map(featureOf), ['2-due-dates']);
    assert.deepEqual(readdirSync(r.out).sort(), ['2-due-dates', 'summary.json', 'summary.md']);
  });
});

// @scenario bench/run :: Unknown feature
test('an unknown feature stops the bench with code 1 before any feature runs', () => {
  const r = runBench(['--features', '2-due-dates,9-missing']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /unknown feature "9-missing"; known features: 1-trim-titles, 2-due-dates, 3-done-toggle/);
  assert.deepEqual(r.calls, []);
  assert.equal(existsSync(r.out), false);
});

// @scenario bench/run :: Feature without a schema
test('a feature.md without a Schema line stops the bench with code 1 before any feature runs', () => {
  const root = benchRoot({ '1-trim-titles': {}, '2-due-dates': { 'feature.md': 'Change: add-due-dates\nDepth: medium\n\n## Request\n\nDue dates.\n' } });
  const r = runBench([], { root });
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes(`${join(root, 'features', '2-due-dates', 'feature.md')}: missing "Schema:" line`), r.stderr);
  assert.deepEqual(r.calls, []);
  assert.equal(existsSync(r.out), false);
});

// @scenario bench/answers :: Malformed entry
test('an answers.md entry without an Answer line stops the bench with code 1 before any feature runs', () => {
  const root = benchRoot({ '1-trim-titles': {}, '2-due-dates': { 'answers.md': '# Answers\n\n## Questions\n\n### due date, format\nISO, please\n' } });
  const r = runBench([], { root });
  assert.equal(r.status, 1);
  const file = join(root, 'features', '2-due-dates', 'answers.md');
  assert.ok(r.stderr.includes(`${file}: entry "### due date, format" has no "Answer:" or "Answer text:" line`), r.stderr);
  assert.deepEqual(r.calls, []);
  assert.equal(existsSync(r.out), false);
});

test('an unknown option stops the bench with code 1', () => {
  const r = runBench(['--colour', 'red']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /unknown option "--colour"/);
  assert.deepEqual(r.calls, []);
});

// --- a fresh project per feature ---------------------------------------------------------------------------------

describe('a fresh project per feature', { skip }, () => {
  // @scenario bench/run :: Features do not share a project
  test('a file the agent writes in one feature is not in the next feature project', () => {
    const r = runBench(['--features', '1-trim-titles,2-due-dates'], {
      turns: [{ write: { 'marker.txt': 'first feature' }, exit: 1 }, { exit: 1 }],
    });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.calls.map(featureOf), ['1-trim-titles', '2-due-dates']);
    assert.equal(readFileSync(join(r.calls[0].cwd, 'marker.txt'), 'utf8'), 'first feature');
    assert.equal(existsSync(join(r.calls[1].cwd, 'marker.txt')), false);
    assert.notEqual(r.calls[0].cwd, r.calls[1].cwd);
    // each copy is a git repository with one commit, with the kit installed
    const commits = execFileSync('git', ['rev-list', '--count', 'HEAD'], { cwd: r.calls[1].cwd, encoding: 'utf8' }).trim();
    assert.equal(commits, '1');
    assert.equal(existsSync(join(r.calls[1].cwd, 'openspec/tooling/kit.json')), true);
    assert.match(runLog(r.out, '2-due-dates'), /npm stub: install/);
  });
});

// @scenario bench/run :: Work folder inside the repository
test('a work folder inside the repository stops the bench with code 1 before any feature runs', () => {
  const r = runBench([], { work: join('bench', 'tmp') });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /the work folder must be outside the repository/);
  assert.deepEqual(r.calls, []);
  assert.equal(existsSync(join(REPO, 'bench', 'tmp')), false);
  assert.equal(existsSync(r.out), false);
});

// --- setup failure -----------------------------------------------------------------------------------------------

describe('setup failure', { skip }, () => {
  // @scenario bench/run :: Kit install fails
  test('a failing kit install skips the agent, records setup with the output, and the next feature starts', () => {
    const r = runBench(['--features', '1-trim-titles,2-due-dates'], { npm: npmStub('1-trim-titles') });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.calls.map(featureOf), ['2-due-dates']);
    const log = runLog(r.out, '1-trim-titles');
    assert.match(log, /setup failed: .*sdd-kit\.mjs install --yes/);
    assert.match(log, /sdd-kit: \.mcp\.json is not valid JSON/);
    assert.match(log, /^stop: setup$/m);
    assert.match(r.stdout, /1-trim-titles: stopped \(setup\)/);
    assert.match(runLog(r.out, '2-due-dates'), /^stop: agent-error$/m);
  });
});

// --- the kit of a git ref ----------------------------------------------------------------------------------------

describe('the kit of a git ref', { skip }, () => {
  // @scenario bench/run :: A tag
  test('--kit HEAD installs the kit of HEAD and labels the run <kit version>-<short commit id>', () => {
    const version = JSON.parse(execFileSync('git', ['show', 'HEAD:kit/openspec/tooling/kit.json'], { cwd: REPO, encoding: 'utf8' })).kitVersion;
    const short = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim();
    const r = runBench(['--kit', 'HEAD', '--features', '1-trim-titles'], { out: null });
    assert.equal(r.status, 0, r.stderr);
    const kitJson = JSON.parse(readFileSync(join(r.calls[0].cwd, 'openspec/tooling/kit.json'), 'utf8'));
    assert.equal(kitJson.kitVersion, version);
    assert.match(r.stdout, new RegExp(`^kit: ${version.replace(/\./g, '\\.')}-${short}$`, 'm'));
    const results = readdirSync(join(r.root, 'results'));
    assert.equal(results.length, 1);
    assert.ok(results[0].endsWith(`-${version}-${short}`), results[0]);
  });
});

// @scenario bench/run :: A tag
test('resolveKit of an annotated tag labels the kit with the short id of the tagged commit, not of the tag object', () => {
  const repo = tmp('bench-kit-repo-');
  const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@localhost', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@localhost' };
  const g = (...args) => execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: repo, env, encoding: 'utf8' }).trim();
  const writeKit = (version) => {
    mkdirSync(join(repo, 'kit/openspec/tooling'), { recursive: true });
    mkdirSync(join(repo, 'installer'), { recursive: true });
    writeFileSync(join(repo, 'kit/openspec/tooling/kit.json'), JSON.stringify({ kitVersion: version }));
    writeFileSync(join(repo, 'installer/sdd-kit.mjs'), `// installer ${version}\n`);
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'kit', version: '0.0.0' }));
  };
  g('init', '-q');
  writeKit('7.1.0');
  g('add', '-A');
  g('commit', '-q', '-m', 'v7.1.0');
  g('tag', '-a', 'v7.1.0', '-m', 'Release 7.1.0');
  writeKit('7.2.0');
  g('add', '-A');
  g('commit', '-q', '-m', 'later');
  assert.equal(g('cat-file', '-t', 'v7.1.0'), 'tag');
  const commitShort = g('rev-parse', '--short', 'v7.1.0^{commit}');
  const tagShort = g('rev-parse', '--short', 'v7.1.0');
  assert.notEqual(commitShort, tagShort);

  const kit = resolveKit(repo, 'v7.1.0');
  assert.equal(kit.version, '7.1.0');
  assert.equal(kit.label, `7.1.0-${commitShort}`);
  assert.equal(kit.ref, 'v7.1.0');
  assert.equal(JSON.parse(readFileSync(join(kit.dir, 'kit/openspec/tooling/kit.json'), 'utf8')).kitVersion, '7.1.0');
  assert.equal(readFileSync(join(kit.dir, 'installer/sdd-kit.mjs'), 'utf8'), '// installer 7.1.0\n');
});

// @scenario bench/run :: Unknown ref
test('an unknown git ref stops the bench with code 1 before any feature runs', () => {
  const r = runBench(['--kit', 'no-such-ref']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /unknown git ref "no-such-ref"/);
  assert.deepEqual(r.calls, []);
  assert.equal(existsSync(r.out), false);
});

// --- agent failure -----------------------------------------------------------------------------------------------

describe('agent failure', { skip }, () => {
  // @scenario bench/run :: Agent exits with an error
  test('an agent that exits with code 1 stops the feature as agent-error, and the next feature starts', () => {
    const r = runBench(['--features', '1-trim-titles,2-due-dates'], {
      turns: [{ exit: 1, stderr: 'stub failure: no credits' }, { exit: 1 }],
    });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.calls.map(featureOf), ['1-trim-titles', '2-due-dates']);
    const log = runLog(r.out, '1-trim-titles');
    assert.match(log, /stub failure: no credits/);
    assert.match(log, /"type":"result"/);
    assert.match(log, /^stop: agent-error$/m);
    assert.match(r.stdout, /1-trim-titles: stopped \(agent-error\)/);
  });

  test('an agent output without a session id stops the feature as agent-error', () => {
    const r = runBench(['--features', '1-trim-titles'], { turns: [{ noSession: true }] });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.calls.length, 1);
    assert.match(runLog(r.out, '1-trim-titles'), /^stop: agent-error$/m);
  });
});

// --- a clarify feature through every stage -----------------------------------------------------------------------

describe('a clarify feature through every stage', { skip }, () => {
  let r;
  before(() => {
    r = runBench(['--features', '2-due-dates'], {
      turns: [
        { session: 's1', cost: 1.25, write: { [`${ADD}.openspec.yaml`]: 'schema: clarify\n', [`${ADD}clarifications.md`]: CLARIFICATIONS_BLANK } },
        { session: 's1', cost: 2, write: clarifyPlanning() },
        { session: 's2', cost: 3, write: { [`${ADD}tasks.md`]: `# Tasks\n\n${TASKS_DONE}`, [`${ADD}apply-report.md`]: '# Apply report\n' } },
        { cost: 3.5 },
        { cost: 3.75, rename: ARCHIVE_ADD },
        { exit: 1, stderr: 'stub: no more turns expected' },
      ],
    });
  });

  // @scenario bench/run :: A clarify feature through every stage
  test('the stub receives the start, answers, apply, verify and archive messages and the change ends archived', () => {
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.calls.map((c) => c.message), [
      '/openspec-new-change add-due-dates --schema clarify\nDepth: medium. Answer mode: file.\n\nTasks get an optional due date.\nGET /api/tasks?overdue=true lists the overdue ones.',
      'The answers are in clarifications.md. Go on.',
      '/openspec-apply-change add-due-dates',
      '/openspec-verify-change add-due-dates',
      '/openspec-archive-change add-due-dates',
    ]);
    assert.equal(r.calls[2].argv.includes('--resume'), false, 'apply starts a new session');
    assert.equal(argAfter(r.calls[3], '--resume'), 's2');
    assert.equal(argAfter(r.calls[4], '--resume'), 's2');
    const archived = join(r.calls[0].cwd, 'openspec/changes/archive/2026-12-20-add-due-dates');
    assert.equal(existsSync(archived), true);
    // the answers were written into clarifications.md before the answers message
    const clar = readFileSync(join(archived, 'clarifications.md'), 'utf8');
    assert.deepEqual(clar.split('\n').filter((l) => l.startsWith('[Answer]:')), ['[Answer]: B', '[Answer]: B']);
    const log = runLog(r.out, '2-due-dates');
    assert.match(log, /answer "Which format does the due date use\?": B \(file\)/);
    assert.match(log, /answer "Do done tasks count as overdue\?": B \(recommendation\)/);
    assert.match(log, /^end: archived$/m);
    assert.match(log, /turn \[planning 1\]: session s1, cost 1\.25 USD \(session total 1\.25 USD\), exit 0, end \d{4}-/);
    assert.match(log, /turn \[planning 2\]: session s1, cost 0\.75 USD \(session total 2 USD\), exit 0, end \d{4}-/);
    assert.match(log, /turn \[apply 1\]: session s2, cost 3 USD \(session total 3 USD\), exit 0, end \d{4}-/);
    assert.match(log, /turn \[verify 1\]: session s2, cost 0\.5 USD \(session total 3\.5 USD\), exit 0, end \d{4}-/);
    assert.match(log, /turn \[archive 1\]: session s2, cost 0\.25 USD \(session total 3\.75 USD\), exit 0, end \d{4}-/);
    assert.match(r.stdout, /^2-due-dates: archived, cost 5\.75 USD$/m);
  });

  // @scenario bench/run :: Resumed session
  test('the second planning message resumes the session of the first turn', () => {
    const first = r.calls[0].argv;
    assert.deepEqual(first.slice(0, 2), ['-p', r.calls[0].message]);
    assert.equal(first.includes('--resume'), false);
    const second = r.calls[1].argv;
    assert.equal(argAfter(r.calls[1], '--resume'), 's1');
    assert.equal(argAfter(r.calls[1], '--model'), 'opus');
    assert.equal(argAfter(r.calls[1], '--output-format'), 'stream-json');
    assert.ok(second.includes('--verbose'));
    assert.ok(second.includes('--dangerously-skip-permissions'));
  });

  // @scenario bench/run :: Clarify start message
  test('the first message names the change, the schema, the depth and ends with the request', () => {
    const lines = r.calls[0].message.split('\n');
    assert.equal(lines[0], '/openspec-new-change add-due-dates --schema clarify');
    assert.equal(lines[1], 'Depth: medium. Answer mode: file.');
    assert.equal(lines[2], '');
    assert.ok(r.calls[0].message.endsWith('Tasks get an optional due date.\nGET /api/tasks?overdue=true lists the overdue ones.'));
  });
});

describe('the next message in planning', { skip }, () => {
  // @scenario bench/run :: Change not created yet
  test('a turn that creates no change folder gets the chat reply', () => {
    const r = runBench(['--features', '2-due-dates', '--max-turns', '3'], {
      turns: [
        { session: 's1', result: 'Before I start: does this change have UI mockups?' },
        { result: 'Which schema should the change use?' },
        { exit: 1 },
      ],
    });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.calls.slice(1).map((c) => c.message), ['No mockups.', 'Use your recommendation and go on.']);
    const log = runLog(r.out, '2-due-dates');
    assert.match(log, /reply: No mockups\. \(file\)/);
    assert.match(log, /reply: Use your recommendation and go on\. \(recommendation\)/);
  });

  test('a change folder with a planning artifact missing gets the chat reply', () => {
    const r = runBench(['--features', '2-due-dates'], {
      turns: [
        { session: 's1', result: 'Shall I go on?', write: { [`${ADD}.openspec.yaml`]: 'schema: clarify\n', [`${ADD}clarifications.md`]: '# Clarifications\n' } },
        { exit: 1 },
      ],
    });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.calls[1].message, 'Use your recommendation and go on.');
    assert.equal(argAfter(r.calls[1], '--resume'), 's1');
  });

  // @scenario bench/run :: A lean feature
  test('a lean feature with every planning artifact goes to apply in a new session without an answers message', () => {
    const r = runBench(['--features', '1-trim-titles'], {
      turns: [
        {
          session: 's1',
          write: {
            [`${TRIM}.openspec.yaml`]: 'schema: lean\n',
            [`${TRIM}proposal.md`]: '# Proposal\n',
            [`${TRIM}specs/tasks/titles/spec.md`]: '# Spec\n',
            [`${TRIM}verification-plan.md`]: '# Verification plan\n',
            [`${TRIM}tasks.md`]: '# Tasks\n\n- [ ] 1.1 Trim\n',
          },
        },
        { exit: 1 },
      ],
    });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.calls.map((c) => c.message), [
      '/openspec-new-change trim-titles --schema lean\n\nTrim task titles. An empty title gets 400.',
      '/openspec-apply-change trim-titles',
    ]);
    assert.equal(r.calls[1].argv.includes('--resume'), false);
  });
});

// --- the next message after planning -----------------------------------------------------------------------------

describe('the next message after planning', { skip }, () => {
  let r;
  before(() => {
    r = runBench(['--features', '2-due-dates'], {
      turns: [
        { session: 's1', write: { [`${ADD}.openspec.yaml`]: 'schema: clarify\n', [`${ADD}clarifications.md`]: '# Clarifications\n\n[Answer]: A\n', ...clarifyPlanning() } },
        { session: 's2', write: { [`${ADD}tasks.md`]: '# Tasks\n\n- [x] 1.1 Add the field\n- [ ] 1.2 Test it\n' } },
        { write: { [`${ADD}tasks.md`]: `# Tasks\n\n${TASKS_DONE}` } },
        { write: { [`${ADD}apply-report.md`]: '# Apply report\n' } },
        {},
        {},
        { exit: 1 },
      ],
    });
  });
  const messages = () => r.calls.map((c) => c.message);

  // @scenario bench/run :: An open task after a turn
  test('an apply turn that ends with an open task gets the open-tasks message', () => {
    assert.equal(r.status, 0, r.stderr);
    assert.equal(messages()[1], '/openspec-apply-change add-due-dates');
    assert.equal(messages()[2], 'Go on with the open tasks of add-due-dates. Where a choice is open, take your recommendation.');
  });

  // @scenario bench/answers :: Default reply after planning
  test('a plain message after planning without a matching chat entry gets the recommendation sentence, recorded in run.log', () => {
    assert.equal(r.calls[1].message, '/openspec-apply-change add-due-dates');
    assert.equal(r.calls[2].message, 'Go on with the open tasks of add-due-dates. Where a choice is open, take your recommendation.');
    const log = runLog(r.out, '2-due-dates');
    assert.ok(
      log.includes(' reply: Go on with the open tasks of add-due-dates. Where a choice is open, take your recommendation. (recommendation)\n'),
      log,
    );
  });

  // @scenario bench/run :: Tasks done without the apply report
  test('every task done without apply-report.md gets the finish-the-apply message', () => {
    assert.equal(messages()[3], 'Finish the apply of add-due-dates. Where a choice is open, take your recommendation.');
  });

  // @scenario bench/run :: Verify sent once
  test('a verify turn that changes nothing is followed by the archive command, not the verify command again', () => {
    assert.equal(messages()[4], '/openspec-verify-change add-due-dates');
    assert.equal(messages()[5], '/openspec-archive-change add-due-dates');
    assert.equal(messages().filter((m) => m === '/openspec-verify-change add-due-dates').length, 1);
  });

  // @scenario bench/run :: Archive blocked
  test('an archive turn that does not archive gets the fix-what-blocks message', () => {
    assert.equal(messages()[6], 'Fix what blocks the archive of add-due-dates, then archive it. Where a choice is open, take your recommendation.');
    assert.equal(messages().length, 7);
    assert.match(runLog(r.out, '2-due-dates'), /^stop: agent-error$/m);
  });
});

describe('a question in apply', { skip }, () => {
  let r;
  before(() => {
    const answers = '# Answers\n\n## After planning\n\n### playwright, run\nAnswer text: 1A, 2A\n';
    r = runBench(['--features', '2-due-dates'], {
      root: benchRoot({ '2-due-dates': { 'answers.md': answers } }),
      turns: [
        { session: 's1', write: { [`${ADD}.openspec.yaml`]: 'schema: clarify\n', [`${ADD}clarifications.md`]: '# Clarifications\n\n[Answer]: A\n', ...clarifyPlanning() } },
        { session: 's2', result: 'Where should Playwright run? Reply with letters.' },
        { exit: 1 },
      ],
    });
  });

  // @scenario bench/run :: A question in apply
  test('an apply turn that ends with an open task and a question gets the answer of the matching chat entry', () => {
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.calls.slice(1).map((c) => c.message), ['/openspec-apply-change add-due-dates', '1A, 2A']);
    assert.equal(argAfter(r.calls[2], '--resume'), 's2');
    assert.match(runLog(r.out, '2-due-dates'), /^\S+ reply: 1A, 2A \(file\)$/m);
  });

  // @scenario bench/answers :: Chat entry used after planning
  test('the chat entry whose words are in the last apply message gives the reply, recorded with the source file', () => {
    assert.equal(r.calls.length, 3);
    assert.equal(r.calls[2].message, '1A, 2A');
    const log = runLog(r.out, '2-due-dates');
    assert.ok(log.includes(' reply: 1A, 2A (file)\n'), log);
    assert.equal(log.includes('Where a choice is open'), false);
  });
});

describe('planning chat entries after planning', { skip }, () => {
  // @scenario bench/answers :: Planning chat entries not used after planning
  test('a ## Chat entry that matches the last apply message is not used; the reply is the recommendation sentence', () => {
    const answers = '# Answers\n\n## Chat\n\n### consent\nAnswer text: I agree to all of them.\n';
    const r = runBench(['--features', '2-due-dates'], {
      root: benchRoot({ '2-due-dates': { 'answers.md': answers } }),
      turns: [
        { session: 's1', write: { [`${ADD}.openspec.yaml`]: 'schema: clarify\n', [`${ADD}clarifications.md`]: '# Clarifications\n\n[Answer]: A\n', ...clarifyPlanning() } },
        { session: 's2', result: 'Option B needs your consent before I go on.' },
        { exit: 1 },
      ],
    });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.calls.slice(1).map((c) => c.message), [
      '/openspec-apply-change add-due-dates',
      'Go on with the open tasks of add-due-dates. Where a choice is open, take your recommendation.',
    ]);
    const log = runLog(r.out, '2-due-dates');
    assert.ok(
      log.includes(' reply: Go on with the open tasks of add-due-dates. Where a choice is open, take your recommendation. (recommendation)\n'),
      log,
    );
    assert.equal(log.includes('I agree to all of them.'), false);
  });
});

// --- limits ------------------------------------------------------------------------------------------------------

describe('limits', { skip }, () => {
  // @scenario bench/run :: Turn limit
  test('a planning stage that reaches --max-turns stops the feature as turns, and the next feature starts', () => {
    const r = runBench(['--features', '1-trim-titles,2-due-dates', '--max-turns', '3'], { turns: [{ result: 'Which option?' }] });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.calls.map(featureOf), ['1-trim-titles', '1-trim-titles', '1-trim-titles', '2-due-dates', '2-due-dates', '2-due-dates']);
    assert.match(runLog(r.out, '1-trim-titles'), /^stop: turns$/m);
    assert.match(runLog(r.out, '2-due-dates'), /^stop: turns$/m);
    assert.match(r.stdout, /1-trim-titles: stopped \(turns\)/);
  });

  // @scenario bench/run :: Cost limit
  test('a feature whose turn costs reach --max-cost stops after that turn as cost', () => {
    const r = runBench(['--features', '1-trim-titles', '--max-cost', '50'], {
      turns: [
        { session: 'a', cost: 30, result: 'Which option?' },
        { session: 'b', cost: 30, result: 'Which option?' },
        { session: 'c', cost: 30, result: 'Which option?' },
      ],
    });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.calls.length, 2);
    const log = runLog(r.out, '1-trim-titles');
    assert.match(log, /turn \[planning 1\]: session a, cost 30 USD \(session total 30 USD\), exit 0/);
    assert.match(log, /turn \[planning 2\]: session b, cost 30 USD \(session total 30 USD\), exit 0/);
    assert.match(log, /^stop: cost$/m);
    assert.match(r.stdout, /^1-trim-titles: stopped \(cost\), cost 60 USD$/m);
  });

  // @scenario bench/run :: Resumed session cost
  test('a resumed session costs the growth of its total per turn, so the cost limit is reached on the third turn', () => {
    const r = runBench(['--features', '1-trim-titles', '--max-cost', '5'], {
      turns: [
        { session: 's1', cost: 1, result: 'Which option?' },
        { session: 's1', cost: 3, result: 'Which option?' },
        { session: 's1', cost: 6, result: 'Which option?' },
        { session: 's1', cost: 10, result: 'Which option?' },
      ],
    });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.calls.length, 3);
    assert.equal(argAfter(r.calls[2], '--resume'), 's1');
    const log = runLog(r.out, '1-trim-titles');
    assert.match(log, /turn \[planning 1\]: session s1, cost 1 USD \(session total 1 USD\), exit 0/);
    assert.match(log, /turn \[planning 2\]: session s1, cost 2 USD \(session total 3 USD\), exit 0/);
    assert.match(log, /turn \[planning 3\]: session s1, cost 3 USD \(session total 6 USD\), exit 0/);
    assert.match(log, /^stop: cost$/m);
    assert.match(r.stdout, /^1-trim-titles: stopped \(cost\), cost 6 USD$/m);
  });

  // @scenario bench/run :: Time limit
  test('a feature whose time since the first call reaches --max-minutes stops after that turn as time', () => {
    const r = runBench(['--features', '1-trim-titles', '--max-minutes', '0.05'], { turns: [{ sleepMs: 2000, result: 'Which option?' }] });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.calls.length, 2);
    assert.match(runLog(r.out, '1-trim-titles'), /^stop: time$/m);
  });
});
