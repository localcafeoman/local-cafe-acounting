#!/bin/sh
# Run before each release: gives app.js, icons.js and i18n-dict.js a new ?v= number so phones load the new files together.
V=$(date +%s)
sed -i -E "s#(app\.js|icons\.js|i18n-dict\.js)\?v=[0-9]+#\1?v=$V#g" index.html app.js
echo "version $V"
