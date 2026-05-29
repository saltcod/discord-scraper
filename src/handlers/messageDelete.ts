import type { Message, PartialMessage } from 'discord.js';
import type { Destination } from '../destinations/destination';
import { normalizeMessageDelete } from '../normalization/normalizeDiscordEvent';

export async function handleMessageDelete(
  msg: Message | PartialMessage,
  destination: Destination,
): Promise<void> {
  await destination.saveRawEvent({
    event_type: 'MESSAGE_DELETE',
    source_id: msg.id,
    payload: {
      id: msg.id,
      channel_id: msg.channelId,
      guild_id: msg.guildId ?? null,
      // Discord does not provide author or content on delete events
    },
  });

  const activity = normalizeMessageDelete(msg.channelId, msg.id, msg.guildId ?? null);
  await destination.saveActivity(activity);

  console.log({ event: 'MESSAGE_DELETE', messageId: msg.id, channelId: msg.channelId });
}
