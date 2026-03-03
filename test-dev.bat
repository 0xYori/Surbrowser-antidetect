@echo off
setlocal

:: ============================================================
:: SurBrowser - Dev Testing Script (.bat)
:: Usage:
::   test-dev.bat          -> full test (feature check + build)
::   test-dev.bat --dev    -> full test then launch dev server
:: ============================================================

set ERRORS=0
set FILE_COUNT=0
set FILE_MISSING=0
set ARG=%1

echo.
echo ================================================
echo    SurBrowser - Dev Test Suite
echo ================================================

:: ============================================================
:: 1. Environment Check
:: ============================================================
echo.
echo [1/5] Environment Check
echo   --------------------------------------------------

node --version >nul 2>&1
if errorlevel 1 goto :no_node
echo   [PASS] Node.js found
goto :node_ok
:no_node
echo   [FAIL] Node.js not found
exit /b 1
:node_ok

call npm --version >nul 2>&1
if errorlevel 1 goto :no_npm
echo   [PASS] npm found
goto :npm_ok
:no_npm
echo   [FAIL] npm not found
exit /b 1
:npm_ok

if exist "node_modules\" goto :nm_ok
echo   [WARN] node_modules missing - running npm install...
call npm install
echo   [PASS] npm install done
goto :nm_done
:nm_ok
echo   [PASS] node_modules exists
:nm_done

if exist "node_modules\.bin\electron-vite.cmd" goto :ev_ok
echo   [FAIL] electron-vite not found
set /a ERRORS=ERRORS+1
goto :ev_done
:ev_ok
echo   [PASS] electron-vite found
:ev_done

:: ============================================================
:: 2. Source File Check
:: ============================================================
echo.
echo [2/5] Source File Check
echo   --------------------------------------------------

call :chkf "electron/main/index.ts"
call :chkf "electron/main/browser-window.ts"
call :chkf "electron/preload/index.ts"
call :chkf "electron/preload/browser.ts"
call :chkf "src/App.tsx"
call :chkf "src/browser/BrowserApp.tsx"
call :chkf "src/browser/styles/browser.css"
call :chkf "src/components/Profiles/ProfileCard.tsx"
call :chkf "src/components/Profiles/ProfileList.tsx"
call :chkf "src/components/Profiles/CreateProfileModal.tsx"
call :chkf "src/components/Proxy/ProxyManager.tsx"
call :chkf "src/components/Settings/Settings.tsx"
call :chkf "src/components/Dashboard/Dashboard.tsx"
call :chkf "src/store/useStore.ts"
call :chkf "src/types/index.ts"
call :chkf "src/utils/fingerprint.ts"
call :chkf "electron.vite.config.ts"
call :chkf "package.json"
call :chkf "tsconfig.json"

set /a FILE_OK=FILE_COUNT-FILE_MISSING
echo   [INFO] %FILE_OK%/%FILE_COUNT% required files present

:: ============================================================
:: 3. Feature Code Verification
:: ============================================================
echo.
echo [3/5] Feature Code Verification
echo   --------------------------------------------------

echo   --- CPU Cores Noise ---
call :chkp "CPU Cores Noise" "electron\main\index.ts" "_hcNoise"
call :chkp "CPU Cores clamp" "electron\main\index.ts" "_hcFinal"
call :chkp "hardwareConcurrency" "electron\main\index.ts" "hardwareConcurrency"

echo   --- Cookie Import/Export ---
call :chkp "Cookie Export IPC" "electron\main\browser-window.ts" "browser-export-cookies"
call :chkp "Cookie Import IPC" "electron\main\browser-window.ts" "browser-import-cookies"
call :chkp "exportCookies preload" "electron\preload\browser.ts" "exportCookies"
call :chkp "importCookies preload" "electron\preload\browser.ts" "importCookies"

echo   --- ProfileCard UX ---
call :chkp "ProfileCard isHovered" "src\components\Profiles\ProfileCard.tsx" "isHovered"
call :chkp "ProfileCard hexToRgba" "src\components\Profiles\ProfileCard.tsx" "hexToRgba"
call :chkp "ProfileCard Monitor icon" "src\components\Profiles\ProfileCard.tsx" "Monitor"
call :chkp "ProfileCard Cpu icon" "src\components\Profiles\ProfileCard.tsx" "Cpu"
call :chkp "ProfileCard screenWidth" "src\components\Profiles\ProfileCard.tsx" "screenWidth"
call :chkp "ProfileCard hardwareConcurrency" "src\components\Profiles\ProfileCard.tsx" "hardwareConcurrency"
call :chkp "ProfileCard hover glow" "src\components\Profiles\ProfileCard.tsx" "boxShadow"

