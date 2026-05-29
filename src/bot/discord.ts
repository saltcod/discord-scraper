import { Client, GatewayIntentBits, Partials, Events } from 'discord.js';
import type { Destination } from '../destinations/destination';
import { handleMessageCreate } from '../handlers/messageCreate';
import { handleMessageUpdate } from '../handlers/messageUpdate';
import { handleMessageDelete } from '../handlers/messageDelete';

export function createDiscordBot(destination: Destination): Client {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent, // requires privileged intent enabled in Discord portal
      GatewayIntentBits.DirectMessages,
    ],
    // Partials allow receiving events for uncached messages (e.g. deletes for old messages)
    partials: [Partials.Message, Partials.Channel],
  });

  client.once(Events.ClientReady, (c) => {
    console.log({ event: 'READY', botTag: c.user.tag, guilds: c.guilds.cache.size });
  });

  client.on(Events.MessageCreate, (msg) => {
    handleMessageCreate(msg, destination).catch((err) =>
      console.error({ event: 'MESSAGE_CREATE_ERROR', error: String(err) }),
    );
  });

  client.on(Events.MessageUpdate, (oldMsg, newMsg) => {
    handleMessageUpdate(oldMsg, newMsg, destination).catch((err) =>
      console.error({ event: 'MESSAGE_UPDATE_ERROR', error: String(err) }),
    );
  });

  client.on(Events.MessageDelete, (msg) => {
    handleMessageDelete(msg, destination).catch((err) =>
      console.error({ event: 'MESSAGE_DELETE_ERROR', error: String(err) }),
    );
  });

  // Log disconnects but let discord.js handle automatic reconnection
  client.on(Events.ShardDisconnect, (event, shardId) => {
    console.warn({ event: 'SHARD_DISCONNECT', shardId, code: event.code });
  });

  client.on(Events.ShardReconnecting, (shardId) => {
    console.log({ event: 'SHARD_RECONNECTING', shardId });
  });

  client.on(Events.ShardError, (error, shardId) => {
    console.error({ event: 'SHARD_ERROR', shardId, error: String(error) });
  });

  return client;
}
