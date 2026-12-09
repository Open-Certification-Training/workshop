// Row shapes for the tables in data/migrations. node-postgres returns
// bigint/bigserial and count(*) as strings, timestamptz as Date and jsonb parsed.
import type { Question } from "../questions";
import type { ProposalStatus } from "../proposals";

export type QuestionRow = {
  qid: string;
  path: string;
  body: Question;
  sha: string;
  retired: boolean;
};

export type RevisionRow = {
  seq: string;
  qid: string;
  sha: string;
  path: string;
  /** Null when the revision retired the question. */
  body: Question | null;
  author: string;
  at: Date;
  changes: string[];
};

export type BankStateRow = { key: string; value: string };

export type CommitCredit = { name: string; email: string };
export type CheckSummary = { name: string; state: string };

export type ProposalRow = {
  id: string;
  qid: string;
  author_id: string;
  author_name: string;
  /** Null for a new question; the edited revision otherwise. */
  base_sha: string | null;
  base_body: Question | null;
  body: Question;
  path: string;
  rationale: string;
  source: string;
  status: ProposalStatus;
  version: number;
  pr: number | null;
  pr_url: string | null;
  head: string | null;
  merged_sha: string | null;
  credit: CommitCredit | null;
  discussion_id: string | null;
  submitted: Date | null;
  reviewed: Date | null;
  created: Date;
  updated: Date;
  sync_error: string | null;
  checks: CheckSummary[];
  needed_git_help: boolean | null;
  /** True when the proposal asks to retire (remove) the question. */
  retire: boolean;
};

export type CommentRow = {
  id: string;
  qid: string | null;
  sha: string | null;
  proposal: string | null;
  author_id: string;
  author_name: string;
  body: string;
  created: Date;
  hidden: boolean;
  resolved: boolean;
  edited: Date | null;
  deleted: Date | null;
};

export type ReviewRow = {
  id: string;
  proposal: string;
  actor: string;
  event: string;
  note: string;
  created: Date;
  actor_id: string | null;
};

export type CreditProfileRow = {
  uid: string;
  login: string;
  emails: string[];
  selected: string | null;
};

export type OAuthStateRow = { token: string; uid: string; expires: Date };

export type HistoryFlagRow = {
  id: string;
  sha: string;
  path: string;
  detail: string;
  resolved: boolean | null;
};

export type PilotActivityRow = { uid: string; stage: string; first_at: Date };

export type VerifiedReviewerRow = {
  user_id: string;
  verified_by: string;
  verified_at: Date;
};
