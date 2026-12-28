/**
 * Layer-1 compatibility tests: the engines.dsh range and the bundle manifest,
 * checked without installing DSH.
 *
 * The matcher below is copied verbatim from the DSH check
 * (`@deepseek-ai/dsh-app-boot`, src/plugin-compatibility.ts):
 *
 *     semver.satisfies(runtimeVersion, range, { includePrerelease: true })
 *
 * so this suite rejects exactly the versions the running DSH rejects, and the
 * `semver` devDependency is kept on the same major DSH depends on (^7.8.5).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import semver from 'semver';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

/** Verbatim copy of the DSH engines.dsh matcher. */
function satisfies(runtimeVersion, range) {
  return range.trim() !== '' && semver.satisfies(runtimeVersion, range, { includePrerelease: true });
}

const range = manifest.engines?.dsh;

// Support matrix — the contract this package declares. The 0.2 branch keeps its
// original entry point (0.2.2-rc.5); the 0.3 branch starts exactly at the
// runtime the plugin was verified against (0.3.0-rc.1); the 0.4 branch starts
// at the runtime this update was verified against (0.4.0-rc.1). Prereleases
// older than each branch's rc.1 are deliberately outside.
const ACCEPTED = [
  '0.2.2-rc.5',
  '0.2.3',
  '0.2.9',
  '0.3.0-rc.1',
  '0.3.0',
  '0.3.5',
  '0.4.0-rc.1',
  '0.4.0-rc.2',
  '0.4.0',
  '0.4.9',
];
const REJECTED = [
  '0.2.1',
  '0.2.2-rc.4',
  '0.3.0-alpha.1',
  '0.4.0-alpha.3',
  '0.5.0',
  '1.0.0',
];

function majorOf(version) {
  return Number.parseInt(String(version).split('.')[0], 10);
}

test('the semver library matches the major DSH depends on', () => {
  // DSH pins semver ^7.8.5; a different major could match differently.
  const semverVersion = JSON.parse(readFileSync(join(ROOT, 'node_modules', 'semver', 'package.json'), 'utf8')).version;
  assert.equal(majorOf(semverVersion), 7,
    `semver ${semverVersion} is installed, but DSH depends on semver ^7.8.5`);
});

test('engines.dsh is a valid, non-empty semver range', () => {
  assert.equal(typeof range, 'string', 'engines.dsh must be a string');
  assert.notEqual(range.trim(), '', 'an empty engines.dsh rejects every version');
  assert.doesNotThrow(() => new semver.Range(range), `engines.dsh is not a valid range: ${range}`);
});

test('plugin identity fields are well-formed', () => {
  assert.equal(typeof manifest.name, 'string');
  assert.notEqual(manifest.name.trim(), '');
  assert.ok(semver.valid(manifest.version), `version must be valid semver, got ${manifest.version}`);
  assert.equal(manifest.type, 'module', 'index.js uses ESM; type must stay "module"');
});

test('the range accepts every supported DSH version', () => {
  for (const version of ACCEPTED) {
    assert.ok(satisfies(version, range),
      `DSH ${version} is in the support matrix but engines.dsh "${range}" rejects it`);
  }
});

test('the range rejects every unsupported DSH version', () => {
  for (const version of REJECTED) {
    assert.ok(!satisfies(version, range),
      `DSH ${version} is outside the support matrix but engines.dsh "${range}" accepts it`);
  }
});

test('every exports target resolves to existing files', () => {
  for (const [subpath, target] of Object.entries(manifest.exports)) {
    assert.match(target, /^\.\//, `exports["${subpath}"] must be a relative path, got ${target}`);
    if (target.includes('*')) {
      // Glob export such as "./locale/*.json": the directory must exist and hold matches.
      const dir = join(ROOT, target.slice(2, target.indexOf('*', 2)).replace(/\/$/, ''));
      const ext = target.slice(target.lastIndexOf('*') + 1);
      const found = existsSync(dir) && readdirSync(dir).some((name) => name.endsWith(ext));
      assert.ok(found, `exports["${subpath}"] -> ${target}: no file matches in ${dir}`);
    } else {
      assert.ok(existsSync(join(ROOT, target.slice(2))),
        `exports["${subpath}"] -> ${target}: file missing on disk`);
    }
  }
});

test('files covers every runtime file', () => {
  const files = Array.isArray(manifest.files) ? manifest.files : [];
  for (const entry of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg']) {
    assert.ok(files.includes(entry), `files must list the runtime entry ${entry}`);
  }
  assert.ok(files.some((entry) => entry.startsWith('locale/')), 'files must list the locale dictionaries');
  assert.ok(files.includes('docs'), 'files must list the docs directory');
  for (const entry of files) {
    if (entry.includes('*')) continue; // globs are checked by the exports test
    assert.ok(existsSync(join(ROOT, entry)), `files entry missing on disk: ${entry}`);
  }
});

test('the dsh manifest section is well-formed', () => {
  assert.equal(manifest.dsh?.bundle?.patch, './cordis.patch.yml', 'dsh.bundle.patch must point at the patch file');
  assert.ok(existsSync(join(ROOT, 'cordis.patch.yml')), 'cordis.patch.yml missing');
  assert.equal(manifest.dsh?.client?.platform, 'web');
  assert.equal(manifest.dsh?.client?.immediately, true);
  // The patch inserts the row this package is known by.
  const patch = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8');
  assert.match(patch, /yandex-ai-studio/, 'the patch must insert the yandex-ai-studio row');
});