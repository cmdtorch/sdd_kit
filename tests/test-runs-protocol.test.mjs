// Text tests for the run rules of apply (changes project-test-commands, design D-5, D-8, and own-tests-only): on every
// change a task group and every fix subagent run only the test files of their work, the end of apply makes one run of
// the change's own test files, the full suite runs only at the developer's request, a long run goes into the
// background, a command of `openspec/test-commands.md` that does not work is a stop, and a missing file or command
// never blocks the work. These tests read the kit texts (testing.md, apply.md, subagents.md, metarepo.md and the
// `task-implementer` definition) and check that each rule is stated where the agent reads it.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const kit = (...p) => readFileSync(join(REPO, 'kit', ...p), 'utf8');
// collapse line breaks so phrases may wrap; bold markers do not split a phrase
const flat = (s) => s.replace(/\*\*/g, '').replace(/\s+/g, ' ');
const protocol = (name) => kit('openspec', 'protocols', name);
/** The section `## <n>. …` of a protocol, up to the next `## ` outside a fence, flattened. */
const section = (name, n) => {
  const lines = protocol(name).split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${n}. `));
  assert.ok(start >= 0, `section ${n} not found in ${name}`);
  let fence = false;
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('```')) fence = !fence;
    if (!fence && line.startsWith('## ')) break;
    body.push(line);
  }
  return flat(body.join('\n'));
};
/** The bullet of testing.md §5 that starts with the given bold title, up to the next bullet. */
const bullet = (title) => {
  const s = section('testing.md', 5);
  const at = s.indexOf(`- ${title}`);
  assert.ok(at >= 0, `bullet "${title}" not found in testing.md §5`);
  const next = s.indexOf(' - ', at + 2);
  return next < 0 ? s.slice(at) : s.slice(at, next);
};
const implementer = () => flat(kit('claude', 'agents', 'task-implementer.md'));

