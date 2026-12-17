#!/bin/bash
# Removes Morgul's app-menu and desktop launchers on Linux. Your world and this folder are NOT deleted.
echo
echo "  This removes the Morgul launchers from your app menu and desktop."
echo "  Your world and this folder are NOT deleted."
read -r -p "  Continue? [y/N] " a
[[ "$a" =~ ^[YyДд] ]] || exit 0
APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
DESK="$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Desktop")"
rm -f "$APPS/morgul.desktop" "$DESK/morgul.desktop"
echo
echo "  Launchers removed. Delete this folder yourself when you no longer need it"
echo "  (copy your World and Backups folders somewhere safe first if you want to keep them)."
echo
