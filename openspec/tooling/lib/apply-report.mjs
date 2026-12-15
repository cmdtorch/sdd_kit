// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// Reader for the implementation report `apply-report.md` (format: openspec/protocols/apply.md), written by
// the AI in the change root at the end of the tasks, updated after the E2E stage and the consent list.
//
//   # Apply Report
//   ## Manual checks                            for QA after the archive; dangerous checks first
//   ### <capability-path> :: <scenario or case> — required before release   (the mark: dangerous only)
//   Reason: cannot be automated: <why>          or `dangerous: <why>`
//   Steps: <what to do>
//   Expected: <the outcome>
//   ## Not verified automatically               checks that should have been automated but did not run
//   ### <capability-path> :: <scenario or case>
//   Reason: <why it was not verified>
//   Consent: "<the developer's words>" (developer, <date>)
//   ## Weakened tests                           only with the developer's consent
//   ### <test file> :: <test name>              or `<file> :: lint rule <rule>`
//   Change: <what was weakened>
//   Reason: <why>
//   Consent: "<the developer's words>" (developer, <date>)
//   ## Repository: <name>                       meta-repository changes: one per repository of the task groups
//   Command: <a command you ran>               the change's own test files and quality checks (`Command: none`: no tests)
//   Result: <its result>                       (not judged)
//   ## Subagent runs                            optional: one line per subagent run, never judged
//   - <group | fix: <what> | own tests | full suite> — <tasks> — <model> — <test result>   (full suite: on request)
// An empty section says "None.". Fenced code and HTML comments are ignored. The parser only reads;
// check-apply-report judges the values.
import { toLines, fenceMask, stripComments, fold } from './markdown.mjs';
import { normName } from './spec-parser.mjs';

export const APPLY_REPORT = 'apply-report.md';
export const REQUIRED_MARK = 'required before release';
/** Section title -> key. */
export const REPORT_SECTIONS = { 'manual checks': 'manual', 'not verified automatically': 'unverified', 'weakened tests': 'weakened' };
export const SECTION_TITLES = { manual: 'Manual checks', unverified: 'Not verified automatically', weakened: 'Weakened tests' };

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const FIELD = /^\s*(?:[-*+]\s+)?\**(Reason|Steps|Expected|Consent|Change)\**\s*:\s*(.*)$/i;
const NONE = /^\(?\s*none\s*\.?\s*\)?$/i;
const REF = /^(\S+)\s*::\s*(.+)$/;
const REPOSITORY = /^repository\s*:\s*(.*)$/i;
const SUBAGENT_RUNS = 'subagent runs';
const REPO_FIELD = /^\s*(?:[-*+]\s+)?\**(Command|Result)\**\s*:\s*(.*)$/i;
const MARK = new RegExp(`\\s*[—–-]\\s*${REQUIRED_MARK}\\s*$`, 'i');

/**
 * Parses apply-report.md: {
 *   sections: { manual|unverified|weakened: { line, none: boolean, other: boolean } | null },
 *   entries: { manual: [entry], unverified: [entry], weakened: [entry] },
 *   problems: [{ line, message }],
 *   repositories: [{ name, line, commands: [text], results: [text] }]   (in order; a name may repeat)
 *   subagentRuns: { line, lines: [text] } | null   (non-empty lines, list markers stripped; never judged)
 * }; entry = { capability, name, required, reason, steps, expected, consent, change, line } ('' when absent).
 */
export function parseApplyReport(content) {
  const raw = toLines(content);
  const fences = fenceMask(raw);
  const lines = stripComments(raw, fences);
  const doc = { sections: { manual: null, unverified: null, weakened: null }, entries: { manual: [], unverified: [], weakened: [] }, problems: [], repositories: [], subagentRuns: null };
  let section = null;
  let entry = null;
  let repo = null;
  let runs = null;
  for (let i = 0; i < lines.length; i++) {
    if (fences[i]) continue;
    const line = lines[i];
    const n = i + 1;
    const h = line.match(HEADING);
    if (h) {
      const level = h[1].length;
      const title = h[2].trim();
      if (level === 1) continue;
      if (level === 2) {
        entry = null;
        repo = null;
        runs = null;
        if (fold(title) === SUBAGENT_RUNS) {
          section = null;
          runs = doc.subagentRuns || (doc.subagentRuns = { line: n, lines: [] });
          continue;
        }
        const r = title.replace(/`/g, '').match(REPOSITORY);
        if (r) {
          section = null;
          repo = { name: r[1].trim(), line: n, commands: [], results: [] };
          doc.repositories.push(repo);
          continue;
        }
        section = REPORT_SECTIONS[fold(title)] || null;
        if (!section) continue;
        if (doc.sections[section]) doc.problems.push({ line: n, message: `section "## ${SECTION_TITLES[section]}" appears twice` });
        else doc.sections[section] = { line: n, none: false, other: false };
        continue;
      }
      if (level === 3 && section) {
        const required = MARK.test(title);
        const ref = title.replace(MARK, '').replace(/`/g, '').match(REF);
        if (!ref) {
          entry = null;
          doc.problems.push({ line: n, message: `entry "### ${title}" under "${SECTION_TITLES[section]}" is not "### <capability-path> :: <name>"` });
          continue;
        }
        entry = { capability: ref[1], name: normName(ref[2]), required, reason: '', steps: '', expected: '', consent: '', change: '', line: n };
        doc.entries[section].push(entry);
      }
      continue;
    }
    if (runs) {
      if (line.trim()) runs.lines.push(line.trim().replace(/^[-*+]\s+/, ''));
      continue;
    }
    if (repo) {
      const r = line.match(REPO_FIELD);
      if (r && r[2].trim()) repo[r[1].toLowerCase() === 'command' ? 'commands' : 'results'].push(r[2].trim());
      continue;
    }
    if (!section || !line.trim()) continue;
    const f = line.match(FIELD);
    if (f && entry) {
      entry[f[1].toLowerCase()] = f[2].trim();
      continue;
    }
    if (!entry && NONE.test(line.trim())) doc.sections[section].none = true;
    else if (!entry) doc.sections[section].other = true;
  }
  return doc;
}

export const entryKey = (e) => `${e.capability} :: ${e.name}`;
