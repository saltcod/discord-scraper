import type { Message, PartialMessage } from 'discord.js';
import type { CommonRoomActivity, ActivityType } from '../types/activity';

// Common Room identity constants. Defaults mirror the existing CR webhook output
// (taken from a real datamart row) so rows produced by this service are
// indistinguishable from the historical data. Override via env if the community,
// provider, or workflow identifiers ever change.
const COMMUNITY_ID = process.env.COMMON_ROOM_COMMUNITY_ID ?? '860';
const PROVIDER_ID = process.env.COMMON_ROOM_PROVIDER_ID ?? '5203';
const SOURCE_ID = process.env.COMMON_ROOM_SOURCE_ID ?? '63595';
const SOURCE_NAME = process.env.COMMON_ROOM_SOURCE_NAME ?? 'Trigger a webhook for a new activity';
const SOURCE_TYPE = process.env.COMMON_ROOM_SOURCE_TYPE ?? 'workflow';
const PAYLOAD_VERSION = process.env.COMMON_ROOM_PAYLOAD_VERSION ?? '202506';

const SERVICE_NAME = 'Discord';
const EVENT_TYPE = 'activity';

function discordUserUrl(authorId: string | null): string | null {
  return authorId ? `https://discord.com/users/${authorId}` : null;
}

function buildExternalUrl(
  guildId: string | null,
  channelId: string,
  messageId: string,
): string | null {
  if (!guildId) return null;
  return `https://discord.com/channels/${guildId}/${channelId}/${messageId}`;
}

// CR's activity token is `dm_<messageId>`. Edits/deletes reference an existing
// message, so we add a discriminator suffix to avoid primary-key collisions
// (a create and its later edit are separate rows in the datamart).
function buildToken(messageId: string, suffix: string): string {
  return `dm_${messageId}${suffix}`;
}

// id = {communityId}-{sourceId}-{providerId}-{token}
function buildId(messageId: string, suffix: string): string {
  return `${COMMUNITY_ID}-${SOURCE_ID}-${PROVIDER_ID}-${buildToken(messageId, suffix)}`;
}

// common_room_activity_url = base64({"providerId":N,"token":"dm_..."}) appended
// to the community deep-link. Verified against a real CR row.
function buildCommonRoomUrl(messageId: string, suffix: string): string {
  const token = buildToken(messageId, suffix);
  const encoded = Buffer.from(
    JSON.stringify({ providerId: Number(PROVIDER_ID), token }),
  ).toString('base64');
  return `https://app.commonroom.io/community/${COMMUNITY_ID}/activity/${encoded}`;
}

function buildMemberJson(
  username: string | null,
  authorId: string | null,
): Record<string, unknown> {
  return {
    allEmails: [],
    discord: username,
    discordUrl: discordUserUrl(authorId),
    fullName: username,
    organization: { location: {} },
  };
}

interface BuildArgs {
  activityType: ActivityType;
  messageId: string;
  guildId: string | null;
  channelId: string;
  title: string | null;
  content: string | null;
  username: string | null;
  authorId: string | null;
  timestamp: string;
  idSuffix: string;
}

// Single factory keeps every column mapping in one place, so the four event
// types stay consistent and the schema is easy to audit against the datamart.
function buildActivity(a: BuildArgs): CommonRoomActivity {
  return {
    id: buildId(a.messageId, a.idSuffix),
    event_type: EVENT_TYPE,
    payload_version: PAYLOAD_VERSION,
    timestamp: a.timestamp,
    activity_type: a.activityType,
    service_name: SERVICE_NAME,
    title: a.title,
    content: a.content,
    common_room_activity_url: buildCommonRoomUrl(a.messageId, a.idSuffix),
    external_activity_url: buildExternalUrl(a.guildId, a.channelId, a.messageId),

    // Enrichment — not reproducible without CR's classifier
    categories: [],
    sentiment: null,
    tags: [],
    topics: [],

    source_id: SOURCE_ID,
    source_name: SOURCE_NAME,
    source_type: SOURCE_TYPE,

    contact_full_name: a.username,
    contact_primary_email: null,
    contact_all_emails: [],
    contact_linkedin: null,
    contact_twitter: null,
    contact_github: null,
    contact_discord: a.username,
    contact_youtube: null,
    contact_linkedin_url: null,
    contact_twitter_url: null,
    contact_github_url: null,
    contact_discord_url: discordUserUrl(a.authorId),
    contact_youtube_url: null,

    org_name: null,
    org_domain: null,
    org_location_city: null,
    org_location_region: null,
    org_location_country: null,

    member_json: buildMemberJson(a.username, a.authorId),
    organization_json: { location: {} },
  };
}

