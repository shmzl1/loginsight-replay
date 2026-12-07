@echo off
setlocal
set "lesson=%~dp0release\classroom\host.py"
if not exist "%lesson%" for /d %%D in ("%~dp0classroom-live\*") do if exist "%%~fD\release\classroom\host.py" set "lesson=%%~fD\release\classroom\host.py"
if not exist "%lesson%" (echo Classroom package not found. & pause & exit /b 1)
where pythonw.exe >nul 2>&1 || (echo Python with Tk is required. & pause & exit /b 1)
start "" pythonw.exe -B "%lesson%" --stop
