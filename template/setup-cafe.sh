#!/bin/sh
# Puts this café's Firebase project id (read from firebase-config.js) into index.html and .firebaserc.
set -e
cd "$(dirname "$0")"
ID=$(sed -n "s/.*projectId: *'\([^']*\)'.*/\1/p" firebase-config.js | head -1)
[ -n "$ID" ] && [ "$ID" != "YOUR-PROJECT-ID" ] || { echo "Paste firebaseConfig into firebase-config.js first"; exit 1; }
sed -i.bak "s/<meta name=\"fb-project\" content=\"[^\"]*\">/<meta name=\"fb-project\" content=\"$ID\">/" index.html && rm -f index.html.bak
printf '{\n  "projects": {\n    "default": "%s"\n  }\n}\n' "$ID" > .firebaserc
echo "Project set to $ID"
