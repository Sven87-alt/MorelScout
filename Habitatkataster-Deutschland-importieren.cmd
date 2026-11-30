@echo off
call "%~dp0Habitatkataster-importieren.cmd" --offline-germany %*
exit /b %ERRORLEVEL%
