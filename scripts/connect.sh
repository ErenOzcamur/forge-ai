#!/usr/bin/env bash
# Connects a new Supabase project and a Gemini key, then builds the signed APK.
# Run in Terminal:  bash scripts/connect.sh
set -euo pipefail
cd "$(dirname "$0")/.."

# Refs of other projects this script must never touch, one per line.
BLOCKED_REFS="$HOME/.forge-keys/blocked-refs"

read -rp "Project ref (Settings > General): " ref
[[ "$ref" =~ ^[a-z]{20}$ ]] || { echo "The ref must be 20 lowercase letters."; exit 1; }
if [[ -f "$BLOCKED_REFS" ]] && grep -qxF "$ref" "$BLOCKED_REFS"; then echo "This ref belongs to another project. Stopped."; exit 1; fi
read -rp "Publishable key (sb_publishable_...): " publishable
[[ "$publishable" == sb_publishable_* ]] || { echo "The publishable key starts with 'sb_publishable_'. Do not enter a secret key."; exit 1; }
read -rsp "Gemini API key (hidden while typing): " gemini
echo
[[ -n "$gemini" ]] || { echo "The Gemini key is empty."; exit 1; }

if ! supabase projects list 2>/dev/null | grep -q "$ref"; then
  echo "The CLI cannot see this project. Sign in with the account that owns it."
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

Ready: $HOME/Desktop/Forge/Forge.apk
To do by hand in the dashboard (https://supabase.com/dashboard/project/$ref/auth/providers):
  1. Email: turn "Confirm email" off.
  2. After creating your account, turn "Allow new users to sign up" off.
EOF
