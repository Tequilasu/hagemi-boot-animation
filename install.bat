@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

set "SCRIPT=%~dp0install-boot-animation.cjs"
set "LOG=%TEMP%\hagemi-boot-install-%RANDOM%.log"
set "RUNNER="

where node >nul 2>nul
if %errorlevel%==0 (
  node "%SCRIPT%" %*
  goto :done
)

if exist "%USERPROFILE%\.gemini\config\plugins\hagemi-pet-agy\.electron\electron.exe" (
  set "RUNNER=%USERPROFILE%\.gemini\config\plugins\hagemi-pet-agy\.electron\electron.exe"
) else if exist "%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe" (
  set "RUNNER=%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe"
)

if "%RUNNER%"=="" (
  echo [Error] Node.js or Antigravity executable not found. Please install Node.js 18+.
  goto :done
)

set "ELECTRON_RUN_AS_NODE=1"
"%RUNNER%" "%SCRIPT%" %* >"%LOG%" 2>&1
if exist "%LOG%" (
  type "%LOG%"
  del /f /q "%LOG%" >nul 2>nul
)

:done
echo.
if not defined HAGEMI_NO_PAUSE pause