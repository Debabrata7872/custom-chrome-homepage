import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { bumpSemver, detectBumpType, formatDisplayVersion } from './version-utils.mjs';

const ROOT = process.cwd();
const PKG_PATH = path.join(ROOT, 'package.json');
const LOCK_PATH = path.join(ROOT, 'package-lock.json');
const MANIFEST_PATH = path.join(ROOT, 'public', 'manifest.json');

function git(args, allowFail = false) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch {
    if (allowFail) return '';
    throw new Error(`git ${args.join(' ')} failed`);
  }
}

function updateJsonVersion(filePath, nextVersion, updateRootPackage = false) {
  if (!fs.existsSync(filePath)) return false;
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  let changed = false;

  if (parsed.version !== nextVersion) {
    parsed.version = nextVersion;
    changed = true;
  }
  if (updateRootPackage && parsed.packages?.[''] && parsed.packages[''].version !== nextVersion) {
    parsed.packages[''].version = nextVersion;
    changed = true;
  }

  if (changed) {
    const trailingNewline = raw.endsWith('\n') ? '\n' : '';
    fs.writeFileSync(filePath, `${JSON.stringify(parsed, null, 2)}${trailingNewline}`, 'utf8');
  }
  return changed;
}

function getCommitMessagesForHook(mode) {
  if (mode === 'merge') {
    const origHead = git(['rev-parse', '--verify', 'ORIG_HEAD'], true);
    if (origHead) {
      return git(['log', `${origHead}..HEAD`, '--format=%s%n%b'], true);
    }
  }

  const prevMain = git(['rev-parse', '--verify', 'HEAD^1'], true);
  if (prevMain) {
    return git(['log', `${prevMain}..HEAD`, '--format=%s%n%b'], true);
  }
  return git(['log', '-1', '--format=%s%n%b'], true);
}

function main() {
  const args = process.argv.slice(2);
  const hookMode = args.find((a) => a === 'commit' || a === 'merge') || null;
  const manualLevel = args.find((a) => ['major', 'minor', 'patch'].includes(a)) || null;
  const noCommit = args.includes('--no-commit');

  if (hookMode) {
    const branch = git(['rev-parse', '--abbrev-ref', 'HEAD'], true);
    if (branch !== 'main') return;

    const latestSubject = git(['log', '-1', '--format=%s'], true);
    if (!latestSubject || latestSubject.startsWith('chore(release):') || /\[skip-version\]/i.test(latestSubject)) {
      return;
    }
  }

  const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));
  const currentSemver = pkg.version || '1.0.0';

  const bumpType = manualLevel || detectBumpType(getCommitMessagesForHook(hookMode || 'commit'));
  const nextSemver = bumpSemver(currentSemver, bumpType);
  const displayVersion = formatDisplayVersion(nextSemver);

  const changedFiles = [];
  if (updateJsonVersion(PKG_PATH, nextSemver)) changedFiles.push('package.json');
  if (updateJsonVersion(LOCK_PATH, nextSemver, true)) changedFiles.push('package-lock.json');
  if (updateJsonVersion(MANIFEST_PATH, nextSemver)) changedFiles.push('public/manifest.json');

  if (changedFiles.length === 0) return;

  console.log(`Version bumped (${bumpType}): ${formatDisplayVersion(currentSemver)} -> ${displayVersion}`);

  if (hookMode && !noCommit) {
    git(['add', ...changedFiles]);
    git(['commit', '-m', `chore(release): v${displayVersion}`, '--no-verify', '--only', ...changedFiles]);
  }
}

main();
