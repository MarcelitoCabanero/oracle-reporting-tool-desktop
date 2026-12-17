
# ============================================================
# ORACLE REPORTING TOOL - AUTOMATED WINDOWS RELEASE
# GitHub Release + Electron Builder
# ============================================================

$ErrorActionPreference = "Stop"

# ------------------------------------------------------------
# CONFIGURATION
# ------------------------------------------------------------

$Repo = "MarcelitoCabanero/oracle-reporting-tool-desktop"
$Branch = "main"
$ReleaseDirectory = Join-Path $PSScriptRoot "release"
$PackageJsonPath = Join-Path $PSScriptRoot "package.json"

# Prevent native CLI stderr from automatically terminating
# the script in PowerShell versions that support this setting.
if (Test-Path Variable:PSNativeCommandUseErrorActionPreference) {
    $PSNativeCommandUseErrorActionPreference = $false
}

# ------------------------------------------------------------
# HELPER: RUN EXTERNAL COMMAND
# ------------------------------------------------------------

function Invoke-CommandChecked {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Command,

        [Parameter(Mandatory = $false)]
        [string[]]$Arguments = @()
    )

    Write-Host "`n> $Command $($Arguments -join ' ')" -ForegroundColor Cyan

    $PreviousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"

    try {
        $Output = & $Command @Arguments 2>&1 | ForEach-Object {
            if ($_ -is [System.Management.Automation.ErrorRecord]) {
                $_.Exception.Message
            }
            else {
                $_
            }
        }
        $ExitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $PreviousPreference
    }

    if ($Output) {
        $Output | ForEach-Object {
            Write-Host "$_"
        }
    }

    if ($ExitCode -ne 0) {
        throw "Command failed with exit code $ExitCode : $Command $($Arguments -join ' ')"
    }

    return $Output
}

# ------------------------------------------------------------
# HELPER: CHECK GITHUB RELEASE
# ------------------------------------------------------------

function Get-GitHubRelease {
    param(
        [string]$Repository,
        [string]$VersionTag
    )

    $Endpoint = "repos/$Repository/releases/tags/$VersionTag"

    $PreviousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"

    try {
        $Output = & gh api $Endpoint 2>&1 | ForEach-Object {
            if ($_ -is [System.Management.Automation.ErrorRecord]) {
                $_.Exception.Message
            }
            else {
                $_
            }
        }
        $ExitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $PreviousPreference
    }

    if ($ExitCode -eq 0) {
        return $true
    }

    $ErrorText = $Output | Out-String

    # HTTP 404 means the GitHub Release does not exist.
    if ($ErrorText -match '404|Not Found') {
        return $false
    }

    throw "Unable to check GitHub Release. GitHub returned: $ErrorText"
}

# ------------------------------------------------------------
# MAIN RELEASE PROCESS
# ------------------------------------------------------------

