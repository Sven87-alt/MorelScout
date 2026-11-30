@echo off
call "%~dp0Habitatkataster-importieren.cmd" --repair %*
exit /b %ERRORLEVEL%
