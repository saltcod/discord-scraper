# discord-scraper

Discord ingestion service. **Replaces Common Room**: connects to Discord via a bot, listens for message events, and normalizes them into the exact flattened payload Common Room used to send to the BigQuery datamart. Rows are drop-in compatible with the existing historical data.

Currently stores to Supabase Postgres (interim); the eventual target is the same BigQuery datamart, via a `BigQueryDestination` swap.

## Architecture

```
Discord Gateway
      │
      ▼
  discord.ts          ← creates discord.js Client with correct intents
      │
      ▼
  handlers/           ← one file per event type; ignores bots, fetches partials
      │
      ▼
  normalizeDiscordEvent.ts  ← pure functions; no I/O
      │
      ▼
  Destination (interface)   ← swap implementations without touching handlers
      │
  SupabaseDestination       ← writes raw_discord_events then community_activities
```

**Swapping to BigQuery:** implement `BigQueryDestination` satisfying the `Destination` interface, then change the one `new SupabaseDestination()` line in `src/index.ts`.

## Supabase setup

1. Apply the migrations: `supabase link --project-ref <ref>` then `supabase db push`.
   - `001_create_tables.sql` — `raw_discord_events` (raw payload preservation)
   - `..._common_room_schema.sql` — `community_activities` matching the Common Room webhook schema exactly (38 columns)
2. No RLS needed — the service uses the service role key server-side.

### Common Room schema fidelity

`community_activities` mirrors the CR webhook payload column-for-column. Fields that come from Discord (`id`, `content`, `title`, `external_activity_url`, `contact_*`, `member_json`, etc.) are populated exactly — including the reconstructed composite `id` (`{communityId}-{sourceId}-{providerId}-dm_{messageId}`) and the base64 `common_room_activity_url`, both verified byte-for-byte against a real datamart row.

Fields that came from Common Room's **classification engine** cannot be reproduced and are emitted empty: `categories`, `topics`, `sentiment`, `tags`, all `org_*`.

The CR identity constants (community/provider/source IDs, payload version) default to the historical values and are overridable via `COMMON_ROOM_*` env vars — see `.env.example`.

## Discord bot setup

1. Go to https://discord.com/developers/applications and create a bot.
2. Under **Bot → Privileged Gateway Intents**, enable **Message Content Intent**.
3. Copy the bot token into `.env`.
4. Invite the bot to your server with scopes: `bot`, permissions: `Read Messages/View Channels`, `Read Message History`.

## Local development

```bash
cp .env.example .env
# fill in DISCORD_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

npm install
npm run dev
```

`npm run dev` uses `nodemon` + `ts-node` so the process restarts on file changes.

## Production build

```bash
npm run build   # compiles TypeScript → dist/
npm start       # node dist/index.js
```

## Docker

```bash
docker build -t discord-scraper .
docker run --env-file .env -p 8080:8080 discord-scraper

# health check
curl http://localhost:8080/health   # {"status":"ok",...}
```

The container runs the bot plus a tiny health server on `$PORT` (default 8080).
The bot itself has no inbound traffic — the HTTP server exists purely so
container platforms (Cloud Run) can health-check and keep the process alive.

## Deploy to Cloud Run

A Discord bot holds a **persistent WebSocket** connection, so it must be
deployed as an *always-on* Cloud Run service — not the default request-driven,
scale-to-zero mode (which would throttle CPU and drop the gateway connection).
The critical flags are `--no-cpu-throttling` and `--min-instances=1`.

```bash
# 0. Prereqs: gcloud CLI authed, project set
gcloud config set project YOUR_PROJECT_ID
gcloud services enable run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com

# 1. Store secrets in Secret Manager (don't bake them into the image)
printf '%s' "your_discord_token"        | gcloud secrets create DISCORD_TOKEN --data-file=-
printf '%s' "https://xxx.supabase.co"   | gcloud secrets create SUPABASE_URL --data-file=-
printf '%s' "your_service_role_key"     | gcloud secrets create SUPABASE_SERVICE_ROLE_KEY --data-file=-

# 2. Build & push the image (Cloud Build)
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/discord-scraper

# 3. Deploy as an always-on service
gcloud run deploy discord-scraper \
  --image gcr.io/YOUR_PROJECT_ID/discord-scraper \
  --region us-central1 \
  --no-cpu-throttling \
  --min-instances=1 \
  --max-instances=1 \
  --memory=256Mi \
  --port=8080 \
  --no-allow-unauthenticated \
  --set-secrets=DISCORD_TOKEN=DISCORD_TOKEN:latest,SUPABASE_URL=SUPABASE_URL:latest,SUPABASE_SERVICE_ROLE_KEY=SUPABASE_SERVICE_ROLE_KEY:latest

# logs
gcloud run services logs tail discord-scraper --region us-central1
```

Notes:
- `--max-instances=1` prevents two instances from double-ingesting the same
  events. (Writes are idempotent via `upsert` on `id`, but one instance is cleaner.)
- `--no-allow-unauthenticated` — nothing needs to call this service publicly.
- For continuous deploys, connect the repo with a Cloud Build trigger instead of
  `builds submit`.

### Deploy to Fly.io (alternative)

```bash
fly launch --no-deploy
fly secrets set \
  DISCORD_TOKEN=your_token \
  SUPABASE_URL=https://your-project.supabase.co \
  SUPABASE_SERVICE_ROLE_KEY=your_key
fly deploy
fly logs
```

## Environment variables

| Variable | Description |
|---|---|
| `DISCORD_TOKEN` | Discord bot token |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (bypasses RLS) |
| `PORT` | Health server port (optional; default 8080, injected by Cloud Run) |
| `COMMON_ROOM_*` | Optional overrides for CR identity constants (see `.env.example`) |

## Normalized activity types

| Type | When |
|---|---|
| `DiscordPost` | New message in a regular channel |
| `DiscordReply` | New message inside a thread |
| `DiscordMessageEdited` | Message edited |
| `DiscordMessageDeleted` | Message deleted (author/body not available from Discord) |
