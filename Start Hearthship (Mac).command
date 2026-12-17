#!/bin/bash
# Double-click to start Hearthship on a Mac.
cd "$(dirname "$0")"
# Finder-launched shells may not see Homebrew or nvm installs of Node.
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"
if ! command -v node >/dev/null 2>&1; then
  echo "Hearthship needs Node.js. Get the LTS version from https://nodejs.org, install it, then double-click this again."
  read -n 1 -s -r -p "Press any key to close."
  exit 1
fi
node launch.mjs "$@"