// Thread name doubles as the activity title, matching CR's behaviour for
// forum/thread replies. Regular channel posts have no title.
function threadTitle(msg: Message | PartialMessage): string | null {
  return msg.channel.isThread() ? msg.channel.name : null;
}

export function normalizeMessageCreate(msg: Message): CommonRoomActivity {
  // A message in a thread is a reply; otherwise a top-level post.
  const isThread = msg.channel.isThread();
  return buildActivity({
    activityType: isThread ? 'DiscordReply' : 'DiscordPost',
    messageId: msg.id,
    guildId: msg.guildId,
    channelId: msg.channelId,
    title: threadTitle(msg),
    content: msg.content,
    username: msg.author.username,
    authorId: msg.author.id,
    timestamp: msg.createdAt.toISOString(),
    idSuffix: '',
  });
}

export function normalizeMessageUpdate(
  msg: Message | PartialMessage,
): CommonRoomActivity {
  const edited = msg.editedAt ?? new Date();
  return buildActivity({
    activityType: 'DiscordMessageEdited',
    messageId: msg.id,
    guildId: msg.guildId ?? null,
    channelId: msg.channelId,
    title: threadTitle(msg),
    content: msg.content ?? null,
    username: msg.author?.username ?? null,
    authorId: msg.author?.id ?? null,
    timestamp: edited.toISOString(),
    idSuffix: `_edit_${edited.getTime()}`,
  });
}

export function normalizeMessageDelete(
  channelId: string,
  messageId: string,
  guildId: string | null,
): CommonRoomActivity {
  // Discord supplies no author or content on delete events.
  return buildActivity({
    activityType: 'DiscordMessageDeleted',
    messageId,
    guildId,
    channelId,
    title: null,
    content: null,
    username: null,
    authorId: null,
    timestamp: new Date().toISOString(),
    idSuffix: '_delete',
  });
}

/*
Example normalized payload (DiscordReply — matches the real datamart row):

{
  id: '860-63595-5203-dm_1443524528138621079',
  event_type: 'activity',
  payload_version: '202506',
  timestamp: '2025-11-27T08:51:06.897Z',
  activity_type: 'DiscordReply',
  service_name: 'Discord',
  title: 'signInWithWeb3 does not work on hardware wallets',
  content: "Thanks, did a bit of digging ... https://github.com/supabase/auth/pull/2093",
  common_room_activity_url: 'https://app.commonroom.io/community/860/activity/eyJwcm92aWRlcklkIjo1MjAzLCJ0b2tlbiI6ImRtXzE0NDM1MjQ1MjgxMzg2MjEwNzkifQ==',
  external_activity_url: 'https://discord.com/channels/839993398554656828/1442788459046637569/1443524528138621079',
  categories: [],        // CR had ['Bug / issue'] — enrichment, not reproducible
  sentiment: null,
  tags: [],
  topics: [],            // CR had ['pr'] — enrichment, not reproducible
  source_id: '63595',
  source_name: 'Trigger a webhook for a new activity',
  source_type: 'workflow',
  contact_full_name: 'borcherd11199',
  contact_discord: 'borcherd11199',
  contact_discord_url: 'https://discord.com/users/225983413440610305',
  contact_all_emails: [],
  // ...remaining contact and org fields null...
  member_json: {
    allEmails: [],
    discord: 'borcherd11199',
    discordUrl: 'https://discord.com/users/225983413440610305',
    fullName: 'borcherd11199',
    organization: { location: {} },
  },
  organization_json: { location: {} },
}
*/
