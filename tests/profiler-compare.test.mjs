// The comparison of two profiler results: the table built by profiler/lib/compare.mjs (unit), and the
// `node profiler/profile.mjs compare` command run as a child process (integration).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toResult } from '../profiler/lib/render.mjs';
import { toComparison } from '../profiler/lib/compare.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROFILE = join(REPO, 'profiler', 'profile.mjs');
const MIN = 60_000;

const tmp = () => mkdtempSync(join(tmpdir(), 'profiler-compare-'));

/** A JSON result (profile.json) made by render.mjs from a small raw input; `raw` overrides its parts. */
function result(raw = {}) {
  return toResult({
    change: 'add-export',
    kitVersion: '0.11.0',
    breakAfterMs: 30 * MIN,
    sessions: [],
    elapsedMs: 200 * MIN,
    time: {},
    stages: [],
    tokens: { main: {}, subagents: {}, total: {} },
    subagents: [],
    hooks: [],
    tests: { test: { count: 0, ms: 0 }, e2e: { count: 0, ms: 0 }, runs: [] },
    waste: {},
    top: { byTime: [], byTokens: [] },
    unrecognised: { count: 0, total: 0 },
    ...raw,
  });
}

/** Compares two results and returns the output, its header cells and its rows by metric. */
function compare(base, next, { baseFile = 'base/profile.json', nextFile = 'new/profile.json' } = {}) {
  const text = toComparison({ base, baseFile, next, nextFile });
  const lines = text.split('\n').filter((l) => l.startsWith('|'));
  const cells = (line) => line.slice(1, -1).split(' | ').map((c) => c.trim());
  const head = cells(lines[0]);
  const rows = new Map(lines.slice(2).map((l) => {
    const c = cells(l);
    return [c[0], c];
  }));
  return { text, head, rows };
}

// @scenario profiler/comparison :: Two results compared
test('a row shows both values, the difference and the percent', () => {
  const { head, rows } = compare(result({ time: { tests: 120 * MIN } }), result({ time: { tests: 90 * MIN } }));
  assert.deepEqual(head.slice(3), ['difference', 'percent', 'mark']);
  assert.equal(head[0], 'metric');
  assert.deepEqual(rows.get('time: test runs'), ['time: test runs', '120.0 min', '90.0 min', '−30.0 min', '−25 %', '']);
  // every kind of metric has a row
  for (const metric of ['elapsed time', 'time: waiting for a human', 'time: breaks', 'tokens: fresh input', 'tokens: cache read',
    'tokens: cache write', 'tokens: output', 'subagents', 'waste count: Failed tool calls', 'waste cost: Failed tool calls',
    'waste cost: Small subagent tasks with a large context', 'hook blocks', 'kept turns']) {
    assert.ok(rows.has(metric), `row ${metric}`);
  }
});

test('a growth shows a plus sign, counts have no unit', () => {
  const { rows } = compare(
    result({ subagents: [], hooks: [{ name: 'a', runs: 1, ms: 1, blocked: 2, keptTurns: 0 }] }),
    result({ hooks: [{ name: 'a', runs: 1, ms: 1, blocked: 1, keptTurns: 0 }, { name: 'b', runs: 1, ms: 1, blocked: 3, keptTurns: 1 }] }),
  );
  assert.deepEqual(rows.get('hook blocks'), ['hook blocks', '2', '4', '+2', '+100 %', 'grown']);
  assert.deepEqual(rows.get('kept turns'), ['kept turns', '0', '1', '+1', '—', '']);
});

test('background work is a row, and a result without it compares as 0', () => {
  const old = result({ time: { model: 10 * MIN } });
  delete old.time.background; // a result written before the kind existed
  const { rows } = compare(old, result({ time: { background: 25 * MIN } }));
  assert.deepEqual(rows.get('time: background work'), ['time: background work', '0.0 min', '25.0 min', '+25.0 min', '—', '']);
  const names = [...rows.keys()];
  assert.ok(names.indexOf('time: model') < names.indexOf('time: background work'));
  assert.ok(names.indexOf('time: background work') < names.indexOf('time: waiting for a human'));
});

