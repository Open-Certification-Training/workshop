import { location } from "@/lib/questions";
import { searchQuestions } from "@/lib/data/questions";
import { countOpenProposals } from "@/lib/data/proposals";
import { countVisibleComments } from "@/lib/data/comments";

export const PAGE_SIZE = 20;

export type BankFilters = {
  exam: string;
  lang: string;
  domain: string;
  objective: string;
  q: string;
};

export type BankItem = {
  id: string;
  text: string;
  objective: string;
  objectiveTitle: string;
  select: number;
  trueFalse: boolean;
  comments: number;
  edits: number;
};

/** Every non-retired question in the exam/language/domain scope, matching the search. */
export async function scopedQuestions(f: BankFilters) {
  return searchQuestions({
    exam: f.exam,
    lang: f.lang,
    domain: f.domain,
    objective: "",
    query: f.q,
  });
}

export function byObjective(
  scoped: Awaited<ReturnType<typeof scopedQuestions>>,
  objective: string,
) {
  return objective
    ? scoped.filter((r) => location(r.path).objective === objective)
    : scoped;
}

/** Turns a slice of question rows into list items with discussion and review counts. */
export async function toItems(
  slice: Awaited<ReturnType<typeof scopedQuestions>>,
): Promise<BankItem[]> {
  const ids = slice.map((r) => r.qid);
  if (!ids.length) return [];
  const talk = await countVisibleComments(ids);
  const open = await countOpenProposals(ids);
  return slice.map((r) => {
    const q = r.body,
      loc = location(r.path);
    return {
      id: q.id,
      text: q.questionText,
      objective: loc.objective.split("-")[0],
      objectiveTitle: loc.objectiveTitle.split(" · ")[1] ?? "",
      select: [q.correctAnswers].flat().length,
      trueFalse: q.questionType === "true-false",
      comments: talk.get(q.id) || 0,
      edits: open.get(q.id) || 0,
    };
  });
}
