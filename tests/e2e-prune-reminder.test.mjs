// The reminder after the archive (openspec/changes/fewer-e2e-tests, design D1): the PostToolUse hook
// e2e-prune-reminder tells the AI to prune the E2E tests of a change that `openspec archive` just archived, when
// its e2e.md names a test folder and is not skipped. It never blocks and never changes a file. `doctor` reports
// the hook missing from .claude/settings.json.
// Every test builds a temp project with the kit's openspec/ and runs the hooks as processes with Claude
// Code-shaped stdin; the archive itself is simulated by moving the change folder, as `openspec archive` does.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, renameSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { doctor } from '../kit/openspec/tooling/bin/doctor.mjs';
import { install } from '../installer/sdd-kit.mjs';
import { archiveTargets } from '../kit/openspec/tooling/lib/project.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const NAME = 'sale-export';
const DATE = '2026-11-20';
const ARCHIVED = `${DATE}-${NAME}`;
const ACTIVE = `openspec/changes/${NAME}`;
const A = (folder = ARCHIVED) => `openspec/changes/archive/${folder}`;

const WITH_E2E = '# E2E Stage\n\nMode: real backend\nTests: e2e/\nStart: command `npm run e2e:serve`\n';
const SKIPPED = '# E2E Stage\n\nMode: skipped\n';

function write(root, rel, content) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), content);
}

/** A temp project with the kit's openspec/ and the active clarify change `sale-export` holding `record` as e2e.md. */
function project(record, { tasksDone = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-prune-reminder-'));
  cpSync(join(REPO, 'kit', 'openspec'), join(root, 'openspec'), { recursive: true });
  mkdirSync(join(root, 'openspec', 'specs'), { recursive: true });
  writeFileSync(join(root, 'openspec', 'config.yaml'), 'schema: spec-driven\n');
  write(root, `${ACTIVE}/.openspec.yaml`, 'schema: clarify\ncreated: 2026-11-10\n');
  write(root, `${ACTIVE}/tasks.md`, `# Tasks\n\n## 1. Export\n\n- [${tasksDone ? 'x' : ' '}] 1.1 Export the sales of a month\n`);
  if (record !== null) write(root, `${ACTIVE}/e2e.md`, record);
  write(root, 'e2e/export.spec.ts', "test('exports the two paid sales of March 2026', async () => {});\n");
  return root;
}

/** What `openspec archive` does on success: the change folder moves to archive/<date>-<name>. */
const archiveFolder = (root, folder = ARCHIVED) => {
  mkdirSync(join(root, 'openspec', 'changes', 'archive'), { recursive: true });
  renameSync(join(root, ACTIVE), join(root, A(folder)));
};

/** A hook of the project's copy of the kit, as Claude Code runs it. */
function hook(name, root, input) {
  const r = spawnSync(process.execPath, [join(root, 'openspec', 'tooling', 'hooks', name)], {
    cwd: root,
    input: JSON.stringify({ session_id: 's', cwd: root, permission_mode: 'default', ...input }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: root },
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** The reminder hook after a Bash call ran `command`: { code, context ('' when none) }. */
function remind(root, command = `openspec archive ${NAME} --yes`) {
  const r = hook('e2e-prune-reminder.mjs', root, { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command }, tool_response: { stdout: '', stderr: '', interrupted: false } });
  assert.equal(r.code, 0, r.stderr);
  return { stderr: r.stderr, context: r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : '' };
}

/** Every file under `dir` with its content and modification time. */
function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[p] = `${statSync(p).mtimeMs}:${readFileSync(p, 'utf8')}`;
    }
  };
  walk(dir);
  return out;
}

describe('e2e-prune-reminder: the reminder after a successful archive', () => {
  // @scenario e2e/pruning :: Successful archive of a change with E2E tests
  test('names the archived change, the pruning command and e2e.md §13', () => {
    const root = project(WITH_E2E);
    archiveFolder(root);
    const { context } = remind(root);
    assert.match(context, /e2e-prune-reminder/);
    assert.match(context, new RegExp(`archive/${ARCHIVED}`));
    assert.ok(context.includes(`node openspec/tooling/bin/e2e-prune.mjs --change archive/${ARCHIVED}`), context);
    assert.match(context, /openspec\/protocols\/e2e\.md §13/);
  });

  test('the archive through the kit wrapper or npx is recognised too', () => {
    for (const command of [`node openspec/tooling/bin/openspec.mjs archive ${NAME} --yes`, `npx @fission-ai/openspec archive ${NAME} -y`, `cd . && openspec archive "${NAME}" --yes`]) {
      const root = project(WITH_E2E);
      archiveFolder(root);
      assert.match(remind(root, command).context, new RegExp(`archive/${ARCHIVED}`), command);
    }
  });

  test('with several archived folders of the same name, the newest one is named', () => {
    const root = project(WITH_E2E);
    write(root, `${A(`2026-01-05-${NAME}`)}/e2e.md`, WITH_E2E);
    write(root, `${A(`2026-01-05-${NAME}`)}/.openspec.yaml`, 'schema: clarify\n');
    archiveFolder(root);
    const { context } = remind(root);
    assert.ok(context.includes(`--change archive/${ARCHIVED}`), context);
    assert.ok(!context.includes('2026-01-05'), context);
  });

  test('changes no file and never blocks', () => {
    const root = project(WITH_E2E);
    archiveFolder(root);
    const before = snapshot(root);
    const r = hook('e2e-prune-reminder.mjs', root, { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: `openspec archive ${NAME} --yes` } });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).hookSpecificOutput.hookEventName, 'PostToolUse');
    assert.ok(!('decision' in JSON.parse(r.stdout)), r.stdout);
    assert.deepEqual(snapshot(root), before);
  });
});

