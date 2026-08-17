#!/usr/bin/env bash
# Phase 16.4 — Generate React Native android/ and ios/ for mobile-app if missing.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MOBILE="$ROOT/mobile-app"
TMP="$ROOT/.tmp-rn-scaffold"

if [ -d "$MOBILE/android" ] && [ -d "$MOBILE/ios" ]; then
  echo "android/ and ios/ already exist — skipping scaffold."
  exit 0
fi

echo "Scaffolding React Native native projects (0.74.x)…"
rm -rf "$TMP"
mkdir -p "$TMP"

cd "$TMP"
npx @react-native-community/cli@13.6.9 init AdnazoScaffold \
  --version 0.74.1 \
  --skip-install \
  --pm npm

if [ ! -d "$MOBILE/android" ]; then
  cp -R "$TMP/AdnazoScaffold/android" "$MOBILE/android"
  echo "Copied android/"
fi

if [ ! -d "$MOBILE/ios" ]; then
  cp -R "$TMP/AdnazoScaffold/ios" "$MOBILE/ios"
  echo "Copied ios/"
fi

# Align package name in android/app/build.gradle if needed
rm -rf "$TMP"
echo "Native scaffold complete. Run: cd mobile-app && npm install && npm run android"
