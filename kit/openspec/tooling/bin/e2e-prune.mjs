#!/usr/bin/env node
// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// Lists the E2E tests of an archived change for the pruning after the archive (openspec/protocols/e2e.md §13).
//   node openspec/tooling/bin/e2e-prune.mjs --change archive/<name> [--json]
//   node openspec/tooling/bin/e2e-prune.mjs --pending [--json]
// --change prints the tests its runs recorded that still exist (lib/e2e-prune.mjs): the kind of each (test,
// snapshot step, accepted), the tests below the interface that carry the same @case / @scenario reference ("not
// covered" when none), and the tests left for later because an open change holds a test in their file. It also runs
// check-e2e in format mode on the archived change and prints its errors (the "## Pruning" record).
// --pending prints the archived changes still to prune. The script writes no file and deletes nothing: the AI splits
// the tests into keep and delete, and deletes only after the developer's consent.
// Exit code 1: a usage error, an unknown name, an open change, a change already pruned, a change without E2E tests,
// or an error of the record.
import { parseArgs } from '../lib/report.mjs';
import { findRoot } from '../lib/project.mjs';
import { listPruning, pendingPruning, PruneError, SNAPSHOT_STEP } from '../lib/e2e-prune.mjs';
import { ACCEPTED } from '../lib/e2e-record.mjs';
import { checkE2e } from '../checks/check-e2e.mjs';

const NAME = 'sdd-kit e2e-prune';
const SCRIPT = 'node openspec/tooling/bin/e2e-prune.mjs';
const PROTOCOL = 'openspec/protocols/e2e.md §13';
const USAGE = `Usage: e2e-prune.mjs --change archive/<name> [--root <dir>] [--json]
       e2e-prune.mjs --pending [--root <dir>] [--json]

Lists the E2E tests of an archived change for the pruning after the archive (${PROTOCOL}): the tests its runs
recorded that still exist, their kind, their coverage below the interface and the tests left for later because an
open change needs their file. --pending lists the archived changes still to prune. No file is changed.`;

const args = parseArgs(process.argv.slice(2), ['json', 'pending', 'help']);
if (args.help) {
  console.log(USAGE);
  process.exit(0);
}

function fail(message) {
  if (args.json) console.log(JSON.stringify({ ok: false, error: message }, null, 2));
  console.error(`${NAME}: ${message}`);
  process.exit(1);
}

if (!args.change && !args.pending) fail(`--change archive/<name> or --pending is required\n\n${USAGE}`);
if (args.change && args.pending) fail(`give either --change or --pending\n\n${USAGE}`);
const root = args.root || findRoot();
if (!root) fail('no openspec/ directory found (run inside the project or pass --root)');

try {
  if (args.pending) pending();
  else change(args.change);
} catch (e) {
  if (!(e instanceof PruneError)) throw e;
  fail(e.message);
}

function pending() {
  const list = pendingPruning(root);
  if (args.json) {
    console.log(JSON.stringify({ ok: true, pending: list }, null, 2));
    return;
  }
  if (!list.length) {
    console.log(`${NAME}: nothing to prune — every archived change with recorded E2E runs is pruned, or has no E2E test left.`);
    return;
  }
  console.log(`${NAME}: ${list.length} archived change(s) to prune, one at a time (${PROTOCOL}); no file is changed:`);
  for (const p of list) console.log(`- ${p.change} — ${p.reason}; list its tests: ${SCRIPT} --change ${p.change}`);
}

function change(name) {
  const list = listPruning(root, name);
  const check = checkE2e({ root, change: list.change, mode: 'format' });
  const recordErrors = check.findings.filter((f) => f.level === 'error').map(({ line, message, hint }) => ({ line: line ?? null, message, ...(hint ? { hint } : {}) }));
  if (recordErrors.length) process.exitCode = 1;
  if (args.json) {
    console.log(JSON.stringify({ ok: !recordErrors.length, ...list, recordErrors }, null, 2));
    return;
  }
  const out = [];
  out.push(`${NAME}: ${list.change} — ${list.tests.length} E2E test(s) in ${list.folder}/ to split into keep and delete (${PROTOCOL}); no file is changed.`);
  if (list.status) out.push(`The pruning record says "Status: ${list.status}"${list.status === 'done' ? '; only the tests left for later that are free now are listed' : ''}.`);
  out.push('');
  for (const t of list.tests) {
    out.push(`- ${t.file} :: ${t.title}`);
    if (t.kind === SNAPSHOT_STEP) {
      out.push('    snapshot step — a step of the visual check, always deleted, no coverage needed');
      continue;
    }
    if (t.kind === ACCEPTED) {
      out.push('    accepted case — its skipped test is left as it is: neither keep nor delete');
      continue;
    }
    for (const r of t.refs) {
      const ref = `@${r.type} ${r.capability} :: ${r.name}`;
      if (!r.coverage.length) out.push(`    ${ref} — not covered (delete only with the developer's explicit consent)`);
      else out.push(`    ${ref} — covered by ${r.coverage.map((c) => `${c.file}:${c.line}${c.test ? ` (${c.test})` : ''}`).join(', ')}`);
    }
  }
  if (!list.tests.length) out.push('(no test of the change to split)');
  if (list.later.length) {
    out.push('', 'Left for later (an open change holds a test in the file: in neither group, do not change the file):');
    for (const t of list.later) out.push(`- ${t.file} :: ${t.title} — open change ${t.changes.join(', ')}`);
  }
  if (recordErrors.length) {
    out.push('', `The pruning record of ${list.change} has errors (check-e2e):`);
    for (const e of recordErrors) out.push(`- ERROR ${e.line ? `line ${e.line}: ` : ''}${e.message}`);
  }
  console.log(out.join('\n'));
}