// @scenario profiler/comparison :: Tests inside subagents compared
test('the test and E2E rows compare two format-2 results', () => {
  const runs = (count, red) => ({ test: { count, rerunsAfterFailure: 1, red }, e2e: { count: 2 } });
  const { rows } = compare(
    result({ time: { tests: 2 * MIN }, testTime: { subagentTestMs: 3 * MIN, subagentE2eMs: MIN }, testRuns: runs(5, 1) }),
    result({ time: { tests: 2 * MIN }, testTime: { subagentTestMs: 6 * MIN, subagentE2eMs: MIN }, testRuns: runs(8, 1) }),
  );
  assert.deepEqual(rows.get('time: tests inside subagents'), ['time: tests inside subagents', '3.0 min', '6.0 min', '+3.0 min', '+100 %', 'grown']);
  assert.deepEqual(rows.get('time: E2E inside subagents'), ['time: E2E inside subagents', '1.0 min', '1.0 min', '0.0 min', '0 %', '']);
  assert.deepEqual(rows.get('time: test and E2E in all'), ['time: test and E2E in all', '6.0 min', '9.0 min', '+3.0 min', '+50 %', 'grown']);
  assert.deepEqual(rows.get('test runs'), ['test runs', '5', '8', '+3', '+60 %', 'grown']);
  assert.deepEqual(rows.get('E2E runs'), ['E2E runs', '2', '2', '0', '0 %', '']);
  assert.deepEqual(rows.get('reruns after a failure'), ['reruns after a failure', '1', '1', '0', '0 %', '']);
  assert.deepEqual(rows.get('red runs'), ['red runs', '1', '1', '0', '0 %', '']);
  // the time rows follow the kinds of time, the run rows follow the subagent count
  const names = [...rows.keys()];
  const at = (n) => names.indexOf(n);
  assert.equal(at('time: tests inside subagents'), at('time: other') + 1);
  assert.equal(at('time: E2E inside subagents'), at('time: tests inside subagents') + 1);
  assert.equal(at('time: test and E2E in all'), at('time: E2E inside subagents') + 1);
  assert.deepEqual(names.slice(at('subagents') + 1, at('subagents') + 5), ['test runs', 'E2E runs', 'reruns after a failure', 'red runs']);
});

// @scenario profiler/comparison :: A format 1 result has no test rows
test('a format-1 result shows — in the test and E2E rows', () => {
  const { rows } = compare(formatOne(), result({ testRuns: { test: { count: 6, red: 4 } } }));
  assert.deepEqual(rows.get('red runs'), ['red runs', '—', '4', '—', '—', '']);
  for (const metric of ['time: tests inside subagents', 'time: E2E inside subagents', 'time: test and E2E in all', 'test runs', 'E2E runs', 'reruns after a failure']) {
    assert.equal(rows.get(metric)[1], '—', metric);
  }
});

// @scenario profiler/comparison :: Different break thresholds
test('different break thresholds print a note above the table', () => {
  const { text } = compare(result({ breakAfterMs: 30 * MIN }), result({ breakAfterMs: 60 * MIN }));
  const note = text.indexOf('waiting and break rows use different thresholds');
  assert.ok(note >= 0, text);
  assert.ok(note < text.indexOf('| metric'));
  assert.match(text, /30 min/);
  assert.match(text, /60 min/);
  const same = compare(result(), result()).text;
  assert.doesNotMatch(same, /different thresholds/);
});

