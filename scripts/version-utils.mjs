/**
 * Parses a semver string into numeric [major, minor, patch] parts.
 */
export function parseSemver(versionStr) {
  const parts = String(versionStr || '1.0.0')
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((n) => Number.parseInt(n, 10));

  return [
    Number.isFinite(parts[0]) ? parts[0] : 1,
    Number.isFinite(parts[1]) ? parts[1] : 0,
    Number.isFinite(parts[2]) ? parts[2] : 0
  ];
}

/**
 * Formats 1.0.0 -> "1.0", 1.2.0 -> "1.2", 1.2.1 -> "1.2.1".
 */
export function formatDisplayVersion(versionStr) {
  const [major, minor, patch] = parseSemver(versionStr);
  return patch > 0 ? `${major}.${minor}.${patch}` : `${major}.${minor}`;
}

/**
 * Computes next 3-part semver from a bump type ('major' | 'minor' | 'patch').
 */
export function bumpSemver(currentSemver, bumpType) {
  const [major, minor, patch] = parseSemver(currentSemver);
  if (bumpType === 'major') return `${major + 1}.0.0`;
  if (bumpType === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/**
 * Determines bump level from one or more git commit messages.
 * Priority: major (BREAKING CHANGE / !:) > minor (feat) > patch (fix / other).
 */
export function detectBumpType(commitsText) {
  const text = String(commitsText || '');
  if (!text.trim()) return 'patch';

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const hasMajor = lines.some(
    (line) =>
      /BREAKING CHANGE/i.test(line) ||
      /\[major\]/i.test(line) ||
      /^[a-z]+(\([^)]+\))?!:/i.test(line)
  );
  if (hasMajor) return 'major';

  const hasMinor = lines.some(
    (line) => /^feat(\([^)]+\))?:/i.test(line) || /\[minor\]/i.test(line)
  );
  if (hasMinor) return 'minor';

  return 'patch';
}
