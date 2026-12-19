#!/usr/bin/env bash
# Use the release runner's Node version. Verify every archive before extracting.
set -euo pipefail
out=$1
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
version=$(node -p process.version)
url="https://nodejs.org/dist/$version"
curl -fsSL --retry 3 "$url/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
for platform in linux-x64 linux-arm64 darwin-x64 darwin-arm64 win-x64; do
  name=node-$version-$platform
  archive=$name.tar.gz
  if [[ $platform == win-* ]]; then archive=$name.zip; fi
  curl -fsSL --retry 3 "$url/$archive" -o "$tmp/$archive"
  (cd "$tmp" && awk -v file="$archive" '$2 == file' SHASUMS256.txt | sha256sum --check --strict -)
  if [[ $platform == win-* ]]; then
    unzip -q "$tmp/$archive" "$name/node.exe" "$name/LICENSE" -d "$tmp"
    node scripts/configure/codex-node.js "$out" win32-x64 "$tmp/$name/node.exe" "$tmp/$name/LICENSE"
  else
    tar -C "$tmp" -xzf "$tmp/$archive" "$name/bin/node" "$name/LICENSE"
    node scripts/configure/codex-node.js "$out" "$platform" "$tmp/$name/bin/node" "$tmp/$name/LICENSE"
  fi
done
