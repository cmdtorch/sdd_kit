// The results of a bench run (spec bench/run "Results", "Summary", "Comparing two runs").
//
//   findSessionFiles(ids, logsDir)  [{ id, project, file, folder }]: every `<id>.jsonl` under a project folder of the
//                                   logs folder (default: the profiler's, `$CLAUDE_CONFIG_DIR/projects` or
//                                   `~/.claude/projects`), found by file name; `folder` is `<id>/` beside it or null
//   copySessions(found, outDir)     copies each file and its folder into `<outDir>/sessions/<project>/`; returns the
//                                   copied main files
//   writeProfile({ change, files, outDir })
//                                   the profiler's report of the change from the copied files: `profile.md` and
//                                   `profile.json` in outDir; returns the result, or throws the profiler's error
//   featureResults({ result, outDir, log, logsDir })
//                                   the three steps above for one feature; returns the profile or null and writes
//                                   to run.log (through `log`) why there is none
//   summaryRow({ result, grade, profile })
//                                   { id, verdict, minutes, cost, tokens, stopped }: minutes (one decimal) and tokens
//                                   (all kinds summed) of the profile, null without one; cost in USD (two decimals)
//   writeSummary(out, { kit, model, rows })
//                                   `<out>/summary.json` ({ kit, model, features }) and `<out>/summary.md`
//   compareRuns(baseDir, newDir)    the Markdown text of `bench.mjs compare`; throws an Error for a folder without
//                                   summary.json or two runs of different models
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defaultLogsDir } from '../../profiler/lib/logs.mjs';
import { toMarkdown, toResult } from '../../profiler/lib/render.mjs';
import { gather, compare as profileCompare } from '../../profiler/profile.mjs';

const isDir = (path) => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

export function findSessionFiles(ids, logsDir = defaultLogsDir()) {
  if (!isDir(logsDir)) return [];
  const found = [];
  const projects = readdirSync(logsDir).filter((p) => isDir(join(logsDir, p))).sort();
  for (const id of ids) {
    for (const project of projects) {
      const file = join(logsDir, project, `${id}.jsonl`);
      if (!existsSync(file)) continue;
      const folder = join(logsDir, project, id);
      found.push({ id, project, file, folder: isDir(folder) ? folder : null });
    }
  }
  return found;
}

export function copySessions(found, outDir) {
  const files = [];
  for (const { id, project, file, folder } of found) {
    const dir = join(outDir, 'sessions', project);
    mkdirSync(dir, { recursive: true });
    const target = join(dir, `${id}.jsonl`);
    cpSync(file, target);
    if (folder) cpSync(folder, join(dir, id), { recursive: true });
    files.push(target);
  }
  return files;
}

export function writeProfile({ change, files, outDir }) {
  const result = toResult(gather({ change, files }));
  writeFileSync(join(outDir, 'profile.md'), toMarkdown(result));
  writeFileSync(join(outDir, 'profile.json'), `${JSON.stringify(result, null, 2)}\n`);
  return result;
}

export function featureResults({ result, outDir, log = () => {}, logsDir = defaultLogsDir() }) {
  const found = findSessionFiles(result.sessions, logsDir);
  for (const id of result.sessions) {
    if (!found.some((f) => f.id === id)) log(`profile: no session log found for ${id}`);
  }
  if (!found.length) return null;
  const files = copySessions(found, outDir);
  try {
    return writeProfile({ change: result.change, files, outDir });
  } catch (error) {
    log(`profile: ${error.message}`);
    return null;
  }
}

const round = (n, digits) => Math.round(n * 10 ** digits) / 10 ** digits;

export function summaryRow({ result, grade, profile }) {
  const tokens = profile ? Object.values(profile.tokens.total).reduce((a, b) => a + b, 0) : null;
  return {
    id: result.feature,
    verdict: grade.verdict,
    minutes: profile ? round(profile.elapsedMs / 60000, 1) : null,
    cost: round(result.cost, 2),
    tokens,
    stopped: result.stopped ?? 'none',
  };
}

export function writeSummary(out, { kit, model, rows }) {
  const summary = { kit, model, features: rows };
  writeFileSync(join(out, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
  const dash = (v, f) => (v === null || v === undefined ? '—' : f(v));
  const lines = [
    '# Bench run',
    '',
    `Kit: ${kit}`,
    `Model: ${model}`,
    '',
    '| Feature | Verdict | Minutes | Cost (USD) | Tokens | Stopped |',
    '|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.id} | ${r.verdict} | ${dash(r.minutes, (m) => m.toFixed(1))} | ${r.cost.toFixed(2)} | ${dash(r.tokens, String)} | ${r.stopped} |`),
    '',
  ];
  writeFileSync(join(out, 'summary.md'), lines.join('\n'));
  return summary;
}

/** The summary.json of a result folder, or an Error naming the folder. */
function readSummary(dir) {
  const file = join(dir, 'summary.json');
  if (!existsSync(file)) throw new Error(`${dir} has no summary.json`);
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new Error(`${file} is not valid JSON`);
  }
}

/** The profiler's comparison of two profile.json files, or `no profile` when one is missing. */
function profileComparison(baseFile, nextFile) {
  if (!existsSync(baseFile) || !existsSync(nextFile)) return 'no profile';
  let text = '';
  try {
    profileCompare([baseFile, nextFile], { stdout: { write: (s) => (text += s) } });
  } catch (error) {
    return `no profile: ${error.message}`;
  }
  return text.trimEnd();
}

export function compareRuns(baseDir, newDir) {
  const baseAt = resolve(baseDir);
  const nextAt = resolve(newDir);
  const base = readSummary(baseAt);
  const next = readSummary(nextAt);
  if (base.model !== next.model) throw new Error(`the runs used different models: ${base.model} (base) and ${next.model} (new)`);
  const baseIds = (base.features ?? []).map((f) => f.id);
  const nextIds = (next.features ?? []).map((f) => f.id);
  const verdict = (summary, id) => summary.features.find((f) => f.id === id).verdict;
  const out = [
    '# Bench comparison',
    '',
    `Base: ${baseAt} (kit ${base.kit}, model ${base.model})`,
    `New: ${nextAt} (kit ${next.kit}, model ${next.model})`,
    '',
  ];
  for (const id of baseIds.filter((i) => nextIds.includes(i))) {
    out.push(
      `## ${id}`,
      '',
      `Verdict: ${verdict(base, id)} (base), ${verdict(next, id)} (new)`,
      '',
      profileComparison(join(baseAt, id, 'profile.json'), join(nextAt, id, 'profile.json')),
      '',
    );
  }
  const list = (ids) => (ids.length ? ids.join(', ') : 'none');
  out.push(`Only in the base: ${list(baseIds.filter((i) => !nextIds.includes(i)))}`);
  out.push(`Only in the new run: ${list(nextIds.filter((i) => !baseIds.includes(i)))}`);
  return `${out.join('\n')}\n`;
}
