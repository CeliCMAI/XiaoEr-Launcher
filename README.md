# XiaoEr Launcher
Main app that opens the three XiaoEr tools:

| Sub app | Tech | Notes |
|---|---|---|
| XiaoEr SSH ACCESS | Electron | normal launch |
| XiaoEr USB-Maker | PowerShell exe | launched with admin rights (UAC prompt) |
| XiaoEr PC & Storage Healthy | Python exe | normal launch |

## Quick start (Windows)
1. Install Node.js 20 LTS.
2. Unzip your 3 source zips and this folder side by side (or edit the 3 paths at the top of `Build-Suite.bat`).
3. Double-click **Build-Suite.bat**. It builds each sub app, copies them into `apps\`, then builds the launcher.
4. Installer / portable exe appear in `dist\`.

Just want to try the window? Double-click **Run-Launcher.bat**.

## How the launcher finds each app
Order: path you chose with **Locate...** -> `apps\` folder (bundled / next to the launcher) -> default install folder
(Program Files / %LOCALAPPDATA%\Programs). So it also works if the tools were installed with their own setup.exe.

## Add another tool later
Add one entry to the `APPS` list in `main.js` and put its icon (128x128 png) in `assets\`.