// @scenario profiler/comparison :: Metric only in one result
test('a stage only in the base shows — in the new value, difference and percent', () => {
  const tokens = {};
  const { rows } = compare(
    result({ stages: [{ stage: 'apply', ms: 40 * MIN, tokens }, { stage: 'e2e', ms: 25 * MIN, tokens }] }),
    result({ stages: [{ stage: 'apply', ms: 30 * MIN, tokens }] }),
  );
  assert.deepEqual(rows.get('stage: E2E'), ['stage: E2E', '25.0 min', '—', '—', '—', '']);
  assert.deepEqual(rows.get('stage: apply'), ['stage: apply', '40.0 min', '30.0 min', '−10.0 min', '−25 %', '']);
});

// @scenario profiler/comparison :: Growth over 10 %
test('a growth over 10 % is marked grown', () => {
  const { rows } = compare(
    result({ tokens: { main: {}, subagents: {}, total: { output: 1_000_000 } } }),
    result({ tokens: { main: {}, subagents: {}, total: { output: 1_150_000 } } }),
  );
  assert.deepEqual(rows.get('tokens: output'), ['tokens: output', '1 000 000', '1 150 000', '+150 000', '+15 %', 'grown']);
});

// @scenario profiler/comparison :: Growth of exactly 10 %
test('a growth of exactly 10 % is not marked', () => {
  const { rows } = compare(result({ elapsedMs: 100 * MIN }), result({ elapsedMs: 110 * MIN }));
  assert.deepEqual(rows.get('elapsed time'), ['elapsed time', '100.0 min', '110.0 min', '+10.0 min', '+10 %', '']);
});

// @scenario profiler/comparison :: Zero base
test('a zero base shows — as the percent and no mark', () => {
  const failed = (count) => ({ failedCalls: { count, cost: 0, unit: 'ms', examples: [] } });
  const { rows } = compare(result({ waste: failed(0) }), result({ waste: failed(3) }));
  assert.deepEqual(rows.get('waste count: Failed tool calls'), ['waste count: Failed tool calls', '0', '3', '+3', '—', '']);
});

// @scenario profiler/comparison :: Kit versions as headers
test('the value columns are headed by change and kit version', () => {
  const { head } = compare(result({ change: 'add-export', kitVersion: '0.10.0' }), result({ change: 'add-import', kitVersion: '0.11.0' }));
  assert.deepEqual(head.slice(1, 3), ['base: add-export (0.10.0)', 'new: add-import (0.11.0)']);
});

// @scenario profiler/comparison :: Result without a change name
test('a result without a change name is headed by its file name', () => {
  const { head } = compare(result({ change: null, kitVersion: null }), result(), { baseFile: join('runs', 'run-a.json') });
  assert.equal(head[1], 'base: run-a.json');
});

// @scenario profiler/comparison :: Result without a kit version
test('a result without a kit version is headed by its change name only', () => {
  const { head } = compare(result({ change: 'add-export', kitVersion: null }), result());
  assert.equal(head[1], 'base: add-export');
});

// --- the command ---------------------------------------------------------------------------------------------------

const run = (args) => spawnSync(process.execPath, [PROFILE, ...args], { encoding: 'utf8' });

function writeResult(dir, name, value) {
  const file = join(dir, name);
  writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2));
  return file;
}

// @scenario profiler/comparison :: Missing argument
test('compare with one result file exits 1 saying two are needed', () => {
  const base = writeResult(tmp(), 'base.json', result());
  for (const args of [['compare', base], ['compare']]) {
    const r = run(args);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /^profile: .*two result files are needed/);
    assert.equal(r.stdout, '');
  }
});

