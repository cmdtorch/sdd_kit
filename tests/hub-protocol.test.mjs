// Text tests for change hub-client-answers (design §8): the agent's rules for the optional Hub module live in
// openspec/protocols/hub.md, the config fragment points to it, and the hook and tool texts that name it point to a
// protocol that exists. The agent itself is not run; each rule is checked where the agent reads it.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOOLS } from '../kit/openspec/tooling/bin/hub-mcp.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROTOCOL = join(REPO, 'kit', 'openspec', 'protocols', 'hub.md');
// collapse line breaks so phrases may wrap
const flat = (s) => s.replace(/\s+/g, ' ');
const raw = () => {
  assert.ok(existsSync(PROTOCOL), 'kit/openspec/protocols/hub.md is missing');
  return readFileSync(PROTOCOL, 'utf8');
};
const hub = () => flat(raw());

describe('hub protocol: the file', () => {
  test('is a managed kit file that applies only while the Hub module is on', () => {
    const text = raw();
    assert.ok(text.startsWith('<!-- sdd-kit: managed file.'), 'hub.md lacks the managed-file header');
    assert.match(flat(text), /# Hub protocol/);
    assert.match(hub(), /Applies only while the environment variables `SDD_HUB_URL` and `SDD_HUB_TOKEN` are both set/);
  });

  test('the config fragment points to the Hub protocol in its kit block', () => {
    const frag = readFileSync(join(REPO, 'kit', 'config-fragment.yaml'), 'utf8');
    const block = frag.split('# >>> sdd-kit >>>')[1].split('# <<< sdd-kit <<<')[0];
    assert.match(flat(block), /Hub of client answers \(only when `SDD_HUB_URL` and `SDD_HUB_TOKEN` are set\): openspec\/protocols\/hub\.md/);
  });

  test('the hooks and the pull tool that name the protocol name this file', () => {
    for (const f of ['hooks/hub-answers.mjs', 'bin/hub-mcp.mjs']) {
      assert.match(readFileSync(join(REPO, 'kit', 'openspec', 'tooling', f), 'utf8'), /openspec\/protocols\/hub\.md/, f);
    }
    assert.match(TOOLS.hub_pull.description, /openspec\/protocols\/hub\.md/);
  });
});

describe('hub/tools: the agent follows the Hub rules', () => {
  // @scenario hub/tools :: Developer asks for the link
  test('a request for the Hub link of a change is answered with the address the hub_url tool returns', () => {
    assert.match(hub(), /When the developer asks for the Hub link of a change, call `hub_url` with the change name and answer with the address it returns/);
    assert.match(hub(), /never build or guess an address yourself/);
    // the tool the rule names is the address tool, and its description says the same
    assert.equal(TOOLS.hub_url.command, 'url');
    assert.match(TOOLS.hub_url.description, /Use it when the developer asks for the Hub link/);
  });

  test('the changes a new-answers notice names are pulled', () => {
    assert.match(hub(), /When a notice says the client answered in the Hub, pull the answers of every change it names with `hub_pull`/);
    assert.match(hub(), /node openspec\/tooling\/bin\/hub\.mjs pull --change <change>/);
  });

  test('every conflict is shown with both values and settled only on the developer\'s decision', () => {
    assert.match(hub(), /Show the developer every question the pull did not write \(a conflict, an invalid answer, a question missing from the file\), with both values/);
    assert.match(hub(), /wait for their decision/);
    assert.match(hub(), /Never settle a question yourself/);
    assert.match(hub(), /`hub_settle` with `keep: repository` or `keep: client`/);
  });

  test('the agent never chooses questions for the client and never creates a link', () => {
    assert.match(hub(), /Never choose which questions go to the client, and never create, change or close a client link/);
  });

  test('no client answer is written into clarifications.md by hand', () => {
    assert.match(hub(), /Never write a client answer into `clarifications\.md` by hand/);
    assert.match(hub(), /Never add or remove the ` \(client\)` mark/);
  });
});

describe('hub/answers: after a pull', () => {
  // @scenario hub/answers :: Pull closes the Main round
  test('the agent analyses the pulled answers, adds follow-ups to the same round and goes on as after the developer\'s answers', () => {
    assert.match(hub(), /A pulled answer counts as an answer of its round like any other/);
    assert.match(hub(), /After a pull that wrote an answer, analyse the answers as `openspec\/protocols\/questions\.md` §5 says/);
    assert.match(hub(), /A follow-up goes into the same round with the next free number/);
    assert.match(hub(), /When the analysis finds nothing to ask and the round is closed, go on with planning as after the developer's answers: write the artifact that depends on the round in the same turn/);
    assert.match(hub(), /`openspec\/protocols\/planning\.md` §5/);
  });

  test('a pulled answer that changes an answer an artifact was written from is a changed answer', () => {
    assert.match(hub(), /A pulled answer that changes an answer an artifact was already written from is a changed answer \(`openspec\/protocols\/planning\.md` §7\)/);
    assert.match(hub(), /reset the summary answer of a round confirmed with `Looks correct`/);
  });

  // @scenario hub/answers :: Changed answer in a confirmed old round
  test('only a change stamped below 0.6.0 or unstamped keeps the summary confirmation that a pull resets', () => {
    assert.match(hub(), /On a change that keeps the summary confirmation \(stamped below 0\.6\.0 or unstamped\) the pull itself may reset the summary answer of a round confirmed with `Looks correct` to blank/);
  });
});

describe('hub/upload: which changes are uploaded', () => {
  // @scenario hub/upload :: Clarify change with questions
  test('the hook uploads every active change on the clarify schema with a clarifications.md', () => {
    assert.match(hub(), /At the end of each turn a hook uploads every active change on the `clarify` schema with a `clarifications\.md` whose files changed/);
  });
});
