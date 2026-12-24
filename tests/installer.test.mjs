// Installer tests: install into a pilot-shaped project, re-run, update with a newer kit, local edits,
// conflicts, dry run, uninstall. One suite runs the real pinned OpenSpec CLI.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, readdirSync, rmSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { install, status, uninstall } from '../installer/sdd-kit.mjs';
import { doctor, formatDoctor } from '../kit/openspec/tooling/bin/doctor.mjs';
import { patchGitignore, unpatchGitignore } from '../installer/lib/gitignore.mjs';
import { upsertKitBlock, removeKitBlock, kitBlock } from '../installer/lib/config-edit.mjs';
import { parseYaml } from '../kit/openspec/tooling/lib/yaml.mjs';
import { cliSkipReason, openspecJson } from './helpers/openspec.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const PILOT = join(REPO, 'fixtures', 'projects', 'pilot-like');
const FRAGMENT = join(REPO, 'kit', 'config-fragment.yaml');

/** Pilot-shaped project under git, with the files a real checkout has but the fixture cannot carry. */
function pilot() {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-install-'));
  cpSync(PILOT, root, { recursive: true });
  renameSync(join(root, 'gitignore.txt'), join(root, '.gitignore'));
  mkdirSync(join(root, '.claude', 'tdd-guard', 'data'), { recursive: true });
  writeFileSync(join(root, '.claude', 'tdd-guard', 'data', 'test.json'), '{}');
  writeFileSync(join(root, '.claude', 'settings.local.json'), '{"enabledPlugins":{"tdd-guard@tdd-guard":true}}\n');
  execFileSync('git', ['init', '-q'], { cwd: root });
  return root;
}
const read = (root, f) => readFileSync(join(root, f), 'utf8');
const opts = (root, extra = {}) => ({ target: root, skipOpenspec: true, yes: true, json: true, ...extra });
const ignored = (root, f) => spawnSync('git', ['check-ignore', '-q', f], { cwd: root }).status === 0;
/** Snapshot of every file under a dir (relative path → content). */
function snapshot(root) {
  const out = {};
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === '.git') continue;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[p.slice(root.length + 1)] = readFileSync(p, 'utf8');
    }
  };
  walk(root);
  return out;
}

