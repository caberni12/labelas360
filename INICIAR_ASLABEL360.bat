@echo off
setlocal
cd /d "%~dp0" || goto :missing
title ASLabel360 PRO AI 1.1.5
if not exist "%~dp0bridge.py" goto :missing
if not exist "%~dp0index.html" goto :missing
where py >nul 2>nul
if errorlevel 1 goto :python
py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3,9) else 1)" >nul 2>nul
if errorlevel 1 goto :python
py -3 "%~dp0bridge.py"
goto :result
:python
where python >nul 2>nul
if errorlevel 1 goto :nopython
python -c "import sys; sys.exit(0 if sys.version_info >= (3,9) else 1)" >nul 2>nul
if errorlevel 1 goto :nopython
python "%~dp0bridge.py"
:result
set "RC=%ERRORLEVEL%"
if "%RC%"=="0" exit /b 0
echo El inicio se detuvo. Revisa el mensaje anterior.
pause
exit /b %RC%
:missing
echo ERROR: Extrae todo el ZIP antes de iniciar. Faltan archivos del proyecto.
pause
exit /b 1
:nopython
echo ERROR: Instala Python 3.9 o superior y habilita Add Python to PATH.
pause
exit /b 1
