#!/bin/bash

# ABOUT: Fills firefox-version/ with the current extension, adjusted for Firefox, and zips it for addons.mozilla.org.
# The code is the same as Chrome's. Only manifest.json differs (see the node script below).

set -e
cd "$(dirname "$0")"
FF='./firefox-version'

(cd './alter page' && gulp prod)

#* || Copy the built extension (same folders build.sh ships; --delete drops files a past version left behind)
for folder in 'alter page/dist' popup icons onboarding
do
    mkdir -p "$FF/$folder"
    rsync -a --delete --exclude '.DS_Store' "./$folder/" "$FF/$folder/"
done
cp LICENSE README.md "$FF/"

#* || manifest.json for Firefox
node -e '
    const fs=require("fs");
    const manifest=JSON.parse(fs.readFileSync("manifest.json", "utf8"));
    manifest.background={ scripts: [manifest.background.service_worker] }; //Firefox has no service workers for extensions
    delete manifest.version_name; //Chrome only
    manifest.browser_specific_settings={
        gecko: {
            id: "homeworkchecker@joelgrayson.com",
            strict_min_version: "128.0" //first Firefox that runs a content script with "world": "MAIN" (injected/calendarIds.js)
        }
    };
    fs.writeFileSync(process.argv[1], JSON.stringify(manifest, null, 4)+"\n");
' "$FF/manifest.json"

#* || Check and zip (npm install --global web-ext)
web-ext lint --source-dir "$FF"
web-ext build --source-dir "$FF" --artifacts-dir "$FF/web-ext-artifacts" --overwrite-dest
echo "✅ Upload the newest .zip in $FF/web-ext-artifacts to addons.mozilla.org"
