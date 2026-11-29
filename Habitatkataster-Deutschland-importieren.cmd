@echo off
call "%~dp0Habitatkataster-importieren.cmd" --region germany %*
exit /b %ERRORLEVEL%
