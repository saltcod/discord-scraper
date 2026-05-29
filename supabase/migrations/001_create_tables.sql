-- Raw Discord events — one row per incoming Discord gateway event.
-- The payload column preserves the full event so nothing is ever lost.
create table if not exists raw_discord_events (
  id         uuid primary key default gen_random_uuid(),
  event_type text        not null,  -- MESSAGE_CREATE | MESSAGE_UPDATE | MESSAGE_DELETE
  source_id  text        not null,  -- Discord message ID
  payload    jsonb       not null,
  created_at timestamptz not null default now()
);

create index on raw_discord_events (source_id);
create index on raw_discord_events (event_type);
create index on raw_discord_events (created_at desc);

-- Normalized activities in a Common Room-compatible shape.
-- This is the table you query for analytics and integrations.
create table if not exists community_activities (
  id               uuid primary key default gen_random_uuid(),
  activity_type    text        not null,  -- DiscordPost | DiscordReply | DiscordMessageEdited | DiscordMessageDeleted
  source           text        not null default 'discord',
  source_id        text        not null,  -- Discord message ID
  activity_url     text,
  body             text,                  -- null for deletions
  author_id        text,                  -- null for deletions
  author_username  text,
  channel_id       text        not null,
  channel_name     text,
  thread_id        text,
  created_at       timestamptz not null,
  raw_event_id     uuid        not null references raw_discord_events(id)
);

create index on community_activities (source_id);
create index on community_activities (author_id);
create index on community_activities (channel_id);
create index on community_activities (activity_type);
create index on community_activities (created_at desc);