try {

    Write-Host ""
    Write-Host "====================================================" -ForegroundColor Green
    Write-Host "       ORACLE REPORTING TOOL RELEASE PROCESS" -ForegroundColor Green
    Write-Host "====================================================" -ForegroundColor Green

    # 1. CHECK REQUIRED TOOLS

    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        throw "Git is not installed."
    }

    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
        throw "GitHub CLI is not installed. Install it from https://cli.github.com/"
    }

    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        throw "Node.js / npm is not installed."
    }

    # 2. CHECK PROJECT DIRECTORY

    if (-not (Test-Path $PackageJsonPath)) {
        throw "package.json not found. Run this script from the project directory."
    }

    $GitRoot = (git rev-parse --show-toplevel 2>$null | Out-String).Trim()

    if ($LASTEXITCODE -ne 0 -or -not $GitRoot) {
        throw "This directory is not a Git repository."
    }

    # 3. CHECK GITHUB AUTHENTICATION

    Write-Host "`nChecking GitHub authentication..." -ForegroundColor Yellow

    Invoke-CommandChecked "gh" @("auth", "status")

    # 4. READ PACKAGE VERSION

    $Package = Get-Content $PackageJsonPath -Raw | ConvertFrom-Json

    $Version = [string]$Package.version

    if ([string]::IsNullOrWhiteSpace($Version)) {
        throw "Unable to read version from package.json."
    }

    $Tag = "v$Version"

    Write-Host "`nApplication Version : $Version" -ForegroundColor Yellow
    Write-Host "GitHub Release Tag  : $Tag" -ForegroundColor Yellow
    Write-Host "Repository          : $Repo" -ForegroundColor Yellow

    # 5. CHECK GIT WORKING TREE

    Write-Host "`nChecking Git working tree..." -ForegroundColor Yellow

    $Changes = git status --porcelain

    if ($LASTEXITCODE -ne 0) {
        throw "Unable to check Git status."
    }

    if ($Changes) {
        Write-Host $Changes
        throw "Uncommitted changes detected. Commit your changes before releasing."
    }

    if ($env:GITHUB_ACTIONS -eq "true") {
        if ($env:GITHUB_REF -ne "refs/tags/$Tag") {
            throw "GitHub Actions is running for '$env:GITHUB_REF', but package.json requires the release tag '$Tag'."
        }

        $HeadCommit = (git rev-parse "HEAD" | Out-String).Trim()
        if ($LASTEXITCODE -ne 0) {
            throw "Unable to resolve HEAD commit."
        }

        if ($HeadCommit -ne $env:GITHUB_SHA) {
            throw "The checked-out commit does not match the GitHub Actions event commit."
        }

        Write-Host "Using the checked-out GitHub release tag $Tag." -ForegroundColor Green
    }
    else {
        # 6. FETCH REMOTE BRANCH AND TAGS

        Invoke-CommandChecked "git" @(
            "fetch",
            "origin",
            "--tags"
        )

        # 7. PUSH MAIN BRANCH

        Invoke-CommandChecked "git" @(
            "push",
            "origin",
            $Branch
        )

        # 8. CREATE OR VALIDATE VERSION TAG

        Write-Host "`nChecking Git tag $Tag..." -ForegroundColor Yellow

        $ExistingTag = git tag -l $Tag

        if ($LASTEXITCODE -ne 0) {
            throw "Unable to check local Git tags."
        }

        if (-not $ExistingTag) {
            Write-Host "Creating new Git tag: $Tag" -ForegroundColor Yellow

            Invoke-CommandChecked "git" @(
                "tag",
                "-a",
                $Tag,
                "-m",
                "Release $Tag"
            )
        }
        else {
            Write-Host "Local tag already exists." -ForegroundColor Green
        }

        $TagCommit = (git rev-parse "$Tag^{commit}" | Out-String).Trim()
        if ($LASTEXITCODE -ne 0) {
            throw "Unable to resolve tag $Tag."
        }

        $HeadCommit = (git rev-parse "HEAD" | Out-String).Trim()
        if ($LASTEXITCODE -ne 0) {
            throw "Unable to resolve HEAD commit."
        }

        if ($TagCommit -ne $HeadCommit) {
            throw "Tag $Tag points to a different commit. Bump the package version before releasing new code."
        }

        $RemoteTag = git ls-remote --tags origin "refs/tags/$Tag"
        if ($LASTEXITCODE -ne 0) {
            throw "Unable to check remote Git tag."
        }

        if (-not $RemoteTag) {
            Write-Host "Pushing tag $Tag to GitHub..." -ForegroundColor Yellow

            Invoke-CommandChecked "git" @(
                "push",
                "origin",
                $Tag
            )
        }
        else {
            Write-Host "Remote tag $Tag already exists." -ForegroundColor Green
        }
    }

    # 9. BUILD APPLICATION

    Write-Host "`nBuilding application..." -ForegroundColor Yellow

    Invoke-CommandChecked "npm" @("run", "build")

    # 10. CONFIGURE UPDATE NOTIFICATIONS

    Write-Host "`nConfiguring update notifications..." -ForegroundColor Yellow

    if (
        $env:GITHUB_ACTIONS -ne "true" -and
        [string]::IsNullOrWhiteSpace($env:UPDATE_NOTIFICATION_URL)
    ) {
        Write-Host "UPDATE_NOTIFICATION_URL is not set locally; checking the GitHub repository variable..." -ForegroundColor Yellow

        $VariableOutput = & gh variable get UPDATE_NOTIFICATION_URL --repo $Repo 2>&1
        $VariableExitCode = $LASTEXITCODE

        if ($VariableExitCode -eq 0) {
            $NotificationUrl = ($VariableOutput | Out-String).Trim()
            if ([string]::IsNullOrWhiteSpace($NotificationUrl)) {
                throw "The GitHub repository variable UPDATE_NOTIFICATION_URL is empty."
            }

            $env:UPDATE_NOTIFICATION_URL = $NotificationUrl
            Write-Host "Loaded UPDATE_NOTIFICATION_URL from the GitHub repository variable." -ForegroundColor Green
        }
        else {
            $VariableError = $VariableOutput | Out-String
            if ($VariableError -match '(?i)404|not found') {
                Write-Host "The GitHub repository variable is not configured; update notifications will remain disabled for this build." -ForegroundColor Yellow
            }
            else {
                throw "Unable to read the GitHub repository variable UPDATE_NOTIFICATION_URL. GitHub returned: $VariableError"
            }
        }
    }

    Invoke-CommandChecked "npm" @(
        "run",
        "configure:update-notifications"
    )

    # 11. PACKAGE WINDOWS APPLICATION
    # Electron Builder will NOT publish directly.
    # GitHub publishing is handled separately below.

    Write-Host "`nPackaging Windows application..." -ForegroundColor Yellow

    Invoke-CommandChecked "npx" @(
        "electron-builder",
        "--win",
        "nsis",
        "--publish",
        "never"
    )

    # 12. LOCATE INSTALLER

    Write-Host "`nLocating release files..." -ForegroundColor Yellow

    if (-not (Test-Path $ReleaseDirectory)) {
        throw "Release directory not found: $ReleaseDirectory"
    }

    $Installer = Get-ChildItem $ReleaseDirectory -Filter "*Setup.exe" -File |
        Where-Object {
            $_.Name -like "*$Version*"
        } |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1

    if (-not $Installer) {
        throw "Windows installer for version $Version was not found."
    }

    $BlockmapPath = "$($Installer.FullName).blockmap"

    if (-not (Test-Path $BlockmapPath)) {
        throw "Installer blockmap not found: $BlockmapPath"
    }

    # Electron updater metadata.

    $LatestYml = Join-Path $ReleaseDirectory "latest.yml"

    if (-not (Test-Path $LatestYml)) {
        throw "latest.yml not found. Electron auto-update metadata was not generated."
    }

    $LatestYmlContent = Get-Content $LatestYml -Raw
    $ExpectedInstallerName = [regex]::Escape($Installer.Name)

    if (
        $LatestYmlContent -notmatch "(?m)^[ \t]*-[ \t]+url:[ \t]*$ExpectedInstallerName[ \t]*$" -or
        $LatestYmlContent -notmatch "(?m)^path:[ \t]*$ExpectedInstallerName[ \t]*$"
    ) {
        throw "latest.yml does not reference the installer filename '$($Installer.Name)'. Check the electron-builder artifactName setting."
    }

    Write-Host "`nRelease files found:" -ForegroundColor Green
    Write-Host "Installer : $($Installer.Name)" -ForegroundColor Green
    Write-Host "Blockmap  : $([System.IO.Path]::GetFileName($BlockmapPath))" -ForegroundColor Green
    Write-Host "Metadata  : latest.yml" -ForegroundColor Green

    # 13. CHECK WHETHER GITHUB RELEASE EXISTS

    Write-Host "`nChecking GitHub Release..." -ForegroundColor Yellow

    $ReleaseExists = Get-GitHubRelease -Repository $Repo -VersionTag $Tag

    if (-not $ReleaseExists) {

        Write-Host "`nGitHub Release does not exist." -ForegroundColor Yellow
        Write-Host "Creating GitHub Release $Tag..." -ForegroundColor Yellow

        Invoke-CommandChecked "gh" @(
            "release",
            "create",
            $Tag,
            "--repo",
            $Repo,
            "--title",
            "Oracle Reporting Tool $Tag",
            "--generate-notes"
        )

        Write-Host "`nGitHub Release created successfully." -ForegroundColor Green
    }
    else {

        Write-Host "GitHub Release $Tag already exists. Reusing it." -ForegroundColor Green
    }

    # 14. UPLOAD INSTALLER, BLOCKMAP AND UPDATE METADATA

    Write-Host "`nUploading release assets to GitHub..." -ForegroundColor Yellow

    Invoke-CommandChecked "gh" @(
        "release",
        "upload",
        $Tag,
        $Installer.FullName,
        $BlockmapPath,
        $LatestYml,
        "--repo",
        $Repo,
        "--clobber"
    )

    # 15. VERIFY RELEASE AND ASSETS

    Write-Host "`nVerifying published GitHub Release..." -ForegroundColor Yellow

    $PublishedAssets = @(
        Invoke-CommandChecked "gh" @(
            "release",
            "view",
            $Tag,
            "--repo",
            $Repo,
            "--json",
            "assets",
            "--jq",
            ".assets[].name"
        )
    )

    $RequiredAssets = @(
        $Installer.Name,
        [System.IO.Path]::GetFileName($BlockmapPath),
        "latest.yml"
    )

    foreach ($RequiredAsset in $RequiredAssets) {
        if ($PublishedAssets -notcontains $RequiredAsset) {
            throw "GitHub release is missing the expected asset '$RequiredAsset'."
        }
    }

    Write-Host "Verified release assets: $($RequiredAssets -join ', ')" -ForegroundColor Green

    # 16. SUCCESS

    Write-Host ""
    Write-Host "====================================================" -ForegroundColor Green
    Write-Host "          RELEASE COMPLETED SUCCESSFULLY!" -ForegroundColor Green
    Write-Host "====================================================" -ForegroundColor Green

    Write-Host "Application Version : $Version" -ForegroundColor Green
    Write-Host "Release Tag         : $Tag" -ForegroundColor Green
    Write-Host "Repository          : $Repo" -ForegroundColor Green

    Write-Host ""
    Write-Host "GitHub Release URL:" -ForegroundColor Cyan
    Write-Host "https://github.com/$Repo/releases/tag/$Tag" -ForegroundColor Cyan

    Write-Host ""
    Write-Host "Uploaded files:" -ForegroundColor Green
    Write-Host "- $($Installer.Name)" -ForegroundColor Green
    Write-Host "- $([System.IO.Path]::GetFileName($BlockmapPath))" -ForegroundColor Green
    Write-Host "- latest.yml" -ForegroundColor Green

    Write-Host ""
    Write-Host "====================================================" -ForegroundColor Green

}
catch {

    Write-Host ""
    Write-Host "====================================================" -ForegroundColor Red
    Write-Host "                RELEASE FAILED!" -ForegroundColor Red
    Write-Host "====================================================" -ForegroundColor Red

    Write-Host $_.Exception.Message -ForegroundColor Red

    Write-Host ""
    Write-Host "Check the error above before attempting another release." -ForegroundColor Yellow

    exit 1
}
