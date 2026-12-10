-- pipeline-kit feedback module. Copy into the app's migrations folder with the next number
-- (e.g. 0004_feedback.sql). Every submission is stored before the GitHub call, so a row with no
-- issue_number is one GitHub never got. Screenshots live here too: no storage service needed.
create extension if not exists pgcrypto;

create table if not exists feedback (
  id            uuid primary key default gen_random_uuid(),
  user_key      text not null,
  category      text not null,
  body          text not null,
  context       jsonb not null default '{}',
  issue_number  integer,
  issue_url     text,
  created_at    timestamptz not null default now()
);
create index if not exists feedback_user_recent on feedback (user_key, created_at);

create table if not exists feedback_screenshots (
  feedback_id  uuid not null references feedback (id) on delete cascade,
  n            integer not null,
  media_type   text not null,
  bytes        bytea not null,
  primary key (feedback_id, n)
);
