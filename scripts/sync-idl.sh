#!/usr/bin/env sh
# Copy the program IDL and TS types from a sibling checkout of sledge-protocol
# (or download them from GitHub when it is not present).
set -e
dir="$(cd "$(dirname "$0")/.." && pwd)"
src="$dir/../sledge-protocol/idl"
dst="$dir/src/lib/sledge"
if [ -d "$src" ]; then
  cp "$src/sledge.json" "$dst/idl.json"
  cp "$src/sledge.ts" "$dst/idl-types.ts"
else
  base="https://raw.githubusercontent.com/SledgeUp/sledge-protocol/main/idl"
  curl -fsSL "$base/sledge.json" -o "$dst/idl.json"
  curl -fsSL "$base/sledge.ts" -o "$dst/idl-types.ts"
fi
echo "IDL synced: $(grep -o '"address": "[^"]*"' "$dst/idl.json" | head -1)"
