@echo off
rem Test the launcher without building an exe
cd /d "%~dp0"
if not exist node_modules call npm install --no-audit --no-fund
call npm start
