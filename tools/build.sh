#!/bin/bash
# Makes dist/hushplay-chrome.zip and dist/hushplay-firefox.zip. Needs only macOS/Linux basics.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist; mkdir dist
(cd extension && zip -qr ../dist/hushplay-chrome.zip . -x '.*' '*/.*' '_metadata/*')
tmp=$(mktemp -d); cp -R extension/. "$tmp"; rm -rf "$tmp/_metadata"
perl -0pi -e 's/"service_worker": "background.js"/"scripts": ["background.js"]/; s/  "minimum_chrome_version": "121",\n/  "browser_specific_settings": { "gecko": { "id": "hushplay\@example.com", "strict_min_version": "128.0", "data_collection_permissions": { "required": ["authenticationInfo", "personallyIdentifyingInfo"] } }, "gecko_android": { "strict_min_version": "128.0" } },\n/; s/, "match_about_blank": true//' "$tmp/manifest.json"
(cd "$tmp" && zip -qr - . -x '.*' '*/.*' '_metadata/*') > dist/hushplay-firefox.zip
rm -rf "$tmp"; ls -lh dist