describe('e2e-prune-reminder: no reminder', () => {
  // @scenario e2e/pruning :: Archive of a change without E2E
  test('the archived change skipped E2E', () => {
    const root = project(SKIPPED);
    archiveFolder(root);
    assert.equal(remind(root).context, '');
  });

  test('the archived change has no e2e.md, or an e2e.md without a test folder', () => {
    const none = project(null);
    archiveFolder(none);
    assert.equal(remind(none).context, '');
    const noFolder = project('# E2E Stage\n\nMode: real backend\nTests: —\n');
    archiveFolder(noFolder);
    assert.equal(remind(noFolder).context, '');
  });

  // @scenario e2e/pruning :: Failed archive
  test('the archive gate blocked the archive: the active folder stays, no reminder and no file changed', () => {
    const root = project(WITH_E2E, { tasksDone: false });
    // an older archive of the same name must not be taken for this one
    write(root, `${A(`2026-01-05-${NAME}`)}/e2e.md`, WITH_E2E);
    write(root, `${A(`2026-01-05-${NAME}`)}/.openspec.yaml`, 'schema: clarify\n');
    const gate = hook('archive-gate.mjs', root, { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: `openspec archive ${NAME} --yes` } });
    assert.equal(gate.code, 2, gate.stderr);
    assert.match(gate.stderr, /cannot be archived yet/);
    const before = snapshot(root);
    const { context, stderr } = remind(root);
    assert.equal(context, '');
    assert.equal(stderr, '');
    assert.deepEqual(snapshot(root), before);
  });

  test('other Bash commands, other tools and an archive without a name', () => {
    const root = project(WITH_E2E);
    archiveFolder(root);
    assert.equal(remind(root, 'ls openspec/changes/archive').context, '');
    assert.equal(remind(root, 'openspec archive --yes').context, '');
    const r = hook('e2e-prune-reminder.mjs', root, { hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: join(root, 'x.md'), content: '' } });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, '');
  });

  test('a change of a schema that is not the kit\'s gets no reminder', () => {
    const root = project(WITH_E2E);
    writeFileSync(join(root, ACTIVE, '.openspec.yaml'), 'schema: spec-driven\n');
    archiveFolder(root);
    assert.equal(remind(root).context, '');
  });
});

describe('archiveTargets in lib/project.mjs', () => {
  test('finds the change names of archive calls', () => {
    assert.deepEqual(archiveTargets(`openspec archive ${NAME} --yes`), [NAME]);
    assert.deepEqual(archiveTargets('openspec archive --yes'), ['']);
    assert.deepEqual(archiveTargets('openspec list'), []);
  });
});

describe('doctor: the reminder hook', () => {
  test('the settings fragment registers the hook under PostToolUse with matcher Bash', () => {
    const fragment = JSON.parse(readFileSync(join(REPO, 'kit', 'claude-settings.fragment.json'), 'utf8'));
    const group = fragment.hooks.PostToolUse.find((g) => g.hooks.some((h) => h.command.includes('openspec/tooling/hooks/e2e-prune-reminder.mjs')));
    assert.ok(group, 'e2e-prune-reminder is not under PostToolUse');
    assert.equal(group.matcher, 'Bash');
  });

  test('reports the hook missing from .claude/settings.json', async () => {
    const root = mkdtempSync(join(tmpdir(), 'sdd-kit-doctor-prune-'));
    await install({ target: root, skipOpenspec: true, yes: true, json: true });
    assert.equal(doctor(root).find((i) => i.check === 'hooks').level, 'ok');
    const file = join(root, '.claude', 'settings.json');
    const settings = JSON.parse(readFileSync(file, 'utf8'));
    settings.hooks.PostToolUse = settings.hooks.PostToolUse.filter((g) => !JSON.stringify(g).includes('e2e-prune-reminder'));
    writeFileSync(file, JSON.stringify(settings, null, 2) + '\n');
    const hooks = doctor(root).find((i) => i.check === 'hooks');
    assert.equal(hooks.level, 'error');
    assert.match(hooks.message, /e2e-prune-reminder/);
    assert.doesNotMatch(hooks.message, /artifact-feedback/);
  });
});
