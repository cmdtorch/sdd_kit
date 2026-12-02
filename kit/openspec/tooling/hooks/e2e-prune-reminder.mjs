#!/usr/bin/env node
// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// e2e-prune-reminder — PostToolUse hook (Bash). Never blocks and changes no file. After `openspec archive <change>`
// it tells Claude to prune the archived change's E2E tests (openspec/protocols/e2e.md §13) when:
//   - the archive succeeded: openspec/changes/<change> no longer exists and openspec/changes/archive/ holds a
//     folder <date>-<change> (the newest one when several match); a failed or blocked archive leaves the active
//     folder, so no reminder
//   - the archived change has a kit schema, and its e2e.md has a mode other than `skipped` and a `Tests:` folder
// The reminder names the archived change and the command that lists its tests for pruning:
//   node openspec/tooling/bin/e2e-prune.mjs --change archive/<date>-<change>
// The change names come from archiveTargets (lib/project.mjs), shared with archive-gate.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { runHook, hookRoot, addContext } from '../lib/hook-io.mjs';
import { archiveTargets, changeDir, isKitSchema, schemaOfDir, readIn } from '../lib/project.mjs';
import { parseE2eRecord, E2E_FILE, SKIPPED } from '../lib/e2e-record.mjs';
import { isMain } from '../lib/report.mjs';

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The newest archive folder `<date>-<name>` of a change, or null. */
export function archivedFolder(root, name) {
  const dir = join(root, 'openspec', 'changes', 'archive');
  if (!existsSync(dir)) return null;
  const re = new RegExp(`^\\d{4}-\\d{2}-\\d{2}-${escape(name)}$`);
  const found = readdirSync(dir).filter((n) => re.test(n) && statSync(join(dir, n)).isDirectory()).sort();
  return found.length ? found[found.length - 1] : null;
}

/** The reminder for a PostToolUse input, or null. */
export function pruneReminder(input) {
  if (input.tool_name !== 'Bash') return null;
  const root = hookRoot(input);
  if (!root) return null;
  const out = [];
  for (const name of new Set(archiveTargets(String(input.tool_input?.command || '')))) {
    if (!name || name.includes('/') || existsSync(changeDir(root, name))) continue;
    const folder = archivedFolder(root, name);
    if (!folder) continue;
    const dir = join(root, 'openspec', 'changes', 'archive', folder);
    if (!isKitSchema(schemaOfDir(dir))) continue;
    const content = readIn(dir, E2E_FILE);
    if (content === null) continue;
    const record = parseE2eRecord(content);
    if (record.mode === SKIPPED || !record.tests) continue;
    const change = `archive/${folder}`;
    out.push(
      `sdd-kit e2e-prune-reminder: change "${name}" is archived as ${change} and has E2E tests in ${record.tests}. ` +
        `Prune them now: run node openspec/tooling/bin/e2e-prune.mjs --change ${change} and follow openspec/protocols/e2e.md §13 ` +
        '(keep the main path, delete what is covered below the interface; nothing is deleted before the developer agrees).',
    );
  }
  return out.length ? out.join('\n') : null;
}

if (isMain(import.meta.url)) {
  runHook('e2e-prune-reminder', (input) => {
    const text = pruneReminder(input);
    if (text) addContext('PostToolUse', text);
  });
}
