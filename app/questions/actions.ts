"use server";
import {
  PAGE_SIZE,
  byObjective,
  scopedQuestions,
  toItems,
  type BankFilters,
} from "./data";

const text = (v: unknown, max = 200) =>
  typeof v === "string" ? v.slice(0, max) : "";

/** Next page of the question bank for infinite scroll. */
export async function loadQuestions(filters: BankFilters, offset: number) {
  const f: BankFilters = {
    exam: text(filters?.exam),
    lang: text(filters?.lang),
    domain: text(filters?.domain),
    objective: text(filters?.objective),
    q: text(filters?.q).trim(),
  };
  const start = Math.max(0, Math.floor(Number(offset) || 0));
  const all = byObjective(await scopedQuestions(f), f.objective);
  return {
    items: await toItems(all.slice(start, start + PAGE_SIZE)),
    total: all.length,
  };
}
