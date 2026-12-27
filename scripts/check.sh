#!/bin/sh
# Rebuild, restart on 3063 and leave it running. Frees 3063 only if it is this project's own server.
PID=$(netstat -ano | grep ":3063 .*LISTENING" | awk '{print $5}' | head -1)
[ -n "$PID" ] && powershell -NoProfile -Command "if ((Get-CimInstance Win32_Process -Filter 'ProcessId=$PID').CommandLine -like '*next start -p 3063*' -or (Get-CimInstance Win32_Process -Filter 'ProcessId=$PID').CommandLine -like '*bin/next start -p 3063*') { Stop-Process -Id $PID -Force }"
node node_modules/next/dist/bin/next build > /tmp/build.log 2>&1 || { tail -30 /tmp/build.log; exit 1; }
(nohup node node_modules/next/dist/bin/next start -p 3063 > /tmp/srv.log 2>&1 &)
until curl -sf -o /dev/null http://localhost:3063; do sleep .3; done
