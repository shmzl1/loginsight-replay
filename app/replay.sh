#!/bin/sh
set -eu
app_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
app_jar=$(find "$app_dir/target" -maxdepth 1 -name 'loginsight-app-*.jar' -print -quit 2>/dev/null || true)
if [ -z "$app_jar" ]; then
  echo "未找到打包产物，请先在仓库根目录运行 mvn -B -ntp clean verify" >&2
  exit 1
fi
case "$(uname -s 2>/dev/null || echo unknown)" in
  MINGW*|MSYS*|CYGWIN*) classpath="$(cygpath -w "$app_jar");$(cygpath -w "$app_dir/target/lib")/*" ;;
  *) classpath="$app_jar:$app_dir/target/lib/*" ;;
esac
exec java "-Dloginsight.demo=$app_dir/../samples/codex" -cp "$classpath" org.loginsight.app.ReplayServer "$@"
