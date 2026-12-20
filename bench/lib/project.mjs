// The project copy of one bench feature and the kit it gets (spec bench/run "A fresh project per feature",
// "Setup failure", "The kit of a git ref").
//
//   resolveKit(repo, ref)          { dir, label, version, ref } of the kit to install: without a ref the working tree
//                                  (`dir` is the repository, label `<kit version>-worktree`); with a ref, `kit/`,
//                                  `installer/` and `package.json` of that commit extracted by `git archive` into a
//                                  new temporary folder (label `<kit version>-<short commit id>`). An unknown ref
//                                  throws an Error that names it. The kit version is `kitVersion` of
//                                  `kit/openspec/tooling/kit.json`, else the `version` of `package.json`.
//   insideFolder(path, folder)     true when `path` (which may not exist yet) is `folder` or inside it, by real paths
//   setupProject({ source, workDir, id, kitDir, env })
//                                  copies `source` (without node_modules, .git and the project's run output) into a
//                                  new folder `<workDir>/<id>-XXXXXX`, makes it a git repository with one commit,
//                                  runs `${BENCH_NPM:-npm} install` and `node <kitDir>/installer/sdd-kit.mjs install
//                                  --yes` in it; resolves to { dir, ok, steps: [{ command, status, output }] }; the
//                                  first failing step ends the setup (ok false, its step last)
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, isAbsolute } from 'node:path';

// not copied: anywhere / only at the top of the project (the project's own run output)
const SKIP_ANYWHERE = new Set(['node_modules', '.git']);
const SKIP_TOP = new Set(['data', 'test-results', 'playwright-report']);

function git(repo, args, opts = {}) {
  return spawnSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...opts });
}

function versionOf(kitJson, packageJson) {
  try {
    const v = JSON.parse(kitJson).kitVersion;
    if (v) return v;
  } catch {
    // fall back to package.json
  }
  try {
    return JSON.parse(packageJson).version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

export function resolveKit(repo, ref = null) {
  if (!ref) {
    const read = (f) => (existsSync(join(repo, f)) ? readFileSync(join(repo, f), 'utf8') : '');
    const version = versionOf(read('kit/openspec/tooling/kit.json'), read('package.json'));
    return { dir: repo, label: `${version}-worktree`, version, ref: null };
  }
  const commit = git(repo, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  if (commit.status !== 0 || !commit.stdout.trim()) throw new Error(`unknown git ref "${ref}"`);
  const id = commit.stdout.trim();
  const short = git(repo, ['rev-parse', '--short', id]).stdout.trim();
  const show = (f) => {
    const r = git(repo, ['show', `${id}:${f}`]);
    return r.status === 0 ? r.stdout : '';
  };
  const version = versionOf(show('kit/openspec/tooling/kit.json'), show('package.json'));
  const dir = mkdtempSync(join(tmpdir(), 'sdd-bench-kit-'));
  const archive = git(repo, ['archive', '--format=tar', id, 'kit', 'installer', 'package.json'], { encoding: 'buffer' });
  if (archive.status !== 0) throw new Error(`git archive of "${ref}" failed: ${String(archive.stderr).trim()}`);
  const tar = spawnSync('tar', ['-x', '-C', dir], { input: archive.stdout, encoding: 'utf8' });
  if (tar.status !== 0) throw new Error(`extracting the kit of "${ref}" failed: ${tar.stderr.trim()}`);
  return { dir, label: `${version}-${short}`, version, ref };
}

/** The real path of `path`, resolving its nearest existing parent when it does not exist yet. */
function realOf(path) {
  let p = resolve(path);
  const rest = [];
  while (!existsSync(p)) {
    rest.unshift(basename(p));
    const up = dirname(p);
    if (up === p) break;
    p = up;
  }
  return join(realpathSync(p), ...rest);
}

export function insideFolder(path, folder) {
  const rel = relative(realOf(folder), realOf(path));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/** Runs one setup step; the output is standard output and standard error. */
function step(command, args, cwd, env) {
  const r = spawnSync(command, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const output = `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `${r.error.message}\n` : ''}`;
  return { command: [command, ...args].join(' '), status: r.status ?? 1, output };
}

export function setupProject({ source, workDir, id, kitDir, env = process.env }) {
  const dir = mkdtempSync(join(workDir, `${id}-`));
  cpSync(source, dir, {
    recursive: true,
    filter: (src) => {
      const name = basename(src);
      if (SKIP_ANYWHERE.has(name)) return false;
      return !(SKIP_TOP.has(name) && dirname(src) === resolve(source));
    },
  });
  const gitEnv = { ...env, GIT_AUTHOR_NAME: 'bench', GIT_AUTHOR_EMAIL: 'bench@localhost', GIT_COMMITTER_NAME: 'bench', GIT_COMMITTER_EMAIL: 'bench@localhost' };
  const [npm, ...npmPre] = (env.BENCH_NPM || 'npm').trim().split(/\s+/);
  const steps = [
    () => step('git', ['init', '-q'], dir, gitEnv),
    () => step('git', ['add', '-A'], dir, gitEnv),
    () => step('git', ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'Base project'], dir, gitEnv),
    () => step(npm, [...npmPre, 'install'], dir, env),
    () => step(process.execPath, [join(kitDir, 'installer', 'sdd-kit.mjs'), 'install', '--yes'], dir, env),
  ];
  const done = [];
  for (const run of steps) {
    const s = run();
    done.push(s);
    if (s.status !== 0) return { dir, ok: false, steps: done };
  }
  return { dir, ok: true, steps: done };
}
