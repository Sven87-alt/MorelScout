@echo off
call "%~dp0Habitatkataster-importieren.cmd" --region brandenburg %*
exit /b %ERRORLEVEL%
