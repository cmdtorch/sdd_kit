#!/usr/bin/env node
// The bench: runs the fixed features of bench/features/ against one kit version without a human (spec bench/run).
// A maintainers' tool of the kit's repository; it is not installed into projects.
//
//   node bench/bench.mjs run [--kit <git-ref>] [--features <id>,...] [--model <model>] [--out <folder>]
//                            [--work <folder>] [--claude <command>] [--max-cost <usd>] [--max-minutes <n>]
//                            [--max-turns <n>]
//   node bench/bench.mjs compare <base folder> <new folder>
//
// Defaults: the working tree's kit; every feature in name order; model `opus`;
// `bench/results/<UTC time YYYYMMDD-HHMMSS>-<kit label>/`; a new folder in the system temporary folder; `claude`;
// 40 USD; 120 minutes; 40 turns per stage.
//
// Everything that can be wrong is checked before any feature runs, with exit code 1 and an error on standard
// error: an unknown option or a bad value, a feature folder that does not read (lib/feature.mjs), an unknown
// feature, a work folder inside the repository, an unknown git ref. Then each feature runs in turn
// (lib/drive.mjs runFeature) and writes `<out>/<feature id>/run.log`; afterFeature() then grades it
// (lib/grade.mjs: `grade.json`) and keeps its results (lib/results.mjs: the session logs, `profile.md` and
// `profile.json`), and afterRun() writes `<out>/summary.md` and `<out>/summary.json`. A stopped feature does not
// stop the run; the run exits 0.
//
// `compare` prints, per feature of both result folders, the two verdicts and the profiler's comparison of the two
// `profile.json` files, and the features of one folder only (lib/results.mjs compareRuns); exit code 1 for a folder
// without `summary.json` or two runs of different models.
//
// Environment: BENCH_ROOT (the folder holding `project/` and `features/`, default the folder of this file; the
// default `--out` is `<BENCH_ROOT>/results/`), BENCH_NPM (the npm command of the setup, default `npm`).
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFeature } from './lib/feature.mjs';
import { insideFolder, resolveKit } from './lib/project.mjs';
import { runFeature } from './lib/drive.mjs';
import { gradeFeature } from './lib/grade.mjs';
import { compareRuns, featureResults, summaryRow, writeSummary } from './lib/results.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');

const USAGE = `Usage:
  node bench/bench.mjs run [--kit <git-ref>] [--features <id>,...] [--model <model>] [--out <folder>]
                           [--work <folder>] [--claude <command>] [--max-cost <usd>] [--max-minutes <n>]
                           [--max-turns <n>]
  node bench/bench.mjs compare <base folder> <new folder>`;

const RUN_OPTIONS = {
  '--kit': 'kit',
  '--features': 'features',
  '--model': 'model',
  '--out': 'out',
  '--work': 'work',
  '--claude': 'claude',
  '--max-cost': 'maxCost',
  '--max-minutes': 'maxMinutes',
  '--max-turns': 'maxTurns',
};

class UsageError extends Error {}

/** The options of `run`, with the defaults filled in except the ones that need the kit (out). */
export function parseRunArgs(args) {
  const opts = { kit: null, features: null, model: 'opus', out: null, work: null, claude: 'claude', maxCost: 40, maxMinutes: 120, maxTurns: 40 };
  for (let i = 0; i < args.length; i += 1) {
    const key = RUN_OPTIONS[args[i]];
    if (!key) throw new UsageError(`unknown option "${args[i]}"\n${USAGE}`);
    const value = args[i + 1];
    if (value === undefined || value.startsWith('--')) throw new UsageError(`option ${args[i]} needs a value`);
    i += 1;
    if (['maxCost', 'maxMinutes', 'maxTurns'].includes(key)) {
      const n = Number(value);
      if (!Number.isFinite(n) || n <= 0) throw new UsageError(`option ${args[i - 1]} needs a positive number, not "${value}"`);
      opts[key] = n;
    } else if (key === 'features') {
      opts.features = value.split(',').map((s) => s.trim()).filter(Boolean);
    } else {
      opts[key] = value;
    }
  }
  return opts;
}

/** UTC time as YYYYMMDD-HHMMSS. */
const utcStamp = (d = new Date()) => d.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

