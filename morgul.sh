#!/bin/sh
# Starts Morgul on Linux (the menu and desktop launchers made by install.sh do the same).
cd "$(dirname "$0")" || exit 1
exec python3 app/morgul.py "$@"
