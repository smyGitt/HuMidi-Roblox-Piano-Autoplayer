#!/usr/bin/env bash
# Build HuMidi as an AppImage inside an Ubuntu container (run with distrobox).
set -euo pipefail
sudo apt-get update
sudo apt-get install -y build-essential curl wget file patchelf xdg-utils \
  libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev \
  librsvg2-dev libxkbcommon-dev libxdo-dev libasound2-dev \
  libx11-dev libxi-dev libxtst-dev libssl-dev
command -v cargo >/dev/null || curl -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --no-modify-path
export PATH="$HOME/.cargo/bin:$PATH"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
# A separate target directory, so the Nix build in src-tauri/target is left alone.
export CARGO_TARGET_DIR="$PWD/src-tauri/target-appimage"
npm ci
APPIMAGE_EXTRACT_AND_RUN=1 npm run tauri build -- --bundles appimage
ls -lh "$CARGO_TARGET_DIR"/release/bundle/appimage/*.AppImage