echo   --- Address Bar Suggestions ---
call :chkp "Suggestions debounce" "src\browser\BrowserApp.tsx" "suggDebounce"
call :chkp "Suggestions getFavicon" "src\browser\BrowserApp.tsx" "getFavicon"
call :chkp "Suggestions CSS class" "src\browser\BrowserApp.tsx" "addr-suggestions"
call :chkp "Suggestions clean URL" "src\browser\BrowserApp.tsx" "addr-suggestion-url"
call :chkp "Suggestions favicon onError" "src\browser\BrowserApp.tsx" "onError"

echo   --- CSS Animations ---
call :chkp "addr-suggestions-in keyframe" "src\browser\styles\browser.css" "addr-suggestions-in"
call :chkp "addr-suggestion-item CSS" "src\browser\styles\browser.css" "addr-suggestion-item"
call :chkp "addr-suggestion-favicon CSS" "src\browser\styles\browser.css" "addr-suggestion-favicon"
call :chkp "addr-suggestion-title CSS" "src\browser\styles\browser.css" "addr-suggestion-title"
call :chkp "addr-suggestion-url CSS" "src\browser\styles\browser.css" "addr-suggestion-url"

:: ============================================================
:: 4. Build Test
:: ============================================================
echo.
echo [4/5] Build Test
echo   --------------------------------------------------
echo   [INFO] Running: npm run build ...
echo.

call npm run build
set BUILD_EXIT=%errorlevel%

echo.
if %BUILD_EXIT% neq 0 goto :build_fail
echo   [PASS] Build succeeded

if exist "out\main\index.js" goto :o1ok
echo   [FAIL] out/main/index.js missing
set /a ERRORS=ERRORS+1
goto :o1done
:o1ok
echo   [PASS] out/main/index.js
:o1done

if exist "out\preload\index.js" goto :o2ok
echo   [FAIL] out/preload/index.js missing
set /a ERRORS=ERRORS+1
goto :o2done
:o2ok
echo   [PASS] out/preload/index.js
:o2done

if exist "out\preload\browser.js" goto :o3ok
echo   [FAIL] out/preload/browser.js missing
set /a ERRORS=ERRORS+1
goto :o3done
:o3ok
echo   [PASS] out/preload/browser.js
:o3done

if exist "out\renderer\index.html" goto :o4ok
echo   [FAIL] out/renderer/index.html missing
set /a ERRORS=ERRORS+1
goto :o4done
:o4ok
echo   [PASS] out/renderer/index.html
:o4done

goto :build_done
:build_fail
echo   [FAIL] Build FAILED with exit code %BUILD_EXIT%
set /a ERRORS=ERRORS+1
:build_done

:: ============================================================
:: 5. Summary
:: ============================================================
echo.
echo [5/5] Summary
echo   --------------------------------------------------
echo   [INFO] Total errors: %ERRORS%
echo.

if %ERRORS% neq 0 goto :summary_fail
echo ================================================
echo   [PASS]  All checks passed! Ready to dev.
echo ================================================
goto :summary_done
:summary_fail
echo ================================================
echo   [FAIL]  %ERRORS% check(s) failed.
echo ================================================
:summary_done

echo.

if not "%ARG%"=="--dev" goto :end
if %ERRORS% neq 0 goto :dev_skip
echo Launching dev server (npm run dev)...
echo Press Ctrl+C to stop
echo.
call npm run dev
goto :end
:dev_skip
echo Dev server not started due to errors above.
exit /b 1

:end
echo.
pause
exit /b %ERRORS%

:: ============================================================
:: :chkf  — check file exists
:: ============================================================
:chkf
set /a FILE_COUNT=FILE_COUNT+1
if exist "%~1" goto :chkf_ok
echo   [FAIL] MISSING: %~1
set /a ERRORS=ERRORS+1
set /a FILE_MISSING=FILE_MISSING+1
goto :eof
:chkf_ok
echo   [PASS] %~1
goto :eof

:: ============================================================
:: :chkp  — check pattern in file
:: ============================================================
:chkp
set CP_LABEL=%~1
set CP_FILE=%~2
set CP_PAT=%~3

if exist "%CP_FILE%" goto :chkp_exists
echo   [FAIL] %CP_LABEL%  [file not found: %CP_FILE%]
set /a ERRORS=ERRORS+1
goto :eof

:chkp_exists
findstr /c:"%CP_PAT%" "%CP_FILE%" >nul 2>&1
if errorlevel 1 goto :chkp_fail
echo   [PASS] %CP_LABEL%
goto :eof

:chkp_fail
echo   [FAIL] %CP_LABEL%  [not found: %CP_PAT%]
set /a ERRORS=ERRORS+1
goto :eof
