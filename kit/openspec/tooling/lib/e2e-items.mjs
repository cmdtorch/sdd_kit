// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// The items of a change that need an E2E test (openspec/protocols/e2e.md), shared by check-e2e (the archive
// coverage) and e2e-run.mjs (the selection of the change's test files): the scenarios under "## Scenarios" of
// e2e.md that exist in the change's delta specs, and in a meta-repository also every plan row with the level `e2e`
// (verification-plan.md). And the files of the E2E test folder that reference one of them by @scenario
// (lib/markers.mjs: git listing and openspec/markers-ignore respected).
import { collectMarkers } from './markers.mjs';
import { loadChangeDeltas, changeScenarios } from './spec-parser.mjs';
import { changeDir, readChangeFile } from './project.mjs';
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
 * Returns { items: [{capability, name, label}], unknown: [listed scenarios of "## Scenarios" that are not
 * scenarios of the delta specs] }.
 */
export function e2eItems(root, change, record) {
  const items = [];
  const unknown = [];
  const known = new Set(changeScenarios(loadChangeDeltas(root, changeDir(root, change))).map((s) => `${s.capability}\0${s.scenario}`));
  const add = (capability, name) => items.push({ capability, name, label: `E2E scenario "${name}" (${capability})` });
  for (const s of record.scenarios) {
    if (!known.has(`${s.capability}\0${s.scenario}`)) {
      unknown.push(s);
      continue;
    }
    add(s.capability, s.scenario);
  }
  // meta-repository: `e2e` plan rows count like listed scenarios
  for (const row of e2ePlanRows(root, change)) {
    if (items.some((i) => i.capability === row.capability && i.name === row.scenario)) continue;
    add(row.capability, row.scenario);
  }
  return { items, unknown };
}

/** The reference to write above an E2E test of `item`. */
export const itemReference = (item) => `@scenario ${item.capability} :: ${item.name}`;

/**
 * The @scenario references in the E2E test folder `folder` (project-relative, normalized), read once on first use:
 * Map<key, Set<file>> with key `capability\0name`.
 */
export function folderRefs(root, folder) {
  let map = null;
  return {
    get scenario() {
      if (map) return map;
      map = new Map();
      for (const m of collectMarkers(root, { under: folder })) {
        const k = `${m.capability}\0${m.scenario}`;
        if (!map.has(k)) map.set(k, new Set());
        map.get(k).add(m.file);
      }
      return map;
    },
  };
}

/** The files (project-relative) of the folder that reference `item`, given folderRefs. */
export function filesOfItem(refs, item) {
  return [...(refs.scenario.get(`${item.capability}\0${item.name}`) ?? [])];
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
