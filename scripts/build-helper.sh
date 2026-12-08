#!/bin/bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
build_dir="$(mktemp -d)"
trap 'rm -rf "$build_dir"' EXIT
mkdir -p "$root/bin"

for arch in arm64 x86_64; do
  xcrun --sdk macosx swiftc -O -target "$arch-apple-macosx14.0" \
    -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker "$root/native/Info.plist" \
    "$root/native/Capture.swift" -o "$build_dir/$arch"
done

xcrun lipo -create "$build_dir/arm64" "$build_dir/x86_64" -output "$build_dir/iphone-ipad-capture"
codesign --force --sign - "$build_dir/iphone-ipad-capture"
mv "$build_dir/iphone-ipad-capture" "$root/bin/iphone-ipad-capture"
