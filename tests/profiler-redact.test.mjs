import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maskSecrets, shortCommand } from '../profiler/lib/redact.mjs';

// @scenario profiler/session-report :: Bearer header
test('the value after Bearer is masked', () => {
  const out = shortCommand('curl -H "Authorization: Bearer abc123def456" https://x');
  assert.ok(!out.includes('abc123def456'), out);
  assert.equal(out, 'curl -H "Authorization: Bearer ***" https://x');
  assert.equal(maskSecrets('curl -H "Authorization: abc123def456" https://x'),
    'curl -H "Authorization: ***" https://x');
  assert.equal(maskSecrets("curl -H 'authorization: Basic dXNlcjpwYXNz' x"),
    "curl -H 'authorization: ***' x");
});

// @scenario profiler/session-report :: Bearer header
test('the whole Authorization value is masked, whatever the scheme', () => {
  const out = shortCommand('curl -H "Authorization: Custom abc123" https://x');
  assert.ok(!out.includes('abc123'), out);
  assert.ok(out.endsWith(' https://x'), out);
  assert.equal(maskSecrets('curl -H Authorization: Custom abc123; echo ok'),
    'curl -H Authorization: ***; echo ok');
});

// @scenario profiler/session-report :: Named variable and option
test('the value of a named variable or option is masked, the name stays', () => {
  assert.equal(shortCommand('SDD_HUB_TOKEN=t0k3n node a.mjs'), 'SDD_HUB_TOKEN=*** node a.mjs');
  assert.equal(shortCommand('mysql --password=pa55 db'), 'mysql --password=*** db');
  assert.equal(maskSecrets('tool --api-key abc123 run'), 'tool --api-key *** run');
  assert.equal(maskSecrets('export MY_SECRET="s3 cr3t" && x'), 'export MY_SECRET="***" && x');
  assert.equal(maskSecrets("PASSWD='p w' cmd"), "PASSWD='***' cmd");
  assert.equal(maskSecrets('a --Client-Secret=zz9 b'), 'a --Client-Secret=*** b');
});

// @scenario profiler/session-report :: Named variable and option
test('ordinary words are not masked', () => {
  const cmds = [
    'make --keep-going all',
    'echo monkey business',
    'ls keys/ && cat keys/readme.md',
    'git log --oneline -n 5',
    'node openspec/tooling/bin/doctor.mjs',
    'grep -n "password" src/login.js',
    'skip-tests --mask=on',
  ];
  for (const c of cmds) {
    assert.equal(maskSecrets(c), c);
  }
});

// @scenario profiler/session-report :: Password in a URL
test('the password in a URL is masked', () => {
  assert.equal(shortCommand('git clone https://user:pa55w0rd@example.com/r.git'),
    'git clone https://user:***@example.com/r.git');
});

// @scenario profiler/session-report :: Secret at the cut
test('a secret across the cut does not leak', () => {
  const head = 'https://user:';
  const password = 'Q7W9V3N5L2K8J4H6G1F0'; // 20 characters, none in the rest
  const before = 'echo ' + 'a'.repeat(110 - 6 - head.length) + ' ' + head;
  const cmd0 = before + password + '@example.com ';
  const cmd = cmd0 + 'b'.repeat(200 - cmd0.length);
  assert.equal(cmd.length, 200);
  assert.equal(cmd.slice(110, 130), password);
  const out = shortCommand(cmd);
  for (const ch of new Set(password)) {
    assert.ok(!out.includes(ch), `character ${ch} leaked: ${out}`);
  }
});

// @scenario profiler/session-report :: Known key prefix
test('values with a known key prefix are masked', () => {
  assert.equal(shortCommand('echo ghp_A1b2C3d4E5f6'), 'echo ***');
  for (const v of ['sk-abc123XYZ', 'gho_abc123', 'github_pat_11AB_cd', 'xoxb-1-2-abc', 'xoxp-9-8-x', 'AKIAIOSFODNN7EXAMPLE']) {
    assert.equal(maskSecrets(`run ${v} now`), 'run *** now');
  }
  assert.equal(maskSecrets('echo "sk-abc123"'), 'echo "***"');
});

// @scenario profiler/session-report :: Long command cut
test('a long command is cut to 120 characters with an ellipsis', () => {
  const cmd = 'x'.repeat(300);
  assert.equal(shortCommand(cmd), 'x'.repeat(120) + '…');
  assert.equal(shortCommand('y'.repeat(120)), 'y'.repeat(120));
  assert.equal(shortCommand('z'.repeat(50), 10), 'z'.repeat(10) + '…');
  assert.equal(shortCommand('a\nb\r\nc'), 'a b c');
});

// @scenario profiler/session-report :: Key header and user password
test('a key header and a user password are masked', () => {
  const header = shortCommand('curl -H "x-api-key: abc777" https://x');
  assert.equal(header, 'curl -H "x-api-key: ***" https://x');
  assert.ok(!header.includes('abc777'), header);
  const user = shortCommand('curl -u user:s3cr3t https://x');
  assert.equal(user, 'curl -u user:*** https://x');
  assert.ok(!user.includes('s3cr3t'), user);
  assert.equal(maskSecrets('curl --user user:pw1 https://x'), 'curl --user user:*** https://x');
  assert.equal(maskSecrets("curl -H 'X-Auth-Token: t9' https://x"), "curl -H 'X-Auth-Token: ***' https://x");
  assert.equal(maskSecrets('curl -H X-Auth-Token: t9 https://x'), 'curl -H X-Auth-Token: *** https://x');
  // the value of an option is never a redirect
  assert.equal(maskSecrets('gh auth login --with-token < tok'), 'gh auth login --with-token < tok');
  assert.equal(maskSecrets('tool --token >out.txt'), 'tool --token >out.txt');
  assert.equal(maskSecrets('tool --token 2>/dev/null'), 'tool --token 2>/dev/null');
});