describe('install into a pilot-shaped project', () => {
  test('copies the kit, edits config/settings/.gitignore and self-checks clean', async () => {
    const root = pilot();
    const before = { config: read(root, 'openspec/config.yaml'), settings: JSON.parse(read(root, '.claude/settings.json')) };
    const r = await install(opts(root, { questionsLanguage: 'Russian' }));
    assert.ok(r.files.length > 30 && r.files.every((f) => f.op === 'create'));
    assert.equal(r.lint.ok, true, JSON.stringify(r.lint.findings));
    assert.ok(existsSync(join(root, 'openspec/protocols/questions.md')));
    assert.ok(existsSync(join(root, 'openspec/tooling/kit-manifest.json')));

    // config: the pilot's context and comments are kept, the kit block is appended inside context
    const cfg = read(root, 'openspec/config.yaml');
    const { value } = parseYaml(cfg);
    assert.equal(value.schema, 'clarify');
    assert.ok(value.context.startsWith(parseYaml(before.config).value.context.trimEnd()));
    assert.match(value.context, /# >>> sdd-kit >>>[\s\S]*Questions language: Russian[\s\S]*# <<< sdd-kit <<</);
    assert.ok(cfg.includes('# Per-operation guidance (optional)'), 'commented examples survive');

    // settings: pilot hooks first and untouched, kit hooks added
    const s = JSON.parse(read(root, '.claude/settings.json'));
    assert.deepEqual(s.hooks.PreToolUse.slice(0, 2), before.settings.hooks.PreToolUse);
    assert.match(JSON.stringify(s.hooks), /answers-gate\.mjs/);
    assert.equal(read(root, '.claude/settings.local.json'), '{"enabledPlugins":{"tdd-guard@tdd-guard":true}}\n');

    // .gitignore (D6), checked with git itself
    for (const f of ['openspec/config.yaml', 'openspec/protocols/questions.md', 'openspec/changes/legacy-change/proposal.md', '.claude/settings.json', '.claude/skills/openspec-apply-change/SKILL.md', '.claude/commands/opsx/propose.md']) {
      assert.equal(ignored(root, f), false, `${f} must be versioned`);
    }
    for (const f of ['.claude/settings.local.json', '.claude/tdd-guard/data/test.json', '.claude/skills/django-tdd/SKILL.md', '.claude/worktrees/x', 'graphify-out/graph.json', '.venv/x']) {
      assert.equal(ignored(root, f), true, `${f} must stay ignored`);
    }

    // the in-flight change keeps its schema (D11)
    assert.match(read(root, 'openspec/changes/legacy-change/.openspec.yaml'), /schema: spec-driven/);
  });

  test('re-running changes nothing, byte for byte', async () => {
    const root = pilot();
    await install(opts(root, { questionsLanguage: 'Russian' }));
    const snap = snapshot(root);
    const r = await install(opts(root));
    assert.ok(r.files.every((f) => f.op === 'unchanged'));
    assert.deepEqual(r.actions.map((a) => a.op), ['unchanged', 'unchanged', 'unchanged', 'unchanged']);
    assert.equal(r.questionsLanguage, 'Russian', 'the language is kept without the flag');
    assert.deepEqual(snapshot(root), snap);
  });

  test('dry run writes nothing', async () => {
    const root = pilot();
    const snap = snapshot(root);
    const r = await install(opts(root, { dryRun: true }));
    assert.ok(r.plan.files.length > 30);
    assert.equal(r.plan.config, 'update');
    assert.deepEqual(snapshot(root), snap);
  });

  test('--keep-default-schema leaves spec-driven as the default', async () => {
    const root = pilot();
    await install(opts(root, { keepDefaultSchema: true }));
    assert.equal(parseYaml(read(root, 'openspec/config.yaml')).value.schema, 'spec-driven');
  });

  test('refuses to touch anything when .claude/settings.json is invalid', async () => {
    const root = pilot();
    writeFileSync(join(root, '.claude/settings.json'), '{ broken');
    const snap = snapshot(root);
    await assert.rejects(install(opts(root)), /settings\.json is not valid JSON/);
    assert.deepEqual(snapshot(root), snap);
  });

  test('refuses a folded context it cannot edit safely', async () => {
    const root = pilot();
    writeFileSync(join(root, 'openspec/config.yaml'), 'schema: spec-driven\ncontext: >\n  folded text\n');
    await assert.rejects(install(opts(root)), /must be a literal block scalar/);
  });

  test('works in a project with no openspec/ and no .claude/ at all', async () => {
    const root = mkdtempSync(join(tmpdir(), 'sdd-kit-empty-'));
    const r = await install(opts(root));
    assert.equal(r.lint.ok, true, JSON.stringify(r.lint.findings));
    assert.equal(parseYaml(read(root, 'openspec/config.yaml')).value.schema, 'clarify');
    assert.ok(JSON.parse(read(root, '.claude/settings.json')).hooks.SessionStart);
  });
});

describe('updating to a newer kit', () => {
  /** A copy of the kit with one protocol changed (= a new kit release). */
  function newerKit() {
    const kit = mkdtempSync(join(tmpdir(), 'sdd-kit-src-'));
    cpSync(join(REPO, 'kit'), kit, { recursive: true });
    const p = join(kit, 'openspec/protocols/grounding.md');
    writeFileSync(p, readFileSync(p, 'utf8') + '\n<!-- new in 0.2.0 -->\n');
    const q = join(kit, 'openspec/protocols/testing.md');
    writeFileSync(q, readFileSync(q, 'utf8') + '\n<!-- new in 0.2.0 -->\n');
    return kit;
  }

  test('unedited kit files are updated, locally edited ones are kept and reported', async () => {
    const root = pilot();
    await install(opts(root));
    writeFileSync(join(root, 'openspec/protocols/testing.md'), read(root, 'openspec/protocols/testing.md') + '\nTeam note.\n');
    const r = await install(opts(root, { kitDir: newerKit() }));
    const op = (rel) => r.files.find((f) => f.rel === rel).op;
    assert.equal(op('openspec/protocols/grounding.md'), 'update');
    assert.equal(op('openspec/protocols/testing.md'), 'conflict-modified');
    assert.match(read(root, 'openspec/protocols/grounding.md'), /new in 0\.2\.0/);
    assert.match(read(root, 'openspec/protocols/testing.md'), /Team note\./);
    assert.doesNotMatch(read(root, 'openspec/protocols/testing.md'), /new in 0\.2\.0/);
    // the conflict stays a conflict on the next run (the manifest keeps the old kit hash)
    const again = await install(opts(root, { kitDir: newerKit() }));
    assert.equal(again.files.find((f) => f.rel === 'openspec/protocols/testing.md').op, 'conflict-modified');
  });

  test('--force replaces an edited file and keeps a backup', async () => {
    const root = pilot();
    await install(opts(root));
    writeFileSync(join(root, 'openspec/protocols/testing.md'), 'mine\n');
    const r = await install(opts(root, { force: true }));
    assert.equal(r.files.find((f) => f.rel === 'openspec/protocols/testing.md').op, 'overwrite');
    assert.equal(read(root, 'openspec/protocols/testing.md.sdd-kit-backup'), 'mine\n');
    assert.equal(read(root, 'openspec/protocols/testing.md'), read(REPO, 'kit/openspec/protocols/testing.md'));
  });

  test('a pre-existing project file at a kit path is never overwritten', async () => {
    const root = pilot();
    mkdirSync(join(root, 'openspec/protocols'), { recursive: true });
    writeFileSync(join(root, 'openspec/protocols/questions.md'), 'our own questions guide\n');
    const r = await install(opts(root));
    assert.equal(r.files.find((f) => f.rel === 'openspec/protocols/questions.md').op, 'conflict-foreign');
    assert.equal(read(root, 'openspec/protocols/questions.md'), 'our own questions guide\n');
  });

  test('a deleted kit file is restored; a file dropped from the kit is removed when unedited', async () => {
    const root = pilot();
    await install(opts(root));
    rmSync(join(root, 'openspec/protocols/grounding.md'));
    const kit = mkdtempSync(join(tmpdir(), 'sdd-kit-src-'));
    cpSync(join(REPO, 'kit'), kit, { recursive: true });
    rmSync(join(kit, 'openspec/tooling/hooks/artifact-feedback.mjs'));
    const r = await install(opts(root, { kitDir: kit }));
    assert.equal(r.files.find((f) => f.rel === 'openspec/protocols/grounding.md').op, 'restore');
    assert.equal(r.files.find((f) => f.rel === 'openspec/tooling/hooks/artifact-feedback.mjs').op, 'delete');
    assert.ok(!existsSync(join(root, 'openspec/tooling/hooks/artifact-feedback.mjs')));
  });
});

describe('status and uninstall', () => {
  test('status reports edited files', async () => {
    const root = pilot();
    assert.equal(status({ target: root }).installed, false);
    await install(opts(root));
    writeFileSync(join(root, 'openspec/protocols/questions.md'), 'x');
    const s = status({ target: root });
    assert.equal(s.installed, true);
    assert.deepEqual(s.files, [{ rel: 'openspec/protocols/questions.md', state: 'modified' }]);
    assert.equal(s.hooks, true);
    assert.equal(s.defaultSchema, 'clarify');
  });

  test('uninstall restores config, settings and .gitignore and keeps edited files', async () => {
    const root = pilot();
    const original = snapshot(root);
    await install(opts(root));
    writeFileSync(join(root, 'openspec/protocols/testing.md'), 'team version\n');
    const r = uninstall({ target: root });
    assert.deepEqual(r.kept, ['openspec/protocols/testing.md']);
    const after = snapshot(root);
    delete after['openspec/protocols/testing.md'];
    assert.deepEqual(after, original);
  });

  test('uninstall refuses while changes use kit schemas, unless --force', async () => {
    const root = pilot();
    await install(opts(root));
    mkdirSync(join(root, 'openspec/changes/new-feature'));
    writeFileSync(join(root, 'openspec/changes/new-feature/.openspec.yaml'), 'schema: clarify\n');
    assert.throws(() => uninstall({ target: root }), /active changes still use kit schemas: new-feature/);
    assert.ok(uninstall({ target: root, force: true }).removed.length > 30);
  });

  test('uninstall --dry-run writes nothing', async () => {
    const root = pilot();
    await install(opts(root));
    const snap = snapshot(root);
    uninstall({ target: root, dryRun: true });
    assert.deepEqual(snapshot(root), snap);
  });
});

describe('module import', () => {
  test('importing the installer with a non-file argv[1] does not throw (regression)', () => {
    const r = spawnSync('node', ['-e', `import(${JSON.stringify(join(REPO, 'installer/sdd-kit.mjs'))}).then(() => console.log('ok'))`, '/does/not/exist.yml'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /ok/);
  });
});

describe('text editing helpers', () => {
  const block = kitBlock(FRAGMENT, 'English');

  test('gitignore patch/unpatch round-trips; projects that never ignored .claude get no .claude/*', () => {
    const original = 'node_modules/\n.claude/\n/openspec\n';
    const patched = patchGitignore(original);
    assert.match(patched, /# sdd-kit disabled: \.claude\//);
    assert.match(patched, /^\.claude\/\*$/m);
    assert.equal(patchGitignore(patched), patched, 'idempotent');
    assert.equal(unpatchGitignore(patched), original);
    const plain = patchGitignore('node_modules/\n');
    assert.doesNotMatch(plain, /^\.claude\/\*$/m);
    assert.match(plain, /^\.claude\/settings\.local\.json$/m);
    assert.match(patchGitignore(null), /# >>> sdd-kit >>>/);
  });

  test('config block: insert into context, replace on re-run, remove', () => {
    const cfg = 'schema: spec-driven\n# comment\ncontext: |\n    Deep indent line.\n\n    Second paragraph.\n# trailing comment\nrules:\n  proposal:\n    - x\n';
    const once = upsertKitBlock(cfg, block);
    const v = parseYaml(once).value;
    assert.match(v.context, /^Deep indent line\.\n\nSecond paragraph\.\n# >>> sdd-kit >>>/);
    assert.deepEqual(v.rules, { proposal: ['x'] });
    assert.equal(upsertKitBlock(once, block), once);
    const ru = upsertKitBlock(once, kitBlock(FRAGMENT, 'Russian'));
    assert.match(parseYaml(ru).value.context, /Questions language: Russian/);
    assert.equal(removeKitBlock(once), cfg);
  });

  test('config block: no context yet', () => {
    const out = upsertKitBlock('schema: spec-driven\n', block);
    assert.match(parseYaml(out).value.context, /^# >>> sdd-kit >>>/);
  });
});

describe('install with the real OpenSpec CLI', { skip: cliSkipReason() }, () => {
  /** Runs `fn` with HOME and XDG_CONFIG_HOME pointed at fresh folders: the CLI the installer starts sees no developer files. */
  async function isolatedHome(fn) {
    const home = mkdtempSync(join(tmpdir(), 'sdd-kit-home-'));
    const xdg = mkdtempSync(join(tmpdir(), 'sdd-kit-xdg-'));
    const keys = ['HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME'];
    const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
    process.env.HOME = home;
    process.env.XDG_CONFIG_HOME = xdg;
    delete process.env.XDG_DATA_HOME;
    try {
      return await fn({ home, xdg });
    } finally {
      for (const k of keys) {
        if (saved[k] === undefined) delete process.env[k];
        else process.env[k] = saved[k];
      }
    }
  }

  test('new project: init + kit profile skills in the project; the developer’s global config is untouched', async () => {
    const root = mkdtempSync(join(tmpdir(), 'sdd-kit-real-'));
    await isolatedHome(async ({ home, xdg }) => {
      const r = await install({ target: root, yes: true, json: true });
      assert.equal(r.lint.ok, true, JSON.stringify(r.lint.findings));
      const skills = readdirSync(join(root, '.claude/skills'));
      for (const name of ['openspec-continue-change', 'openspec-new-change', 'openspec-verify-change', 'openspec']) {
        assert.ok(skills.includes(name), `.claude/skills/${name}`);
        assert.ok(lstatSync(join(root, '.claude/skills', name)).isSymbolicLink(), `.claude/skills/${name} is a link`);
        assert.ok(existsSync(join(root, '.agents/skills', name, 'SKILL.md')), `.agents/skills/${name}/SKILL.md`);
      }
      assert.ok(!skills.includes('openspec-propose'), 'propose is not part of the kit profile');
      assert.match(read(root, 'openspec/config.yaml'), /^skillsScope: project\b/m);
      assert.deepEqual(readdirSync(xdg), [], 'nothing written to the global config dir');
      assert.ok(!existsSync(join(home, '.agents')) && !existsSync(join(home, '.claude')), 'no skills in the home folder');
      assert.deepEqual(JSON.parse(read(root, 'openspec/tooling/xdg/openspec/config.json')), JSON.parse(read(REPO, 'kit/openspec/tooling/xdg/openspec/config.json')));
    });
  });

  test('pilot-shaped project: openspec update switches skills to the kit profile', async () => {
    const root = pilot();
    await isolatedHome(async () => {
      // real generated skills instead of the fixture stubs
      execFileSync(process.env.OPENSPEC_BIN || 'openspec', ['init', '--scope', 'project', '--tools', 'claude', '--no-animation', '--profile', 'core'], { cwd: root, env: { ...process.env, XDG_CONFIG_HOME: mkdtempSync(join(tmpdir(), 'x-')), OPENSPEC_TELEMETRY: '0' }, stdio: 'ignore' });
      assert.ok(existsSync(join(root, '.claude/skills/openspec-propose')));
      const r = await install({ target: root, yes: true, json: true });
      assert.equal(r.lint.ok, true, JSON.stringify(r.lint.findings));
      assert.ok(!existsSync(join(root, '.claude/skills/openspec-propose')));
      assert.ok(existsSync(join(root, '.claude/skills/openspec-continue-change')));
      assert.ok(existsSync(join(root, '.claude/skills/django-tdd/SKILL.md')), 'project skills are untouched');
    });
  });
});

describe('skillsScope in openspec/config.yaml', () => {
  test('install adds the marked skillsScope line, update keeps it, uninstall removes it', async () => {
    const root = pilot();
    await install(opts(root));
    const cfg = read(root, 'openspec/config.yaml');
    assert.equal(parseYaml(cfg).value.skillsScope, 'project');
    assert.equal(cfg.match(/^skillsScope:/gm).length, 1);
    await install(opts(root));
    assert.equal(read(root, 'openspec/config.yaml'), cfg, 'update keeps the line as it is');
    uninstall({ target: root });
    assert.equal(parseYaml(read(root, 'openspec/config.yaml')).value.skillsScope, undefined);
  });

  test('a skillsScope: project the team wrote is kept by install and uninstall', async () => {
    const root = pilot();
    writeFileSync(join(root, 'openspec/config.yaml'), read(root, 'openspec/config.yaml').replace(/^schema: spec-driven$/m, 'schema: spec-driven\nskillsScope: project'));
    await install(opts(root));
    assert.equal(read(root, 'openspec/config.yaml').match(/^skillsScope:.*$/gm).join('|'), 'skillsScope: project');
    uninstall({ target: root });
    assert.match(read(root, 'openspec/config.yaml'), /^skillsScope: project$/m);
  });

  test('another skillsScope value is replaced by project, with a warning', async () => {
    const root = pilot();
    writeFileSync(join(root, 'openspec/config.yaml'), read(root, 'openspec/config.yaml').replace(/^schema: spec-driven$/m, 'schema: spec-driven\nskillsScope: global'));
    const r = await install(opts(root));
    assert.equal(parseYaml(read(root, 'openspec/config.yaml')).value.skillsScope, 'project');
    assert.ok(r.warnings.some((w) => /skillsScope "global"/.test(w)), JSON.stringify(r.warnings));
  });
});

describe('UI sources after install', () => {
  test('the UI protocol, check and parser are installed, tracked and removed again; the check is allowed', async () => {
    const UI_FILES = ['openspec/protocols/ui-inventory.md', 'openspec/tooling/checks/check-ui.mjs', 'openspec/tooling/lib/ui-inventory.mjs'];
    const root = pilot();
    await install(opts(root));
    const manifest = JSON.parse(read(root, 'openspec/tooling/kit-manifest.json'));
    for (const f of UI_FILES) {
      assert.ok(existsSync(join(root, f)), `${f} is installed`);
      assert.ok(f in manifest.files, `${f} is tracked by the manifest`);
    }
    const settings = JSON.parse(read(root, '.claude/settings.json'));
    assert.ok(settings.permissions.allow.includes('Bash(node openspec/tooling/checks/check-ui.mjs *)'));
    for (const p of ['Bash(sha256sum openspec/changes/*)', 'Bash(shasum -a 256 openspec/changes/*)']) assert.ok(settings.permissions.allow.includes(p), `${p} lets the AI compute fingerprints without a prompt`);
    assert.match(read(root, 'openspec/config.yaml'), /sources\/ui\/[\s\S]*openspec\/protocols\/ui-inventory\.md/);
    uninstall({ target: root });
    for (const f of UI_FILES) assert.equal(existsSync(join(root, f)), false, `${f} is removed by uninstall`);
  });
});

describe('E2E stage after install', () => {
  test('the E2E protocol, runner, check and libraries are installed, tracked and removed again; runner and check are allowed', async () => {
    const E2E_FILES = [
      'openspec/protocols/e2e.md',
      'openspec/tooling/bin/e2e-run.mjs',
      'openspec/tooling/checks/check-e2e.mjs',
      'openspec/tooling/lib/e2e-record.mjs',
      'openspec/tooling/lib/e2e-runs.mjs',
    ];
    const root = pilot();
    await install(opts(root));
    const manifest = JSON.parse(read(root, 'openspec/tooling/kit-manifest.json'));
    for (const f of E2E_FILES) {
      assert.ok(existsSync(join(root, f)), `${f} is installed`);
      assert.ok(f in manifest.files, `${f} is tracked by the manifest`);
    }
    const settings = JSON.parse(read(root, '.claude/settings.json'));
    for (const p of ['Bash(node openspec/tooling/bin/e2e-run.mjs *)', 'Bash(node openspec/tooling/checks/check-e2e.mjs *)']) {
      assert.ok(settings.permissions.allow.includes(p), `${p} is allowed`);
    }
    assert.match(read(root, 'openspec/config.yaml'), /E2E[^\n]*openspec\/protocols\/e2e\.md/);
    uninstall({ target: root });
    for (const f of E2E_FILES) assert.equal(existsSync(join(root, f)), false, `${f} is removed by uninstall`);
    const after = existsSync(join(root, '.claude/settings.json')) ? JSON.parse(read(root, '.claude/settings.json')) : {};
    assert.ok(!(after.permissions?.allow || []).some((p) => /e2e/.test(p)), 'uninstall removes the E2E permissions');
  });
});

describe('the review run-limit hook after an update', () => {
  test('an update from a kit where the run-limit hook had another name deletes the old file and registers review-run-limit', async () => {
    const root = pilot();
    const oldKit = mkdtempSync(join(tmpdir(), 'sdd-kit-old-src-'));
    cpSync(join(REPO, 'kit'), oldKit, { recursive: true });
    const hooks = join(oldKit, 'openspec/tooling/hooks');
    renameSync(join(hooks, 'review-run-limit.mjs'), join(hooks, 'old-run-limit.mjs'));
    const fragment = join(oldKit, 'claude-settings.fragment.json');
    writeFileSync(fragment, readFileSync(fragment, 'utf8').replaceAll('hooks/review-run-limit.mjs', 'hooks/old-run-limit.mjs'));
    await install(opts(root, { kitDir: oldKit }));
    assert.ok(existsSync(join(root, 'openspec/tooling/hooks/old-run-limit.mjs')));
    assert.match(read(root, '.claude/settings.json'), /hooks\/old-run-limit\.mjs/);

    const r = await install(opts(root));
    assert.equal(r.files.find((f) => f.rel === 'openspec/tooling/hooks/old-run-limit.mjs')?.op, 'delete');
    assert.ok(!existsSync(join(root, 'openspec/tooling/hooks/old-run-limit.mjs')), 'the old hook file is deleted');
    assert.ok(existsSync(join(root, 'openspec/tooling/hooks/review-run-limit.mjs')));
    const settings = read(root, '.claude/settings.json');
    assert.doesNotMatch(settings, /old-run-limit/, 'the old hook entry is replaced');
    assert.equal((settings.match(/hooks\/review-run-limit\.mjs/g) || []).length, 1, 'the new hook is registered once');
  });
});

describe('kit schemas and starter hooks after install', { skip: cliSkipReason() }, () => {
  const STARTER_FILES = [
    'openspec/tooling/hooks/schema-starter.mjs',
    'openspec/tooling/hooks/review-run-limit.mjs',
  ];
  const REMOVED_FILES = [
    '.claude/agents/test-cases-reviewer.md',
    'openspec/protocols/test-cases.md',
    'openspec/protocols/review-test-cases.md',
    'openspec/tooling/checks/check-test-cases.mjs',
    'openspec/tooling/lib/test-cases.mjs',
    'openspec/schemas/clarify-ai-qa',
    'openspec/schemas/clarify-qa',
  ];
  const hookGroup = (settings, hook) => settings.hooks.PreToolUse.find((g) => g.hooks.some((h) => h.command.includes(`openspec/tooling/hooks/${hook}.mjs`)));

  test('the real CLI lists clarify and lean and no removed schema; the starter hooks are installed, registered and removed again', async () => {
    const root = pilot();
    const r = await install(opts(root));
    assert.equal(r.lint.ok, true, JSON.stringify(r.lint.findings));

    const names = openspecJson(root, ['schemas']).map((s) => s.name);
    for (const s of ['clarify', 'lean']) assert.ok(names.includes(s), `${s} missing in ${names.join(', ')}`);
    for (const s of ['clarify-ai-qa', 'clarify-qa']) assert.ok(!names.includes(s), `${s} is still listed`);

    const manifest = JSON.parse(read(root, 'openspec/tooling/kit-manifest.json'));
    for (const f of STARTER_FILES) {
      assert.ok(existsSync(join(root, f)), `${f} is installed`);
      assert.ok(f in manifest.files, `${f} is tracked by the manifest`);
    }
    for (const f of REMOVED_FILES) {
      assert.equal(existsSync(join(root, f)), false, `${f} is not installed`);
      assert.ok(!Object.keys(manifest.files).some((k) => k === f || k.startsWith(`${f}/`)), `${f} is not in the manifest`);
    }
    const settings = JSON.parse(read(root, '.claude/settings.json'));
    assert.equal(hookGroup(settings, 'schema-starter')?.matcher, 'Bash');
    assert.equal(hookGroup(settings, 'review-run-limit')?.matcher, 'Agent|Task');
    assert.ok(!settings.permissions.allow.some((a) => a.includes('check-test-cases')), 'no permission for the removed check');
    assert.deepEqual(status({ target: root }).files, [], 'status: every kit file is present and unedited');

    // update from a kit without the hooks: the files, manifest entries and hook groups come back
    const old = { ...settings, hooks: { ...settings.hooks, PreToolUse: settings.hooks.PreToolUse.filter((g) => !/schema-starter|review-run-limit/.test(JSON.stringify(g))) } };
    writeFileSync(join(root, '.claude/settings.json'), JSON.stringify(old, null, 2) + '\n');
    for (const f of STARTER_FILES) {
      rmSync(join(root, f));
      delete manifest.files[f];
    }
    writeFileSync(join(root, 'openspec/tooling/kit-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    await install(opts(root));
    const updated = JSON.parse(read(root, '.claude/settings.json'));
    assert.ok(hookGroup(updated, 'schema-starter') && hookGroup(updated, 'review-run-limit'), 'update registers both hooks');
    const manifest2 = JSON.parse(read(root, 'openspec/tooling/kit-manifest.json'));
    for (const f of STARTER_FILES) assert.ok(existsSync(join(root, f)) && f in manifest2.files, `${f} is restored by update`);

    uninstall({ target: root });
    for (const f of STARTER_FILES) assert.equal(existsSync(join(root, f)), false, `${f} is removed by uninstall`);
    const after = read(root, '.claude/settings.json');
    assert.doesNotMatch(after, /schema-starter|review-run-limit|check-test-cases/);
  });
});

describe('autonomous apply after install', () => {
  test('the apply protocol, the start check, the report check and the command guard are installed, registered and allowed', async () => {
    const root = pilot();
    const r = await install(opts(root));
    assert.equal(r.lint.ok, true, JSON.stringify(r.lint.findings));
    const manifest = JSON.parse(read(root, 'openspec/tooling/kit-manifest.json'));
    for (const f of ['openspec/protocols/apply.md', 'openspec/tooling/bin/start-check.mjs', 'openspec/tooling/checks/check-apply-report.mjs', 'openspec/tooling/hooks/boundary-guard.mjs', 'openspec/tooling/lib/apply-report.mjs', 'openspec/tooling/lib/start-check.mjs']) {
      assert.ok(existsSync(join(root, f)), `${f} is installed`);
      assert.ok(f in manifest.files, `${f} is tracked by the manifest`);
    }
    assert.ok(!existsSync(join(root, 'openspec/project-tools')), 'the project tool list is a project file, not installed');
    const settings = JSON.parse(read(root, '.claude/settings.json'));
    const guard = settings.hooks.PreToolUse.find((g) => g.hooks.some((h) => h.command.includes('openspec/tooling/hooks/boundary-guard.mjs')));
    assert.equal(guard?.matcher, 'Bash');
    for (const p of ['Bash(node openspec/tooling/bin/start-check.mjs *)', 'Bash(node openspec/tooling/checks/check-apply-report.mjs *)']) assert.ok(settings.permissions.allow.includes(p), p);
    assert.ok(r.doctor.some((i) => i.check === 'hooks' && i.level === 'ok'), JSON.stringify(r.doctor));
  });
});

describe('automatic continuation of planning after install', () => {
  const FILES = ['openspec/tooling/hooks/planning-continue.mjs', 'openspec/tooling/hooks/planning-prompt.mjs', 'openspec/tooling/bin/planning.mjs', 'openspec/tooling/lib/session-state.mjs'];
  const kitGroups = (settings, event) => (settings.hooks?.[event] || []).filter((g) => (g.hooks || []).some((h) => /openspec\/tooling\/hooks\//.test(h.command || '')));

  test('the Stop and UserPromptSubmit hooks and planning.mjs are installed, registered, allowed and removed again', async () => {
    const root = pilot();
    const r = await install(opts(root));
    assert.equal(r.lint.ok, true, JSON.stringify(r.lint.findings));
    const manifest = JSON.parse(read(root, 'openspec/tooling/kit-manifest.json'));
    for (const f of FILES) {
      assert.ok(existsSync(join(root, f)), `${f} is installed`);
      assert.ok(f in manifest.files, `${f} is tracked by the manifest`);
    }
    const settings = JSON.parse(read(root, '.claude/settings.json'));
    assert.match(JSON.stringify(kitGroups(settings, 'Stop')), /hooks\/planning-continue\.mjs/);
    assert.match(JSON.stringify(kitGroups(settings, 'UserPromptSubmit')), /hooks\/planning-prompt\.mjs/);
    assert.ok(settings.permissions.allow.includes('Bash(node openspec/tooling/bin/planning.mjs *)'));
    await install(opts(root));
    assert.deepEqual(JSON.parse(read(root, '.claude/settings.json')), settings, 'update keeps one registration of each hook');
    uninstall({ target: root });
    for (const f of FILES) assert.equal(existsSync(join(root, f)), false, `${f} is removed by uninstall`);
    const after = existsSync(join(root, '.claude/settings.json')) ? read(root, '.claude/settings.json') : '';
    assert.doesNotMatch(after, /planning-continue|planning-prompt|planning\.mjs/);
  });

  // @scenario workflow/planning-flow :: No notification hook is installed
  test('the installed settings get no kit hook on the Notification event', async () => {
    const root = pilot();
    await install(opts(root));
    const settings = JSON.parse(read(root, '.claude/settings.json'));
    assert.ok(kitGroups(settings, 'Stop').length, 'the kit hooks are installed');
    assert.deepEqual(kitGroups(settings, 'Notification'), []);
    const fragment = JSON.parse(readFileSync(join(REPO, 'kit', 'claude-settings.fragment.json'), 'utf8'));
    assert.equal(fragment.hooks.Notification, undefined, 'the kit fragment has no Notification hook');
  });
});

describe('the project test-commands file and the kit', () => {
  const CONTENT = '# Test commands\n\n- One file: `nosuchtool-sdd test <file>` — 1 min\n- Full suite: `nosuchtool-sdd test` — 12 min\n';

  // @scenario workflow/test-commands :: Update keeps the file
  test('install does not create the file, and an update to a newer kit keeps it unchanged', async () => {
    const root = pilot();
    await install(opts(root));
    assert.ok(!existsSync(join(root, 'openspec/test-commands.md')), 'the test-commands file is a project file, not installed');
    writeFileSync(join(root, 'openspec/test-commands.md'), CONTENT);
    const kit = mkdtempSync(join(tmpdir(), 'sdd-kit-src-'));
    cpSync(join(REPO, 'kit'), kit, { recursive: true });
    const p = join(kit, 'openspec/protocols/testing.md');
    writeFileSync(p, readFileSync(p, 'utf8') + '\n<!-- newer kit -->\n');
    const r = await install(opts(root, { kitDir: kit }));
    assert.ok(!r.files.some((f) => f.rel.includes('test-commands.md')), JSON.stringify(r.files.filter((f) => f.rel.includes('test-commands'))));
    assert.equal(read(root, 'openspec/test-commands.md'), CONTENT);
    const manifest = JSON.parse(read(root, 'openspec/tooling/kit-manifest.json'));
    assert.ok(!('openspec/test-commands.md' in manifest.files), 'the file is not tracked by the manifest');
  });

  // @scenario workflow/test-commands :: Health check ignores the file
  test('the health check says nothing about the file, even when its command is not on the path', async () => {
    const root = pilot();
    await install(opts(root));
    writeFileSync(join(root, 'openspec/test-commands.md'), CONTENT);
    const items = doctor(root);
    const out = JSON.stringify(items) + formatDoctor(items);
    assert.doesNotMatch(out, /test-commands|nosuchtool-sdd/);
    assert.equal(read(root, 'openspec/test-commands.md'), CONTENT);
  });
});

describe('the Hub MCP server in .mcp.json', () => {
  const POSTGRES = { command: 'docker', args: ['run', '-i', '--rm', 'mcp/postgres', 'postgresql://localhost/app'] };
  const SDD_HUB = {
    command: 'node',
    args: ['${CLAUDE_PROJECT_DIR:-.}/openspec/tooling/bin/hub-mcp.mjs'],
    env: {
      SDD_HUB_URL: '${SDD_HUB_URL:-}',
      SDD_HUB_TOKEN: '${SDD_HUB_TOKEN:-}',
      SDD_HUB_CLIENT_LANGUAGE: '${SDD_HUB_CLIENT_LANGUAGE:-}',
    },
  };
  const servers = (root) => JSON.parse(read(root, '.mcp.json')).mcpServers;
  const withPostgres = (root) => writeFileSync(join(root, '.mcp.json'), JSON.stringify({ mcpServers: { postgres: POSTGRES } }, null, 2) + '\n');

  // @scenario hub/tools :: Project with its own MCP servers
  test('install keeps the project server postgres unchanged and adds sdd-hub, with the variables as references', async () => {
    const root = pilot();
    withPostgres(root);
    const r = await install(opts(root));
    assert.deepEqual(servers(root), { postgres: POSTGRES, 'sdd-hub': SDD_HUB });
    assert.deepEqual(r.actions.find((a) => a.step === '.mcp.json'), { step: '.mcp.json', op: 'update' });
    assert.ok(existsSync(join(root, 'openspec/tooling/bin/hub-mcp.mjs')), 'the server is installed');
    assert.equal(ignored(root, '.mcp.json'), false, '.mcp.json is versioned');
    const again = await install(opts(root));
    assert.deepEqual(again.actions.find((a) => a.step === '.mcp.json'), { step: '.mcp.json', op: 'unchanged' });
    assert.equal(status({ target: root }).mcp, true);
  });

  // @scenario hub/tools :: Uninstall
  test('uninstall leaves only postgres in .mcp.json', async () => {
    const root = pilot();
    withPostgres(root);
    await install(opts(root));
    uninstall({ target: root });
    assert.deepEqual(servers(root), { postgres: POSTGRES });
  });

  // @scenario hub/tools :: Update restores a removed entry
  test('an update puts back the sdd-hub entry the developer deleted', async () => {
    const root = pilot();
    withPostgres(root);
    await install(opts(root));
    withPostgres(root);
    assert.equal(status({ target: root }).mcp, false);
    await install(opts(root, { command: 'update' }));
    assert.deepEqual(servers(root), { postgres: POSTGRES, 'sdd-hub': SDD_HUB });
  });

  // @scenario hub/tools :: Entry of a new install
  test('a new install passes the client language to sdd-hub as a reference, next to the address and the token', async () => {
    const root = pilot();
    await install(opts(root));
    assert.deepEqual(servers(root)['sdd-hub'].env, {
      SDD_HUB_URL: '${SDD_HUB_URL:-}',
      SDD_HUB_TOKEN: '${SDD_HUB_TOKEN:-}',
      SDD_HUB_CLIENT_LANGUAGE: '${SDD_HUB_CLIENT_LANGUAGE:-}',
    });
  });

  // @scenario hub/tools :: Update refreshes an older entry
  test('an ordinary update adds the client language to an older sdd-hub entry and keeps postgres', async () => {
    const root = pilot();
    await install(opts(root));
    const older = {
      command: 'node',
      args: ['${CLAUDE_PROJECT_DIR:-.}/openspec/tooling/bin/hub-mcp.mjs'],
      env: { SDD_HUB_URL: '${SDD_HUB_URL:-}', SDD_HUB_TOKEN: '${SDD_HUB_TOKEN:-}' },
    };
    writeFileSync(join(root, '.mcp.json'), JSON.stringify({ mcpServers: { postgres: POSTGRES, 'sdd-hub': older } }, null, 2) + '\n');
    const r = await install(opts(root, { command: 'update' }));
    assert.deepEqual(servers(root), { postgres: POSTGRES, 'sdd-hub': SDD_HUB });
    assert.deepEqual(r.actions.find((a) => a.step === '.mcp.json'), { step: '.mcp.json', op: 'update' });
  });

  // @scenario hub/tools :: Invalid .mcp.json
  test('an .mcp.json that is not valid JSON stops the install, names the file and changes nothing', async () => {
    const root = pilot();
    writeFileSync(join(root, '.mcp.json'), '{ "mcpServers": { broken');
    const snap = snapshot(root);
    await assert.rejects(install(opts(root)), /\.mcp\.json is not valid JSON/);
    assert.deepEqual(snapshot(root), snap);
    const r = spawnSync(process.execPath, [join(REPO, 'installer/sdd-kit.mjs'), 'install', '--yes', '--skip-openspec', '--target', root], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /\.mcp\.json is not valid JSON/);
    assert.deepEqual(snapshot(root), snap);
  });

  test('an .mcp.json whose mcpServers is not an object stops the install', async () => {
    const root = pilot();
    writeFileSync(join(root, '.mcp.json'), '{ "mcpServers": [] }\n');
    const snap = snapshot(root);
    await assert.rejects(install(opts(root)), /\.mcp\.json/);
    assert.deepEqual(snapshot(root), snap);
  });

  // @scenario hub/tools :: Project without .mcp.json
  test('install creates .mcp.json with sdd-hub only, and uninstall removes the file', async () => {
    const root = pilot();
    assert.ok(!existsSync(join(root, '.mcp.json')));
    const r = await install(opts(root));
    assert.deepEqual(servers(root), { 'sdd-hub': SDD_HUB });
    assert.deepEqual(r.actions.find((a) => a.step === '.mcp.json'), { step: '.mcp.json', op: 'create' });
    await install(opts(root));
    const u = uninstall({ target: root });
    assert.ok(!existsSync(join(root, '.mcp.json')), 'the file the kit created is removed');
    assert.deepEqual(u.actions.find((a) => a.step === '.mcp.json'), { step: '.mcp.json', op: 'remove' });
  });

  test('a file the kit created keeps the servers the team added later on uninstall', async () => {
    const root = pilot();
    await install(opts(root));
    const file = JSON.parse(read(root, '.mcp.json'));
    file.mcpServers.postgres = POSTGRES;
    writeFileSync(join(root, '.mcp.json'), JSON.stringify(file, null, 2) + '\n');
    uninstall({ target: root });
    assert.deepEqual(servers(root), { postgres: POSTGRES });
  });

  test('a file the project had keeps an empty server list on uninstall', async () => {
    const root = pilot();
    writeFileSync(join(root, '.mcp.json'), '{ "mcpServers": {} }\n');
    await install(opts(root));
    uninstall({ target: root });
    assert.deepEqual(servers(root), {});
  });

  test('a dry run reports the .mcp.json plan and writes nothing', async () => {
    const root = pilot();
    const snap = snapshot(root);
    const r = await install(opts(root, { dryRun: true }));
    assert.equal(r.plan.mcp, 'create');
    assert.deepEqual(snapshot(root), snap);
  });
});

describe('update stops on open changes of a removed schema', () => {
  /** A copy of the kit that says it is the given version. */
  function kitAt(version) {
    const kit = mkdtempSync(join(tmpdir(), 'sdd-kit-src-'));
    cpSync(join(REPO, 'kit'), kit, { recursive: true });
    const p = join(kit, 'openspec/tooling/kit.json');
    writeFileSync(p, JSON.stringify({ ...JSON.parse(readFileSync(p, 'utf8')), kitVersion: version }, null, 2) + '\n');
    return kit;
  }
  /** A pilot-shaped project with kit 0.11.0 installed. */
  async function projectAt0110() {
    const root = pilot();
    await install(opts(root, { kitDir: kitAt('0.11.0') }));
    return root;
  }
  function addChange(root, path, yaml, files = {}) {
    const dir = join(root, 'openspec/changes', path);
    mkdirSync(dir, { recursive: true });
    if (yaml !== null) writeFileSync(join(dir, '.openspec.yaml'), yaml);
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  }
  const kitVersion = (root) => JSON.parse(read(root, 'openspec/tooling/kit.json')).kitVersion;
  /** `sdd-kit update` through the command line, without the OpenSpec CLI. */
  const cliUpdate = (root, kit, extra = []) =>
    spawnSync('node', [join(REPO, 'installer/sdd-kit.mjs'), 'update', '--target', root, '--kit-dir', kit, '--skip-openspec', ...extra], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const HOW = /archive it first, or switch it to `?clarify`?[^\n]*delete its test-cases\.md/;

  // @scenario kit/openspec-cli :: Open change on a removed schema stops the update
  test('an open change on clarify-qa stops update --yes before any write, names the change and says how to go on', async () => {
    const root = await projectAt0110();
    addChange(root, 'add-export', 'schema: clarify-qa\ncreated: 2026-12-01\n', { 'test-cases.md': '# Test cases\n' });
    const snap = snapshot(root);
    const r = cliUpdate(root, kitAt('0.12.0'), ['--yes']);
    assert.notEqual(r.status, 0, r.stdout);
    const out = r.stdout + r.stderr;
    assert.match(out, /add-export/);
    assert.match(out, HOW);
    assert.deepEqual(snapshot(root), snap);
    assert.equal(kitVersion(root), '0.11.0');
  });

  // @scenario kit/openspec-cli :: Archived change on a removed schema does not stop the update
  test('an archived change on clarify-ai-qa does not stop the update and stays unchanged', async () => {
    const root = await projectAt0110();
    addChange(root, 'archive/2026-11-20-sale-export', 'schema: clarify-ai-qa\ncreated: 2026-11-01\n', { 'test-cases.md': '# Test cases\n', 'proposal.md': '# Proposal\n' });
    const before = Object.entries(snapshot(root)).filter(([k]) => k.startsWith('openspec/changes/archive/'));
    const r = await install(opts(root, { kitDir: kitAt('0.12.0'), command: 'update' }));
    assert.equal(r.kitVersion, '0.12.0');
    assert.equal(kitVersion(root), '0.12.0');
    assert.deepEqual(Object.entries(snapshot(root)).filter(([k]) => k.startsWith('openspec/changes/archive/')), before);
  });

  // @scenario kit/openspec-cli :: Every open change on a removed schema is named
  test('every open change on a removed schema is named, a change on clarify is not', async () => {
    const root = await projectAt0110();
    addChange(root, 'add-export', 'schema: clarify-ai-qa\n');
    addChange(root, 'add-refunds', 'schema: clarify-qa\n');
    addChange(root, 'fix-totals', 'schema: clarify\n');
    const snap = snapshot(root);
    const r = cliUpdate(root, kitAt('0.12.0'), ['--yes']);
    assert.notEqual(r.status, 0, r.stdout);
    const out = r.stdout + r.stderr;
    assert.match(out, /add-export/);
    assert.match(out, /add-refunds/);
    assert.doesNotMatch(out, /fix-totals/);
    assert.deepEqual(snapshot(root), snap);
    assert.equal(kitVersion(root), '0.11.0');
  });

  // @scenario kit/openspec-cli :: Switched change no longer stops the update
  test('a change switched to clarify without its test-cases.md no longer stops the update', async () => {
    const root = await projectAt0110();
    addChange(root, 'add-export', 'schema: clarify-qa\n', { 'test-cases.md': '# Test cases\n' });
    const kit = kitAt('0.12.0');
    assert.notEqual(cliUpdate(root, kit, ['--yes']).status, 0);
    writeFileSync(join(root, 'openspec/changes/add-export/.openspec.yaml'), 'schema: clarify\n');
    rmSync(join(root, 'openspec/changes/add-export/test-cases.md'));
    const r = cliUpdate(root, kit, ['--yes']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(kitVersion(root), '0.12.0');
  });

  // @scenario kit/openspec-cli :: Update without --yes stops the same way
  test('update without --yes stops the same way, without a question', async () => {
    const root = await projectAt0110();
    addChange(root, 'add-export', 'schema: clarify-qa\n');
    // without a questions language the update would ask for it: the guard must stop before that question
    const cfg = join(root, 'openspec/config.yaml');
    const withLang = readFileSync(cfg, 'utf8');
    assert.match(withLang, /^\s*- Questions language:/m);
    const noLang = withLang.replace(/^\s*- Questions language:.*\n/m, '');
    assert.doesNotMatch(noLang, /Questions language:/);
    writeFileSync(cfg, noLang);
    const snap = snapshot(root);
    const asked = [];
    const io = { ask: async (q) => { asked.push(q); return ''; }, say: () => {} };
    await assert.rejects(
      install({ target: root, skipOpenspec: true, kitDir: kitAt('0.12.0'), command: 'update', interactive: true, io }),
      (e) => /add-export/.test(e.message) && HOW.test(e.message),
    );
    assert.deepEqual(asked, [], 'no question is asked');
    const r = cliUpdate(root, kitAt('0.12.0'));
    assert.notEqual(r.status, 0, r.stdout);
    assert.match(r.stdout + r.stderr, /add-export/);
    assert.deepEqual(snapshot(root), snap);
    assert.equal(kitVersion(root), '0.11.0');
  });

  // @scenario kit/openspec-cli :: Change without a readable schema does not stop the update
  test('a change without .openspec.yaml or without a schema line does not stop the update', async () => {
    const root = await projectAt0110();
    addChange(root, 'draft-a', null, { 'proposal.md': '# Draft\n' });
    addChange(root, 'draft-b', 'created: 2026-12-01\n');
    const r = cliUpdate(root, kitAt('0.12.0'), ['--yes']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(kitVersion(root), '0.12.0');
  });

  test('install is not guarded', async () => {
    const root = await projectAt0110();
    addChange(root, 'add-export', 'schema: clarify-qa\n');
    const r = await install(opts(root, { kitDir: kitAt('0.12.0'), command: 'install' }));
    assert.equal(r.kitVersion, '0.12.0');
  });
});

describe('a removed default schema is reset', () => {
  /** A copy of the kit that says it is the given version. */
  function kitAt(version) {
    const kit = mkdtempSync(join(tmpdir(), 'sdd-kit-src-'));
    cpSync(join(REPO, 'kit'), kit, { recursive: true });
    const p = join(kit, 'openspec/tooling/kit.json');
    writeFileSync(p, JSON.stringify({ ...JSON.parse(readFileSync(p, 'utf8')), kitVersion: version }, null, 2) + '\n');
    return kit;
  }
  /** Replace the `schema:` line of openspec/config.yaml. */
  function setDefault(root, schema) {
    const cfg = join(root, 'openspec/config.yaml');
    const text = readFileSync(cfg, 'utf8');
    assert.match(text, /^schema: .*$/m);
    writeFileSync(cfg, text.replace(/^schema: .*$/m, `schema: ${schema}`));
  }
  const defaultSchema = (root) => read(root, 'openspec/config.yaml').match(/^schema: (.*)$/m)[1];
  /** `sdd-kit <command>` through the command line, without the OpenSpec CLI. */
  const cli = (command, root, kit) =>
    spawnSync('node', [join(REPO, 'installer/sdd-kit.mjs'), command, '--target', root, '--kit-dir', kit, '--skip-openspec', '--yes'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  /** A pilot-shaped project with kit 0.11.0 installed, no active change, and the given default schema. */
  async function projectAt0110(schema) {
    const root = pilot();
    await install(opts(root, { kitDir: kitAt('0.11.0') }));
    rmSync(join(root, 'openspec/changes/legacy-change'), { recursive: true });
    assert.deepEqual(readdirSync(join(root, 'openspec/changes')).filter((n) => n !== 'archive'), []);
    setDefault(root, schema);
    return root;
  }

  // @scenario kit/openspec-cli :: clarify-qa default is reset on update
  test('update --yes replaces the default schema clarify-qa with clarify and warns with both names', async () => {
    const root = await projectAt0110('clarify-qa');
    assert.equal(defaultSchema(root), 'clarify-qa');
    const r = cli('update', root, kitAt('0.13.1'));
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(defaultSchema(root), 'clarify');
    const out = r.stdout + r.stderr;
    const warnings = out.split('\n').filter((l) => /^\s*warning: /.test(l));
    assert.equal(warnings.filter((w) => w.includes('"clarify-qa"') && w.includes('"clarify"')).length, 1, out);
    assert.doesNotMatch(out, /it is not spec-driven/);
  });

  // @scenario kit/openspec-cli :: clarify-ai-qa default is reset on install
  test('install --yes replaces the default schema clarify-ai-qa with clarify', () => {
    const root = pilot();
    assert.equal(existsSync(join(root, 'openspec/tooling/kit.json')), false);
    setDefault(root, 'clarify-ai-qa');
    const r = cli('install', root, kitAt('0.13.1'));
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(defaultSchema(root), 'clarify');
    const out = r.stdout + r.stderr;
    const warnings = out.split('\n').filter((l) => /^\s*warning: /.test(l));
    assert.equal(warnings.filter((w) => w.includes('"clarify-ai-qa"') && w.includes('"clarify"')).length, 1, out);
    assert.doesNotMatch(out, /it is not spec-driven/);
  });

  // @scenario kit/openspec-cli :: A project's own default schema is kept
  test('update --yes keeps a project default schema team-flow with the "is kept" warning', async () => {
    const root = await projectAt0110('team-flow');
    // the project's own schema: a copy of lean under its own name, outside the kit files
    const own = join(root, 'openspec/schemas/team-flow');
    cpSync(join(root, 'openspec/schemas/lean'), own, { recursive: true });
    const yaml = join(own, 'schema.yaml');
    writeFileSync(yaml, readFileSync(yaml, 'utf8').replace(/^# sdd-kit: managed file.*\n/, '').replace(/^name: lean$/m, 'name: team-flow'));
    const r = cli('update', root, kitAt('0.13.1'));
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(defaultSchema(root), 'team-flow');
    assert.match(r.stdout + r.stderr, /warning: default schema "team-flow" is kept \(it is not spec-driven\); new changes will not use "clarify" unless asked/);
  });

  test('--keep-default-schema keeps a removed default schema untouched', async () => {
    const root = await projectAt0110('clarify-qa');
    await install(opts(root, { kitDir: kitAt('0.13.1'), command: 'update', keepDefaultSchema: true }));
    assert.equal(defaultSchema(root), 'clarify-qa');
  });
});
