// doctor and OpenSpec 2 (change upgrade-openspec-2, design decisions 5 and 7): the Node minimum is 22.12.0, compared
// by the full version (injected here instead of switching Node), and every file left in `.claude/commands/opsx/` is a
// warning that names it and says to delete it. Installer and doctor runs are child processes with their own temporary
// HOME and XDG_CONFIG_HOME.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { cliSkipReason } from './helpers/openspec.mjs';
import { doctor, formatDoctor } from '../kit/openspec/tooling/bin/doctor.mjs';
import { startFakeHub, refusedUrl, runProcess } from './helpers/fake-hub.mjs';

// The developer's own Hub settings never reach a test: neither doctor in this process nor one started by it.
for (const k of Object.keys(process.env)) if (k.startsWith('SDD_HUB_')) delete process.env[k];

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const INSTALLER = join(REPO, 'installer', 'sdd-kit.mjs');

function isolatedEnv() {
  const env = { ...process.env, HOME: mkdtempSync(join(tmpdir(), 'sdd-kit-home-')), XDG_CONFIG_HOME: mkdtempSync(join(tmpdir(), 'sdd-kit-xdg-')), OPENSPEC_TELEMETRY: '0' };
  for (const k of ['XDG_DATA_HOME', 'XDG_CACHE_HOME', 'XDG_STATE_HOME', 'OPENSPEC_BIN']) delete env[k];
  return env;
}
const output = (r) => `${r.stdout}\n${r.stderr}`;

/** A git project after `sdd-kit <args>` (install by default). */
function sddKit(args, root) {
  if (!root) {
    root = mkdtempSync(join(tmpdir(), 'sdd-kit-doctor-'));
    writeFileSync(join(root, 'README.md'), '# app\n');
    execFileSync('git', ['init', '-q'], { cwd: root });
  }
  const r = spawnSync(process.execPath, [INSTALLER, ...args], { cwd: root, env: isolatedEnv(), encoding: 'utf8' });
  assert.equal(r.status, 0, output(r));
  return root;
}

/** `doctor.mjs` in the project, as the developer runs it: its text report. */
function doctorText(root) {
  const r = spawnSync(process.execPath, [join(root, 'openspec/tooling/bin/doctor.mjs')], { cwd: root, env: isolatedEnv(), encoding: 'utf8' });
  return output(r);
}

describe('the Node minimum is 22.12.0', () => {
  const root = sddKit(['install', '--yes', '--skip-openspec']);
  const node = (version) => doctor(root, { nodeVersion: version }).find((i) => i.check === 'node');

  // @scenario kit/openspec-cli :: Node 20 is an error
  test('Node 20.20.2 is an error naming the version, the fix names Node 22.12', () => {
    const item = node('20.20.2');
    assert.equal(item.level, 'error');
    assert.match(item.message, /20\.20\.2/);
    assert.match(item.fix, /install Node 22\.12 or newer/);
  });

  // @scenario kit/openspec-cli :: Node 22.12.0 is accepted
  test('Node 22.12.0 is ok', () => {
    assert.equal(node('22.12.0').level, 'ok');
    assert.equal(node('24.1.0').level, 'ok');
  });

  // @scenario kit/openspec-cli :: Node 22.11 is an error
  test('Node 22.11.0 is an error', () => {
    assert.equal(node('22.11.0').level, 'error');
  });

  test('without an injected version doctor checks the running Node', () => {
    assert.match(doctor(root).find((i) => i.check === 'node').message, new RegExp(process.versions.node.replace(/\./g, '\\.')));
  });
});

