@echo off
setlocal
set "app_dir=%~dp0"
set "app_jar="
for %%j in ("%app_dir%target\loginsight-app-*.jar") do if exist "%%~fj" set "app_jar=%%~fj"
if not defined app_jar (
  echo Missing application JAR. Please extract the complete CodexTrace ZIP. 1>&2
  exit /b 1
)
where java.exe >nul 2>nul || (echo Java 17 or newer is required. 1>&2 & exit /b 1)
java "-Dloginsight.demo=%app_dir%..\samples\codex" -cp "%app_jar%;%app_dir%target\lib\*" org.loginsight.app.ReplayServer %*
