@echo off
setlocal EnableExtensions
title XiaoEr Launcher - Build whole suite (Power by NEKOFLY)
cd /d "%~dp0"

rem ============================================================
rem  EDIT THESE 3 PATHS to where you unzipped each source code.
rem  (defaults = folders sitting next to this launcher folder)
rem ============================================================
set "SSH_SRC=%~dp0..\XiaoEr-SSH-ACCESS-source-newlogo\xiaoer-ssh"
set "USB_SRC=%~dp0..\XiaoEr-USB-Maker-new-logo\XiaoEr-USB-Maker"
set "HEALTHY_SRC=%~dp0..\XiaoErHealthy_v2_5_NewLogo_source\XiaoErHealthy_v2.5"

where node >nul 2>nul || ( echo [X] Node.js not found. Install Node 20 LTS from https://nodejs.org & goto :end )
if not exist apps mkdir apps

echo.
echo ===== 1/4  XiaoEr SSH ACCESS =====
if not exist "%SSH_SRC%\package.json" ( echo [skip] source not found: %SSH_SRC% & goto :usb )
pushd "%SSH_SRC%"
call npm install --no-audit --no-fund || ( echo [X] SSH npm install failed & popd & goto :usb )
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npm run dist:dir || ( echo [X] SSH build failed & popd & goto :usb )
popd
if exist "%~dp0apps\XiaoEr-SSH-ACCESS" rmdir /s /q "%~dp0apps\XiaoEr-SSH-ACCESS"
xcopy /e /i /y /q "%SSH_SRC%\dist\win-unpacked" "%~dp0apps\XiaoEr-SSH-ACCESS" >nul && echo [OK] SSH copied to apps\XiaoEr-SSH-ACCESS

:usb
echo.
echo ===== 2/4  XiaoEr USB-Maker =====
if not exist "%USB_SRC%\Build.ps1" ( echo [skip] source not found: %USB_SRC% & goto :healthy )
powershell -NoProfile -ExecutionPolicy Bypass -File "%USB_SRC%\Build.ps1"
if exist "%USB_SRC%\XiaoEr USB-Maker.exe" ( copy /y "%USB_SRC%\XiaoEr USB-Maker.exe" "%~dp0apps\" >nul && echo [OK] USB-Maker copied ) else echo [X] USB-Maker exe was not produced

:healthy
echo.
echo ===== 3/4  XiaoEr PC ^& Storage Healthy =====
if not exist "%HEALTHY_SRC%\xiaoer_healthy.py" ( echo [skip] source not found: %HEALTHY_SRC% & goto :launcher )
set "PY="
py -3 -c "import sys" >nul 2>&1 && set "PY=py -3"
if not defined PY python -c "import sys" >nul 2>&1 && set "PY=python"
if not defined PY ( echo [X] Python 3 not found. Install it from https://www.python.org and tick "Add to PATH" & goto :launcher )
pushd "%HEALTHY_SRC%"
%PY% -m pip install --upgrade pip psutil pyinstaller
%PY% -m PyInstaller --noconfirm --clean --onefile --noconsole --name XiaoErHealthy --icon logo.ico xiaoer_healthy.py
popd
if exist "%HEALTHY_SRC%\dist\XiaoErHealthy.exe" ( copy /y "%HEALTHY_SRC%\dist\XiaoErHealthy.exe" "%~dp0apps\" >nul && echo [OK] Healthy copied ) else echo [X] Healthy exe was not produced

:launcher
echo.
echo ===== 4/4  XiaoEr Launcher =====
call npm install --no-audit --no-fund || goto :end
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npm run dist || goto :end
echo.
echo  DONE. Installer + portable are in the "dist" folder (sub apps are bundled inside).
start "" explorer "%~dp0dist"

:end
echo.
pause
endlocal
