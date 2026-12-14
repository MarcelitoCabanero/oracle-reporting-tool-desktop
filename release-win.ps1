
# ==========================================
# ORACLE REPORTING TOOL - AUTOMATED RELEASE
# GitHub Release + Electron Builder
# ==========================================

$ErrorActionPreference = "Stop"

$Repo = "MarcelitoCabanero/oracle-reporting-tool-desktop"
$Branch = "main"

function Run-Command {
    param(
        [string]$Command,
        [string[]]$Arguments
    )

    Write-Host "`n> $Command $($Arguments -join ' ')" -ForegroundColor Cyan

    & $Command @Arguments

    if ($LASTEXITCODE -ne 0) {
        throw "Command failed: $Command"
    }
}

try {
    Write-Host "`n=== ORACLE REPORTING TOOL RELEASE ===" -ForegroundColor Green

    # 1. Check required tools
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        throw "Git is not installed."
    }

    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
        throw "GitHub CLI is not installed. Install: https://cli.github.com/"
    }

    # 2. Verify GitHub authentication
    Run-Command "gh" @("auth", "status")

    # 3. Read package version
    $Package = Get-Content "./package.json" -Raw | ConvertFrom-Json
    $Version = $Package.version
    $Tag = "v$Version"

    Write-Host "`nVersion: $Version" -ForegroundColor Yellow
    Write-Host "Tag: $Tag" -ForegroundColor Yellow

    # 4. Verify working directory
    $Changes = git status --porcelain

    if ($LASTEXITCODE -ne 0) {
        throw "Unable to check Git status."
    }

    if ($Changes) {
        throw "Uncommitted changes detected. Commit your changes before releasing."
    }

    # 5. Fetch remote tags
    Run-Command "git" @("fetch", "origin", "--tags")

    # 6. Push current branch
    Run-Command "git" @("push", "origin", $Branch)

    # 7. Validate/create version tag
    $ExistingTag = git tag -l $Tag

    if ($LASTEXITCODE -ne 0) {
        throw "Unable to check local tags."
    }

    if (-not $ExistingTag) {
        Write-Host "Creating tag $Tag..." -ForegroundColor Yellow
        Run-Command "git" @("tag", "-a", $Tag, "-m", "Release $Tag")
    }

    $TagCommit = git rev-parse "$Tag^{commit}"
    $HeadCommit = git rev-parse "HEAD"

    if ($LASTEXITCODE -ne 0 -or $TagCommit -ne $HeadCommit) {
        throw "Existing tag $Tag points to a different commit. Bump the package version before releasing new code."
    }

    $RemoteTag = git ls-remote --tags origin "refs/tags/$Tag"

    if ($LASTEXITCODE -ne 0) {
        throw "Unable to check remote tag."
    }

    if (-not $RemoteTag) {
        Run-Command "git" @("push", "origin", $Tag)
    }
    else {
        Write-Host "Remote tag already exists and is valid." -ForegroundColor Green
    }

    # 8. Build application
    Run-Command "npm" @("run", "build")

    Run-Command "npm" @("run", "configure:update-notifications")

    # IMPORTANT: Never let electron-builder publish directly
    Run-Command "npx" @(
        "electron-builder",
        "--win",
        "nsis",
        "--publish",
        "never"
    )

    # 9. Locate installer
    $Installer = Get-ChildItem "./release" -Filter "*Setup.exe" -File |
        Where-Object { $_.Name -like "*$Version*" } |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1

    if (-not $Installer) {
        throw "Windows installer not found for version $Version."
    }

    $BlockmapPath = "$($Installer.FullName).blockmap"

    if (-not (Test-Path $BlockmapPath)) {
        throw "Blockmap file not found: $BlockmapPath"
    }

    Write-Host "`nInstaller: $($Installer.Name)" -ForegroundColor Green
    Write-Host "Blockmap: $BlockmapPath" -ForegroundColor Green

    # 10. Check whether GitHub Release already exists
    Write-Host "`nChecking GitHub Release..." -ForegroundColor Yellow

    gh release view $Tag --repo $Repo 2>$null | Out-Null
    $ReleaseExists = ($LASTEXITCODE -eq 0)

    if (-not $ReleaseExists) {
        Write-Host "Release does not exist. Creating..." -ForegroundColor Yellow

        Run-Command "gh" @(
            "release",
            "create",
            $Tag,
            "--repo", $Repo,
            "--title", "Oracle Reporting Tool $Tag",
            "--generate-notes"
        )
    }
    else {
        Write-Host "Release already exists. Reusing it." -ForegroundColor Green
    }

    # 11. Upload assets (replace existing files)
    Run-Command "gh" @(
        "release",
        "upload",
        $Tag,
        $Installer.FullName,
        $BlockmapPath,
        "--repo", $Repo,
        "--clobber"
    )

    # 12. Verify uploaded release
    Run-Command "gh" @(
        "release",
        "view",
        $Tag,
        "--repo", $Repo
    )

    Write-Host "`n==========================================" -ForegroundColor Green
    Write-Host " RELEASE COMPLETED SUCCESSFULLY!" -ForegroundColor Green
    Write-Host " Version: $Version" -ForegroundColor Green
    Write-Host " Tag: $Tag" -ForegroundColor Green
    Write-Host "==========================================" -ForegroundColor Green

    Write-Host "`nGitHub Release:"
    Write-Host "https://github.com/$Repo/releases/tag/$Tag"

}
catch {
    Write-Host "`nRELEASE FAILED!" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
