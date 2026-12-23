@echo off
setlocal
where.exe git.exe >nul 2>&1
if errorlevel 1 for /d %%G in ("%LOCALAPPDATA%\GitHubDesktop\app-*") do if exist "%%~fG\resources\app\git\cmd\git.exe" set "PATH=%%~fG\resources\app\git\cmd;%PATH%"
"%~dp0private\bin\pylon-windows-amd64\pylon.exe" %*
exit /b %errorlevel%
