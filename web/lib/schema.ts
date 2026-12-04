/**
 * Schema for the local Clans & Guilds slice.
 *
 * Plain PostgreSQL DDL (serial / timestamptz / row comparisons), executed by
 * PGlite today and compatible with a hosted PostgreSQL instance if the driver
 * in lib/db.ts is swapped later.
 *
 * Migration safety: `create table if not exists` is a no-op on an existing
 * file-backed database, so columns added after the original install are ALSO
 * added via `alter table ... add column if not exists` below. Fresh installs
 * get the columns from the create statements; existing installs get them from
 * the alters. Full data reset path: `npm run db:reset` (README).
 *
 * Authentic identity: threads.op_post_id and posts.post_id carry the real
 * 2012 archive IDs (BST thread OP = 75633686). L2D derives from op_post_id %
 * 100, never the serial. posts.post_id is nullable-unique: seeded archive
 * posts get their real ID (unique-enforced, backstops importer dedupe); live
 * demo/auth posts insert NULL because they have no authentic archive ID.
 */
export const SCHEMA_SQL = `
create table if not exists threads (
  id          serial primary key,
  slug        text not null unique,
  title       text not null,
  created_at  timestamptz not null,
  op_post_id  integer
);

create table if not exists posts (
  id          serial primary key,
  thread_id   integer not null references threads(id) on delete cascade,
  body        text not null,
  author      text not null,
  clan        text not null,
  initials    text not null,
  created_at  timestamptz not null,
  post_id     integer unique
);

create index if not exists posts_thread_order
  on posts (thread_id, created_at, id);

-- Identity (auth gate: keyed on sub = numeric Roblox UserId, NEVER username).
-- username is display-only, refreshed from /userinfo; renames must not orphan
-- or recycle identity. binding is immutable once claimed (revoke = explicit).
create table if not exists users (
  id           serial primary key,
  sub          text not null unique,
  username     text not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Server-side sessions: the httpOnly cookie carries only the opaque session id;
-- revocation deletes these rows, which invalidates every live session at once.
-- idle_expires slides on use (idle timeout); absolute_expires never slides
-- (absolute cap) — a weekly visitor cannot stay logged in forever.
create table if not exists sessions (
  id                text primary key,
  user_id           integer not null references users(id) on delete cascade,
  created_at        timestamptz not null default now(),
  last_seen_at      timestamptz not null default now(),
  idle_expires_at   timestamptz not null,
  absolute_expires_at timestamptz not null
);

create index if not exists sessions_user on sessions (user_id);

-- Player-made clan ads (2012 userads style): a leaderboard (728x90) or tower
-- (160x600) image a signed-in user submits for their clan. pending/active/
-- declined lifecycle; only active ads render. format mirrors the two size
-- options the 2012 userads submit page offered.
create table if not exists ads (
  id            serial primary key,
  owner_sub     text not null references users(sub),
  clan          text not null,
  title         text not null,
  target_url    text not null,
  image_src     text not null,
  format        text not null default 'leaderboard'
                check (format in ('leaderboard', 'tower')),
  status        text not null default 'pending'
                check (status in ('pending', 'active', 'declined')),
  -- Who approved the ad. Gate 2: approved_by must never equal owner_sub
  -- (no self-approval). Null until an operator acts.
  approved_by   text references users(sub),
  approved_at   timestamptz,
  created_at    timestamptz not null default now()
);

-- Operators: the only identities allowed to approve/decline ads and read the
-- moderation queue. Gate: approveAd/declineAd/listPendingAds fail closed with
-- 403 for anyone not on this list (zero rows, never empty-but-successful).
-- Sub keys identity the same way users do — operator write path is role-gated.
create table if not exists operators (
  sub     text primary key references users(sub),
  added_at timestamptz not null default now()
);
create index if not exists operators_sub on operators (sub);

create index if not exists ads_active on ads (status, format);

-- Migration-safe additions for databases created before these columns existed.
-- Order matters: every alter follows its create (fresh installs) so both
-- paths converge on the same final shape.
alter table threads add column if not exists op_post_id integer;
alter table posts add column if not exists post_id integer unique;
-- Older authenticated replies stored only a name snapshot. Recover display
-- attribution once, only for a unique matching account that predated the
-- reply, and only for the old authenticated writer's row shape.
do $$
begin
  if not exists (select 1 from information_schema.columns
    where table_schema = current_schema() and table_name = 'posts' and column_name = 'author_user_id') then
    alter table posts add column author_user_id integer references users(id);
    update posts p set author_user_id = candidate.id
      from (select lower(username) as name, min(id) as id from users
            group by lower(username) having count(*) = 1) candidate
      join users u on u.id = candidate.id
     where p.post_id is null and p.clan = '' and p.initials = ''
       and p.author = u.username and p.created_at >= u.created_at;
  end if;
end $$;
create index if not exists posts_author_user on posts (author_user_id);
alter table ads add column if not exists format text not null default 'leaderboard';
alter table ads add column if not exists approved_by text references users(sub);
alter table ads add column if not exists approved_at timestamptz;
`;
