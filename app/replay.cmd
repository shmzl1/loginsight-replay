@echo off
setlocal
set "app_dir=%~dp0"
set "app_jar="
for %%j in ("%app_dir%target\loginsight-app-*.jar") do set "app_jar=%%~fj"
if not defined app_jar (
  echo Build the app first: mvn -B -ntp clean verify 1>&2
  exit /b 1
)
java -cp "%app_jar%;%app_dir%target\lib\*" org.loginsight.app.ReplayServer %*
