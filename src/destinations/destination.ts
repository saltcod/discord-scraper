import type { RawDiscordEvent, CommonRoomActivity } from '../types/activity';

// Destination abstraction. Swap SupabaseDestination for BigQueryDestination
// (the eventual target — the same datamart Common Room used to feed) without
// touching any handler or normalization code.
export interface Destination {
  saveRawEvent(event: RawDiscordEvent): Promise<string>; // returns inserted row ID
  saveActivity(activity: CommonRoomActivity): Promise<void>;
}
