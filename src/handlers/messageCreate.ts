import type { Message } from 'discord.js';
import type { Destination } from '../destinations/destination';
import { normalizeMessageCreate } from '../normalization/normalizeDiscordEvent';

export async function handleMessageCreate(
  msg: Message,
  destination: Destination,
): Promise<void> {
  if (msg.author.bot) return; // never ingest bot messages

  // Preserve the raw payload (Supabase-side only; not part of the CR schema).
  await destination.saveRawEvent({
    event_type: 'MESSAGE_CREATE',
    source_id: msg.id,
    payload: {
      id: msg.id,
      content: msg.content,
      author: { id: msg.author.id, username: msg.author.username, bot: msg.author.bot },
      channel_id: msg.channelId,
      guild_id: msg.guildId,
      timestamp: msg.createdAt.toISOString(),
      edited_timestamp: msg.editedAt?.toISOString() ?? null,
      attachments: msg.attachments.map((a) => ({ id: a.id, url: a.url, name: a.name })),
      embeds: msg.embeds.map((e) => ({ title: e.title, url: e.url, description: e.description })),
    },
  });

  const activity = normalizeMessageCreate(msg);
  await destination.saveActivity(activity);

  console.log({ event: 'MESSAGE_CREATE', messageId: msg.id, channelId: msg.channelId });
}
