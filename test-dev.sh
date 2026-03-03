#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# SurBrowser — Dev Testing Script
# Usage:
#   bash test-dev.sh          → full test (typecheck + build + report)
#   bash test-dev.sh --dev    → full test then launch dev server
#   bash test-dev.sh --build-only → build only, no dev server
# ─────────────────────────────────────────────────────────────────────────────

set -e

# ── Colors ────────────────────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
RESET='\033[0m'

PASS="${GREEN}✔${RESET}"
FAIL="${RED}✘${RESET}"
INFO="${CYAN}ℹ${RESET}"
WARN="${YELLOW}⚠${RESET}"

MODE="${1:-}"
ERRORS=0
START_TIME=$(date +%s)

echo ""
echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════════╗${RESET}"
echo -e "${BOLD}${CYAN}║       SurBrowser — Dev Test Suite            ║${RESET}"
echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════════╝${RESET}"
echo ""

# ── 1. Environment Check ──────────────────────────────────────────────────────
echo -e "${BOLD}[1/5] Environment Check${RESET}"

# Node.js
if command -v node &>/dev/null; then
  NODE_VER=$(node --version)
  echo -e "  ${PASS} Node.js  ${NODE_VER}"
else
  echo -e "  ${FAIL} Node.js not found — install from https://nodejs.org"
  exit 1
fi

# npm
if command -v npm &>/dev/null; then
  NPM_VER=$(npm --version)
  echo -e "  ${PASS} npm      v${NPM_VER}"
else
  echo -e "  ${FAIL} npm not found"
  exit 1
fi

# node_modules
if [ -d "node_modules" ]; then
  echo -e "  ${PASS} node_modules exists"
else
  echo -e "  ${WARN} node_modules missing — running npm install..."
  npm install --silent
  echo -e "  ${PASS} npm install done"
fi

# electron-vite
if [ -f "node_modules/.bin/electron-vite" ] || [ -f "node_modules/.bin/electron-vite.cmd" ]; then
  echo -e "  ${PASS} electron-vite found"
else
  echo -e "  ${FAIL} electron-vite not found in node_modules"
  ((ERRORS++))
fi

echo ""

# ── 2. Source File Check ──────────────────────────────────────────────────────
echo -e "${BOLD}[2/5] Source File Check${RESET}"

REQUIRED_FILES=(
  "electron/main/index.ts"
  "electron/main/browser-window.ts"
  "electron/preload/index.ts"
  "electron/preload/browser.ts"
  "src/App.tsx"
  "src/browser/BrowserApp.tsx"
  "src/browser/styles/browser.css"
  "src/components/Profiles/ProfileCard.tsx"
  "src/store/useStore.ts"
  "src/types/index.ts"
  "src/utils/fingerprint.ts"
  "electron.vite.config.ts"
  "package.json"
  "tsconfig.json"
)

FILE_ERRORS=0
for f in "${REQUIRED_FILES[@]}"; do
  if [ -f "$f" ]; then
    echo -e "  ${PASS} $f"
  else
    echo -e "  ${FAIL} MISSING: $f"
    ((FILE_ERRORS++))
    ((ERRORS++))
  fi
done

if [ $FILE_ERRORS -eq 0 ]; then
  echo -e "  ${INFO} All ${#REQUIRED_FILES[@]} required files present"
fi
echo ""

# ── 3. Feature Code Verification ─────────────────────────────────────────────
echo -e "${BOLD}[3/5] Feature Code Verification${RESET}"

check_pattern() {
  local label="$1"
  local file="$2"
  local pattern="$3"
  if grep -q "$pattern" "$file" 2>/dev/null; then
    echo -e "  ${PASS} $label"
  else
    echo -e "  ${FAIL} $label — pattern '${pattern}' not found in $file"
    ((ERRORS++))
  fi
}

# CPU Cores Noise
check_pattern "CPU Cores Noise (±1 seeded)"         "electron/main/index.ts"           "_hcNoise"
check_pattern "CPU Cores clamp (max 32)"             "electron/main/index.ts"           "_hcFinal"

# Cookie Export/Import IPC
check_pattern "Cookie Export IPC handler"            "electron/main/browser-window.ts"  "browser-export-cookies"
check_pattern "Cookie Import IPC handler"            "electron/main/browser-window.ts"  "browser-import-cookies"
check_pattern "exportCookies preload bridge"         "electron/preload/browser.ts"      "exportCookies"
check_pattern "importCookies preload bridge"         "electron/preload/browser.ts"      "importCookies"

# ProfileCard UX
check_pattern "ProfileCard isHovered state"          "src/components/Profiles/ProfileCard.tsx"  "isHovered"
check_pattern "ProfileCard hexToRgba helper"         "src/components/Profiles/ProfileCard.tsx"  "hexToRgba"
check_pattern "ProfileCard Monitor icon (screen)"    "src/components/Profiles/ProfileCard.tsx"  "Monitor"
check_pattern "ProfileCard Cpu icon (cores)"         "src/components/Profiles/ProfileCard.tsx"  "Cpu"
check_pattern "ProfileCard screenWidth display"      "src/components/Profiles/ProfileCard.tsx"  "screenWidth"
check_pattern "ProfileCard hardwareConcurrency"      "src/components/Profiles/ProfileCard.tsx"  "hardwareConcurrency"

