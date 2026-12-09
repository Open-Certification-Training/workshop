-- Certifications that contributors submit at sign-up as proof of expertise:
-- a PDF certificate (stored here, readable only by its owner and maintainers)
-- or a digital badge link. `badge` holds details fetched from the badge host.
-- Credly badges whose recipient matches the account email are verified
-- automatically; everything else waits for a maintainer.
create table if not exists certifications (
  id uuid primary key,
  user_id text not null references "user"(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('pdf', 'link')),
  url text,
  file bytea,
  file_name text,
  file_size integer,
  badge jsonb,
  status text not null default 'Pending'
    check (status in ('Pending', 'Verified', 'Rejected')),
  verified_by text,
  review_note text,
  created timestamptz not null default now(),
  reviewed timestamptz,
  check ((kind = 'pdf') = (file is not null)),
  check ((kind = 'link') = (url is not null))
);
create index if not exists certifications_user on certifications(user_id);
create index if not exists certifications_pending on certifications(created)
  where status = 'Pending';