// @scenario profiler/comparison :: Grown metrics still exit 0
test('compare exits 0 when every metric grew', () => {
  const dir = tmp();
  const tokens = { input: 100, cacheRead: 100, cacheWrite: 100, output: 100 };
  const grow = (k) => ({
    elapsedMs: 100 * MIN * k,
    time: { tests: 10 * MIN * k, model: 20 * MIN * k },
    stages: [{ stage: 'apply', ms: 30 * MIN * k, tokens }],
    tokens: { main: {}, subagents: {}, total: Object.fromEntries(Object.entries(tokens).map(([n, v]) => [n, v * k])) },
    hooks: [{ name: 'h', runs: 2, ms: 1, blocked: 2 * k, keptTurns: 2 * k }],
    waste: { failedCalls: { count: 2 * k, cost: MIN * k, unit: 'ms', examples: [] } },
  });
  const base = writeResult(dir, 'base.json', result(grow(1)));
  const next = writeResult(dir, 'new.json', result(grow(1.5)));
  const r = run(['compare', base, next]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\| time: test runs \| 10\.0 min \| 15\.0 min \| \+5\.0 min \| \+50 % \| grown \|/);
  assert.equal(r.stderr, '');
});

// @scenario profiler/comparison :: Missing result file
test('compare exits 1 naming a missing result file', () => {
  const dir = tmp();
  const missing = join(dir, 'nowhere', 'base.json');
  const next = writeResult(dir, 'new.json', result());
  const r = run(['compare', missing, next]);
  assert.equal(r.status, 1);
  assert.ok(r.stderr.startsWith('profile: '), r.stderr);
  assert.ok(r.stderr.includes(missing), r.stderr);
});

// @scenario profiler/comparison :: Invalid input
test('compare exits 1 naming a result file that is not valid JSON', () => {
  const dir = tmp();
  const base = writeResult(dir, 'base.json', result());
  const next = writeResult(dir, 'new.json', '{ not json');
  const r = run(['compare', base, next]);
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes(next), r.stderr);
  assert.match(r.stderr, /not valid JSON/);
});

// @scenario profiler/comparison :: Unknown format version
test('compare exits 1 naming the file and an unknown format version', () => {
  const dir = tmp();
  const base = writeResult(dir, 'base.json', { ...result(), format: 3 });
  const next = writeResult(dir, 'new.json', result());
  const r = run(['compare', base, next]);
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes(base), r.stderr);
  assert.match(r.stderr, /format version 3\b/);
});

/** A format-1 result: format 2 without the fields format 2 added, other changes as a list of names. */
function formatOne(raw = {}) {
  const r = result(raw);
  delete r.testTime;
  delete r.testStages;
  delete r.testRuns;
  delete r.hookBlocks;
  return { ...r, format: 1, sessions: r.sessions.map((s) => ({ ...s, otherChanges: s.otherChanges.map((o) => o.name) })) };
}

// @scenario profiler/comparison :: Format 1 against format 2
test('compare of a format-1 and a format-2 result exits 0 with a note above the table', () => {
  const dir = tmp();
  const session = { id: 's1', start: '2026-12-01T10:00:00Z', end: '2026-12-01T11:00:00Z', elapsedMs: 60 * MIN, otherChanges: [{ name: 'other', ms: 5 * MIN }], subagents: 0, tokens: {} };
  const base = writeResult(dir, 'base.json', formatOne({ sessions: [session] }));
  const next = writeResult(dir, 'new.json', result({ sessions: [session] }));
  const r = run(['compare', base, next]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  const note = r.stdout.search(/^Note: .*format version/m);
  assert.ok(note >= 0, r.stdout);
  assert.ok(note < r.stdout.indexOf('| metric'), r.stdout);
  const line = r.stdout.slice(note).split('\n')[0];
  assert.match(line, /\b1\b/);
  assert.match(line, /\b2\b/);
  for (const part of ['elapsed time', 'kinds of time', 'test and E2E rows', 'hook blocks']) assert.ok(line.includes(part), line);
  assert.match(line, /counted differently/);
  assert.match(r.stdout, /^\| red runs \|/m);
});

// @scenario profiler/comparison :: Same format
test('two results of the same format get no note about format versions', () => {
  const { text } = compare(result(), result());
  assert.doesNotMatch(text, /format version/);
  const old = compare(formatOne(), formatOne()).text;
  assert.doesNotMatch(old, /format version/);
});

