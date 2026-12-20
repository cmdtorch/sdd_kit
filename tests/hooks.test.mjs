// Tests for the kit hooks (run as real processes with Claude Code-shaped stdin) and settings merging.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, chmodSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';
import { mergeSettings, removeKitHooks, isKitHook } from '../kit/openspec/tooling/lib/settings-merge.mjs';
import { PINNED_VERSION } from './helpers/openspec.mjs';
import { bashTargets } from '../kit/openspec/tooling/hooks/answers-gate.mjs';
import { gate as starter, starterMessage } from '../kit/openspec/tooling/hooks/schema-starter.mjs';
import { cliSkipReason } from './helpers/openspec.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOOKS = join(REPO, 'kit', 'openspec', 'tooling', 'hooks');
const CHANGE = 'add-sales-export';
const C = `openspec/changes/${CHANGE}`;
const FRAGMENT = JSON.parse(readFileSync(join(REPO, 'kit', 'claude-settings.fragment.json'), 'utf8'));

function project() {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-hooks-'));
  cpSync(join(REPO, 'fixtures', 'projects', 'checks-good'), root, { recursive: true });
  cpSync(join(REPO, 'kit', 'openspec'), join(root, 'openspec'), { recursive: true });
  return root;
}
function plant(root, file, from, to) {
  const p = join(root, file);
  const s = readFileSync(p, 'utf8');
  assert.ok(s.includes(from), `fixture ${file} does not contain: ${from}`);
  writeFileSync(p, s.replace(from, to));
}
/** Runs a hook like Claude Code does: JSON on stdin, CLAUDE_PROJECT_DIR set, cwd = project. */
function hook(name, root, input, env = {}) {
  const r = spawnSync('node', [join(HOOKS, name)], {
    cwd: root,
    input: JSON.stringify({ session_id: 's', cwd: root, permission_mode: 'default', ...input }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: root, ...env },
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}
const pre = (root, tool_name, tool_input) => hook('answers-gate.mjs', root, { hook_event_name: 'PreToolUse', tool_name, tool_input });
const unconfirmMain = (root) =>
  plant(root, `${C}/clarifications.md`, '- The export period is filtered by the sale date\n\nDoes this all look correct before I continue?\n\n- Looks correct\n- Request changes\n\n[Answer]: Looks correct', '- The export period is filtered by the sale date\n\nDoes this all look correct before I continue?\n\n- Looks correct\n- Request changes\n\n[Answer]:');

describe('answers-gate (PreToolUse)', () => {
  test('allows writing the proposal when the Main round is confirmed', () => {
    const root = project();
    const r = pre(root, 'Write', { file_path: join(root, C, 'proposal.md'), content: '## Why\n' });
    assert.equal(r.code, 0, r.stderr);
  });

  test('blocks Write of the proposal while the Main round is unconfirmed, and says why', () => {
    const root = project();
    unconfirmMain(root);
    const r = pre(root, 'Write', { file_path: join(root, C, 'proposal.md'), content: '## Why\n' });
    assert.equal(r.code, 2);
    assert.match(r.stderr, /proposal of change "add-sales-export" cannot be written yet — the Main round/);
    assert.match(r.stderr, /"Main" round summary is not confirmed/);
    assert.match(r.stderr, /openspec\/protocols\/questions\.md/);
  });

  test('blocks Edit (real Claude Code input shape) of design.md while an answer is blank', () => {
    const root = project();
    rmSync(join(root, C, 'clarifications.md'));
    writeFileSync(join(root, C, 'clarifications.md'), '# Clarifications\n\n## Sources\n\n- [desc] Developer description: "x"\n\n## Main round\n\n### Q1. A?\nFor: Dev\nWhy this is asked: x\n- A. a\n- X. Other (please specify)\n\n[Answer]:\n');
    const r = pre(root, 'Edit', { file_path: join(root, C, 'design.md'), old_string: 'a', new_string: 'b', replace_all: false });
    assert.equal(r.code, 2);
    assert.match(r.stderr, /"## Design round" is missing/);
  });

  test('blocks a spec file when the Specs round is missing; relative paths resolve against cwd', () => {
    const root = project();
    plant(root, `${C}/clarifications.md`, '## Specs round', '## Notes');
    const r = pre(root, 'Write', { file_path: `${C}/specs/inventory/new-cap/spec.md`, content: 'x' });
    assert.equal(r.code, 2);
    assert.match(r.stderr, /specs of change/);
  });

  test('MultiEdit with per-edit file paths is gated', () => {
    const root = project();
    unconfirmMain(root);
    const r = pre(root, 'MultiEdit', { edits: [{ file_path: join(root, 'README.md'), old_string: 'a', new_string: 'b' }, { file_path: join(root, C, 'proposal.md'), old_string: 'a', new_string: 'b' }] });
    assert.equal(r.code, 2);
  });

  test('never blocks clarifications.md, tasks.md, sources, other files, archived or non-kit changes', () => {
    const root = project();
    unconfirmMain(root);
    for (const f of [`${C}/clarifications.md`, `${C}/tasks.md`, `${C}/sources/D2.md`, 'apps/x.py', 'openspec/changes/archive/2026-01-01-old/proposal.md']) {
      assert.equal(pre(root, 'Write', { file_path: join(root, f), content: 'x' }).code, 0, f);
    }
    plant(root, `${C}/.openspec.yaml`, 'schema: clarify', 'schema: spec-driven');
    assert.equal(pre(root, 'Write', { file_path: join(root, C, 'proposal.md'), content: 'x' }).code, 0);
  });

  test('Bash: writing a gated artifact through the shell is blocked, reading is not', () => {
    const root = project();
    unconfirmMain(root);
    assert.equal(pre(root, 'Bash', { command: `cat > ${C}/proposal.md <<'EOF'\n## Why\nEOF` }).code, 2);
    assert.equal(pre(root, 'Bash', { command: `cp /tmp/p.md ${join(root, C, 'proposal.md')}` }).code, 2);
    assert.equal(pre(root, 'Bash', { command: `cat ${C}/proposal.md` }).code, 0);
    assert.equal(pre(root, 'Bash', { command: 'make test 2>&1' }).code, 0);
  });

  test('bashTargets heuristic', () => {
    assert.deepEqual(bashTargets('echo x | tee openspec/changes/a/design.md'), ['openspec/changes/a/design.md']);
    assert.deepEqual(bashTargets("sed -i 's/a/b/' ./openspec/changes/a/specs/x/spec.md"), ['./openspec/changes/a/specs/x/spec.md']);
    assert.deepEqual(bashTargets('grep -n x openspec/changes/a/proposal.md'), []);
    assert.deepEqual(bashTargets('cat openspec/changes/a/tasks.md > /tmp/t'), []);
  });

  test('fails open: malformed input or a project without openspec/ never blocks', () => {
    const root = project();
    const bad = spawnSync('node', [join(HOOKS, 'answers-gate.mjs')], { cwd: root, input: '{not json', encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
    assert.notEqual(bad.status, 2);
    assert.match(bad.stderr, /internal error \(not blocking\)/);
    const empty = mkdtempSync(join(tmpdir(), 'sdd-kit-empty-'));
    assert.equal(hook('answers-gate.mjs', empty, { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: join(empty, 'x.md') } }, { CLAUDE_PROJECT_DIR: empty }).code, 0);
  });
});

describe('artifact-feedback (PostToolUse)', () => {
  const post = (root, file) => hook('artifact-feedback.mjs', root, { hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: join(root, file), content: '' } });

  test('silent when the written artifact is clean', () => {
    const root = project();
    for (const f of ['proposal.md', 'design.md', 'specs/inventory/sales-export/spec.md', 'verification-plan.md', 'clarifications.md']) {
      const r = post(root, `${C}/${f}`);
      assert.equal(r.code, 0);
      assert.equal(r.stdout, '', f);
    }
  });

  test('returns grounding problems of the proposal as additional context', () => {
    const root = project();
    plant(root, `${C}/proposal.md`, '## What Changes\n', '## What Changes\n\nAlso faster closing.\n');
    const r = post(root, `${C}/proposal.md`);
    assert.equal(r.code, 0);
    const out = JSON.parse(r.stdout);
    assert.equal(out.hookSpecificOutput.hookEventName, 'PostToolUse');
    assert.match(out.hookSpecificOutput.additionalContext, /check-grounding found 1 problem\(s\) after writing proposal\.md/);
    assert.match(out.hookSpecificOutput.additionalContext, /untagged statement: "Also faster closing\."/);
  });

  test('returns spec problems', () => {
    const root = project();
    plant(root, `${C}/specs/inventory/sales-export/spec.md`, '#### Scenario: Empty period', '#### Scenario: Successful export');
    const out = JSON.parse(post(root, `${C}/specs/inventory/sales-export/spec.md`).stdout);
    assert.match(out.hookSpecificOutput.additionalContext, /check-specs/);
  });

  test("once every task is checked the note asks for the change's own test files and the quality checks, not the full suite", () => {
    const root = project();
    const out = JSON.parse(post(root, `${C}/tasks.md`).stdout);
    const ctx = out.hookSpecificOutput.additionalContext;
    assert.match(ctx, /all tasks of "add-sales-export" are checked\. Before you report it done: run the change's own test files, each with the one-file command, and the quality checks and fix what fails/);
    assert.doesNotMatch(ctx, /full (test )?suite/i);
  });
});

describe('session-start', () => {
  const fakeOpenspec = (version) => {
    const dir = mkdtempSync(join(tmpdir(), 'sdd-kit-bin-'));
    const bin = join(dir, 'openspec');
    writeFileSync(bin, `#!/bin/sh\necho ${version}\n`);
    chmodSync(bin, 0o755);
    return bin;
  };
  const start = (root, version = PINNED_VERSION) => hook('session-start.mjs', root, { hook_event_name: 'SessionStart', source: 'startup' }, { OPENSPEC_BIN: fakeOpenspec(version) });

  test('reports where each kit change stands', () => {
    const root = project();
    unconfirmMain(root);
    plant(root, `${C}/tasks.md`, '- [x] 2.1', '- [ ] 2.1');
    mkdirSync(join(root, 'openspec/changes/new-thing'));
    writeFileSync(join(root, 'openspec/changes/new-thing/.openspec.yaml'), 'schema: clarify\n');
    mkdirSync(join(root, 'openspec/changes/legacy'));
    writeFileSync(join(root, 'openspec/changes/legacy/.openspec.yaml'), 'schema: spec-driven\n');
    const r = start(root);
    assert.equal(r.code, 0, r.stderr);
    const ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
    assert.match(ctx, /- add-sales-export \[clarify\] — apply: 4\/5 tasks done; Main round: summary waiting for "Looks correct" \(now: blank\)/);
    assert.match(ctx, /- new-thing \[clarify\] — next artifact: clarifications/);
    assert.match(ctx, /1 other change\(s\) use their own schema/);
    assert.doesNotMatch(ctx, /WARNING/);
  });

  test("a change with every task done is told to run the change's own tests, then archive", () => {
    const ctx = JSON.parse(start(project()).stdout).hookSpecificOutput.additionalContext;
    assert.match(ctx, /- add-sales-export \[clarify\] — all tasks done — run the change's own tests, then archive/);
    assert.doesNotMatch(ctx, /full test suite/);
  });

  test('lists unanswered questions', () => {
    const root = project();
    plant(root, `${C}/clarifications.md`, '[Answer]: B\n\n### Q2.', '[Answer]:\n\n### Q2.');
    const ctx = JSON.parse(start(root).stdout).hookSpecificOutput.additionalContext;
    assert.match(ctx, /Main round: 1 unanswered \(Q1\)/);
  });

  test('warns about a CLI version mismatch and about skills drift', () => {
    const root = project();
    writeFileSync(join(root, 'openspec/tooling/kit.json'), JSON.stringify({ kit: 'sdd-kit', openspecVersion: '2.4.1' }));
    mkdirSync(join(root, '.claude/skills/openspec-propose'), { recursive: true });
    const ctx = JSON.parse(start(root, '1.15.0').stdout).hookSpecificOutput.additionalContext;
    assert.match(ctx, /openspec CLI is 1\.15\.0, the kit is pinned to 2\.4\.1/);
    assert.match(ctx, /openspec-propose is installed/);
    assert.match(ctx, /openspec-continue-change is missing/);
  });

  test('prints nothing in a project without changes', () => {
    const root = project();
    rmSync(join(root, C), { recursive: true });
    assert.equal(start(root).stdout, '');
  });
});

describe('settings merge (D10)', () => {
  const pilot = JSON.parse(readFileSync(join(REPO, 'fixtures', 'claude-settings', 'pilot.json'), 'utf8'));

  test("keeps the project's own hooks (pilot graphify hooks) and adds the kit's after them", () => {
    const merged = mergeSettings(pilot, FRAGMENT);
    assert.deepEqual(merged.hooks.PreToolUse.slice(0, 2), pilot.hooks.PreToolUse);
    assert.equal(merged.hooks.PreToolUse.length, 2 + FRAGMENT.hooks.PreToolUse.length);
    assert.ok(merged.hooks.PreToolUse.slice(2).every((g) => g.hooks.every(isKitHook)));
    assert.ok(merged.hooks.SessionStart && merged.hooks.PostToolUse);
  });

  test('idempotent: merging twice equals merging once', () => {
    const once = mergeSettings(pilot, FRAGMENT);
    assert.deepEqual(mergeSettings(once, FRAGMENT), once);
  });

  test('re-run replaces old kit hooks (update), even inside a mixed group', () => {
    const old = mergeSettings(pilot, FRAGMENT);
    old.hooks.PreToolUse[0].hooks.push({ type: 'command', command: 'node "${CLAUDE_PROJECT_DIR}/openspec/tooling/hooks/old-hook.mjs"' });
    const merged = mergeSettings(old, FRAGMENT);
    assert.deepEqual(merged.hooks.PreToolUse[0], pilot.hooks.PreToolUse[0]);
    assert.ok(!JSON.stringify(merged).includes('old-hook'));
  });

  test('keeps permissions, plugins and unknown keys; removeKitHooks restores the original', () => {
    const settings = { permissions: { allow: ['Bash(make test)', 'Bash(sha256sum *)'] }, enabledPlugins: { 'tdd-guard@tdd-guard': true }, custom: 1, ...pilot };
    const merged = mergeSettings(settings, FRAGMENT);
    assert.equal(merged.permissions.allow[0], 'Bash(make test)', 'project permissions first, untouched');
    assert.ok(merged.permissions.allow.includes('Bash(node openspec/tooling/bin/review-input.mjs *)'));
    assert.ok(merged.permissions.allow.includes('Bash(sha256sum openspec/changes/*)'));
    assert.deepEqual(mergeSettings(merged, FRAGMENT), merged, 'no duplicate permissions on re-run');
    assert.deepEqual(merged.enabledPlugins, settings.enabledPlugins);
    assert.equal(merged.custom, 1);
    assert.deepEqual(removeKitHooks(merged), settings);
  });

  test('empty or missing settings', () => {
    assert.deepEqual(mergeSettings(undefined, FRAGMENT), FRAGMENT);
    assert.deepEqual(removeKitHooks(mergeSettings({}, FRAGMENT)), {});
  });

  test('refuses settings it cannot merge safely', () => {
    assert.throws(() => mergeSettings([], FRAGMENT), /must contain a JSON object/);
    assert.throws(() => mergeSettings({ hooks: [] }, FRAGMENT), /"hooks" must be an object/);
  });
});

// The question rounds of a change under the new planning rules (stamped 0.6.0 or later on clarify): Main and
// Technical are closed when no answer is blank, without a summary confirmation.
const newQuestion = (n, title, answer, extra = '') =>
  `### Q${n}. ${title}\nWhy this is asked: it decides a rule of the export.\n- A. Yes\n- B. No\n- C. Not yet defined\n- X. Other (please specify)\n${extra}\n[Answer]:${answer ? ` ${answer}` : ''}\n`;
const NEW_MAIN = [
  newQuestion(1, 'Are there UI mockups for this change? (UI mockups)', 'B'),
  newQuestion(2, 'Do accountants download the export?', 'A'),
  newQuestion(3, 'Is the monthly email part of this change?', 'B'),
  newQuestion(4, 'Are cancelled sales left out?', 'A'),
  newQuestion(5, 'Is the file an Excel workbook?', 'A'),
];
const NEW_TECHNICAL = [newQuestion(6, 'Is an empty period a file with the header row only?', 'A')];
function newRulesClar({ main = NEW_MAIN, technical = NEW_TECHNICAL } = {}) {
  const round = (name, qs) => (qs === null ? '' : `## ${name} round\n\n${qs.length ? qs.join('\n') : 'No questions.\n'}\n`);
  return `# Clarifications — ${CHANGE}\n\nDepth: medium\nAnswer mode: file\n\n## Sources\n\n- [desc] Developer description: "Sales export to Excel for accountants"\n- [D1] Client request — \`sources/D1.md\`\n\n${round('Main', main)}${round('Technical', technical)}`;
}
/** The good project as a change stamped `stamp` on `schema`; `clar` (default: built from `main` and `technical`) replaces clarifications.md; `drop` removes artifacts. */
function stampedProject({ stamp = '0.6.0', schema = 'clarify', main, technical, clar = newRulesClar({ main, technical }), drop = [] } = {}) {
  const root = project();
  writeFileSync(join(root, C, '.openspec.yaml'), `schema: ${schema}\ncreated: 2026-10-03\nx-sdd-kit: ${stamp}\n`);
  if (clar !== null) writeFileSync(join(root, C, 'clarifications.md'), clar);
  for (const f of drop) rmSync(join(root, C, f), { recursive: true, force: true });
  return root;
}
const writeProposal = (root) => pre(root, 'Write', { file_path: join(root, C, 'proposal.md'), content: '## Why\n\nAccountants download the export [Q2].\n' });
const writeSpec = (root) => pre(root, 'Write', { file_path: join(root, C, 'specs/inventory/sales-export/spec.md'), content: 'x' });
const LATER = ['proposal.md', 'specs', 'design.md', 'verification-plan.md', 'tasks.md'];

describe('answers-gate: rounds of a change under the new planning rules', () => {
  // @scenario questions/rounds :: Proposal after the last answer
  test('a Main round with five answered questions and no summary lets the proposal be written', () => {
    const root = stampedProject({ technical: null, drop: LATER });
    const r = writeProposal(root);
    assert.equal(r.code, 0, r.stderr);
    writeFileSync(join(root, C, 'proposal.md'), '## Why\n\nAccountants download the export [Q2].\n');
    const after = hook('artifact-feedback.mjs', root, { hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: join(root, C, 'proposal.md'), content: '' } });
    assert.equal(after.code, 0, after.stderr);
    assert.doesNotMatch(after.stdout, /confirm|Looks correct|summary/i);
  });

  // @scenario questions/rounds :: Blank answer still blocks
  test('a blank answer in the Main round blocks the proposal and names the question', () => {
    const main = NEW_MAIN.map((q, i) => (i === 3 ? newQuestion(4, 'Are cancelled sales left out?', '') : q));
    const root = stampedProject({ main, technical: null, drop: LATER });
    const r = writeProposal(root);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /Q4 is not answered/);
    assert.match(r.stderr, /the Main round in clarifications\.md is not closed/);
    assert.doesNotMatch(r.stderr, /Looks correct|summary/i);
  });

  // @scenario questions/rounds :: Round not started blocks
  test('a missing Technical round section blocks a spec file', () => {
    const root = stampedProject({ technical: null, drop: ['specs', 'design.md', 'verification-plan.md', 'tasks.md'] });
    const r = writeSpec(root);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /the Technical round has not been run/);
    assert.doesNotMatch(r.stderr, /Looks correct|Specs round/);
  });

  // @scenario questions/rounds :: Follow-up reopens the round
  test('a follow-up question added to a closed Main round blocks the proposal until it is answered', () => {
    const root = stampedProject({ technical: null, drop: LATER });
    assert.equal(writeProposal(root).code, 0);
    const followUp = newQuestion(7, 'Which accountants? (follow-up to Q2)', '');
    writeFileSync(join(root, C, 'clarifications.md'), newRulesClar({ main: [...NEW_MAIN, followUp], technical: null }));
    const r = writeProposal(root);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /Q7 is not answered/);
    writeFileSync(join(root, C, 'clarifications.md'), newRulesClar({ main: [...NEW_MAIN, newQuestion(7, 'Which accountants? (follow-up to Q2)', 'A')], technical: null }));
    assert.equal(writeProposal(root).code, 0);
  });

  // @scenario questions/rounds :: Technical round without questions
  test('a Technical round with only "No questions." lets the specs and the design be written', () => {
    const root = stampedProject({ technical: [], drop: ['specs', 'design.md', 'verification-plan.md', 'tasks.md'] });
    assert.match(readFileSync(join(root, C, 'clarifications.md'), 'utf8'), /## Technical round\n\nNo questions\.\n/);
    const r = writeSpec(root);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(pre(root, 'Write', { file_path: join(root, C, 'design.md'), content: 'x' }).code, 0);
  });

  // @scenario questions/recommendations :: Recommended question stays unanswered
  test('a recommended option is not an answer: the only Main question with a blank answer blocks the proposal', () => {
    const only = newQuestion(1, 'Are there UI mockups for this change? (UI mockups)', '', 'Recommended: B — [D1] has no mockups\n');
    const root = stampedProject({ main: [only], technical: null, drop: LATER });
    const r = writeProposal(root);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /Q1 is not answered/);
    assert.doesNotMatch(r.stderr, /Looks correct/);
  });

  const OLD_MAIN_ANSWERED = `# Clarifications — ${CHANGE}\n\n## Sources\n\n- [desc] Developer description: "Sales export"\n\n## Main round\n\n${NEW_MAIN.join('\n')}`;

  // @scenario questions/rounds :: Older change still needs the confirmation
  test('a change stamped 0.5.0 on clarify still needs "Looks correct" on the Main round summary', () => {
    const root = stampedProject({ stamp: '0.5.0', clar: OLD_MAIN_ANSWERED, drop: LATER });
    const r = writeProposal(root);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /"Main" round has no summary confirmation/);
    assert.match(r.stderr, /Looks correct/);
  });
});

