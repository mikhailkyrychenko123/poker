@echo off
rem Sets up Windows Firewall rules for the game (asks for administrator rights).
rem See scripts\firewall.ps1 for exactly what it allows. ASCII only (see start.cmd).
powershell -NoProfile -Command "Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile -ExecutionPolicy Bypass -NoExit -File \"%~dp0scripts\firewall.ps1\"'"
