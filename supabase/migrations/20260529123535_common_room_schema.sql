-- Replace the placeholder community_activities table with one that matches the
-- Common Room webhook payload EXACTLY (the schema currently feeding the BigQuery
-- datamart). We are replacing Common Room; rows here must be drop-in compatible.
--
-- raw_discord_events is left untouched (raw payload preservation, Supabase-only).

drop table if exists community_activities;

create table community_activities (
  id                        text primary key,  -- {communityId}-{sourceId}-{providerId}-dm_{messageId}
  event_type                text,              -- 'activity'
  payload_version           text,              -- '202506'
  "timestamp"               timestamptz,
  activity_type             text,              -- DiscordPost | DiscordReply | DiscordMessageEdited | DiscordMessageDeleted
  service_name              text,              -- 'Discord'
  title                     text,
  content                   text,
  common_room_activity_url  text,
  external_activity_url     text,

  -- Common Room enrichment (emitted empty — not reproducible without CR)
  categories                jsonb,
  sentiment                 text,
  tags                      jsonb,
  topics                    jsonb,

  -- Source = ingestion mechanism (was CR's webhook workflow)
  source_id                 text,
  source_name               text,
  source_type               text,

  -- Contact (Discord author)
  contact_full_name         text,
  contact_primary_email     text,
  contact_all_emails        jsonb,
  contact_linkedin          text,
  contact_twitter           text,
  contact_github            text,
  contact_discord           text,
  contact_youtube           text,
  contact_linkedin_url      text,
  contact_twitter_url       text,
  contact_github_url        text,
  contact_discord_url       text,
  contact_youtube_url       text,

  -- Organization (not available from Discord)
  org_name                  text,
  org_domain                text,
  org_location_city         text,
  org_location_region       text,
  org_location_country      text,

  -- Nested JSON blobs, shaped like the CR payload
  member_json               jsonb,
  organization_json         jsonb
);

create index on community_activities (activity_type);
create index on community_activities (source_id);
create index on community_activities (contact_discord);
create index on community_activities ("timestamp" desc);
