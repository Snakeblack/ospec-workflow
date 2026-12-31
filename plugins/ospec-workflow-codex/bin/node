#!/bin/sh
# The launcher runs before Node is available. Use system utilities only.
set -eu
saved_path=$PATH
PATH=/usr/bin:/bin
export PATH
umask 077
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) platform=linux-x64 ;;
  Linux-aarch64) platform=linux-arm64 ;;
  Darwin-x86_64) platform=darwin-x64 ;;
  Darwin-arm64) platform=darwin-arm64 ;;
  *) echo "Unsupported platform for the Codex plugin" >&2; exit 1 ;;
esac
archive=$here/node-$platform.gz
digest=$(cat "$archive.sha256")
[ "${#digest}" = 64 ] || exit 1
case "$digest" in *[!a-f0-9]*) exit 1 ;; esac
data=${PLUGIN_DATA:-${CODEX_HOME:-$HOME/.codex}/plugins/data/ospec-workflow-ospec-tools}
cache=$data/node-$digest
case "$cache" in /*) ;; *) echo "Expected absolute plugin data path" >&2; exit 1 ;; esac
verify() {
  if command -v sha256sum >/dev/null; then result=$(sha256sum < "$1")
  else result=$(shasum -a 256 < "$1"); fi
  [ "${result%% *}" = "$digest" ]
}
if [ ! -x "$cache/node" ]; then
  mkdir -p "$cache"
  tmp=$(mktemp "$cache/.node.XXXXXXXX")
  trap 'rm -f "$tmp"' EXIT
  gzip -dc "$archive" > "$tmp"
  verify "$tmp"
  chmod 700 "$tmp"
  mv -f "$tmp" "$cache/node"
  trap - EXIT
fi
[ ! -L "$cache/node" ] && verify "$cache/node" || { echo "Invalid cached Node runtime" >&2; exit 1; }
export PATH="$cache:$saved_path"
exec "$cache/node" "$@"
