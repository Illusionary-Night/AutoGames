@echo off
cd /d "%~dp0.."
node scripts\watch.js --open --stats
pause