describe('a task group runs only its own test files', () => {
  // @scenario workflow/test-runs :: Group runs its two test files
  test('a group runs its own test files with the one-file command, never a folder or the full suite', () => {
    const s = section('testing.md', 5);
    assert.match(s, /Own test files only, on every change\. On every change, stamped or not, and for unit, integration and E2E tests, a task group runs only its own test files: the test files it creates or changes and the existing test files of the code it changes, each with the one-file command of `openspec\/test-commands\.md` \(§8\), or with the project's instructions when the file has none/);
    assert.match(s, /It never runs a whole folder of tests or the full suite/);
    assert.match(s, /a group that changes `api\/orders\.py` and writes `api\/tests\/test_orders\.py`, in a folder `api\/tests\/` of 40 test files, runs `api\/tests\/test_orders\.py` and the existing test file of `api\/orders\.py`, each with the one-file command, and neither the folder `api\/tests\/` nor the full suite/);
    assert.match(implementer(), /Run only the test files of your work: on a task group the test files you create or change and the existing test files of the code you change/);
    assert.match(implementer(), /Never run a whole folder of tests or the full suite/);
  });

  // @scenario workflow/test-runs :: Fix after a failing own test
  test('after a fix of an own test the group reruns only the failing test files with the one-file command, no wider run', () => {
    const b = bullet('Own test files only');
    assert.match(b, /After a fix for a failing own test, rerun only the failing test files, each with the one-file command, and no wider run/);
    assert.doesNotMatch(b, /or only the failed tests/);
  });

  // @scenario workflow/test-runs :: Change stamped by an older kit
  test('the own-test-files rule names no kit version and no earlier rule is kept for older changes', () => {
    // the own-test-files bullets name no kit version and no version wording at all
    for (const title of ['Own test files only', 'Fix subagents too', 'Collisions', 'No wider run']) {
      const b = bullet(title);
      assert.doesNotMatch(b, /\d+\.\d+(\.\d+)?/, `"${title}" names a version`);
      assert.doesNotMatch(b, /stamped (below|before|0\.|\d)|\bbelow\b|older kit|older change|without the stamp|unstamped/i, `"${title}" has version wording`);
    }
    // no bullet or paragraph of §5 and §6 keeps an earlier rule for older or unstamped changes
    for (const n of [5, 6]) {
      const s = section('testing.md', n);
      assert.doesNotMatch(s, /Earlier changes|earlier rule|older changes|older kit/i, `§${n} keeps an earlier rule`);
      assert.doesNotMatch(s, /stamped (below|before)|without the stamp/i, `§${n} has an exception for older or unstamped changes`);
      // the only kit versions named are the 0.5.0 subagent gate
      for (const v of s.match(/\d+\.\d+\.\d+/g) ?? []) assert.equal(v, '0.5.0', `§${n} names the version ${v}`);
    }
    const t = flat(protocol('testing.md'));
    assert.doesNotMatch(t, /Earlier changes/);
    assert.doesNotMatch(t, /keeps the earlier rule/);
  });
});

describe('fix subagents and the end run of the change\'s own tests', () => {
  // @scenario workflow/test-runs :: Review fix
  test('every fix subagent runs only the test files of its work; a review fix runs its one file', () => {
    const s = bullet('Fix subagents too');
    assert.match(s, /Every other implementation subagent of apply \(a replacement, a collision fix, a review fix, a fix after the end run\) runs only the test files of its work, each with the one-file command, and no folder, failed-only or full-suite run/);
    assert.doesNotMatch(s, /with the one-file or the failed-only command/);
    assert.match(s, /a subagent that strengthens the assertions of `api\/tests\/test_orders\.py` after the test review runs `api\/tests\/test_orders\.py` with the one-file command and no wider run/);
    assert.match(s, /The subagents of the E2E stage keep running the E2E tests through `e2e-run\.mjs`/);
    assert.match(implementer(), /on a fix \(a replacement, a collision fix, a review fix, a fix after the end run\) the test files of the fix\. Run them each with the one-file command/);
    assert.doesNotMatch(implementer(), /or only the failed tests/);
  });

  // @scenario workflow/test-runs :: End run of the change's own test files
  test('after the last group the main agent runs every own test file of the change once, plus the quality checks', () => {
    const s = section('testing.md', 6);
    assert.match(s, /The end run of the change's own tests\. After the last task group make one run of all the change's own test files, the own test files of every group \(§5\), each with the one-file command, plus the project's quality checks \(lint, types, build\)\. Run no folder of tests and not the full suite/);
    assert.match(s, /Example: group 1 wrote `api\/tests\/test_orders\.py`, and group 2 wrote `web\/src\/orders\.test\.ts` and changed `web\/src\/cart\.ts`, whose existing test file is `web\/src\/cart\.test\.ts`: run these three files, each with the one-file command, and the quality checks/);
    assert.match(s, /Report the commands and their result to the developer/);
    assert.match(bullet('No wider run'), /No wider run\. Tests outside the change's own test files \(the rest of a folder, the full suite\) do not run during apply: the end of apply makes one run of the change's own test files, and the full suite runs only when the developer asks for it \(§6\)/);
  });

  // @scenario workflow/test-runs :: Only the failing files run again
  test('after a failing end run only the failing files run again, in the fix subagent and then in the main agent', () => {
    const s = section('testing.md', 6);
    assert.match(s, /When a test fails, the failing files go to one fix subagent with the failing output \(§7\); it reruns only those files, each with the one-file command\. Afterwards run again yourself only the failing files, each with the one-file command, and the failed quality checks, not the other own files: no second run of all of them/);
    assert.match(s, /Example: the end run reports a failing test in `web\/src\/cart\.test\.ts` only: the fix subagent reruns `web\/src\/cart\.test\.ts`, and then you run `web\/src\/cart\.test\.ts` again, not the other own files/);
    assert.doesNotMatch(s, /or only the failed tests with the failed-only command/);
  });

  // @scenario workflow/test-runs :: Tests of two groups after a collision
  test('after a collision the main agent runs the own test files of both groups with the one-file command', () => {
    const s = bullet('Collisions');
    assert.match(s, /Collisions\. When the changed-files check finds a collision \(`openspec\/protocols\/subagents\.md` §5\), the tests of both groups are the own test files of each group, each run with the one-file command, with no folder or full-suite run/);
    assert.match(s, /Example: group 3 changed a file in the area of the accepted group 2: run the own test files of group 2 and group 3 with the one-file command/);
  });

  // @scenario workflow/subagent-apply :: Testing protocol agrees
  test('testing.md §6 says the main agent runs the change\'s own test files and the fixes run in subagents', () => {
    assert.match(section('testing.md', 6), /On a change stamped 0\.5\.0 or later the main agent runs the change's own test files itself and the fixes run in subagents \(`openspec\/protocols\/subagents\.md` §8\)/);
    // apply.md, where apply starts, agrees
    assert.match(section('apply.md', 1), /every fix and verify run in subagents, and you run the change's own test files at the end yourself/);
  });
});

describe('the full suite runs only at the developer\'s request', () => {
  // @scenario workflow/test-runs :: Developer asks for the full suite
  test('before a requested full suite the agent says how long it takes from the commands file', () => {
    const s = section('testing.md', 6);
    assert.match(s, /The full suite only on request\. Run the project's full suite only when the developer explicitly asks for it\. Before you start it, say how long it takes: the duration of the `Full suite:` line of `openspec\/test-commands\.md`, or that no duration is written/);
    assert.match(s, /Example: with ``Full suite: `make test` — 12 min`` say that it takes about 12 minutes, then start `make test`/);
  });

  // @scenario workflow/test-runs :: Full suite on request without a duration
  test('a requested full suite without a duration: the agent says that no duration is written', () => {
    assert.match(section('testing.md', 6), /with ``Full suite: `make test` `` and no duration say that no duration is written, then start `make test`/);
  });

  // @scenario workflow/test-runs :: Apply ends without the full suite
  test('apply ends without the full suite when the developer did not ask, and the change is ready to archive', () => {
    const s = section('testing.md', 6);
    assert.match(s, /Its absence never blocks apply or the archive: when the developer did not ask for it, apply ends without a full-suite run and you tell the developer that the change is ready to archive/);
    assert.doesNotMatch(s, /Apply ends without a stop only when the full suite has run/);
    assert.doesNotMatch(s, /covered every test of the project/);
    // the levels table: the full suite runs only on request
    assert.match(section('testing.md', 1), /\| full suite \| the whole test suite of the project \| only when the developer explicitly asks for it \(§6\), and in the project's CI \|/);
    assert.doesNotMatch(section('testing.md', 1), /once at the end of apply/);
  });
});

describe('a long run goes into the background', () => {
  const longRuns = () => bullet('Long runs in the background');

  // @scenario workflow/test-runs :: Full suite of 12 minutes
  test('a full suite of 12 minutes the developer asked for starts in the background and its result is read when it has ended', () => {
    const s = longRuns();
    assert.match(s, /A test run is long when its command's duration in `openspec\/test-commands\.md` is 2 minutes or more, or when it is wider than single test files \(the failed-only command, the full suite\) and no duration is written/);
    assert.match(s, /Start a long run with the Bash tool's background mode, end your step and read the result when the notice that it ended arrives/);
    assert.match(s, /Never start it as a foreground command, and never wait for it with repeated sleep-and-check commands/);
    assert.match(s, /a full suite the developer asked for, written as `— 12 min`, starts in the background, and its result is read when the run has ended/);
    assert.match(section('testing.md', 6), /Start it in the background when it is long \(§5\)/);
  });

  // @scenario workflow/test-runs :: Short one-file run stays in the foreground
  test('a one-file run of 1 minute is not long and may run in the foreground', () => {
    assert.match(longRuns(), /a one-file command written as `— 1 min` is not long and runs in the foreground/);
  });

  // @scenario workflow/test-runs :: Failed-only run without a duration
  test('the main agent starts a failed-only run without a duration in the background; a subagent starts no run in the background', () => {
    const s = longRuns();
    assert.match(s, /Long runs in the background, for the main agent, on every change/);
    assert.match(s, /a failed-only command without a duration starts in the background/);
    // the failed-only run is the main agent's own, while no subagent runs
    assert.match(bullet('The failed-only command only while no subagent runs'), /You use the failed-only command only for your own reruns while no subagent runs/);
    // a subagent's own rule is the foreground run with the 10-minute limit, stated in its definition
    assert.match(s, /A `task-implementer` subagent instead starts every run in the foreground with the 10-minute limit \(the section `## Tests` of its definition\)/);
    assert.match(implementer(), /Never start a run in the background and never wait for a run with sleep-and-check commands/);
    assert.doesNotMatch(implementer(), /Start a long run/);
  });

  // @scenario workflow/test-runs :: One-file run of 3 minutes
  test('a one-file run of 3 minutes in the main agent\'s end run starts in the background', () => {
    assert.match(longRuns(), /a one-file command written as `— 3 min` starts in the background in your end run of the change's own tests/);
    assert.match(section('testing.md', 6), /Start a run of the end run in the background when it is long \(§5\): a one-file command written as `— 3 min` starts in the background/);
  });
});

describe('a missing file or command never blocks the work', () => {
  // @scenario workflow/test-commands :: No file at apply
  test('without the file the agent runs the instructions\' commands and proposes the file in the ready message', () => {
    const s = section('testing.md', 8);
    assert.match(s, /When the file is missing, holds `none`, or lacks the command you need, find the command in the project's instructions, as before, and go on: never stop for the file/);
    assert.match(s, /On a change stamped 0\.7\.0 or later, unless the file holds `none`, the ready message proposes the commands you used that the file lacks: a missing file, section or line/);
    assert.match(s, /write them only after the developer confirms/);
    assert.match(section('apply.md', 9), /On a change stamped 0\.7\.0 or later, unless `openspec\/test-commands\.md` holds `none`, the ready message also proposes the test commands you used that the file lacks \(a missing file, section or line\); write them only after the developer confirms/);
  });

  // @scenario workflow/test-commands :: One command missing
  test('a missing one-file line is taken from the README and proposed in the ready message', () => {
    assert.match(section('testing.md', 8), /a file with a `Full suite:` line and no `One file:` line, and a README that runs one file with `make test FILE=<path>`: run the file with the README's command, and the ready message proposes adding ``One file: `make test FILE=<file>` `` to the file/);
  });

  // @scenario workflow/test-commands :: File says none
  test('a file with the single line none gets no proposal in the ready message', () => {
    assert.match(section('testing.md', 8), /A file with the single line `none` gets no proposal/);
    assert.match(section('apply.md', 9), /unless `openspec\/test-commands\.md` holds `none`/);
  });

  // @scenario workflow/test-commands :: Repository without a section
  test('a repository without a section takes its commands from the instructions and the ready message proposes the section', () => {
    assert.match(section('testing.md', 8), /a `\[frontend\]` group in a root file with a section for `backend` only takes its commands from the meta-repository's instructions and goes on, and the ready message proposes a `## Repository: frontend` section with the commands it used/);
    assert.match(section('metarepo.md', 4), /A repository without a section is handled as a missing command: take its commands from the meta-repository's instructions, go on, and propose the section in the ready message/);
  });

  // @scenario workflow/test-commands :: Draft covers every declared clone
  test('a draft in a meta-repository has a section per declared clone and root only when it names its own commands', () => {
    const s = section('testing.md', 8);
    assert.match(s, /A draft has a section for every declared clone, and a `## Repository: root` section only when the root's instructions name test commands of the root itself/);
    assert.match(s, /Never write a commands file inside a clone/);
  });
});

describe('a command that does not work is a stop', () => {
  // @scenario workflow/test-commands :: Unknown flag
  test('a command rejected before any test runs stops the agent; the file stays unchanged', () => {
    const s = section('testing.md', 8);
    assert.match(s, /A command of the file does not work when the shell or the tool it calls rejects the command itself before the project's tests are loaded: the command is not found, an option is unknown, a task or target is missing/);
    assert.match(s, /Then stop \(`openspec\/protocols\/apply\.md` §2\): show the developer the command and its output, and wait\. Do not replace the command and do not edit the file on your own/);
    assert.match(s, /the one-file command ends with the error "unknown option --reuse-db" before any test runs: stop and show the developer the command and that error; `openspec\/test-commands\.md` stays unchanged/);
  });

  // @scenario workflow/test-commands :: Failing tests are not this stop
  test('a command that runs the tests and some fail is a failing test with fix attempts', () => {
    assert.match(section('testing.md', 8), /When the command runs the tests and some of them fail, those are failing tests, handled with the fix attempts of §7, not this stop/);
  });

  // @scenario workflow/test-commands :: Import error in the group's code
  test('an import error in the project\'s code is a failing test, not the stop for a command', () => {
    assert.match(section('testing.md', 8), /An error in the project's code or tests \(an import, syntax or collection error\), for example an import error in the file the group has just changed, is a failing test too: fix the code, not the command/);
    assert.match(implementer(), /Failing tests and errors in the project's code or tests \(an import, syntax or collection error\) are failing tests, not this stop/);
  });

  // @scenario workflow/test-commands :: Command from the instructions does not work
  test('a command found in the instructions that does not work is handled as before', () => {
    assert.match(section('testing.md', 8), /A command found in the project's instructions, not in the file, that does not work is handled as before: look for the right command in the instructions, and ask the developer once when you find none/);
  });

  // @scenario workflow/test-commands :: Developer gives the right command
  test('the corrected command from the developer is written into the file and the stopped work goes on', () => {
    assert.match(section('testing.md', 8), /When the developer answers with the corrected command, write it into the file and go on with the stopped work/);
  });

  // @scenario workflow/test-commands :: Subagent meets the broken command
  test('a subagent that meets the broken command ends with a stop report and the main agent asks', () => {
    assert.match(implementer(), /When a command of `openspec\/test-commands\.md` does not start the tests \(the command is not found, an option is unknown, a task or target is missing, before any test runs\), stop and write a stop report with the command and its output; do not replace the command or edit the file/);
    assert.match(section('subagents.md', 7), /Test command\. A subagent that meets a command of `openspec\/test-commands\.md` that does not start the tests ends and reports the stop/);
    assert.match(section('testing.md', 8), /A `task-implementer` subagent that meets such a command ends with a stop report; the main agent asks the developer \(`openspec\/protocols\/subagents\.md` §7\)/);
  });

  // @scenario workflow/autonomous-apply :: Test command of the file does not start
  test('apply.md lists the test command of the file as a stop: show the command and its output and wait', () => {
    const s = section('apply.md', 2);
    assert.match(s, /Test command: a command of the project's `openspec\/test-commands\.md` does not start the tests: the shell or the tool rejects the command itself before any test runs, for example the one-file command ends with "no rule to make target 'test'"\. Stop, show the developer the command and that output, and wait instead of running another command/);
    assert.match(s, /A run that loads the tests and fails is a failing test, not this stop \(`openspec\/protocols\/testing\.md` §8\)/);
  });
});

describe('independent work goes on before the stop for a command', () => {
  // @scenario workflow/test-commands :: Other repository's groups go on
  test('the main agent completes the groups that do not need the command, then shows the command and its output', () => {
    const s = section('subagents.md', 7);
    assert.match(s, /Handle it like the environment stop: let the running subagents finish, complete through subagents the groups that do not need that command and do not depend on the stopped group, then show the developer the command and its output/);
    assert.match(s, /Example: in a meta-repository the one-file command of the `backend` section does not work and a `\[frontend\]` group does not depend on the stopped `\[backend\]` group: complete the frontend group through a subagent, then show the developer the backend command and its output/);
    assert.match(section('apply.md', 2), /The same holds for a test command that does not work, a failing check and a run cut at the time limit \(`openspec\/protocols\/subagents\.md` §7\)/);
  });

  // @scenario workflow/test-commands :: Every remaining group needs the command
  test('when every remaining group needs the command, no further group starts', () => {
    assert.match(section('subagents.md', 7), /When every remaining group needs the command, for example in a project with one repository where the one-file command does not work, start no further group and ask the developer/);
  });
});

describe('the main agent\'s rules of the lighter test loop', () => {
  // @scenario workflow/test-runs :: Full quality checks stay in the end run
  test('the project\'s full quality checks run once in the end run, also with a quick check in the file', () => {
    const s = section('testing.md', 6);
    assert.match(s, /The project's quality checks run here, once, also when `openspec\/test-commands\.md` has a `Quick check` item: with a README that names `make lint` and `make build`, run `make lint` and `make build` once/);
    assert.match(bullet('No wider run'), /A subagent runs no quality check but the quick check of §8; the project's full quality checks \(lint, types, build\) run once, in your end run of the change's own tests \(§6\)/);
  });

  test('every test run and quality-check run of apply writes its output to a log file in the system temporary folder', () => {
    const b = bullet('Test output in a log file');
    assert.match(b, /Every test run and quality-check run of apply, yours or a subagent's, sends its full output \(standard output and standard error\) to a new log file in the system temporary folder, never under the project folder, with a name no other run uses/);
    assert.match(b, /`make test FILE=api\/tests\/test_orders\.py > \$\{TMPDIR:-\/tmp\}\/sdd-<change>-<group or task>-<YYYYMMDDTHHMMSS>\.log 2>&1`/);
    assert.match(b, /Read the end of the log, or search it; never pipe a run into `tail`, `head` or `grep`/);
    assert.match(b, /E2E runs through `e2e-run\.mjs` do not change/);
  });

  // @scenario workflow/test-runs :: Failure without its details at the end of the log
  test('a failure without its details at the end of the log is searched in the same log, not run again', () => {
    const b = bullet('No rerun only for the output');
    assert.match(b, /Never run a test command or a quality check again without an edit in between only to see more of its output: read more of the same log/);
    assert.match(b, /the end of the log of a failed run of `api\/tests\/test_orders\.py` names one failing test but not its error message: search the same log for that test's error message, and do not run `api\/tests\/test_orders\.py` again before you edit a file/);
    assert.match(implementer(), /Never run a command again without an edit in between only to see more of its output: read more of the same log/);
  });

  // @scenario workflow/test-runs :: Rerun after the environment was fixed
  test('a rerun without an edit is allowed after the environment was fixed', () => {
    assert.match(bullet('No rerun only for the output'), /A rerun without an edit is allowed after the environment was fixed: the run of `api\/tests\/test_orders\.py` failed because the test database was not running, and after the environment stop the developer started it: run `api\/tests\/test_orders\.py` again/);
  });

  // @scenario workflow/test-runs :: Rerun after a wait for the shared test database
  test('a rerun without an edit is allowed after a wait for a shared test resource', () => {
    assert.match(bullet('No rerun only for the output'), /after a wait for a shared test resource: groups 2 and 3 both name `Shared: database` and use one fixed test database, and group 3's run of `api\/tests\/test_cart\.py` ended with "database is locked" while group 2's run held it: once group 2's run has ended, group 3 runs `api\/tests\/test_cart\.py` again/);
  });

  // @scenario workflow/test-runs :: Rerun after the developer's answer to a stop
  test('a rerun without an edit is allowed after the developer\'s answer to a stop', () => {
    assert.match(bullet('No rerun only for the output'), /after the developer's answer to a stop: a group stopped because its test needed a seed file, and the developer answered that the file is now in place: the new subagent that gets the rest of the group runs the group's failing test file again/);
  });

  // @scenario workflow/test-runs :: Main agent after the end-run fix
  test('after the end-run fix the main agent reruns the failing files with the one-file command, not the failed-only command', () => {
    assert.match(section('testing.md', 6), /with ``One file: `make test FILE=<file>` `` and ``Failed only: `make test-failed` `` in the file, you run `make test FILE=web\/src\/cart\.test\.ts` after the fix subagent, and not `make test-failed`/);
    assert.match(bullet('The failed-only command only while no subagent runs'), /After the end-run fix you run the failing test files with the one-file command \(§6\)/);
    const s8 = section('subagents.md', 8);
    assert.match(s8, /Then run the failed commands again yourself: only the failing files, each with the one-file command and not the failed-only command, and the failed quality checks, no second run of all the own test files/);
  });

  // @scenario workflow/test-runs :: Main agent reruns the full suite's failures
  test('the main agent reruns the failures of a requested full suite with the failed-only command, in the background', () => {
    assert.match(bullet('The failed-only command only while no subagent runs'), /for example to rerun the failures of a full suite the developer asked for: ``Failed only: `make test-failed` `` without a duration runs in the background/);
  });

  // @scenario workflow/test-runs :: No failed-only run while a subagent runs
  test('while a subagent runs, the main agent reruns a failing file with the one-file command', () => {
    const b = bullet('The failed-only command only while no subagent runs');
    assert.match(b, /A subagent never uses the failed-only command: parallel groups share the working folder and the test tool's last-run state/);
    assert.match(b, /While a subagent runs, rerun a failing file with the one-file command: the failing test file `api\/tests\/test_orders\.py` of the collision check of groups 2 and 3, while the subagent of group 4 still runs, runs with the one-file command, not `make test-failed`/);
  });

  test('a subagent\'s time-limit stop is handled like a command stop and never run in the background by the main agent', () => {
    assert.match(bullet('A subagent\'s time-limit stop'), /When a subagent stops because a command is written as longer than 10 minutes or its run reached the 10-minute limit, handle it like the stop for a command that does not work \(`openspec\/protocols\/subagents\.md` §7\); do not start that command in the background yourself/);
  });

  // @scenario workflow/test-runs :: Change stamped 0.12.0 after the update
  test('the rules on the quick check, the log file, the rerun after a fix and the foreground runs name no kit version', () => {
    const versionWording = /\d+\.\d+\.\d+|stamped (below|before)|older kit|older change|earlier rule|without the stamp/i;
    for (const title of ['Own test files only', 'Fix subagents too', 'Test output in a log file', 'No rerun only for the output', 'The failed-only command only while no subagent runs', 'A subagent\'s time-limit stop']) {
      assert.doesNotMatch(bullet(title), versionWording, `"${title}" names a version`);
    }
    const s8 = section('testing.md', 8);
    const quickAt = s8.indexOf('- The optional `Quick check` item');
    const quickEnd = s8.indexOf('- Every other line is free text');
    assert.ok(quickAt >= 0 && quickEnd > quickAt, 'the quick-check bullet of §8 and the bullet after it');
    const quick = s8.slice(quickAt, quickEnd);
    assert.doesNotMatch(quick, versionWording);
    // the definition's ## Tests names no kit version and keeps no earlier rule
    const t = implementer();
    const testsAt = t.indexOf('## Tests');
    const testsEnd = t.indexOf('## Report');
    assert.ok(testsAt >= 0 && testsEnd > testsAt, 'the sections ## Tests and ## Report');
    const tests = t.slice(testsAt, testsEnd);
    assert.doesNotMatch(tests, /\d+\.\d+\.\d+|older kit|older change|earlier rule|stamped (below|before)/i);
  });
});
