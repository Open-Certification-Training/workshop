-- Authors can edit and soft-delete their own discussion comments.
-- `edited` is the time of the latest edit; `deleted` marks an author deletion,
-- which is separate from a maintainer hiding a comment (`hidden`).
alter table comments add column if not exists edited timestamptz;
alter table comments add column if not exists deleted timestamptz;
