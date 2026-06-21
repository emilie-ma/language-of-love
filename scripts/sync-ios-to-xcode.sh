#!/usr/bin/env bash
# Copy native-ios sources into the Desktop Xcode project folder.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$REPO_ROOT/native-ios/LanguageOfLove"
DEST="${1:-$HOME/Desktop/language of love ios/language of love/language of love}"

if [[ ! -d "$SRC" ]]; then
  echo "Missing source: $SRC" >&2
  exit 1
fi

mkdir -p "$DEST"
rsync -a --delete \
  --exclude '.DS_Store' \
  --exclude 'Info.plist' \
  "$SRC/" "$DEST/"

echo "Synced iOS sources:"
echo "  from $SRC"
echo "  to   $DEST"
echo ""
echo "Next: open Xcode → Product → Clean Build Folder → Run (⌘R)"
