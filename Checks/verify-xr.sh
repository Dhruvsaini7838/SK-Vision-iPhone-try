#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
cp -R SKVision/XR/. "$scratch/"
cp -R Checks/tests "$scratch/"
cd "$scratch"
printf '%s\n' '{"type":"module","private":true}' > package.json
for name in unit xr6 cinema search wheel headset-smoke; do
  node "tests/$name.mjs"
done
