#!/usr/bin/env bash
# Runs one step of a workflow. When it fails, its last lines are repeated as a note on the run,
# where everybody can read them; the full log asks for a GitHub account.
set -uo pipefail
said="$(mktemp)"
bash -eo pipefail "$1" 2>&1 | tee "$said"
code="${PIPESTATUS[0]}"
if [ "$code" != 0 ]; then
  note="$(tail -n 45 "$said" | sed 's/\x1b\[[0-9;]*m//g' | head -c 20000)"
  note="${note//'%'/%25}"
  note="${note//$'\r'/}"
  note="${note//$'\n'/%0A}"
  printf '\n::error title=Last lines of this step::%s\n' "$note"
fi
exit "$code"
