@echo off
title Sidestep updates
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0update.ps1" -Setup
echo.
pause
