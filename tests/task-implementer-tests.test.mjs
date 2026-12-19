// Text tests for the section `## Tests` of the `task-implementer` definition (change lighter-test-loop): a subagent
// of apply carries its own test rules (TDD, markers, good tests, own test files with the one-file command, the log
// file, the foreground runs with the 10-minute limit, the quick check) and does not read
// `openspec/protocols/testing.md`. These tests install the kit into a fresh folder and read the installed
// `.claude/agents/task-implementer.md`.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { install } from '../installer/sdd-kit.mjs';

// collapse line breaks so phrases may wrap
const flat = (s) => s.replace(/\s+/g, ' ');
let RAW = '';
let ROOT = '';
before(async () => {
  ROOT = mkdtempSync(join(tmpdir(), 'sdd-kit-implementer-'));
  await install({ target: ROOT, skipOpenspec: true, yes: true, json: true });
  RAW = readFileSync(join(ROOT, '.claude', 'agents', 'task-implementer.md'), 'utf8');
});
/** The installed protocol `openspec/protocols/<name>`, flattened, bold marks removed. */
const protocol = (name) => flat(readFileSync(join(ROOT, 'openspec', 'protocols', name), 'utf8').replace(/\*\*/g, ''));
/** The whole definition, flattened. */
const all = () => flat(RAW);
/** The section `## <title>` of the definition up to the next `## `, flattened. */
const section = (title) => {
  const lines = RAW.split('\n');
  const start = lines.findIndex((l) => l === `## ${title}`);
  assert.ok(start >= 0, `section ## ${title} not found in task-implementer.md`);
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break;
    body.push(line);
  }
  return flat(body.join('\n'));
};
const tests = () => section('Tests');
/** The bullet of `## Tests` that starts with the given words, up to the next bullet. */
const bullet = (start) => {
  const s = tests();
  const at = s.indexOf(`- ${start}`);
  assert.ok(at >= 0, `bullet "${start}" not found in ## Tests`);
  const next = s.indexOf(' - ', at + 2);
  return next < 0 ? s.slice(at) : s.slice(at, next);
};

