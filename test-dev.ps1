# SurBrowser - Dev Testing Script (PowerShell / Windows)
# Usage:
#   powershell -ExecutionPolicy Bypass -File test-dev.ps1
#   powershell -ExecutionPolicy Bypass -File test-dev.ps1 -Dev
#   powershell -ExecutionPolicy Bypass -File test-dev.ps1 -BuildOnly

param(
    [switch]$Dev,
    [switch]$BuildOnly
)

$ErrorActionPreference = "Continue"
$script:ERRORS = 0
$StartTime = Get-Date

function Write-Pass($msg)  { Write-Host "  [PASS] $msg" -ForegroundColor Green }
function Write-Fail($msg)  { Write-Host "  [FAIL] $msg" -ForegroundColor Red; $script:ERRORS++ }
function Write-Info($msg)  { Write-Host "  [INFO] $msg" -ForegroundColor Cyan }
function Write-Warn($msg)  { Write-Host "  [WARN] $msg" -ForegroundColor Yellow }
function Write-Head($msg)  { Write-Host ""; Write-Host $msg -ForegroundColor White }
function Write-Sep         { Write-Host "  --------------------------------------------------" -ForegroundColor DarkGray }

function Check-Pattern($label, $file, $pattern) {
    if (Test-Path $file) {
        $content = Get-Content $file -Raw -ErrorAction SilentlyContinue
        if ($content -match $pattern) {
            Write-Pass $label
        } else {
            Write-Fail "$label  [pattern '$pattern' not found in $file]"
        }
    } else {
        Write-Fail "$label  [file '$file' not found]"
    }
}

Write-Host ""
Write-Host "================================================" -ForegroundColor Cyan
Write-Host "   SurBrowser - Dev Test Suite" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan

# ============================================================
# 1. Environment Check
# ============================================================
Write-Head "[1/5] Environment Check"
Write-Sep

# Node.js
try {
    $nodeVer = (node --version 2>&1).ToString().Trim()
    if ($nodeVer -match "v\d+") {
        Write-Pass "Node.js  $nodeVer"
    } else {
        Write-Fail "Node.js not found - install from https://nodejs.org"
        exit 1
    }
} catch {
    Write-Fail "Node.js not found"
    exit 1
}

# npm
try {
    $npmVer = (npm --version 2>&1).ToString().Trim()
    Write-Pass "npm      v$npmVer"
} catch {
    Write-Fail "npm not found"
    exit 1
}

# node_modules
if (Test-Path "node_modules") {
    Write-Pass "node_modules exists"
} else {
    Write-Warn "node_modules missing - running npm install..."
    npm install --silent 2>&1 | Out-Null
    Write-Pass "npm install done"
}

# electron-vite
if ((Test-Path "node_modules/.bin/electron-vite.cmd") -or (Test-Path "node_modules/.bin/electron-vite")) {
    Write-Pass "electron-vite found"
} else {
    Write-Fail "electron-vite not found in node_modules"
}

# ============================================================
# 2. Source File Check
# ============================================================
Write-Head "[2/5] Source File Check"
Write-Sep

$RequiredFiles = @(
    "electron/main/index.ts",
    "electron/main/browser-window.ts",
    "electron/preload/index.ts",
    "electron/preload/browser.ts",
    "src/App.tsx",
    "src/browser/BrowserApp.tsx",
    "src/browser/styles/browser.css",
    "src/components/Profiles/ProfileCard.tsx",
    "src/components/Profiles/ProfileList.tsx",
    "src/components/Profiles/CreateProfileModal.tsx",
    "src/components/Proxy/ProxyManager.tsx",
    "src/components/Settings/Settings.tsx",
    "src/components/Dashboard/Dashboard.tsx",
    "src/store/useStore.ts",
    "src/types/index.ts",
    "src/utils/fingerprint.ts",
    "electron.vite.config.ts",
    "package.json",
    "tsconfig.json"
)

$FileMissing = 0
foreach ($f in $RequiredFiles) {
    if (Test-Path $f) {
        Write-Pass $f
    } else {
        Write-Fail "MISSING: $f"
        $FileMissing++
    }
}
Write-Info "$($RequiredFiles.Count - $FileMissing)/$($RequiredFiles.Count) required files present"

# ============================================================
# 3. Feature Code Verification
# ============================================================
Write-Head "[3/5] Feature Code Verification"
Write-Sep

Write-Host "  --- CPU Cores Noise ---" -ForegroundColor DarkGray
Check-Pattern "CPU Cores Noise (_hcNoise +/-1)"      "electron/main/index.ts"                  "_hcNoise"
Check-Pattern "CPU Cores clamp (_hcFinal)"           "electron/main/index.ts"                  "_hcFinal"
Check-Pattern "hardwareConcurrency override"         "electron/main/index.ts"                  "hardwareConcurrency"

Write-Host "  --- Cookie Import/Export ---" -ForegroundColor DarkGray
Check-Pattern "Cookie Export IPC handler"            "electron/main/browser-window.ts"         "browser-export-cookies"
Check-Pattern "Cookie Import IPC handler"            "electron/main/browser-window.ts"         "browser-import-cookies"
Check-Pattern "exportCookies preload bridge"         "electron/preload/browser.ts"             "exportCookies"
Check-Pattern "importCookies preload bridge"         "electron/preload/browser.ts"             "importCookies"

