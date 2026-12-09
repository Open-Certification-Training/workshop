-- Accounts that turned off activity email under Account settings. A row means
-- the user receives no notification email; sign-in links are always sent.
create table if not exists notification_opt_outs (
  user_id text primary key references "user"(id) on delete cascade,
  created timestamptz not null default now()
);