describe('task-implementer: the definition holds the test rules', () => {
  // @scenario workflow/subagent-apply :: Definition holds the test rules
  test('the section ## Tests states TDD, markers, good tests, own files, log file, limits, quick check and E2E fix', () => {
    const s = tests();
    // TDD order and the marker format
    assert.match(s, /Tests first: write the tests for your scenarios and see them fail for the right reason, then write the code and see them pass, then refactor/);
    assert.match(s, /Put the marker `@scenario <capability-path> :: <Scenario name>` in a comment on its own line above each test that proves a scenario/);
    // where a marker may stand, and which tests carry one
    assert.match(s, /Only indentation and a comment opener \(`#`, `\/\/`, `\/\*`, `<!--`, `--`\) may come before the marker, and nothing after the name except a comment closer \(`\*\/`, `-->`\)\. A marker in prose or inside a string is not counted/);
    assert.match(s, /A regression test for a bug in specified behaviour also carries a marker/);
    // the essentials of a good test
    assert.match(s, /Assert every THEN and AND of the scenario with exact values/);
    assert.match(s, /An error scenario asserts the error itself/);
    assert.match(s, /A mock call is never the only assertion\. Do not mock the unit under test/);
    assert.match(s, /Given data is explicit: the test builds exactly the state the scenario's WHEN needs/);
    assert.match(s, /Ask yourself: would this test fail if the feature were broken in the way the scenario describes\? If not, strengthen it/);
    // own test files, the one-file command, no folder, failed-only or full suite
    assert.match(s, /Run only the test files of your work/);
    assert.match(s, /each with the one-file command of `openspec\/test-commands\.md` \(in a meta-repository the section of your group's repository\), or of the project's instructions when the file has none/);
    assert.match(s, /Never run a whole folder of tests or the full suite/);
    assert.match(s, /Never use the failed-only command/);
    // log file, no rerun for output, rerun after a fix, foreground runs and the limit
    assert.match(s, /to a new log file in the system temporary folder/);
    assert.match(s, /Never run a command again without an edit in between only to see more of its output/);
    assert.match(s, /After a fix, rerun only the failing test files, each with the one-file command/);
    assert.match(s, /Start every run in the foreground, with the Bash tool's `timeout: 600000` \(10 minutes\)/);
    assert.match(s, /Do not start a test command or the quick check written in the file as longer than 10 minutes/);
    // the quick check, its own two attempts, the failing-check stop
    assert.match(s, /on every file you created or changed that still exists/);
    assert.match(s, /two fix attempts of its own, counted apart from the test fix attempts/);
    assert.match(s, /stop report of the kind "failing check"/);
    // broken command, two attempts, no weakening
    assert.match(s, /When a command of `openspec\/test-commands\.md` does not start/);
    assert.match(s, /A failing test gets at most two fix attempts/);
    assert.match(s, /Never weaken a test \(delete, skip or loosen it\) to get green: no deleting, skipping, marking as expected failure, loosening assertions, lowering thresholds, or editing a test to match wrong behaviour\. Change a test only when the test itself is wrong, and say why\. Weakening needs the developer's consent, so stop instead/);
    // the E2E fix rule is kept
    assert.match(s, /On an E2E fix, rerun only your failing tests, by file or by title, through `node openspec\/tooling\/bin\/e2e-run\.mjs --change <change> -- <file or -g "title">`/);
    assert.match(s, /at most three fix attempts per test/);
  });

  // @scenario workflow/subagent-apply :: Definition does not send the subagent to the testing protocol
  test('the definition does not name the testing protocol', () => {
    assert.ok(RAW.length > 0, 'the definition is installed');
    assert.doesNotMatch(RAW, /testing\.md/);
    assert.match(all(), /Your test rules are in the section `## Tests` below/);
    // every stop of apply.md §2 a subagent can meet is named where it stops
    assert.match(all(), /\(requirement gap, test still failing after two attempts, environment, consent, outside the plan, a test command that does not start, failing check, run cut at the time limit\), stop and write a stop report/);
  });
});

describe('task-implementer: own test files and reruns', () => {
  // @scenario workflow/test-runs :: Fix after a failing own test
  // @scenario workflow/test-runs :: Rerun inside a subagent
  test('after a fix only the failing test files run again, each with the one-file command, never the failed-only command', () => {
    assert.match(bullet('After a fix'), /After a fix, rerun only the failing test files, each with the one-file command, and no wider run/);
    assert.match(tests(), /Never use the failed-only command: parallel groups share the working folder and the test tool's last-run state/);
    assert.doesNotMatch(all(), /or only the failed tests/);
  });

  // @scenario workflow/test-runs :: Review fix
  // @scenario workflow/test-runs :: End-run fix with a failed-only command in the file
  test('a fix subagent runs only the test files of its fix, each with the one-file command', () => {
    const s = bullet('Run only the test files of your work');
    assert.match(s, /on a task group the test files you create or change and the existing test files of the code you change; on a fix \(a replacement, a collision fix, a review fix, a fix after the end run\) the test files of the fix/);
    assert.match(s, /each with the one-file command/);
    assert.match(tests(), /Never use the failed-only command/);
  });
});

describe('task-implementer: foreground runs and the 10-minute limit', () => {
  // @scenario workflow/test-runs :: One-file run without a duration in a subagent
  // @scenario workflow/test-runs :: One-file run of 3 minutes in a subagent
  // @scenario workflow/test-runs :: Command written as exactly 10 minutes
  test('every run starts in the foreground with timeout 600000 for any duration up to 10 minutes or none', () => {
    const s = bullet('Start every run in the foreground');
    assert.match(s, /Start every run in the foreground, with the Bash tool's `timeout: 600000` \(10 minutes\), whatever duration up to 10 minutes is written, or none/);
    assert.match(s, /Never start a run in the background and never wait for a run with sleep-and-check commands/);
    assert.doesNotMatch(all(), /Start a long run/);
  });

  // @scenario workflow/test-runs :: Command written as longer than 10 minutes
  // @scenario workflow/test-runs :: Quick check written as longer than 10 minutes
  test('a command written as longer than 10 minutes is not started and ends with a stop report', () => {
    assert.match(bullet('Do not start a test command'), /Do not start a test command or the quick check written in the file as longer than 10 minutes: stop and write a stop report with the command and its written duration/);
  });

  // @scenario workflow/test-runs :: Run that reaches the time limit
  test('a run cut at the 10-minute limit is not started again and ends with a stop report naming its log file', () => {
    assert.match(tests(), /When a run reaches the 10-minute limit, do not start it again, in the foreground or in the background: stop and write a stop report with the command, that it reached the 10-minute limit, and the path of its log file/);
  });

  // @scenario workflow/test-runs :: E2E rerun of an E2E fix subagent
  test('runs through e2e-run.mjs keep the E2E stage rules', () => {
    assert.match(bullet('On an E2E fix'), /The foreground rule, the 10-minute limit and the log file do not apply to runs through `e2e-run\.mjs`/);
  });
});

describe('task-implementer: the log file', () => {
  // @scenario workflow/test-runs :: One-file run with a log file
  // @scenario workflow/test-runs :: No log file in the project folder
  // @scenario workflow/test-runs :: Two parallel groups
  test('every run writes its full output to a log file of its own in the system temporary folder, read without a pipe', () => {
    const s = bullet('Send the full output');
    assert.match(s, /Send the full output \(standard output and standard error\) of every run to a new log file in the system temporary folder, never under the project folder, with a name no other run uses/);
    assert.match(s, /`> \$\{TMPDIR:-\/tmp\}\/sdd-<change>-<group or task>-<YYYYMMDDTHHMMSS>\.log 2>&1`/);
    assert.match(s, /Read the end of the log or search it; never pipe a run into `tail`, `head` or `grep`/);
  });

  test('no rerun only to see the output: read more of the same log', () => {
    assert.match(tests(), /Never run a command again without an edit in between only to see more of its output: read more of the same log/);
  });
});

describe('task-implementer: the quick check', () => {
  // @scenario workflow/test-runs :: Group with a quick check
  // @scenario workflow/test-runs :: Fix subagent with a quick check
  test('the quick check runs once after the tests pass, on every created or changed file that still exists', () => {
    const s = bullet('Quick check');
    assert.match(s, /Quick check: when `openspec\/test-commands\.md` has a `Quick check:` command that holds `<files>`/);
    assert.match(s, /run it once after your tests pass, on every file you created or changed that still exists, unfiltered: the paths, separated by spaces, replace `<files>`/);
    assert.match(s, /Run no other quality check \(lint, types, build\)/);
  });

  // @scenario workflow/test-commands :: Paths from the clone's root
  test('the quick check takes each path from the root of the repository where it runs, in a meta-repository the clone', () => {
    assert.match(bullet('Quick check'), /Each path is relative to the root of the repository where the command runs; in a meta-repository that is your group's clone, and the command runs in the clone: `frontend\/src\/cart\.ts` of the clone `frontend\/` gives `npx eslint src\/cart\.ts`/);
  });

  // @scenario workflow/test-runs :: Group without a quick check
  // @scenario workflow/test-runs :: No changed file left
  test('without a quick-check command, or with no such file left, no quality check runs', () => {
    assert.match(bullet('Quick check'), /Without such a command, or with no such file, run no quality check/);
  });

  // @scenario workflow/test-runs :: Result in the subagent's report
  test('the report names the quick-check command and its result', () => {
    assert.match(section('Report'), /the test result \(commands, passed and failed tests\), the quick-check command and its result when you ran one, and `Changed files:`/);
    // the main agent's protocol expects the same report
    assert.match(protocol('subagents.md'), /ends with a stop report or its tasks done, its test result, the quick-check command and its result when it ran one, and its `Changed files:` list/);
  });

  // @scenario workflow/test-runs :: Quick check command that does not start
  test('a quick-check command that does not start is a stop like a test command that does not start', () => {
    const s = bullet('When a command of');
    assert.match(s, /When a command of `openspec\/test-commands\.md` does not start the tests \(the command is not found, an option is unknown, a task or target is missing, before any test runs\), stop and write a stop report with the command and its output; do not replace the command or edit the file/);
    assert.match(s, /The same holds for a quick-check command that does not start before any file is checked/);
    // the main agent: the stop "Test command" covers the quick check; it shows the command and its output and
    // leaves openspec/test-commands.md unchanged
    const apply = protocol('apply.md');
    assert.match(apply, /Test command: a command of the project's `openspec\/test-commands\.md` does not start the tests: .* Stop, show the developer the command and that output, and wait instead of running another command; do not edit the file\./);
    assert.match(apply, /The quick-check command is a command of the file too: when the shell rejects it before any file is checked, it is this stop, handled the same way/);
    const subagents = protocol('subagents.md');
    assert.match(subagents, /Test command\. A subagent that meets a command of `openspec\/test-commands\.md` that does not start the tests ends and reports the stop; a quick-check command that does not start before any file is checked is this stop too\./);
    assert.match(subagents, /then show the developer the command and its output\./);
  });

  // @scenario workflow/test-runs :: Warnings with exit status 0
  // @scenario workflow/test-runs :: Error with a non-zero exit status
  test('a quick check fails only with a non-zero exit status', () => {
    assert.match(bullet('Quick check'), /It fails only with a non-zero exit status; output of a run with exit status 0, warnings included, is a pass, and you fix nothing for it/);
    // a non-zero exit status starts the first fix attempt of the quick check
    assert.match(bullet('Fix a failing quick check'), /Fix a failing quick check within two fix attempts of its own/);
  });

  // @scenario workflow/test-runs :: Quick check fixed at the first attempt
  // @scenario workflow/test-runs :: Separate attempt budget
  // @scenario workflow/test-runs :: Test fails after a quick-check fix
  test('a failing quick check has two fix attempts of its own, each followed by the own test files and the check', () => {
    const s = bullet('Fix a failing quick check');
    assert.match(s, /Fix a failing quick check within two fix attempts of its own, counted apart from the test fix attempts/);
    assert.match(s, /After each fix run your own test files once, each with the one-file command, then the quick check on the same files/);
    assert.match(s, /A test that fails in that run is a failing test, fixed within the test fix attempts/);
    assert.match(s, /A check still failing after the second attempt: stop and write a stop report of the kind "failing check" with the command and the error/);
    assert.match(bullet('A failing test gets'), /A failing test gets at most two fix attempts; then stop and write a stop report of the kind "failing test"/);
  });
});