describe('schema-starter (PreToolUse on Bash)', () => {
  const bash = (command, cwd = REPO) => starter({ hook_event_name: 'PreToolUse', cwd, tool_name: 'Bash', tool_input: { command } });

  // @scenario workflow/schema-starter :: Unnamed schema is blocked
  test('openspec new change without a schema is blocked with the depth menu', () => {
    const message = bash('openspec new change "add-export"');
    assert.ok(message);
    assert.match(message, /AskUserQuestion/);
    assert.match(message, /starter menu/i);
    for (const level of ['low', 'medium', 'high']) assert.match(message, new RegExp(`^\\s+- \`${level}\``, 'm'), `level ${level} is a choice`);
    assert.match(message, /dismiss/i);
    assert.match(message, /free text/i);
    assert.ok(message.split('\n').length <= 12, 'the block message stays short');
  });

  // @scenario workflow/schema-starter :: Medium is marked as recommended
  test('the menu marks medium, and only medium, as recommended', () => {
    const choices = starterMessage().split('\n').filter((l) => /^\s+- `/.test(l));
    assert.deepEqual(choices.map((l) => l.match(/`([^`]+)`/)[1]), ['low', 'medium', 'high']);
    assert.deepEqual(choices.filter((l) => /recommended/i.test(l)).map((l) => l.match(/`([^`]+)`/)[1]), ['medium']);
  });

  // @scenario workflow/schema-starter :: Only depth levels are offered
  test('the menu names no schema but clarify, and not lean', () => {
    const message = starterMessage();
    assert.deepEqual([...new Set(message.match(/\bclarify[\w-]*/g))], ['clarify']);
    assert.doesNotMatch(message, /\blean\b/);
    assert.doesNotMatch(message, /--schema <chosen>/);
  });

  // @scenario workflow/schema-starter :: Choosing the high level
  test('after the choice the change is created on clarify and the level is written as the Depth line', () => {
    const message = starterMessage();
    assert.match(message, /rerun the same command with `--schema clarify`/);
    assert.match(message, /`Depth: <level>`/);
    assert.match(message, /`Depth: high`/);
    assert.match(message, /clarifications\.md/);
    assert.equal(bash('openspec new change "add-export" --schema clarify'), null, 'the rerun is not blocked');
  });

  test('the rerun with --schema clarify creates the change on clarify (real OpenSpec CLI)', (t) => {
    const skip = cliSkipReason();
    if (skip) return t.skip(skip);
    const root = mkdtempSync(join(tmpdir(), 'sdd-kit-high-level-'));
    mkdirSync(join(root, 'openspec', 'changes', 'archive'), { recursive: true });
    mkdirSync(join(root, 'openspec', 'specs'), { recursive: true });
    cpSync(join(REPO, 'kit', 'openspec', 'schemas'), join(root, 'openspec', 'schemas'), { recursive: true });
    writeFileSync(join(root, 'openspec', 'config.yaml'), 'schema: lean\n');
    execFileSync(process.env.OPENSPEC_BIN || 'openspec', ['new', 'change', 'add-export', '--schema', 'clarify'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, XDG_CONFIG_HOME: join(root, '.xdg'), OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1' },
    });
    const meta = readFileSync(join(root, 'openspec', 'changes', 'add-export', '.openspec.yaml'), 'utf8');
    assert.match(meta, /^schema: clarify$/m);
  });

  // @scenario workflow/schema-starter :: Unnamed schema through the wrapper is blocked
  test('the kit wrapper without a schema is blocked with the same message', () => {
    assert.equal(bash('node openspec/tooling/bin/openspec.mjs new change "add-export"'), starterMessage());
    assert.equal(bash('cd /tmp/p && node ./openspec/tooling/bin/openspec.mjs new change add-export --description "x"'), starterMessage());
    assert.equal(bash('openspec new change "add-export"'), starterMessage());
  });

  // @scenario workflow/schema-starter :: Schema named with a space is not blocked
  test('--schema <name> is not blocked', () => {
    assert.equal(bash('openspec new change "add-export" --schema lean'), null);
    assert.equal(bash('node openspec/tooling/bin/openspec.mjs new change add-export --schema clarify'), null);
  });

  // @scenario workflow/schema-starter :: Schema named with an equals sign is not blocked
  test('--schema=<name> is not blocked', () => {
    assert.equal(bash('openspec new change "add-export" --schema=clarify'), null);
  });

  // @scenario workflow/schema-starter :: Unknown schema is passed through
  test('an unknown schema name is left to OpenSpec, which reports it itself', (t) => {
    assert.equal(bash('openspec new change "add-export" --schema foo'), null);
    const skip = cliSkipReason();
    if (skip) return t.skip(`OpenSpec half: ${skip}`);
    const root = mkdtempSync(join(tmpdir(), 'sdd-kit-unknown-schema-'));
    mkdirSync(join(root, 'openspec', 'changes', 'archive'), { recursive: true });
    mkdirSync(join(root, 'openspec', 'specs'), { recursive: true });
    cpSync(join(REPO, 'kit', 'openspec', 'schemas'), join(root, 'openspec', 'schemas'), { recursive: true });
    writeFileSync(join(root, 'openspec', 'config.yaml'), 'schema: clarify\n');
    const r = spawnSync(process.env.OPENSPEC_BIN || 'openspec', ['new', 'change', 'add-export', '--schema', 'foo'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, XDG_CONFIG_HOME: join(root, '.xdg'), OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1' },
    });
    assert.notEqual(r.status, 0, 'OpenSpec must reject an unknown schema');
    assert.match(r.stdout + r.stderr, /Schema 'foo' not found/);
    assert.equal(existsSync(join(root, 'openspec', 'changes', 'add-export')), false, 'no change is created');
  });

  // @scenario workflow/schema-starter :: Default schema in settings still starts the menu
  test('a default schema in openspec/config.yaml does not count as a choice', () => {
    const root = project();
    assert.match(readFileSync(join(root, 'openspec', 'config.yaml'), 'utf8'), /^schema: clarify$/m);
    assert.equal(bash('openspec new change "add-export"', root), starterMessage());
  });

  test('other commands are not blocked', () => {
    for (const cmd of ['openspec status --change add-export --json', 'openspec list --json', 'ls openspec/changes', 'echo done && openspec new change x --schema clarify', 'openspec new change a --schema clarify; openspec status --change a']) {
      assert.equal(bash(cmd), null, cmd);
    }
    assert.equal(bash('openspec new change a --schema clarify && openspec new change b'), starterMessage(), 'each command is checked on its own');
    assert.equal(bash('openspec new change a --schema'), starterMessage(), 'a flag without a value names no schema');
    assert.equal(starter({ cwd: REPO, tool_name: 'Write', tool_input: { file_path: 'x', content: 'openspec new change a' } }), null);
  });
});

describe('a change created in a terminal', () => {
  let skip = false;
  before(() => {
    skip = cliSkipReason();
  });

  // @scenario workflow/schema-starter :: Change created in a terminal
  test('openspec new change without a schema gets the project default schema', (t) => {
    if (skip) return t.skip(skip);
    const root = mkdtempSync(join(tmpdir(), 'sdd-kit-terminal-'));
    mkdirSync(join(root, 'openspec', 'changes', 'archive'), { recursive: true });
    mkdirSync(join(root, 'openspec', 'specs'), { recursive: true });
    cpSync(join(REPO, 'kit', 'openspec', 'schemas'), join(root, 'openspec', 'schemas'), { recursive: true });
    writeFileSync(join(root, 'openspec', 'config.yaml'), 'schema: clarify\n');
    execFileSync(process.env.OPENSPEC_BIN || 'openspec', ['new', 'change', 'add-export'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, XDG_CONFIG_HOME: join(root, '.xdg'), OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1' },
    });
    const meta = readFileSync(join(root, 'openspec', 'changes', 'add-export', '.openspec.yaml'), 'utf8');
    assert.match(meta, /^schema: clarify$/m);
  });
});

describe('schema-starter registration', () => {
  const matcherOf = (name) => FRAGMENT.hooks.PreToolUse.find((g) => g.hooks.some((h) => h.command.includes(`openspec/tooling/hooks/${name}.mjs`)))?.matcher;

  test('the schema starter is a PreToolUse hook on Bash', () => {
    assert.equal(matcherOf('schema-starter'), 'Bash');
  });

  test('the schema starter blocks as a process (exit 2, message on stderr)', () => {
    const r = spawnSync('node', [join(HOOKS, 'schema-starter.mjs')], {
      input: JSON.stringify({ hook_event_name: 'PreToolUse', cwd: REPO, tool_name: 'Bash', tool_input: { command: 'openspec new change add-export' } }),
      encoding: 'utf8',
    });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /AskUserQuestion/);
  });
});
