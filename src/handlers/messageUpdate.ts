import type { Message, PartialMessage } from 'discord.js';
import type { Destination } from '../destinations/destination';
import { normalizeMessageUpdate } from '../normalization/normalizeDiscordEvent';

export async function handleMessageUpdate(
  _oldMsg: Message | PartialMessage,
  newMsg: Message | PartialMessage,
  destination: Destination,
): Promise<void> {
  // Fetch full message if we only have a partial (common for cached messages)
  const msg = newMsg.partial ? await newMsg.fetch() : newMsg;

  if (msg.author?.bot) return;

  // Only record edits where content actually changed
  if (!msg.editedAt) return;

  await destination.saveRawEvent({
    event_type: 'MESSAGE_UPDATE',
    source_id: msg.id,
    payload: {
      id: msg.id,
      content: msg.content,
      author: msg.author
        ? { id: msg.author.id, username: msg.author.username }
        : null,
      channel_id: msg.channelId,
      guild_id: msg.guildId ?? null,
      edited_timestamp: msg.editedAt.toISOString(),
    },
  });

  const activity = normalizeMessageUpdate(msg);
  await destination.saveActivity(activity);

  console.log({ event: 'MESSAGE_UPDATE', messageId: msg.id, channelId: msg.channelId });
}
