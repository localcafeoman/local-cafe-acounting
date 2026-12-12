#!/bin/sh
# Builds a clean copy of this app for a new café (no Local Cafe data, keys, photos or logos).
# Usage: ./make-template.sh /path/to/output   (the folder must not exist yet)
# The template files (SETUP.md, setup-cafe.sh, placeholder logos) live outside Local's repo: TPL (default /mnt/project-files/local-cafe/template).
TPL="${TPL:-/mnt/project-files/local-cafe/template}"
set -e
SRC=$(cd "$(dirname "$0")" && pwd)
OUT=${1:?give an output folder}
[ -e "$OUT" ] && { echo "$OUT already exists"; exit 1; }
mkdir -p "$OUT"
cd "$SRC"
git ls-files | grep -v -e '^menu/' -e '^template/' -e '^make-template.sh$' -e '^DEPLOY-PAYMENT.md$' -e '^\.firebaserc$' -e '^CNAME$' -e '^HANDOVER.md$' | while read -r f; do mkdir -p "$OUT/$(dirname "$f")"; cp "$f" "$OUT/$f"; done
cp "$TPL"/SETUP.md "$OUT/SETUP.md"; cp "$TPL"/setup-cafe.sh "$OUT/setup-cafe.sh"; chmod +x "$OUT/setup-cafe.sh" "$OUT/bump.sh"
cp "$TPL"/logo.png "$OUT/logo-green.png"; cp "$TPL"/logo-light.png "$OUT/logo-cream.png"; cp "$TPL"/logo-light.png "$OUT/logo-white.png"
cp "$TPL"/icon-192.png "$OUT/icon-192.png"; cp "$TPL"/icon-512.png "$OUT/icon-512.png"
cat > "$OUT/firebase-config.js" <<'EOF'
// Firebase settings for this café (Firebase console > Project settings > Your apps).
// They are not secret: security comes from the Firestore rules (firestore.rules).
export const firebaseConfig = {
  apiKey: 'PASTE',
  authDomain: 'YOUR-PROJECT-ID.firebaseapp.com',
  projectId: 'YOUR-PROJECT-ID',
  storageBucket: 'YOUR-PROJECT-ID.firebasestorage.app',
  messagingSenderId: 'PASTE',
  appId: 'PASTE'
};

// This café's options. sampleMenu: the owner button that loads Local Cafe's photo menu (not in this copy).
export const CAFE = {sampleMenu: false};
EOF
cd "$OUT"
sed -i "s/<meta name=\"fb-project\" content=\"[^\"]*\">/<meta name=\"fb-project\" content=\"YOUR-PROJECT-ID\">/; s#<title>Local Cafe</title>#<title>Cafe</title>#" index.html
sed -i "s/'Local Cafe'/'Cafe'/g" app.js functions/index.js
for m in manifest.webmanifest manifest-menu.webmanifest manifest-track.webmanifest; do sed -i 's/"name": "[^"]*"/"name": "Cafe"/; s/"short_name": "[^"]*"/"short_name": "Cafe"/; s/لوكال كافيه/المقهى/g' "$m"; done
cp README.md README-app.md 2>/dev/null || true
printf '# Cafe app\n\nRead SETUP.md to set up a new café.\n' > README.md
echo "Template ready in $OUT"
