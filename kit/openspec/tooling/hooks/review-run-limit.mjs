#!/usr/bin/env node
// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// review-run-limit — PreToolUse hook on Claude Code's subagent tool (Agent; Task in older builds).
// Spec reviewer (changes stamped 0.6.0 or later on `clarify`, openspec/protocols/planning.md): runs of the
// spec-reviewer subagent are counted in reviews/spec-review-runs.json. The same specs get at most two runs, and
// no second run when the first run's review (reviews/spec-review.md written after it) reports no finding.
// When the specs' entry in answers-lock.json differs from the one recorded at the last counted run (the specs
// were rewritten after a changed answer), the count starts over with one run allowed.
// The change is the qualifying active change named in the subagent prompt, or the only one; when it cannot be
// told, the run is not counted (fail open). Other subagents and tools are not counted.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { runHook, hookRoot, block } from '../lib/hook-io.mjs';
import { listChanges, changeSchema, changeDir, readChangeFile, usesNewPlanning } from '../lib/project.mjs';
import { isMain } from '../lib/report.mjs';

export const SUBAGENT_TOOLS = ['Agent', 'Task'];

export const SPEC_REVIEWER = 'spec-reviewer';
export const SPEC_RUNS_FILE = 'reviews/spec-review-runs.json';
export const SPEC_REVIEW_FILE = 'reviews/spec-review.md';
export const LOCK_FILE = 'answers-lock.json';
/** Runs of the spec reviewer on the same specs; after a rewrite for a changed answer one more run. */
export const MAX_SPEC_RUNS = 2;
export const MAX_SPEC_RUNS_AFTER_REWRITE = 1;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Changes whose spec reviewer runs are counted: new planning rules on `clarify`. */
function specLimited(root, change) {
  return changeSchema(root, change) === 'clarify' && usesNewPlanning(root, change);
}

/** The change a reviewer call is about: named in the prompt, else the only active change that qualifies. */
export function targetChange(root, toolInput, qualifies) {
  const changes = listChanges(root).filter(qualifies);
  const text = `${toolInput?.prompt ?? ''}\n${toolInput?.description ?? ''}`;
  const named = changes.filter((c) => new RegExp(`(^|[^\\w-])${escape(c)}(?![\\w-])`).test(text));
  if (named.length === 1) return named[0];
  if (named.length === 0 && changes.length === 1) return changes[0];
  return null;
}

/**
 * The specs' entry of the change's answers lock (answers-lock.json), as a string, or null when there is no
 * readable lock or no specs entry. Read defensively: an entry keyed `specs` (or `specs/...`), at the top level
 * or under `artifacts` / `entries`, holding a hash string or an object with `hash` / `sha256`.
 */
export function specsLockEntry(root, change) {
  let lock;
  try {
    lock = JSON.parse(readFileSync(join(changeDir(root, change), LOCK_FILE), 'utf8'));
  } catch {
    return null;
  }
  if (!lock || typeof lock !== 'object') return null;
  const value = (v) => (typeof v === 'string' ? v : v && typeof v === 'object' ? (typeof v.hash === 'string' ? v.hash : typeof v.sha256 === 'string' ? v.sha256 : null) : null);
  for (const scope of [lock, lock.artifacts, lock.entries]) {
    if (!scope || typeof scope !== 'object') continue;
    const keys = Object.keys(scope).filter((k) => k === 'specs' || k.startsWith('specs/')).sort();
    const parts = keys.map((k) => value(scope[k])).filter((v) => v !== null);
    if (parts.length) return parts.join('+');
  }
  return null;
}

/** A fingerprint of reviews/spec-review.md (mtime and content hash), or null when it does not exist. */
function reviewStamp(root, change) {
  const path = join(changeDir(root, change), SPEC_REVIEW_FILE);
  try {
    const text = readFileSync(path, 'utf8');
    return `${statSync(path).mtimeMs}:${createHash('sha256').update(text).digest('hex')}`;
  } catch {
    return null;
  }
}

/** Number of findings in reviews/spec-review.md (rows of its findings table with an ID). */
function specFindings(root, change) {
  const text = readChangeFile(root, change, SPEC_REVIEW_FILE) ?? '';
  let inTable = false;
  let count = 0;
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t.startsWith('|')) {
      inTable = false;
      continue;
    }
    const cells = t.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (/^ID$/i.test(cells[0])) {
      inTable = true;
      continue;
    }
    if (!inTable || cells.every((c) => /^:?-+:?$/.test(c))) continue;
    if (cells[0] && !/^(—|-|–)$/.test(cells[0])) count += 1;
  }
  return count;
}

function readSpecRuns(path) {
  try {
    const r = JSON.parse(readFileSync(path, 'utf8'));
    if (Number.isInteger(r.runs) && Number.isInteger(r.max)) return r;
  } catch {
    // missing or unreadable counter: start over
  }
  return null;
}

function explainSpec(change, runs, reason) {
  const head =
    reason === 'clean'
      ? `sdd-kit review-run-limit: the first ${SPEC_REVIEWER} run on the specs of change "${change}" reported no finding; do not run it again.`
      : runs.loop > 1
        ? `sdd-kit review-run-limit: ${SPEC_REVIEWER} has already run once on the rewritten specs of change "${change}"; do not run it again.`
        : `sdd-kit review-run-limit: ${SPEC_REVIEWER} has already run ${MAX_SPEC_RUNS} times on the specs of change "${change}"; do not run it again.`;
  const lines = [head];
  if (reason !== 'clean') {
    lines.push(
      `Fix the remaining findings yourself (${SPEC_REVIEW_FILE}); a finding that needs a decision about the requirements becomes a Technical round question; list the findings you could not fix in the digest.`,
    );
  }
  lines.push('Then go on with the next artifact (openspec/protocols/planning.md).');
  return lines.join('\n');
}

/** The spec reviewer limit of a new-rules change; returns a block message or null (the run is counted). */
export function specGate(root, toolInput) {
  const change = targetChange(root, toolInput, (c) => specLimited(root, c));
  if (!change || !existsSync(changeDir(root, change))) return null;
  const path = join(changeDir(root, change), SPEC_RUNS_FILE);
  const lock = specsLockEntry(root, change);
  let runs = readSpecRuns(path);
  if (!runs) runs = { loop: 1, runs: 0, max: MAX_SPEC_RUNS, specsLock: lock, review: null };
  else if (runs.specsLock && lock && runs.specsLock !== lock) {
    runs = { loop: runs.loop + 1, runs: 0, max: MAX_SPEC_RUNS_AFTER_REWRITE, specsLock: lock, review: null };
  } else if (!runs.specsLock && lock) runs.specsLock = lock;

  const review = reviewStamp(root, change);
  if (runs.runs >= runs.max) return explainSpec(change, runs, 'limit');
  if (runs.runs >= 1 && review !== null && review !== runs.review && specFindings(root, change) === 0) return explainSpec(change, runs, 'clean');
  runs.runs += 1;
  runs.review = review;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(runs, null, 2) + '\n');
  return null;
}

export function gate(input) {
  if (!SUBAGENT_TOOLS.includes(input.tool_name)) return null;
  if (input.tool_input?.subagent_type !== SPEC_REVIEWER) return null;
  const root = hookRoot(input);
  if (!root) return null;
  return specGate(root, input.tool_input);
}

if (isMain(import.meta.url)) {
  runHook('review-run-limit', (input) => {
    const message = gate(input);
    if (message) block(message);
  });
}
