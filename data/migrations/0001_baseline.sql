create table if not exists questions(qid text primary key, path text not null, body jsonb not null, sha text not null, retired boolean not null default false);
create index if not exists question_search on questions using gin(to_tsvector('simple',body->>'questionText'));
create table if not exists revisions(seq bigserial primary key,qid text not null,sha text not null,path text not null,body jsonb,author text not null,at timestamptz not null,changes text[] not null,unique(qid,sha));
create table if not exists bank_state(key text primary key,value text not null);
create table if not exists proposals(id uuid primary key,qid text not null,author_id text not null,author_name text not null,base_sha text,base_body jsonb,body jsonb not null,path text not null,rationale text not null default '',source text not null default '',status text not null default 'Draft',version integer not null default 1,pr integer,pr_url text,head text,merged_sha text,credit jsonb,discussion_id bigint,submitted timestamptz,reviewed timestamptz,created timestamptz not null default now(),updated timestamptz not null default now());
create index if not exists proposals_question on proposals(qid,status);
create table if not exists comments(id bigserial primary key,qid text,sha text,proposal uuid references proposals(id),author_id text not null,author_name text not null,body text not null,created timestamptz not null default now(),hidden boolean not null default false,resolved boolean not null default false);
create table if not exists reviews(id bigserial primary key,proposal uuid not null references proposals(id),actor text not null,event text not null,note text not null default '',created timestamptz not null default now());
create table if not exists credit_profiles(uid text primary key,login text not null,emails text[] not null,selected text);
create table if not exists oauth_states(token text primary key,uid text not null,expires timestamptz not null);
create table if not exists history_flags(id bigserial primary key,sha text not null,path text not null,detail text not null,resolved boolean default false,unique(sha,path,detail));
alter table proposals add column if not exists sync_error text;
create table if not exists pilot_activity(uid text not null,stage text not null,first_at timestamptz not null default now(),primary key(uid,stage));
alter table proposals add column if not exists checks jsonb not null default '[]';
alter table proposals add column if not exists needed_git_help boolean;
create table if not exists verified_reviewers (
  user_id text primary key references "user"(id) on delete cascade,
  verified_by text not null,
  verified_at timestamptz not null default now()
);
alter table reviews add column if not exists actor_id text;
create index if not exists pending_new_questions on proposals(submitted,id)
  where status='Submitted' and base_sha is null;
