# Connecting Supabase and Gemini

Use a **new** Supabase project made for Forge AI, on the free plan. Never link these commands to another project.
All commands run from the repository root.

Shortcut: after step 1, run `bash scripts/connect.sh` in Terminal. It does steps 2-4 and builds the APK.

## 1. Create the project

1. In the Supabase dashboard, create a project (e.g. `forge-ai`). Save the database password.
2. Note the **Project ref** (Settings > General), **Project URL** and **publishable key** (Settings > API Keys).
3. Authentication > Sign In / Providers > Email: keep Email enabled, turn **Confirm email off**, save.

## 2. Database and function

```sh
supabase login                              # the account that owns the new project
supabase link --project-ref <PROJECT_REF>   # check the ref before pressing enter
supabase db push                            # applies supabase/migrations
supabase functions deploy forge-generate --use-api
```

`WARN: failed to read file: open src/core/spec` during deploy is harmless: the `.ts` files are uploaded.

Without the CLI, run the file in `supabase/migrations/` once in the SQL Editor. The function still needs the CLI.

Leave the function's **Verify JWT** setting on (the default).

## 3. Gemini key

1. Create a key at <https://aistudio.google.com/apikey> in a project **without billing enabled**, so it stays on the free tier.
2. Store it as a function secret. It never goes into the app, `.env.local` or git.

```sh
supabase secrets set GEMINI_API_KEY=<KEY>
```

Optional model overrides (defaults `gemini-3.5-flash-lite`, then one retry on 429/5xx; do not use `gemini-3.8-flash`, it took over 23 s in testing):

```sh
supabase secrets set GEMINI_MODEL=<id> GEMINI_FALLBACK_MODEL=<id>
```

The free tier may use submitted content to improve Google products and people may review it.
Demo with fictional data and sketches without personal information.

## 4. App

Create `.env.local` in the repository root (git ignores it), then rebuild (`npm run build`; re-sync Capacitor for the APK):

```
VITE_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

## 5. Check it works

1. Sign up in the app and create a tool from text. Restart the app: the tool is still there.
2. Add a record, edit the tool by text, open version history.
3. Create a tool from a photo of a sketch.
4. Sign in as a second user: the first user's tools must not appear. Then turn off **Allow new users to sign up**
   (Authentication > Sign In / Providers): the generation limit is per account, so open sign-up lets anyone use up the quota.
5. Five generations within a minute: the fifth is refused.

If generation fails: `supabase functions list` shows whether it is deployed; the dashboard's function logs show
`gemini_error` with the HTTP status and reason (`API_KEY_INVALID` or 401/403: wrong key; 404: wrong model id;
other 400: request refused; 429: quota). Prompts, images and keys are never logged.

## Developer only: try the prompt without Gemini

`OLLAMA_URL=http://<host>:11434 node scripts/try-prompt.mjs` runs the same prompt and schema on a local Ollama model.
It is not part of the app.
