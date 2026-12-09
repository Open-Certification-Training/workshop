-- A retirement proposal asks to remove a published question from the bank.
-- Its body and base_body hold the question as published when it was proposed.
alter table proposals add column if not exists retire boolean not null default false;
