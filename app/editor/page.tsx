import { notFound, redirect } from "next/navigation";
import { certificationsPage } from "@/lib/actions";
import { randomUUID } from "node:crypto";
import { getAuthorProposal } from "@/lib/data/proposals";
import { getQuestion, listQuestionFolders } from "@/lib/data/questions";
import {
  AUTHOR_EDITABLE_STATUSES,
  ProposalStatus,
  statusIn,
} from "@/lib/proposals";
import { member } from "@/lib/session";
import { mergeQuestion, uuidPattern, type Question } from "@/lib/questions";
import { Crumb, QuestionCard } from "../components/ui";
import Editor from "./editor";
export const metadata = { title: "Question editor" };
export default async function EditorPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const s = await searchParams,
    u = await member();
  const here =
    "/editor?" +
    new URLSearchParams(
      Object.entries(s).filter(([, v]) => v !== undefined) as [
        string,
        string,
      ][],
    );
  if (!u) redirect("/sign-in?next=" + encodeURIComponent(here));
  if (!u.certified) redirect(certificationsPage(here));
  const p =
    s.proposal && uuidPattern.test(s.proposal)
      ? await getAuthorProposal(s.proposal, u.id)
      : null;
  if (
    s.proposal &&
    (!p || p.retire || !statusIn(p.status, AUTHOR_EDITABLE_STATUSES))
  )
    notFound();
  const qid = p?.qid || s.question || randomUUID();
  if (!uuidPattern.test(qid)) notFound();
  const q = await getQuestion(qid);
  if ((s.question && !q) || q?.retired) notFound();
  const original: Question = p?.body ||
    q?.body || {
      id: qid,
      questionText: "",
      answerOptions: ["", ""],
      correctAnswers: [],
    };
  const merged =
    p?.base_body && q
      ? mergeQuestion(p.base_body, p.body, q.body)
      : { result: original, conflicts: [] };
  const folders = await listQuestionFolders();
  const linked = s.discussion || p?.discussion_id || "";
  return (
    <div className="editor-page">
      <Crumb>{q ? "Suggest an edit" : "Propose a question"}</Crumb>
      <h1>
        {p ? "Revise proposal" : q ? "Suggest an edit" : "Propose a question"}
      </h1>
      {merged.conflicts.length > 0 && (
        <div className="alert alert-warning mt-3">
          <strong>The published question changed.</strong> Compare the current
          version below with your draft and reconcile{" "}
          {merged.conflicts.join(", ")} before submitting.
          <QuestionCard q={q!.body} />
        </div>
      )}
      <Editor
        initial={merged.result}
        base={q?.body || null}
        baseSha={q?.sha || ""}
        id={p?.id || randomUUID()}
        version={p?.version || 0}
        help={
          p?.needed_git_help == null ? "" : p.needed_git_help ? "yes" : "no"
        }
        rationale={p?.rationale || ""}
        source={p?.source || ""}
        folders={folders}
        folder={
          q?.path.split("/").slice(0, -1).join("/") ||
          p?.path.split("/").slice(0, -1).join("/") ||
          s.folder ||
          ""
        }
        discussion={String(linked)}
        conflict={merged.conflicts.length > 0}
        draft={!p || p.status === ProposalStatus.Draft}
        storageKey={
          u.id + ":" + (p?.id || s.question || "new") + ":" + (p?.version || 0)
        }
      />
    </div>
  );
}