describe('leftover /opsx command files', { skip: cliSkipReason() }, () => {
  // @scenario kit/openspec-cli :: An edited command file is left behind
  test('an edited apply.md left after the update is a warning naming it and saying to delete it', () => {
    const root = sddKit(['install', '--yes']);
    mkdirSync(join(root, '.claude/commands/opsx'), { recursive: true });
    writeFileSync(join(root, '.claude/commands/opsx/apply.md'), '# my own apply command\n\nEdited by the team.\n');
    sddKit(['update', '--yes'], root);
    const out = doctorText(root);
    assert.match(out, /! commands: \.claude\/commands\/opsx\/apply\.md is left from OpenSpec 1/);
    assert.match(out, /fix: delete it: OpenSpec 2 has no \/opsx commands/);
  });

  // @scenario kit/openspec-cli :: No command files, no warning
  test('right after install the report names no file under .claude/commands/opsx/', () => {
    const root = sddKit(['install', '--yes']);
    assert.doesNotMatch(doctorText(root), /\.claude\/commands\/opsx\//);
  });
});

describe('the Hub lines', () => {
  const root = sddKit(['install', '--yes', '--skip-openspec']);
  const item = (items, check) => items.find((i) => i.check === check);
  // the SDD_HUB_* variables are gone from process.env (above)
  const noHub = isolatedEnv;
  /** doctor.mjs --json in the project, run asynchronously so an in-process fake Hub keeps answering. */
  async function doctorJson(env) {
    const r = await runProcess(process.execPath, [join(root, 'openspec/tooling/bin/doctor.mjs'), '--json'], { cwd: root, env });
    return JSON.parse(r.stdout).items;
  }

  test('right after install .mcp.json registers sdd-hub, and the hub is off without the variables', async () => {
    const items = await doctorJson(noHub());
    assert.equal(item(items, '.mcp.json').level, 'ok', JSON.stringify(item(items, '.mcp.json')));
    assert.equal(item(items, 'hub').level, 'ok');
    assert.match(item(items, 'hub').message, /off/);
  });

  // @scenario hub/translation :: Doctor with an unknown language
  test('an unknown client language is a warning while the Hub is off', async () => {
    const items = await doctorJson({ ...noHub(), SDD_HUB_CLIENT_LANGUAGE: 'de' });
    const warning = item(items, 'hub language');
    assert.ok(warning, 'no hub language line');
    assert.equal(warning.level, 'warning');
    assert.equal(
      warning.message,
      'SDD_HUB_CLIENT_LANGUAGE has the unknown value "de" (allowed: az, ru, en); questions go to the Hub without translations',
    );
    assert.match(warning.fix, /set SDD_HUB_CLIENT_LANGUAGE to az, ru or en/);
    assert.equal(item(items, 'hub').level, 'ok');
    assert.match(item(items, 'hub').message, /^off/);
  });

  // @scenario hub/translation :: Doctor with an unknown language
  test('an unknown client language is a warning with the Hub on too, and never shows the token', async () => {
    const hub = await startFakeHub();
    try {
      hub.on('GET', '/api/v1/answers/pending', { json: { changes: [] } });
      const token = 'tok-doctor-5ecret';
      const on = await doctorJson({ ...noHub(), SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: token, SDD_HUB_CLIENT_LANGUAGE: 'de' });
      assert.equal(item(on, 'hub').level, 'ok', JSON.stringify(item(on, 'hub')));
      assert.equal(item(on, 'hub language')?.level, 'warning');
      assert.match(item(on, 'hub language').message, /"de"/);
      // the token pasted into the wrong variable, with the address missing (the module is off)
      const off = await doctorJson({ ...noHub(), SDD_HUB_TOKEN: token, SDD_HUB_CLIENT_LANGUAGE: token });
      assert.equal(item(off, 'hub language')?.level, 'warning');
      assert.match(item(off, 'hub language').message, /"\*\*\*"/);
      assert.ok(!JSON.stringify(off).includes(token), 'doctor shows the token');
    } finally {
      await hub.close();
    }
  });

  test('a known, empty or unexpanded client language gives no warning', async () => {
    for (const value of ['AZ', '', '${SDD_HUB_CLIENT_LANGUAGE:-}']) {
      const items = await doctorJson({ ...noHub(), SDD_HUB_CLIENT_LANGUAGE: value });
      assert.equal(item(items, 'hub language'), undefined, value);
      assert.match(item(items, 'hub').message, /^off/);
    }
  });

  // @scenario hub/tools :: Doctor without the entry
  test('without the sdd-hub entry doctor warns that the Hub MCP server is not registered and names the update', () => {
    const other = sddKit(['install', '--yes', '--skip-openspec']);
    const file = join(other, '.mcp.json');
    const content = JSON.parse(readFileSync(file, 'utf8'));
    delete content.mcpServers['sdd-hub'];
    writeFileSync(file, JSON.stringify(content, null, 2) + '\n');
    const entry = item(doctor(other), '.mcp.json');
    assert.equal(entry.level, 'warning');
    assert.match(entry.message, /Hub MCP server sdd-hub is not registered/);
    assert.match(entry.fix, /update/);
    rmSync(file);
    const gone = item(doctor(other), '.mcp.json');
    assert.equal(gone.level, 'warning');
    assert.match(gone.message, /not registered/);
    assert.match(gone.fix, /update/);
    writeFileSync(file, '{ broken');
    const broken = item(doctor(other), '.mcp.json');
    assert.equal(broken.level, 'warning');
    assert.match(broken.message, /not valid JSON/);
    assert.match(formatDoctor(doctor(other)), /Ready\./, 'a warning does not stop the work');
  });

  test('with the variables doctor checks that the Hub answers, and warns when it does not, without the token', async () => {
    const hub = await startFakeHub();
    try {
      hub.on('GET', '/api/v1/answers/pending', { json: { changes: [] } });
      const token = 'tok-doctor-5ecret';
      const ok = item(await doctorJson({ ...noHub(), SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: token }), 'hub');
      assert.equal(ok.level, 'ok', JSON.stringify(ok));
      assert.match(ok.message, /reachable/);
      assert.equal(hub.calls('GET', '/api/v1/answers/pending').length, 1);
      assert.equal(hub.requests[0].headers.authorization, `Bearer ${token}`);

      hub.on('GET', '/api/v1/answers/pending', { status: 401, json: { error: 'bad token' } });
      const rejected = item(await doctorJson({ ...noHub(), SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: token }), 'hub');
      assert.equal(rejected.level, 'warning');
      assert.match(rejected.message, /rejected the token/);
      assert.ok(!JSON.stringify(rejected).includes(token));

      const down = item(await doctorJson({ ...noHub(), SDD_HUB_URL: await refusedUrl(), SDD_HUB_TOKEN: token }), 'hub');
      assert.equal(down.level, 'warning');
      assert.match(down.message, /could not be reached/);
    } finally {
      await hub.close();
    }
  });
});
