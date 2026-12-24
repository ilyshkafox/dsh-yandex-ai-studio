# Release helper: bump the version, commit, tag, and push branch + tag in one step.
# Usage:  pwsh -NoProfile -File scripts/release.ps1 <version> [-DryRun]
# Example: pwsh -NoProfile -File scripts/release.ps1 1.1.0
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$Version,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

if ($Version -notmatch '^\d+\.\d+\.\d+(?:[-.][0-9A-Za-z.-]+)?$') {
    throw "Version must be semver like 1.2.3, got: $Version"
}
$tag = "v$Version"

# Tag existence without capturing git output: loose ref file or packed-refs entry.
$looseTag = Join-Path $repo ".git\refs\tags\$tag"
$packedRefs = Join-Path $repo '.git\packed-refs'
$tagExists = Test-Path -LiteralPath $looseTag
if (-not $tagExists -and (Test-Path -LiteralPath $packedRefs)) {
    $tagExists = [bool](Select-String -LiteralPath $packedRefs -Pattern ("refs/tags/" + [regex]::Escape($tag) + "$"))
}
if ($tagExists) { throw "Tag $tag already exists" }

# Current branch from .git/HEAD without capturing git output.
$head = (Get-Content -LiteralPath (Join-Path $repo '.git\HEAD') -Raw).Trim()
if ($head -notmatch '^ref:\s+refs/heads/(.+)$') { throw 'HEAD is detached; check out a branch first' }
$branch = $Matches[1]

# Bump "version" in package.json in place, keeping the file formatting and no BOM.
# Idempotent: if an earlier run already wrote the target version (e.g. it died
# before the commit), the rewrite is the same value and must not be an error.
$pkgPath = Join-Path $repo 'package.json'
$raw = [System.IO.File]::ReadAllText($pkgPath)
$bumped = [regex]::Replace($raw, '("version"\s*:\s*")[^"]+(")', '${1}' + $Version + '${2}', 1)
if ($bumped -eq $raw -and $raw -notmatch ('"version"\s*:\s*"' + [regex]::Escape($Version) + '"')) {
  throw 'version field not found in package.json'
}

function Invoke-Step {
    param([string[]]$Command)
    Write-Host ('> ' + ($Command -join ' '))
    if ($DryRun) { return }
    & $Command[0] @($Command[1..($Command.Count - 1)])
    if ($LASTEXITCODE -ne 0) { throw "command failed: $($Command -join ' ')" }
}

if (-not $DryRun) {
    [System.IO.File]::WriteAllText($pkgPath, $bumped, (New-Object System.Text.UTF8Encoding($false)))
}
Invoke-Step @('git', 'add', '-A')
Invoke-Step @('git', 'commit', '-m', "Release $tag")
Invoke-Step @('git', 'tag', $tag)
Invoke-Step @('git', 'push', 'origin', $branch)
Invoke-Step @('git', 'push', 'origin', $tag)

Write-Host "Released $tag on $branch$(if ($DryRun) { ' (dry run, nothing changed)' })"
