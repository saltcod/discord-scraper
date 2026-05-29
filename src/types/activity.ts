// Normalized activity shape. This mirrors EXACTLY the flattened Common Room
// webhook payload that currently lands in the BigQuery datamart. We are
// replacing Common Room, so rows produced here must be indistinguishable from
// the historical CR rows already in the datamart — same columns, same values.
//
// Columns we cannot reproduce are Common Room ENRICHMENT (categories, topics,
// sentiment) — those came from CR's classification engine. We emit empty/null
// for those rather than guessing.

export type ActivityType =
  | 'DiscordPost'
  | 'DiscordReply'
  | 'DiscordMessageEdited'
  | 'DiscordMessageDeleted';

export interface CommonRoomActivity {
  id: string;                              // {communityId}-{sourceId}-{providerId}-dm_{messageId}
  event_type: string;                      // always 'activity'
  payload_version: string;                 // e.g. '202506'
  timestamp: string;                       // ISO-8601
  activity_type: ActivityType;
  service_name: string;                    // always 'Discord'
  title: string | null;                    // thread title when in a thread
  content: string | null;                  // message body; null for deletions
  common_room_activity_url: string | null; // reconstructed CR deep-link
  external_activity_url: string | null;    // discord.com/channels/... link

  // --- Common Room enrichment: not reproducible, emitted empty ---
  categories: string[];                    // jsonb
  sentiment: string | null;
  tags: string[];                          // jsonb
  topics: string[];                        // jsonb

  // --- Source = the ingestion mechanism (was CR's webhook workflow) ---
  source_id: string;
  source_name: string;
  source_type: string;

  // --- Contact (the Discord author) ---
  contact_full_name: string | null;
  contact_primary_email: string | null;
  contact_all_emails: string[];            // jsonb
  contact_linkedin: string | null;
  contact_twitter: string | null;
  contact_github: string | null;
  contact_discord: string | null;
  contact_youtube: string | null;
  contact_linkedin_url: string | null;
  contact_twitter_url: string | null;
  contact_github_url: string | null;
  contact_discord_url: string | null;
  contact_youtube_url: string | null;

  // --- Organization: not available from Discord ---
  org_name: string | null;
  org_domain: string | null;
  org_location_city: string | null;
  org_location_region: string | null;
  org_location_country: string | null;

  // --- Nested JSON blobs, shaped like the CR payload ---
  member_json: Record<string, unknown>;       // jsonb
  organization_json: Record<string, unknown>; // jsonb
}

// Raw event shape stored verbatim before normalization (Supabase-side only;
// not part of the Common Room schema — used for replay/debugging).
export interface RawDiscordEvent {
  event_type: string;
  source_id: string;        // Discord message/event ID
  payload: Record<string, unknown>;
}
