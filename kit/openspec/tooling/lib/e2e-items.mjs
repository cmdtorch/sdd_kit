// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// The items of a change that need an E2E test (openspec/protocols/e2e.md), shared by check-e2e (the archive
// coverage) and e2e-run.mjs (the selection of the change's test files):
//   on clarify-ai-qa / clarify-qa the test cases labelled `e2e` (test-cases.md);
//   on clarify / lean the scenarios under "## Scenarios" of e2e.md that exist in the change's delta specs;
//   in a meta-repository also every plan row with the level `e2e` (verification-plan.md).
// And the files of the E2E test folder that reference one of them (@case / @scenario, lib/markers.mjs: git
// listing and openspec/markers-ignore respected).
import { collectCaseRefs, collectMarkers } from './markers.mjs';
import { parseTestCases, TEST_CASES_FILE } from './test-cases.mjs';
import { loadChangeDeltas, changeScenarios } from './spec-parser.mjs';
import { changeDir, readChangeFile, hasTestCases } from './project.mjs';
import { parsePlan, E2E_LEVEL } from './plan.mjs';
import { followsMetarepo } from './clones.mjs';

/**
 * The plan rows with the level `e2e` of a meta-repository change, one per scenario:
 * [{capability, scenario, line}]; [] for any other change.
 */
export function e2ePlanRows(root, change) {
  if (!followsMetarepo(root, change)) return [];
  const out = new Map();
  for (const r of parsePlan(readChangeFile(root, change, 'verification-plan.md') || '').coverage.rows) {
    const k = `${r.capability}\0${r.scenario}`;
    if (r.level === E2E_LEVEL && !out.has(k)) out.set(k, { capability: r.capability, scenario: r.scenario, line: r.line });
  }
  return [...out.values()];
}

/**
 * The items of the change that need an E2E test. `record`: the parsed e2e.md (lib/e2e-record.mjs).
 * Returns { items: [{kind: 'case'|'scenario', capability, name, label}], unknown: [listed scenarios of
 * "## Scenarios" that are not scenarios of the delta specs (clarify / lean)] }.
 */
export function e2eItems(root, change, record, schema) {
  const items = [];
  const unknown = [];
  if (hasTestCases(schema)) {
    const content = readChangeFile(root, change, TEST_CASES_FILE);
    if (content !== null) {
      for (const c of parseTestCases(content).capabilities) {
        for (const s of c.scenarios) {
          for (const k of s.cases) {
            if ((k.labels || []).includes('e2e')) items.push({ kind: 'case', capability: c.name, name: k.name, label: `E2E case "${k.name}" (${c.name})` });
          }
        }
      }
    }
  } else {
    const known = new Set(changeScenarios(loadChangeDeltas(root, changeDir(root, change))).map((s) => `${s.capability}\0${s.scenario}`));
    for (const s of record.scenarios) {
      if (!known.has(`${s.capability}\0${s.scenario}`)) {
        unknown.push(s);
        continue;
      }
      items.push({ kind: 'scenario', capability: s.capability, name: s.scenario, label: `E2E scenario "${s.scenario}" (${s.capability})` });
    }
  }
  // meta-repository: `e2e` plan rows count like listed scenarios
  for (const row of e2ePlanRows(root, change)) {
    if (items.some((i) => i.kind === 'scenario' && i.capability === row.capability && i.name === row.scenario)) continue;
    items.push({ kind: 'scenario', capability: row.capability, name: row.scenario, label: `E2E scenario "${row.scenario}" (${row.capability})` });
  }
  return { items, unknown };
}

/** The reference keyword of an item: `@case` or `@scenario`. */
export const refKeyword = (kind) => (kind === 'case' ? '@case' : '@scenario');

/**
 * The references in the E2E test folder `folder` (project-relative, normalized), by kind, read once:
 * { case: Map<key, Set<file>>, scenario: Map<key, Set<file>> } with key `capability\0name`.
 */
export function folderRefs(root, folder) {
  const index = (found) => {
    const map = new Map();
    for (const [capability, name, file] of found) {
      const k = `${capability}\0${name}`;
      if (!map.has(k)) map.set(k, new Set());
      map.get(k).add(file);
    }
    return map;
  };
  let cases = null;
  let scenarios = null;
  return {
    get case() {
      return (cases ??= index(collectCaseRefs(root, { under: folder }).map((m) => [m.capability, m.name, m.file])));
    },
    get scenario() {
      return (scenarios ??= index(collectMarkers(root, { under: folder }).map((m) => [m.capability, m.scenario, m.file])));
    },
  };
}

/** The files (project-relative) of the folder that reference `item`, given folderRefs. */
export function filesOfItem(refs, item) {
  return [...(refs[item.kind].get(`${item.capability}\0${item.name}`) ?? [])];
}

/**
 * The files of the E2E test folder `folder` that reference one of `items`, sorted:
 * [{file (project-relative), rel (relative to the folder)}].
 */
export function e2eTestFiles(root, folder, items) {
  const refs = folderRefs(root, folder);
  const files = new Set(items.flatMap((item) => filesOfItem(refs, item)));
  return [...files].sort().map((file) => ({ file, rel: folder && file.startsWith(`${folder}/`) ? file.slice(folder.length + 1) : file }));
}