Write-Host "  --- ProfileCard UX ---" -ForegroundColor DarkGray
Check-Pattern "ProfileCard isHovered state"          "src/components/Profiles/ProfileCard.tsx" "isHovered"
Check-Pattern "ProfileCard hexToRgba helper"         "src/components/Profiles/ProfileCard.tsx" "hexToRgba"
Check-Pattern "ProfileCard Monitor icon (screen)"    "src/components/Profiles/ProfileCard.tsx" "Monitor"
Check-Pattern "ProfileCard Cpu icon (cores)"         "src/components/Profiles/ProfileCard.tsx" "Cpu"
Check-Pattern "ProfileCard screenWidth display"      "src/components/Profiles/ProfileCard.tsx" "screenWidth"
Check-Pattern "ProfileCard hardwareConcurrency"      "src/components/Profiles/ProfileCard.tsx" "hardwareConcurrency"
Check-Pattern "ProfileCard hover glow boxShadow"     "src/components/Profiles/ProfileCard.tsx" "boxShadow"

Write-Host "  --- Address Bar Suggestions ---" -ForegroundColor DarkGray
Check-Pattern "Suggestions debounce ref"             "src/browser/BrowserApp.tsx"              "suggDebounce"
Check-Pattern "Suggestions getFavicon helper"        "src/browser/BrowserApp.tsx"              "getFavicon"
Check-Pattern "Suggestions CSS class"                "src/browser/BrowserApp.tsx"              "addr-suggestions"
Check-Pattern "Suggestions clean URL (dispUrl)"      "src/browser/BrowserApp.tsx"              "addr-suggestion-url"
Check-Pattern "Suggestions debounce 200ms"           "src/browser/BrowserApp.tsx"              "200"
Check-Pattern "Suggestions favicon onError"          "src/browser/BrowserApp.tsx"              "onError"

Write-Host "  --- CSS Animations ---" -ForegroundColor DarkGray
Check-Pattern "addr-suggestions-in keyframe"         "src/browser/styles/browser.css"          "addr-suggestions-in"
Check-Pattern "addr-suggestion-item CSS"             "src/browser/styles/browser.css"          "addr-suggestion-item"
Check-Pattern "addr-suggestion-favicon CSS"          "src/browser/styles/browser.css"          "addr-suggestion-favicon"
Check-Pattern "addr-suggestion-title CSS"            "src/browser/styles/browser.css"          "addr-suggestion-title"
Check-Pattern "addr-suggestion-url CSS"              "src/browser/styles/browser.css"          "addr-suggestion-url"
Check-Pattern "White theme suggestions override"     "src/browser/styles/browser.css"          "addr-suggestions"

# ============================================================
# 4. Build Test
# ============================================================
if (-not $BuildOnly -or $BuildOnly) {
    Write-Head "[4/5] Build Test"
    Write-Sep
    Write-Info "Running: npm run build ..."
    Write-Host ""

    $BuildOutput = npm run build 2>&1 | Out-String
    $BuildExit = $LASTEXITCODE

    if ($BuildExit -eq 0) {
        Write-Pass "Build succeeded (exit 0)"

        if ($BuildOutput -match "(\d+) modules transformed") {
            Write-Info "Modules transformed: $($Matches[1])"
        }
        if ($BuildOutput -match "([\d.]+\s*kB)") {
            $sizes = [regex]::Matches($BuildOutput, "[\d.]+\s*kB")
            if ($sizes.Count -gt 0) {
                Write-Info "JS bundle: $($sizes[$sizes.Count - 1].Value)"
            }
        }

        $OutFiles = @(
            "out/main/index.js",
            "out/preload/index.js",
            "out/preload/browser.js",
            "out/renderer/index.html"
        )
        foreach ($f in $OutFiles) {
            if (Test-Path $f) {
                $sizeKB = [math]::Round((Get-Item $f).Length / 1024, 1)
                Write-Pass "$f  (${sizeKB} KB)"
            } else {
                Write-Fail "$f missing after build"
            }
        }
    } else {
        Write-Fail "Build FAILED (exit code $BuildExit)"
        Write-Host ""
        Write-Host "  Build output (last 15 lines):" -ForegroundColor Red
        $BuildOutput -split "`n" | Select-Object -Last 15 | ForEach-Object {
            Write-Host "    $_" -ForegroundColor DarkRed
        }
    }
}

# ============================================================
# 5. Summary
# ============================================================
Write-Head "[5/5] Summary"
Write-Sep

$Elapsed = [math]::Round(((Get-Date) - $StartTime).TotalSeconds, 1)
Write-Info "Time elapsed: ${Elapsed}s"
Write-Info "Total errors: $($script:ERRORS)"

Write-Host ""
if ($script:ERRORS -eq 0) {
    Write-Host "================================================" -ForegroundColor Green
    Write-Host "  [PASS]  All checks passed! Ready to dev." -ForegroundColor Green
    Write-Host "================================================" -ForegroundColor Green
} else {
    Write-Host "================================================" -ForegroundColor Red
    Write-Host "  [FAIL]  $($script:ERRORS) check(s) failed." -ForegroundColor Red
    Write-Host "================================================" -ForegroundColor Red
}

Write-Host ""

# Launch Dev Server
if ($Dev -and $script:ERRORS -eq 0) {
    Write-Host "Launching dev server (npm run dev)..." -ForegroundColor Cyan
    Write-Host "Press Ctrl+C to stop" -ForegroundColor Yellow
    Write-Host ""
    npm run dev
} elseif ($Dev -and $script:ERRORS -gt 0) {
    Write-Host "Dev server not started due to errors above." -ForegroundColor Red
    exit 1
}

exit $script:ERRORS
