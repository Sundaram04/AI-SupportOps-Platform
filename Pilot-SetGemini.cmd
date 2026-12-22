@echo off
setlocal
set "pilotShell=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
echo Harbor Checkout - update the Gemini key for this Windows user
echo Enter the new key at the masked prompt. This window will never show the saved key.
"%pilotShell%" -NoProfile -File "%~dp0Pilot.ps1" -Action SetGemini
if errorlevel 1 goto failed
echo.
echo Restarting signs out pilot users. Keep this window open while the pilot runs.
"%SystemRoot%\System32\choice.exe" /C YN /M "Restart the local pilot now"
if not "%errorlevel%"=="1" exit /b 0
"%pilotShell%" -NoProfile -File "%~dp0Pilot.ps1" -Action Restart
if errorlevel 1 goto failed
exit /b 0

:failed
echo Check the error above before retrying.
pause
exit /b 1
