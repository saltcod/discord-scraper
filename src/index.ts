import 'dotenv/config';
import { createDiscordBot } from './bot/discord';
import { SupabaseDestination } from './destinations/supabase';
import { startHealthServer } from './health';

// To swap to BigQuery: replace SupabaseDestination with BigQueryDestination here.
// Nothing else needs to change.
const destination = new SupabaseDestination();

const client = createDiscordBot(destination);

// Health/readiness endpoint on $PORT — required for Cloud Run to keep the
// container alive (it has no inbound traffic of its own).
const healthServer = startHealthServer(client);

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('DISCORD_TOKEN environment variable is required');
  process.exit(1);
}

client.login(token).catch((err) => {
  console.error({ event: 'LOGIN_FAILED', error: String(err) });
  process.exit(1);
});

// Graceful shutdown on SIGINT / SIGTERM (container stop, Ctrl-C, Cloud Run
// scale-down). Cloud Run sends SIGTERM and allows ~10s before SIGKILL.
function shutdown(signal: string) {
  console.log({ event: 'SHUTDOWN', signal });
  healthServer.close();
  client.destroy();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
