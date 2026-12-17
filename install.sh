#!/bin/bash
# Morgul installer for Linux (Linux Mint, Ubuntu, Debian, Fedora…).
# Run it from this folder:   bash install.sh
# It checks Python 3 and a Chromium-type browser, adds Morgul to the app menu and the desktop, and starts it.
# Nothing is installed without asking first.

cd "$(dirname "$(readlink -f "$0")")" || exit 1
HERE="$(pwd)"
echo
echo "  Morgul for Linux"
echo "  Folder: $HERE"
echo

ask() {   # ask "question" -> 0 for yes
  read -r -p "  $1 [y/N] " a
  [[ "$a" =~ ^[YyДд] ]]
}

install_pkgs() {   # install_pkgs pkg... (asks for your password)
  if command -v apt-get >/dev/null; then sudo apt-get update -qq && sudo apt-get install -y "$@"
  elif command -v dnf >/dev/null; then sudo dnf install -y "$@"
  elif command -v pacman >/dev/null; then sudo pacman -S --needed --noconfirm "$@"
  else echo "  Please install $* with your system's software manager."; return 1
  fi
}

# 1. Python 3.10 or newer
if ! command -v python3 >/dev/null || ! python3 -c 'import sys; sys.exit(sys.version_info < (3, 10))'; then
  echo "  Morgul needs Python 3.10 or newer."
  if ask "Install Python 3 now?"; then install_pkgs python3 || exit 1; else exit 1; fi
fi
echo "  Python: $(python3 --version)"

# 2. A Chromium-type browser for Morgul's own window (Firefox works too, but only as a normal tab)
BROWSER=""
for b in chromium chromium-browser google-chrome-stable google-chrome microsoft-edge-stable microsoft-edge brave-browser vivaldi-stable vivaldi; do
  if command -v "$b" >/dev/null; then BROWSER="$b"; break; fi
done
if [ -z "$BROWSER" ]; then
  echo
  echo "  Morgul opens in its own window using Chromium (or Chrome, Edge, Brave)."
  echo "  None is installed. Without one, Morgul opens as a tab in your normal browser,"
  echo "  and PDF export won't work."
  if ask "Install Chromium now? (about 100 MB, asks for your password)"; then
    install_pkgs chromium || install_pkgs chromium-browser
  fi
fi
for b in chromium chromium-browser google-chrome-stable google-chrome microsoft-edge-stable microsoft-edge brave-browser vivaldi-stable vivaldi; do
  if command -v "$b" >/dev/null; then BROWSER="$b"; break; fi
done
echo "  Window: ${BROWSER:-your normal browser}"

# 3. The folder picker (Settings → Worlds → Open a world folder)
if ! command -v zenity >/dev/null && ! command -v kdialog >/dev/null; then
  echo "  (Optional) zenity gives Morgul a folder picker; without it you type folder paths."
  if ask "Install zenity now?"; then install_pkgs zenity; fi
fi

# 4. Menu and desktop launchers
APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$APPS"
ICON="$HERE/app/web/icon.svg"
LAUNCHER="$APPS/morgul.desktop"
cat > "$LAUNCHER" <<EOF
[Desktop Entry]
Type=Application
Name=Morgul
Comment=Worldbuilding compendium
Exec=python3 "$HERE/app/morgul.py"
Path=$HERE
Icon=$ICON
Terminal=false
Categories=Office;
StartupWMClass=Morgul
EOF
chmod +x "$LAUNCHER"

DESK="$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Desktop")"
if [ -d "$DESK" ]; then
  cp "$LAUNCHER" "$DESK/morgul.desktop"
  chmod +x "$DESK/morgul.desktop"
  # mark it as trusted so the desktop doesn't ask before starting it (Xfce, Cinnamon, GNOME)
  if command -v gio >/dev/null; then
    gio set "$DESK/morgul.desktop" metadata::trusted true 2>/dev/null
    gio set -t string "$DESK/morgul.desktop" metadata::xfce-exe-checksum "$(sha256sum "$DESK/morgul.desktop" | cut -d' ' -f1)" 2>/dev/null
  fi
fi
command -v update-desktop-database >/dev/null && update-desktop-database "$APPS" 2>/dev/null

echo
echo "  Done. Morgul is in your app menu (Office) and on your desktop."
echo "  Your world is kept in $HERE/World unless you choose another folder in Settings → Worlds."
echo "  The AI helper is optional: see README.txt."
echo
(cd "$HERE" && nohup python3 app/morgul.py >/dev/null 2>&1 &)
sleep 1
