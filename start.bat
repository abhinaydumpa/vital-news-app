@echo off
rem Windows: double-click this file to set up and launch Vital.
cd /d "%~dp0"
where py >nul 2>nul && (py start.py %*) || (python start.py %*)
pause
