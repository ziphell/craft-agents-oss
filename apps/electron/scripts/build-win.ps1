# Build script for Windows NSIS installer
#
# One command, from a fresh clone to `win-unpacked` / the NSIS installer: it fetches every asset
# the package needs that the OSS export does not carry (uv, adb, the bundle tools, the OCR and VAD
# models, the WhatsApp worker) and then packages. Nothing has to be placed by hand.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File apps\electron\scripts\build-win.ps1 [-Dir] [-NoSignEdit] [-NoOffice] [-Publish <never|always|onTag>]
#
#   -Dir         Package unpacked only (electron-builder --dir): no NSIS step, ~2 minutes faster, and
#                the tree in release\win-unpacked is the one that would go into the installer.
#   -NoSignEdit  Skip electron-builder's editing/signing of the executable. Only for a machine that
#                cannot unpack winCodeSign (it ships symlinks, so 7za needs SeCreateSymbolicLinkPrivilege
#                — Developer Mode or an elevated shell; without it electron-builder re-downloads the
#                same archive forever). **This costs the app its identity**: the exe keeps Electron's
#                icon, ProductName and company in its resources, so the taskbar shows Electron and
#                the installer looks unsigned and generic. Use only as a fallback.
#   -NoOffice    This build does not ship the office feature (the document editors, the engine
#                bundle, the workbook sidecar, the GenOffice command line). They are produced from a
#                GenOffice checkout, which a machine that has none cannot make — without this switch
#                `validate-assets --strict` fails there, so "one command from a fresh clone" would
#                only be true on a machine that already has one. With it the blocks are dropped on
#                purpose instead of reported as missing, and the app says so when a document opens.
#   -Publish     electron-builder's publish mode, default `never`. Note that `electron-builder.yml`
#                points its `publish` block at the upstream generic host — `always` will push there,
#                not to this repository's releases.
param(
    [switch]$Dir,
    [switch]$NoSignEdit,
    [switch]$NoOffice,
    [string]$Publish = 'never'
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ElectronDir = Split-Path -Parent $ScriptDir
$RootDir = Split-Path -Parent (Split-Path -Parent $ElectronDir)

Write-Host "=== Building Craft Agents Windows Installer using electron-builder ===" -ForegroundColor Cyan
if ($Dir) { Write-Host "  mode: unpacked only (--dir)" -ForegroundColor Cyan }
# Each switch says its own line — the two are independent, and an `else` chained across them
# printed "DISABLED" and "default" for the same build.
if ($NoSignEdit) { Write-Host "  signing/edit: DISABLED — the exe will keep Electron's icon and name" -ForegroundColor Yellow }
else { Write-Host "  signing/edit: electron-builder default (icon, ProductName, version)" -ForegroundColor Cyan }
if ($NoOffice) { Write-Host "  office: NOT shipped — the document editors and engine are dropped on purpose" -ForegroundColor Yellow }
Write-Host "  publish: $Publish"

# Debug: System information
Write-Host ""
Write-Host "=== Debug: System Information ===" -ForegroundColor Magenta
Write-Host "OS: $([System.Environment]::OSVersion.VersionString)"
Write-Host "PowerShell: $($PSVersionTable.PSVersion)"
Write-Host "Hostname: $env:COMPUTERNAME"
Write-Host "User: $env:USERNAME"
Write-Host "Temp: $env:TEMP"
Write-Host "Working Dir: $(Get-Location)"

# Debug: Check Windows Defender status
Write-Host ""
Write-Host "=== Debug: Windows Defender Status ===" -ForegroundColor Magenta
try {
    $defenderStatus = Get-MpComputerStatus -ErrorAction SilentlyContinue
    if ($defenderStatus) {
        Write-Host "Real-time Protection: $($defenderStatus.RealTimeProtectionEnabled)"
        Write-Host "Antivirus Enabled: $($defenderStatus.AntivirusEnabled)"
        Write-Host "On Access Protection: $($defenderStatus.OnAccessProtectionEnabled)"
        Write-Host "IO AV Protection: $($defenderStatus.IoavProtectionEnabled)"
    } else {
        Write-Host "Could not get Defender status"
    }
} catch {
    Write-Host "Defender status check failed: $_"
}

# Debug: List exclusions
Write-Host ""
Write-Host "=== Debug: Defender Exclusions ===" -ForegroundColor Magenta
try {
    $prefs = Get-MpPreference -ErrorAction SilentlyContinue
    if ($prefs.ExclusionPath) {
        Write-Host "Path Exclusions: $($prefs.ExclusionPath -join ', ')"
    }
    if ($prefs.ExclusionProcess) {
        Write-Host "Process Exclusions: $($prefs.ExclusionProcess -join ', ')"
    }
} catch {
    Write-Host "Could not get exclusions: $_"
}
Write-Host ""

# 0. Kill any lingering processes that might lock files
Write-Host "Killing any lingering node/npm processes..."
$processesToKill = @('node', 'npm', 'electron', 'electron-builder')
foreach ($procName in $processesToKill) {
    Get-Process -Name $procName -ErrorAction SilentlyContinue | ForEach-Object {
        Write-Host "  Killing $($_.ProcessName) (PID: $($_.Id))..." -ForegroundColor Yellow
        Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
    }
}
# Give processes time to fully terminate
Start-Sleep -Seconds 2

# 1. Clean previous build artifacts (with retry for locked files)
Write-Host "Cleaning previous builds..."
$foldersToClean = @(
    "$ElectronDir\vendor",
    "$ElectronDir\node_modules\@anthropic-ai",
    "$ElectronDir\packages",
    "$ElectronDir\release"
)
foreach ($folder in $foldersToClean) {
    if (Test-Path $folder) {
        $retries = 3
        for ($i = 1; $i -le $retries; $i++) {
            try {
                Remove-Item -Recurse -Force $folder -ErrorAction Stop
                break
            } catch {
                if ($i -eq $retries) { throw }
                Write-Host "  Retrying cleanup of $folder (attempt $i)..." -ForegroundColor Yellow
                Start-Sleep -Seconds 2
            }
        }
    }
}

# 2. Install dependencies
Write-Host "Installing dependencies..."
Push-Location $RootDir
try {
    bun install
} finally {
    Pop-Location
}

# 3. Stage the bundled Bun runtime into vendor\bun.
#    Shared, cached step (scripts/fetch-bun.ts -> scripts/build/common.ts):
#    pinned version + checksum verification live in ONE place and are reused
#    offline. fetch-bun retries the copy to ride out transient Windows file
#    locks (Defender / a previous build holding bun.exe).
Write-Host "Staging bundled Bun for win32 x64..."
Push-Location $RootDir
try {
    bun run scripts/fetch-bun.ts win32 x64
    if ($LASTEXITCODE -ne 0) { throw "fetch-bun failed with exit code $LASTEXITCODE" }
    Write-Host "Bun staged to: $ElectronDir\vendor\bun\bun.exe" -ForegroundColor Green
} finally {
    Pop-Location
}

# 3b. Fetch the vendored drawio webapp.
#     gitignored and produced only by this script; it must be on disk before
#     copy-assets.ts copies resources\ -> dist\resources\, or the packaged app
#     ships without the diagram editor. A failed fetch exits non-zero, which
#     $ErrorActionPreference = "Stop" turns into a failed build. It writes to
#     apps\electron\resources\drawio regardless of the current directory.
Write-Host "Fetching drawio assets..."
Push-Location $RootDir
try {
    bun run apps/electron/scripts/fetch-drawio-assets.ts
    if ($LASTEXITCODE -ne 0) { throw "fetch-drawio-assets failed with exit code $LASTEXITCODE" }
} finally {
    Pop-Location
}

# 4. Copy SDK from root node_modules (monorepo hoisting).
# Since SDK 0.2.113: thin core + per-platform binary package.
# See apps/electron/scripts/build-dmg.sh for the full rationale.
$SdkSource = "$RootDir\node_modules\@anthropic-ai\claude-agent-sdk"
if (-not (Test-Path $SdkSource)) {
    Write-Host "ERROR: SDK core not found at $SdkSource" -ForegroundColor Red
    Write-Host "Run 'bun install' from the repository root first."
    exit 1
}
Write-Host "Copying SDK core..."
New-Item -ItemType Directory -Force -Path "$ElectronDir\node_modules\@anthropic-ai" | Out-Null
Remove-Item -Recurse -Force "$ElectronDir\node_modules\@anthropic-ai\claude-agent-sdk" -ErrorAction SilentlyContinue
Copy-Item -Recurse -Force $SdkSource "$ElectronDir\node_modules\@anthropic-ai\"

# 4a. Resolve the target arch's binary package (cross-fetch from npm if absent).
# Target arch is hard-coded x64 — Windows arm64 is not currently shipped.
$SdkBinPkg = "claude-agent-sdk-win32-x64"
$SdkBinSource = "$RootDir\node_modules\@anthropic-ai\$SdkBinPkg"
if (-not (Test-Path $SdkBinSource)) {
    Write-Host "Cross-arch build: $SdkBinPkg not in node_modules — fetching from npm..."
    $SdkVersion = (node -p "require('$RootDir/package.json'.replace(/\\/g, '/')).dependencies['@anthropic-ai/claude-agent-sdk']").Trim('"')
    $PkgTmp = New-Item -ItemType Directory -Path ([System.IO.Path]::Combine($env:TEMP, [System.Guid]::NewGuid().ToString()))
    try {
        Push-Location $PkgTmp
        npm pack "@anthropic-ai/$SdkBinPkg@$SdkVersion" | Out-Null
        $Tarball = Get-ChildItem -Filter "anthropic-ai-*.tgz" | Select-Object -First 1
        tar -xzf $Tarball.Name
        Pop-Location
        New-Item -ItemType Directory -Force -Path $SdkBinSource | Out-Null
        Copy-Item -Recurse -Force "$PkgTmp\package\*" $SdkBinSource
    } finally {
        Remove-Item -Recurse -Force $PkgTmp -ErrorAction SilentlyContinue
    }
}

if (-not (Test-Path $SdkBinSource)) {
    Write-Host "ERROR: SDK native binary package ($SdkBinPkg) not found at $SdkBinSource" -ForegroundColor Red
    exit 1
}

Write-Host "Staging SDK native binary as claude-agent-sdk-binary alias..."
$AliasDest = "$ElectronDir\node_modules\@anthropic-ai\claude-agent-sdk-binary"
Remove-Item -Recurse -Force $AliasDest -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $AliasDest | Out-Null
Copy-Item -Recurse -Force "$SdkBinSource\*" $AliasDest

$BinPath = "$AliasDest\claude.exe"
if (-not (Test-Path $BinPath)) {
    Write-Host "ERROR: Native binary not found at $BinPath" -ForegroundColor Red
    exit 1
}
$BinSize = (Get-Item $BinPath).Length
if ($BinSize -lt 50000000) {
    Write-Host "ERROR: claude.exe is only $BinSize bytes (expected ~210 MB)" -ForegroundColor Red
    exit 1
}
Write-Host "  Native binary: $([math]::Round($BinSize / 1MB)) MB"

# 5. Copy ripgrep (sourced from @vscode/ripgrep since 0.2.113).
$RgSource = "$RootDir\node_modules\@vscode\ripgrep"
if (-not (Test-Path $RgSource) -or -not (Test-Path "$RgSource\bin\rg.exe")) {
    Write-Host "ERROR: @vscode/ripgrep not installed or postinstall did not run" -ForegroundColor Red
    Write-Host "Run 'bun install' and 'bun pm trust @vscode/ripgrep'."
    exit 1
}
Write-Host "Copying @vscode/ripgrep..."
New-Item -ItemType Directory -Force -Path "$ElectronDir\node_modules\@vscode" | Out-Null
Remove-Item -Recurse -Force "$ElectronDir\node_modules\@vscode\ripgrep" -ErrorAction SilentlyContinue
Copy-Item -Recurse -Force $RgSource "$ElectronDir\node_modules\@vscode\"

# 6. Copy network interceptor sources (for Pi subprocess; Claude no longer
#    uses --preload — Phase 2 will move that to SDK hooks or a local proxy).
$InterceptorSource = "$RootDir\packages\shared\src\unified-network-interceptor.ts"
if (-not (Test-Path $InterceptorSource)) {
    Write-Host "ERROR: Interceptor not found at $InterceptorSource" -ForegroundColor Red
    exit 1
}
Write-Host "Copying interceptor (for Pi subprocess)..."
New-Item -ItemType Directory -Force -Path "$ElectronDir\packages\shared\src" | Out-Null
Copy-Item $InterceptorSource "$ElectronDir\packages\shared\src\"
foreach ($dep in @("interceptor-common.ts", "feature-flags.ts", "interceptor-request-utils.ts")) {
    $depPath = "$RootDir\packages\shared\src\$dep"
    if (Test-Path $depPath) {
        Copy-Item $depPath "$ElectronDir\packages\shared\src\"
    }
}

# Build the bundled interceptor the Pi subprocess --requires at runtime. Packaged,
# resolveInterceptorBundlePath looks for <app>/dist/interceptor.cjs; this script
# builds the app itself (not via electron:build:main), so it must build this too —
# otherwise the packaged app has no interceptor and silently loses tool metadata.
Write-Host "  Building interceptor bundle..."
Push-Location $RootDir
try {
    bun run scripts/build/pi-subprocess.ts interceptor apps/electron/dist/interceptor.cjs
    if ($LASTEXITCODE -ne 0) { throw "Interceptor bundle build failed" }
} finally {
    Pop-Location
}

# 6. Build subprocess servers (Pi agent server)
Write-Host "  Building subprocess servers..."
Push-Location $RootDir
try {
    # Builds pi-agent-server to packages/pi-agent-server/dist/index.js
    bun run server:build:subprocess
    if ($LASTEXITCODE -ne 0) { throw "Subprocess server build failed" }
} finally {
    Pop-Location
}

# Build Electron app
Write-Host "Building Electron app..."

# Build main process with OAuth credentials
Write-Host "  Building main process..."
$MainArgs = @(
    "apps/electron/src/main/index.ts",
    "--bundle",
    "--platform=node",
    "--format=cjs",
    "--outfile=apps/electron/dist/main.cjs",
    "--external:electron",
    # SDK 0.3.x is pure ESM and calls createRequire(import.meta.url) at module init.
    # esbuild's CJS bundling leaves import.meta.url undefined for inlined ESM, crashing
    # the app on load (ERR_INVALID_ARG_VALUE). Externalize it so Node loads it natively
    # as ESM — the SDK core is staged into the app's node_modules above (step 4).
    # Must stay in sync with package.json build:main and scripts/electron-dev.ts.
    "--external:@anthropic-ai/claude-agent-sdk",
    # koffi is a native FFI (Windows-only); keep it external so Node loads the .node at runtime.
    "--external:koffi"
)
# Add OAuth defines if env vars are set
if ($env:GOOGLE_OAUTH_CLIENT_ID) {
    $MainArgs += "--define:process.env.GOOGLE_OAUTH_CLIENT_ID=`"'$env:GOOGLE_OAUTH_CLIENT_ID'`""
}
if ($env:GOOGLE_OAUTH_CLIENT_SECRET) {
    $MainArgs += "--define:process.env.GOOGLE_OAUTH_CLIENT_SECRET=`"'$env:GOOGLE_OAUTH_CLIENT_SECRET'`""
}
if ($env:SLACK_OAUTH_CLIENT_ID) {
    $MainArgs += "--define:process.env.SLACK_OAUTH_CLIENT_ID=`"'$env:SLACK_OAUTH_CLIENT_ID'`""
}
if ($env:SLACK_OAUTH_CLIENT_SECRET) {
    $MainArgs += "--define:process.env.SLACK_OAUTH_CLIENT_SECRET=`"'$env:SLACK_OAUTH_CLIENT_SECRET'`""
}
if ($env:MICROSOFT_OAUTH_CLIENT_ID) {
    $MainArgs += "--define:process.env.MICROSOFT_OAUTH_CLIENT_ID=`"'$env:MICROSOFT_OAUTH_CLIENT_ID'`""
}
Push-Location $RootDir
try {
    & bunx esbuild @MainArgs
    if ($LASTEXITCODE -ne 0) { throw "Main process build failed" }
} finally {
    Pop-Location
}

# Build preload
Write-Host "  Building preload..."
Push-Location $RootDir
try {
    bun run electron:build:preload
    if ($LASTEXITCODE -ne 0) { throw "Preload build failed" }
} finally {
    Pop-Location
}

# Build renderer (frontend)
Write-Host "  Building renderer (frontend)..."
Push-Location $RootDir
try {
    # Clean previous renderer build
    $RendererDir = "$ElectronDir\dist\renderer"
    if (Test-Path $RendererDir) { Remove-Item -Recurse -Force $RendererDir }

    # Run vite build
    bunx vite build --config apps/electron/vite.config.ts
    if ($LASTEXITCODE -ne 0) { throw "Renderer build failed" }

    # Verify renderer was built
    if (-not (Test-Path "$RendererDir\index.html")) {
        throw "Renderer build verification failed: index.html not found"
    }
    Write-Host "  Renderer build verified: $RendererDir" -ForegroundColor Green
} finally {
    Pop-Location
}

# Build the browser / mobile WebUI.
# copy-assets.ts ships `apps/webui/dist` as `dist/resources/webui`, and the server hands that
# to browser and phone clients on the RPC port (the desktop app itself never reads it). Skipping
# this step is silent: the desktop app works, and only the phone says "Web UI is not built".
# `bun run electron:build:assets` already does this (and `electron:build` runs that step) — this
# script runs the individual steps by hand, so it has to ask for it explicitly.
Write-Host "  Building WebUI (browser/mobile clients)..."
Push-Location $RootDir
try {
    bun run webui:build
    if ($LASTEXITCODE -ne 0) { throw "WebUI build failed" }
    if (-not (Test-Path "$RootDir\apps\webui\dist\index.html")) {
        throw "WebUI build verification failed: apps/webui/dist/index.html not found"
    }
    Write-Host "  WebUI build verified: $RootDir\apps\webui\dist" -ForegroundColor Green
} finally {
    Pop-Location
}

# Stage the assets the package needs that the OSS export does not carry.
#
# All of these are gitignored build products, so a fresh clone has none of them and every one of
# them fails silently in a different way:
#  - uv          -> transform_data and script_sandbox refuse to run ("no Python runtime")
#  - adb         -> the Android pane cannot reach a phone
#  - cli-tools   -> img-tool / asr-tool / ical-tool / silk-tool missing: no OCR, no speech, no images
#  - ocr models  -> "Read text" on a picture cannot work
#  - sherpa vad  -> local speech-to-text cannot run
#  - wa-worker   -> the WhatsApp channel is dead in the packaged app (electron-builder drops a
#                   missing extraResources source without a word)
# `electron:validate-strict` (below) fails on uv, adb and the three tools, so a skipped step cannot
# quietly ship a broken package — but it can only fail *after* ten minutes of building, which is
# why they are fetched here, first.
Write-Host "  Fetching assets the OSS export does not carry..."
Push-Location $RootDir
try {
    Write-Host "    uv (Python scripts)..."
    bun run scripts/fetch-uv.ts win32 x64
    if ($LASTEXITCODE -ne 0) { throw "fetch-uv failed with exit code $LASTEXITCODE" }

    Write-Host "    adb (Android pane)..."
    bun run scripts/fetch-adb.ts win32
    if ($LASTEXITCODE -ne 0) { throw "fetch-adb failed with exit code $LASTEXITCODE" }

    Write-Host "    OCR models..."
    bun run fetch:ocr-models
    if ($LASTEXITCODE -ne 0) { throw "fetch:ocr-models failed with exit code $LASTEXITCODE" }

    Write-Host "    VAD model (speech)..."
    bun run fetch:sherpa-vad
    if ($LASTEXITCODE -ne 0) { throw "fetch:sherpa-vad failed with exit code $LASTEXITCODE" }

    Write-Host "    cli-tools bundles (img / asr / ical / silk)..."
    bun run scripts/build-cli-tools.ts --platform=win32 --arch=x64
    if ($LASTEXITCODE -ne 0) { throw "build-cli-tools failed with exit code $LASTEXITCODE" }

    Write-Host "    WhatsApp worker..."
    bun run build:wa-worker
    if ($LASTEXITCODE -ne 0) { throw "build:wa-worker failed with exit code $LASTEXITCODE" }

    Write-Host "  Assets staged" -ForegroundColor Green
} finally {
    Pop-Location
}

# Copy all resources and bundled assets using the shared script.
# Single source of truth — matches Mac/Linux build (bun run build:copy).
# Copies: resources (icons, DMG bg), docs, tool-icons, themes, permissions, config-defaults.
Write-Host "  Copying resources and bundled assets..."
Push-Location $ElectronDir
try {
    bun scripts/copy-assets.ts
    if ($LASTEXITCODE -ne 0) { throw "Asset copy failed" }
    Write-Host "  Assets copied" -ForegroundColor Green

    # The office editors are vendored artifacts (gitignored, built from a GenOffice checkout), so a
    # machine that never ran scripts\build-office-assets.ts produces an installer that silently
    # cannot open a .docx. A release must not ship without them.
    Write-Host "  Validating assets (a release requires the office editors)..."
    if ($NoOffice) {
        bun scripts/validate-assets.ts --strict --no-office
    } else {
        bun scripts/validate-assets.ts --strict
    }
    if ($LASTEXITCODE -ne 0) { throw "Asset validation failed — see the missing blocks above" }
    Write-Host "  Assets validated" -ForegroundColor Green
} finally {
    Pop-Location
}

# Copy the Pi agent server subprocess to resources/
# Required by electron-builder.yml (resources/pi-agent-server/**/*)
Write-Host "  Copying Pi subprocess..."
$SubprocessServers = @(
    @{ Name = "pi-agent-server";    Source = "$RootDir\packages\pi-agent-server\dist\index.js" }
)
foreach ($server in $SubprocessServers) {
    $DestDir = "$ElectronDir\resources\$($server.Name)"
    if (Test-Path $server.Source) {
        New-Item -ItemType Directory -Force -Path $DestDir | Out-Null
        Copy-Item $server.Source "$DestDir\index.js"
        Write-Host "    Copied $($server.Name)/index.js" -ForegroundColor Green
        # The bundle resolves its image-processing wasm from a path beside index.js
        # (see scripts/build/photon-wasm.ts). Without it next to the staged copy,
        # every image attachment is dropped on any machine that did not build it.
        $WasmSource = Join-Path (Split-Path $server.Source -Parent) "photon_rs_bg.wasm"
        if (Test-Path $WasmSource) {
            Copy-Item $WasmSource "$DestDir\photon_rs_bg.wasm"
            Write-Host "    Copied $($server.Name)/photon_rs_bg.wasm" -ForegroundColor Green
        } else {
            Write-Host "    WARNING: photon_rs_bg.wasm not found at $WasmSource" -ForegroundColor Yellow
        }
    } else {
        Write-Host "    WARNING: $($server.Name) build not found at $($server.Source)" -ForegroundColor Yellow
    }
}

# 7. Package with electron-builder
Write-Host "Packaging app with electron-builder..."

# Debug: Show bun.exe file info
Write-Host ""
Write-Host "=== Debug: bun.exe File Info ===" -ForegroundColor Magenta
$BunExe = "$ElectronDir\vendor\bun\bun.exe"
if (Test-Path $BunExe) {
    $fileInfo = Get-Item $BunExe
    Write-Host "Path: $($fileInfo.FullName)"
    Write-Host "Size: $([math]::Round($fileInfo.Length / 1MB, 2)) MB"
    Write-Host "Created: $($fileInfo.CreationTime)"
    Write-Host "Modified: $($fileInfo.LastWriteTime)"
    Write-Host "Attributes: $($fileInfo.Attributes)"

    # Check Zone.Identifier (Mark of the Web)
    $zoneFile = "$BunExe`:Zone.Identifier"
    if (Test-Path $zoneFile -ErrorAction SilentlyContinue) {
        Write-Host "Zone.Identifier: EXISTS (file may be blocked)" -ForegroundColor Yellow
    } else {
        Write-Host "Zone.Identifier: None (file is unblocked)"
    }

    # Check file hash
    $hash = (Get-FileHash $BunExe -Algorithm SHA256).Hash
    Write-Host "SHA256: $hash"
} else {
    Write-Host "ERROR: bun.exe not found at $BunExe" -ForegroundColor Red
}

# Debug: List vendor directory contents
Write-Host ""
Write-Host "=== Debug: vendor/bun Directory ===" -ForegroundColor Magenta
Get-ChildItem "$ElectronDir\vendor\bun" -ErrorAction SilentlyContinue | ForEach-Object {
    Write-Host "  $($_.Name) - $($_.Length) bytes"
}

# Debug: Check for processes that might have files open
Write-Host ""
Write-Host "=== Debug: Potentially Relevant Processes ===" -ForegroundColor Magenta
$relevantProcesses = Get-Process | Where-Object {
    $_.ProcessName -match 'node|npm|bun|electron|defender|antimalware|mpcmdrun'
} | Select-Object ProcessName, Id, CPU, WorkingSet64
if ($relevantProcesses) {
    $relevantProcesses | ForEach-Object {
        Write-Host "  $($_.ProcessName) (PID: $($_.Id)) - Memory: $([math]::Round($_.WorkingSet64 / 1MB, 1)) MB"
    }
} else {
    Write-Host "  No relevant processes found"
}
Write-Host ""

# NOTE: bun.exe is now copied via extraResources in electron-builder.yml
# This avoids EBUSY errors from the npm node module collector.
# See electron-builder.yml for details.

# Verify bun.exe is accessible (not locked by another process)
Write-Host "  Verifying $BunExe is accessible..."
$retryCount = 0
$maxRetries = 6
while ($retryCount -lt $maxRetries) {
    try {
        # Try to open the file exclusively to verify no other process has it locked
        $stream = [System.IO.File]::Open($BunExe, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::None)
        $stream.Close()
        $stream.Dispose()
        Write-Host "  File is accessible" -ForegroundColor Green
        break
    } catch {
        $retryCount++
        if ($retryCount -ge $maxRetries) {
            Write-Host "  WARNING: File may be locked after $maxRetries attempts, proceeding anyway..." -ForegroundColor Yellow
        } else {
            Write-Host "  File locked, waiting 5 seconds (attempt $retryCount/$maxRetries)..." -ForegroundColor Yellow
            Start-Sleep -Seconds 5
        }
    }
}

# Force garbage collection to release any managed file handles
[System.GC]::Collect()
[System.GC]::WaitForPendingFinalizers()

# Run electron-builder with retry logic for EBUSY errors
#
# Editing the executable is what gives it the app's icon, ProductName and version — without it the
# taskbar says Electron and the properties page says GitHub. So it stays on by default; `-NoSignEdit`
# exists for the machines where unpacking winCodeSign fails on its symlinks (7za + the missing
# SeCreateSymbolicLinkPrivilege), and it costs exactly that identity.
$BuilderArgs = @('electron-builder', '--win', '--x64')
if ($Dir) { $BuilderArgs += '--dir' }
if ($NoSignEdit) { $BuilderArgs += @('-c.win.signAndEditExecutable=false') }
$BuilderArgs += @('--publish', $Publish)
Write-Host "  command: bunx $($BuilderArgs -join ' ')" -ForegroundColor Cyan

Push-Location $ElectronDir
$maxBuilderRetries = 3
$builderRetry = 0
$builderSuccess = $false

while (-not $builderSuccess -and $builderRetry -lt $maxBuilderRetries) {
    $builderRetry++
    Write-Host "  electron-builder attempt $builderRetry of $maxBuilderRetries..." -ForegroundColor Cyan

    # Clean release directory before each attempt to avoid stale files
    if (Test-Path "$ElectronDir\release") {
        Write-Host "  Cleaning release directory before attempt..."
        Remove-Item -Recurse -Force "$ElectronDir\release" -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 1
    }

    & bunx @BuilderArgs 2>&1 | Tee-Object -Variable builderOutput

    if ($LASTEXITCODE -eq 0) {
        $builderSuccess = $true
        Write-Host "  electron-builder succeeded on attempt $builderRetry" -ForegroundColor Green
    } else {
        Write-Host "  electron-builder failed with exit code $LASTEXITCODE" -ForegroundColor Yellow

        if ($builderRetry -lt $maxBuilderRetries) {
            Write-Host "  Waiting 10 seconds before retry..." -ForegroundColor Yellow

            # Kill any processes that might be holding file locks
            Get-Process -Name 'node', 'npm' -ErrorAction SilentlyContinue | ForEach-Object {
                Write-Host "    Killing $($_.ProcessName) (PID: $($_.Id))..." -ForegroundColor Yellow
                Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
            }

            Start-Sleep -Seconds 10
        }
    }
}

Pop-Location

if (-not $builderSuccess) {
    throw "electron-builder failed after $maxBuilderRetries attempts"
}

# 8. Verify what was built.
# `--dir` has no installer: the tree in release\win-unpacked is the product, and an empty or
# incomplete one is a failed build rather than a successful one with nothing to show.
if ($Dir) {
    $UnpackedExe = Get-ChildItem -Path "$ElectronDir\release\win-unpacked" -Filter "*.exe" -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -notlike "*Uninstall*" } | Select-Object -First 1
    if (-not $UnpackedExe) {
        Write-Host "ERROR: release\win-unpacked has no executable" -ForegroundColor Red
        Get-ChildItem "$ElectronDir\release" -ErrorAction SilentlyContinue
        exit 1
    }
    $UnpackedSize = (Get-ChildItem "$ElectronDir\release\win-unpacked" -Recurse -File | Measure-Object -Property Length -Sum).Sum
    Write-Host ""
    Write-Host "=== Build Complete (unpacked) ===" -ForegroundColor Green
    Write-Host "Executable: $($UnpackedExe.FullName)"
    Write-Host "Tree size: $([math]::Round($UnpackedSize / 1MB, 2)) MB"
    exit 0
}

$InstallerPath = Get-ChildItem -Path "$ElectronDir\release" -Filter "*.exe" | Select-Object -First 1

if (-not $InstallerPath) {
    Write-Host "ERROR: Installer not found in $ElectronDir\release" -ForegroundColor Red
    Write-Host "Contents of release directory:"
    Get-ChildItem "$ElectronDir\release"
    exit 1
}

Write-Host ""
Write-Host "=== Build Complete ===" -ForegroundColor Green
Write-Host "Installer: $($InstallerPath.FullName)"
Write-Host "Size: $([math]::Round($InstallerPath.Length / 1MB, 2)) MB"
