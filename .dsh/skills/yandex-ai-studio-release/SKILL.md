---
name: yandex-ai-studio-release
description: "Release flow for the dsh-yandex-ai-studio plugin: changelog, tests, tagging via scripts/release.ps1, and the GitHub Release that triggers the pipeline publishing to npm and updating the plugin catalog."
whenToUse: "When releasing a new version of the dsh-yandex-ai-studio plugin, re-running a failed release, or diagnosing npm publication or catalog-update failures."
---

# Releasing dsh-yandex-ai-studio

The repository ships through one GitHub Actions pipeline, `.github/workflows/release.yml`
(workflow name `pipeline`): the `check` job gates the two release acts, `publish`
(npm, trusted publishing) and `update-catalog` (merge request in
`ilyshkafox/dsh-plugin-catalog`). **A published GitHub Release is the act that
triggers both** — creating one ships the package to npm.

## Before releasing

1. `git status` — know exactly what is uncommitted. Never commit, tag, or push
   without the user's explicit permission for the current task (see `lessons.md`).
2. `CHANGELOG.md`: add a `## v<version>` section with `### Изменения` and
   `### English` subsections describing the change. Write the section before the
   release; the release script only bumps the version.
3. Do not edit `version` in `package.json` by hand — the release script bumps it.
4. Compatibility: if the plugin's DSH surfaces or `engines.dsh` changed, keep the
   support matrix in `tests/engines.test.js` (ACCEPTED/REJECTED) in sync with the
   range and run `npm test`. Diagnose compatibility failures with the
   `dsh-upgrade-plugin` skill first.

## Release

```powershell
pwsh -NoProfile -File scripts/release.ps1 <version>
```

The script bumps `version` in `package.json`, runs `git add -A`, commits
`Release v<version>`, tags `v<version>`, and pushes the branch and the tag. It
refuses when the tag already exists.

## GitHub Release

Create it only after the tag is pushed:

```powershell
gh release create v<version> --title "v<version>" --notes-file <notes-file>
```

- **The title carries only the version** (e.g. `v1.2.1`), never a description.
- Notes: the CHANGELOG section (RU + EN) from a UTF-8 file via `--notes-file`.

The pipeline then runs `check` → `publish` + `update-catalog`:

- `publish` publishes to npm via trusted publishing (OIDC). The workflow file must
  keep its `release.yml` filename — the npm trusted-publisher trust pins it. The
  job is idempotent: a version already on npm is a no-op. Prerelease versions
  publish under the `next` dist-tag.
- `update-catalog` records the version in
  `ilyshkafox/dsh-plugin-catalog/plugins/dsh-yandex-ai-studio.json`, pinned to the
  release commit, opens an MR from the per-release branch
  `dsh-yandex-ai-studio-<version>`, merges it, and deletes the branch. Re-runs are
  idempotent: an already-recorded version is left untouched (no timestamp churn),
  and a leftover open MR is merged and its branch deleted.

## Verify

```powershell
gh run list --workflow=release.yml --limit=1        # conclusion: success
npm view dsh-yandex-ai-studio version dist-tags     # latest = <version>
gh api repos/ilyshkafox/dsh-plugin-catalog/contents/plugins/dsh-yandex-ai-studio.json -H "Accept: application/vnd.github.raw"
gh api repos/ilyshkafox/dsh-plugin-catalog/branches --jq ".[].name"   # only master
gh api "repos/ilyshkafox/dsh-plugin-catalog/pulls?state=open"          # no open PRs
```

Right after `npm publish`, `npm view` can 404 for a few minutes (registry
propagation) — wait and retry before concluding failure. The local DSH profile
that installs this plugin via `link:` picks the new version up automatically.

## When a step fails

1. Fix the cause on `main`, push, then re-run without re-releasing:

   ```powershell
   gh workflow run release.yml --ref main -f commit=<40-hex release commit>
   ```

   The `commit` input pins the catalog entry; without it the checked-out ref's
   HEAD is pinned. Both acts are idempotent, so re-running is safe.
2. Read logs with `gh run view <run-id> --log-failed`.
3. Known traps:
   - npm `E422 ... "repository.url" is ""` — `package.json` must carry a
     `repository.url` matching `https://github.com/ilyshkafox/dsh-yandex-ai-studio`
     (npm provenance verification).
   - The release tag must equal the `package.json` version.
   - Catalog merge `405 Base branch was modified` — GitHub can answer that right
     after PR creation or a force-push; the workflow retries the merge six times.
     A leftover open MR is merged by the next run.
   - The catalog job skips with a `::notice::` when the `CATALOG_REPO_TOKEN`
     repository secret is missing; the run still succeeds.
   - `publish` needs the `id-token: write` permission and the npm trusted-publisher
     configuration (workflow filename `release.yml`, allowed action `npm publish`).