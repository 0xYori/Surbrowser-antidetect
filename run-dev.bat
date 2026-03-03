@echo off
setlocal

:: ============================================================
:: SurBrowser - Launch Dev Server
:: Double-click file ini untuk membuka aplikasi di mode dev
:: ============================================================

echo.
echo ================================================
echo    SurBrowser - Launching Dev Server
echo ================================================
echo.

:: Pindah ke direktori project (jika dijalankan dari luar folder)
cd /d "%~dp0"

:: Cek Node.js
node --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js tidak ditemukan!
    echo Silakan install dari https://nodejs.org
    echo.
    pause
    exit /b 1
)

:: Cek node_modules
if not exist "node_modules\" (
    echo [INFO] node_modules belum ada, menjalankan npm install...
    echo.
    call npm install
    echo.
)

:: Cek electron-vite
if not exist "node_modules\.bin\electron-vite.cmd" (
    echo [ERROR] electron-vite tidak ditemukan!
    echo Jalankan: npm install
    echo.
    pause
    exit /b 1
)

echo [INFO] Memulai SurBrowser...
echo [INFO] Tekan Ctrl+C untuk menghentikan
echo.

call npm run dev

echo.
echo [INFO] Dev server dihentikan.
echo.
pause
