@echo off
setlocal
set "lesson=%~dp0host.py"
if not exist "%lesson%" (echo Classroom package not found. & pause & exit /b 1)
where pythonw.exe >nul 2>&1 || (echo Python with Tk is required. & pause & exit /b 1)
start "" pythonw.exe -B "%lesson%" --stop
