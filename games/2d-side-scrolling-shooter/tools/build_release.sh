#!/bin/sh
# Copy the playable page into release/ and rollback/best/.
set -e
cd "$(dirname "$0")/.."
for dest in release rollback/best; do
  rm -rf "$dest"
  mkdir -p "$dest/assets"
  cp index.html game.js "$dest/"
  cp assets/*.png "$dest/assets/"
done
echo "release/ and rollback/best/ updated"