# Address Bar Suggestions
check_pattern "Suggestions debounce ref"             "src/browser/BrowserApp.tsx"       "suggDebounce"
check_pattern "Suggestions getFavicon helper"        "src/browser/BrowserApp.tsx"       "getFavicon"
check_pattern "Suggestions CSS class"                "src/browser/BrowserApp.tsx"       "addr-suggestions"
check_pattern "Suggestions dispUrl (clean URL)"      "src/browser/BrowserApp.tsx"       "addr-suggestion-url"
check_pattern "Suggestions debounce 200ms"           "src/browser/BrowserApp.tsx"       "200"

# CSS Animations
check_pattern "addr-suggestions-in keyframe"         "src/browser/styles/browser.css"   "addr-suggestions-in"
check_pattern "addr-suggestion-item CSS"             "src/browser/styles/browser.css"   "addr-suggestion-item"
check_pattern "addr-suggestion-favicon CSS"          "src/browser/styles/browser.css"   "addr-suggestion-favicon"
check_pattern "White theme suggestions override"     "src/browser/styles/browser.css"   "white.*addr-suggestions"

echo ""

# ── 4. Build Test ─────────────────────────────────────────────────────────────
echo -e "${BOLD}[4/5] Build Test${RESET}"
echo -e "  ${INFO} Running: npm run build ..."
echo ""

BUILD_OUTPUT=$(npm run build 2>&1)
BUILD_EXIT=$?

if [ $BUILD_EXIT -eq 0 ]; then
  # Extract stats
  MODULES=$(echo "$BUILD_OUTPUT" | grep -oP '\d+ modules transformed' | tail -1)
  JS_SIZE=$(echo "$BUILD_OUTPUT" | grep -oP '[\d.]+\s*kB' | tail -1)
  echo -e "  ${PASS} Build succeeded"
  echo -e "  ${INFO} Modules: ${MODULES}"
  echo -e "  ${INFO} JS bundle: ${JS_SIZE}"

  # Check output files
  if [ -f "out/main/index.js" ]; then
    MAIN_SIZE=$(du -h out/main/index.js | cut -f1)
    echo -e "  ${PASS} out/main/index.js (${MAIN_SIZE})"
  else
    echo -e "  ${FAIL} out/main/index.js missing"
    ((ERRORS++))
  fi

  if [ -f "out/preload/browser.js" ]; then
    echo -e "  ${PASS} out/preload/browser.js"
  else
    echo -e "  ${FAIL} out/preload/browser.js missing"
    ((ERRORS++))
  fi

  if [ -f "out/renderer/index.html" ]; then
    echo -e "  ${PASS} out/renderer/index.html"
  else
    echo -e "  ${FAIL} out/renderer/index.html missing"
    ((ERRORS++))
  fi
else
  echo -e "  ${FAIL} Build FAILED (exit code $BUILD_EXIT)"
  echo ""
  echo -e "${RED}Build output:${RESET}"
  echo "$BUILD_OUTPUT" | tail -20
  ((ERRORS++))
fi

echo ""

# ── 5. Summary ────────────────────────────────────────────────────────────────
END_TIME=$(date +%s)
ELAPSED=$((END_TIME - START_TIME))

echo -e "${BOLD}[5/5] Summary${RESET}"
echo -e "  ${INFO} Time elapsed: ${ELAPSED}s"

if [ $ERRORS -eq 0 ]; then
  echo -e "  ${PASS} ${GREEN}${BOLD}All checks passed!${RESET}"
  echo ""
  echo -e "${GREEN}╔══════════════════════════════════════════════╗${RESET}"
  echo -e "${GREEN}║  ✔  SurBrowser dev environment is healthy   ║${RESET}"
  echo -e "${GREEN}╚══════════════════════════════════════════════╝${RESET}"
else
  echo -e "  ${FAIL} ${RED}${BOLD}${ERRORS} check(s) failed${RESET}"
  echo ""
  echo -e "${RED}╔══════════════════════════════════════════════╗${RESET}"
  echo -e "${RED}║  ✘  Fix the errors above before proceeding  ║${RESET}"
  echo -e "${RED}╚══════════════════════════════════════════════╝${RESET}"
fi

echo ""

# ── Launch Dev Server (optional) ──────────────────────────────────────────────
if [ "$MODE" = "--dev" ] && [ $ERRORS -eq 0 ]; then
  echo -e "${CYAN}Launching dev server (npm run dev)...${RESET}"
  echo -e "${YELLOW}Press Ctrl+C to stop${RESET}"
  echo ""
  npm run dev
elif [ "$MODE" = "--dev" ] && [ $ERRORS -gt 0 ]; then
  echo -e "${RED}Dev server not started due to errors above.${RESET}"
  exit 1
fi

exit $ERRORS
