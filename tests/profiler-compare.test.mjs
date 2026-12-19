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
  const base = writeResult(dir, 'base.json', { ...result(), format: 2 });
  const next = writeResult(dir, 'new.json', result());
  const r = run(['compare', base, next]);
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes(base), r.stderr);
  assert.match(r.stderr, /format version 2\b/);
});
