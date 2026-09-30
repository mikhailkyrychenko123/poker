@echo off
rem Starts the poker site (port 3000) and game server (port 3001) without Claude.
rem Close this window to stop the game. Chips are kept in data\poker.db.
rem Runs node.exe directly (no pnpm/npm), so a stale PATH in Explorer doesn't matter.
chcp 65001 >nul
title Покер по Теремковски
cd /d "%~dp0"

set "NODE="
for %%N in (node.exe) do set "NODE=%%~$PATH:N"
if not defined NODE if exist "D:\nodejs\node.exe" set "NODE=D:\nodejs\node.exe"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE (
  echo Не найден Node.js ^(node.exe^). Установите его или сообщите этот текст:
  echo PATH=%PATH%
  pause
  exit /b 1
)

netstat -ano | findstr /R /C:":3000 .*LISTENING" /C:":3001 .*LISTENING" >nul
if not errorlevel 1 (
  echo Порт 3000 или 3001 уже занят — похоже, игра уже запущена.
  echo Закройте другое окно игры и запустите этот файл снова.
  pause
  exit /b 1
)

echo Node.js: %NODE%
echo Собираю сайт (около минуты)...
pushd apps\web
"%NODE%" node_modules\next\dist\bin\next build
if errorlevel 1 (
  popd
  echo Сборка не удалась — пришлите текст ошибки выше.
  pause
  exit /b 1
)

rem Site in the background of this same window; closing the window stops both.
start "" /b "%NODE%" node_modules\next\dist\bin\next start
popd

echo.
echo Игра запущена:
echo   на этом компьютере — http://localhost:3000
echo   в домашней сети    — http://192.168.0.101:3000
echo Чтобы остановить игру, закройте это окно.
echo.
pushd apps\server
"%NODE%" --import tsx src\index.ts
popd
pause
