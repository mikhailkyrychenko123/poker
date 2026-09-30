@echo off
rem Starts the poker site (port 3000) and game server (port 3001) without Claude.
rem Close this window to stop the game. Chips are kept in data\poker.db.
chcp 65001 >nul
title Покер по Теремковски
cd /d "%~dp0"

netstat -ano | findstr /R /C:":3000 .*LISTENING" /C:":3001 .*LISTENING" >nul
if not errorlevel 1 (
  echo Порт 3000 или 3001 уже занят — похоже, игра уже запущена.
  echo Закройте другое окно игры и запустите этот файл снова.
  pause
  exit /b 1
)

echo Собираю сайт (около минуты)...
call pnpm build
if errorlevel 1 (
  echo Сборка не удалась — пришлите текст ошибки выше.
  pause
  exit /b 1
)

echo.
echo Игра запущена:
echo   на этом компьютере — http://localhost:3000
echo   в домашней сети    — http://192.168.0.101:3000
echo Чтобы остановить игру, закройте это окно.
echo.
call pnpm start
pause
