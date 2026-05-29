import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Destination } from './destination';
import type { RawDiscordEvent, CommonRoomActivity } from '../types/activity';

export class SupabaseDestination implements Destination {
  private client: SupabaseClient;

  constructor() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
    }
    // Service role key bypasses RLS — correct for a server-side ingestion service
    this.client = createClient(url, key);
  }

  async saveRawEvent(event: RawDiscordEvent): Promise<string> {
    const { data, error } = await this.client
      .from('raw_discord_events')
      .insert({
        event_type: event.event_type,
        source_id: event.source_id,
        payload: event.payload,
      })
      .select('id')
      .single();

    if (error) throw new Error(`Failed to save raw event: ${error.message}`);
    return data.id as string;
  }

  async saveActivity(activity: CommonRoomActivity): Promise<void> {
    // Object keys map 1:1 to community_activities columns (Common Room schema).
    // upsert on id makes re-delivery idempotent.
    const { error } = await this.client
      .from('community_activities')
      .upsert(activity, { onConflict: 'id' });

    if (error) throw new Error(`Failed to save activity: ${error.message}`);
  }
}
