@echo off
setlocal
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -STA -File "%~dp0Pilot.ps1" -Action Credentials -Account pilot.requester
if errorlevel 1 pause
endlocal
