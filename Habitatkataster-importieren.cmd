@echo off
setlocal
set "QGIS_PYTHON="
if defined OSGEO4W_ROOT call :find_qgis "%OSGEO4W_ROOT%"
for /d %%Q in ("%ProgramFiles%\QGIS *") do call :find_qgis "%%~fQ"
if not defined QGIS_PYTHON goto missing
pushd "%~dp0"
call "%QGIS_PYTHON%" "%~dp0scripts\import-habitat-geofabrik.py" %*
set "IMPORT_CODE=%ERRORLEVEL%"
popd
if "%IMPORT_CODE%"=="0" if /i "%~1"=="--repair" echo Reparatur und Validierung abgeschlossen. Ausgabe steht oben.
if "%IMPORT_CODE%"=="0" if /i not "%~1"=="--repair" echo Import abgeschlossen. Ausgabe im Ordner habitat-import-output.
if not "%IMPORT_CODE%"=="0" echo Der Vorgang wurde nicht abgeschlossen. Hinweise stehen oben.
pause
exit /b %IMPORT_CODE%

:find_qgis
if defined QGIS_PYTHON exit /b 0
if exist "%~1\bin\python-qgis-ltr.bat" set "QGIS_PYTHON=%~1\bin\python-qgis-ltr.bat"
if not defined QGIS_PYTHON if exist "%~1\bin\python-qgis.bat" set "QGIS_PYTHON=%~1\bin\python-qgis.bat"
exit /b 0

:missing
echo QGIS wurde nicht gefunden. Bitte QGIS LTR 64-bit im Standardordner installieren.
echo https://qgis.org/download/
pause
exit /b 1
