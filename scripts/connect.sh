#!/usr/bin/env bash
# Connects a new Supabase project and a Gemini key, then builds the signed APK.
# Run in Terminal:  bash scripts/connect.sh
set -euo pipefail
cd "$(dirname "$0")/.."

DOLABIM_REF="azvtqmhuyyycrqusedvo"

read -rp "Project ref (Settings > General): " ref
[[ "$ref" =~ ^[a-z]{20}$ ]] || { echo "Ref 20 küçük harf olmalı."; exit 1; }
[[ "$ref" != "$DOLABIM_REF" ]] || { echo "Bu Dolabım projesi. Durduruldu."; exit 1; }
read -rp "Publishable key (sb_publishable_...): " publishable
[[ "$publishable" == sb_publishable_* ]] || { echo "Publishable key 'sb_publishable_' ile başlamalı. Secret key girme."; exit 1; }
read -rsp "Gemini API key (yazarken görünmez): " gemini
echo
[[ -n "$gemini" ]] || { echo "Gemini anahtarı boş."; exit 1; }

if ! supabase projects list 2>/dev/null | grep -q "$ref"; then
  echo "CLI bu projeyi görmüyor. Projenin sahibi olan hesapla giriş yap."
  supabase login
fi

supabase link --project-ref "$ref"
supabase db push
supabase functions deploy forge-generate --use-api

# A private temp file keeps the key out of the process list and shell history.
secret_file="$(mktemp)"
trap 'rm -f "$secret_file"' EXIT
printf 'GEMINI_API_KEY=%s\n' "$gemini" >"$secret_file"
supabase secrets set --env-file "$secret_file"

printf 'VITE_SUPABASE_URL=https://%s.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=%s\n' "$ref" "$publishable" >.env.local

npm run apk:release
mkdir -p "$HOME/Desktop/Forge"
cp android/app/build/outputs/apk/release/app-release.apk "$HOME/Desktop/Forge/Forge.apk"

cat <<EOF

Hazır: $HOME/Desktop/Forge/Forge.apk
Panelde elle yapılacaklar (https://supabase.com/dashboard/project/$ref/auth/providers):
  1. Email: "Confirm email" kapalı.
  2. Demo hesabını açtıktan sonra "Allow new users to sign up" kapalı.
EOF
