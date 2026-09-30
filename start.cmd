@echo off
rem Starts the game (site :3000 + game server :3001) without Claude. Close the window to stop.
rem Keep this file ASCII-only and never expand %PATH% inside ( ) blocks: a ")" from
rem "Program Files (x86)" ends the block early and cmd exits instantly.
rem All real work (and the Russian messages) lives in scripts\start.mjs.
title Poker po Teremkovski
cd /d "%~dp0"

set "NODE="
for %%N in (node.exe) do set "NODE=%%~$PATH:N"
if not defined NODE if exist "D:\nodejs\node.exe" set "NODE=D:\nodejs\node.exe"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE goto no_node

"%NODE%" scripts\start.mjs
pause
exit /b

:no_node
echo Node.js (node.exe) not found. Install it from https://nodejs.org and try again.
pause
exit /b 1