/** A writer of lines into a run.log: lines after the first of a text are indented. */
const logTo = (file) => (text) => appendFileSync(file, `${String(text).trimEnd().replace(/\n/g, '\n  ')}\n`);

/** The step after each feature: its grade and its results; returns its summary row. */
async function afterFeature(result, { feature, out }) {
  const end = result.stopped ? `stopped (${result.stopped})` : 'archived';
  process.stdout.write(`${result.feature}: ${end}, cost ${result.cost} USD\n`);
  const outDir = join(out, result.feature);
  const log = logTo(result.log);
  const grade = gradeFeature({ result, acceptanceDir: join(feature.dir, 'acceptance'), outDir, log });
  log(`grade: ${grade.verdict}, acceptance ${grade.acceptance.passed} of ${grade.acceptance.total}, tasks ${grade.tasks.done} of ${grade.tasks.total}`);
  const profile = featureResults({ result, outDir, log });
  process.stdout.write(`${result.feature}: ${grade.verdict}\n`);
  return summaryRow({ result, grade, profile });
}

/** The step after the last feature: the summary. */
async function afterRun(rows, { kit, model, out }) {
  writeSummary(out, { kit: kit.label, model, rows });
  process.stdout.write(`summary: ${join(out, 'summary.md')}\n`);
}

export async function run(args, { env = process.env } = {}) {
  const opts = parseRunArgs(args);
  const root = resolve(env.BENCH_ROOT || HERE);
  const featuresDir = join(root, 'features');
  const known = existsSync(featuresDir)
    ? readdirSync(featuresDir).filter((n) => statSync(join(featuresDir, n)).isDirectory()).sort()
    : [];
  const features = known.map((id) => readFeature(join(featuresDir, id)));
  const chosen = opts.features ?? known;
  for (const id of chosen) {
    if (!known.includes(id)) throw new UsageError(`unknown feature "${id}"; known features: ${known.join(', ') || 'none'}`);
  }
  if (!chosen.length) throw new UsageError(`no feature to run in ${featuresDir}`);
  if (opts.work && insideFolder(opts.work, REPO)) {
    throw new UsageError(`the work folder must be outside the repository: ${resolve(opts.work)} is inside ${REPO}`);
  }
  const kit = resolveKit(REPO, opts.kit);
  const out = resolve(opts.out ?? join(root, 'results', `${utcStamp()}-${kit.label}`));
  mkdirSync(out, { recursive: true });
  let work;
  if (opts.work) {
    work = resolve(opts.work);
    mkdirSync(work, { recursive: true });
  } else {
    work = mkdtempSync(join(tmpdir(), 'sdd-bench-'));
  }

  process.stdout.write(`kit: ${kit.label}\nmodel: ${opts.model}\nout: ${out}\nwork: ${work}\n`);
  const results = [];
  const rows = [];
  for (const id of chosen) {
    const feature = features.find((f) => f.id === id);
    const result = await runFeature({
      feature,
      source: join(root, 'project'),
      kit,
      workDir: work,
      outDir: join(out, id),
      claude: opts.claude,
      model: opts.model,
      limits: { maxCost: opts.maxCost, maxMinutes: opts.maxMinutes, maxTurns: opts.maxTurns },
      env,
    });
    results.push(result);
    rows.push(await afterFeature(result, { kit, model: opts.model, out, feature }));
  }
  await afterRun(rows, { kit, model: opts.model, out });
  return results;
}

async function main(argv) {
  const [command, ...args] = argv;
  if (command === 'compare') {
    if (args.length !== 2) {
      process.stderr.write(`bench: compare needs two result folders\n${USAGE}\n`);
      return 1;
    }
    try {
      process.stdout.write(compareRuns(args[0], args[1]));
      return 0;
    } catch (e) {
      process.stderr.write(`bench: ${e.message}\n`);
      return 1;
    }
  }
  if (command !== 'run') {
    process.stderr.write(`${command ? `unknown command "${command}"\n` : ''}${USAGE}\n`);
    return 1;
  }
  try {
    await run(args);
    return 0;
  } catch (e) {
    process.stderr.write(`bench: ${e.message}\n`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
