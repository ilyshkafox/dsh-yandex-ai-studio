// Validate the publication package: locale parity, meta.detail targets, manifest invariants.
// Exit code 1 when any problem is found; used by CI and locally.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const langs = ['en', 'ru', 'zh', 'ja', 'es', 'fr', 'de', 'pt'];
const problems = [];

const en = JSON.parse(fs.readFileSync(path.join(root, 'locale', 'en.json'), 'utf8'));
const enKeys = Object.keys(en.panel).sort().join(',');

for (const lang of langs) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(path.join(root, 'locale', lang + '.json'), 'utf8'));
  } catch (error) {
    problems.push(`${lang}: invalid JSON (${error.message})`);
    continue;
  }
  if (!data.meta?.title || !data.meta?.description) problems.push(`${lang}: meta.title/description missing`);
  if (Object.keys(data.panel ?? {}).sort().join(',') !== enKeys) problems.push(`${lang}: panel keys differ from en`);
  if (lang === 'en') {
    if (data.meta?.detail) problems.push('en: unexpected meta.detail');
  } else if (data.meta?.detail !== `docs/README.${lang}.md`) {
    problems.push(`${lang}: meta.detail missing or wrong`);
  } else if (!fs.existsSync(path.join(root, data.meta.detail))) {
    problems.push(`${lang}: detail document missing`);
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (pkg.name !== 'dsh-yandex-ai-studio') problems.push('package.json: unexpected name');
if (!/^\d+\.\d+\.\d+/.test(pkg.version ?? '')) problems.push('package.json: version not semver');
if (pkg.private) problems.push('package.json: private must be removed for publication');
if (typeof pkg.engines?.dsh !== 'string' || pkg.engines.dsh === '') problems.push('package.json: engines.dsh missing');
if (!(pkg.files ?? []).includes('docs')) problems.push('package.json: files missing docs');

const patch = fs.readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8');
if (!patch.includes("name: 'dsh-yandex-ai-studio'")) problems.push('cordis.patch.yml: package name not updated');
const client = fs.readFileSync(path.join(root, 'client.js'), 'utf8');
if (!client.includes("id: 'dsh-yandex-ai-studio'")) problems.push('client.js: module id not updated');
if (client.includes('@local/')) problems.push('client.js: stale @local reference');

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('package validation OK');