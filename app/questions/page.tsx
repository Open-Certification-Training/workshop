import { AutoSelect } from "../components/filters";
import Link from "next/link";
import { Crumb } from "../components/ui";
import { listQuestionFolders } from "@/lib/data/questions";
import { examTitle, location } from "@/lib/questions";
import { bankExams } from "@/lib/bank/config";
import {
  PAGE_SIZE,
  byObjective,
  scopedQuestions,
  toItems,
  type BankFilters,
} from "./data";
import { QuestionList } from "./question-list";
type Params = Record<string, string | undefined>;
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const exam = (await searchParams).exam ?? bankExams()[0];
  return {
    title: exam ? examTitle(exam) + " question bank" : "Question bank",
  };
}
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const s = await searchParams;
  const folders = (await listQuestionFolders()).map((folder) =>
    location(folder + "/q.json"),
  );
  const exam = s.exam ?? bankExams()[0],
    lang = s.lang ?? "en",
    domain = s.domain ?? "5.0-Network-Troubleshooting",
    query = s.q?.trim() || "";
  const inScope = folders.filter(
    (f) =>
      (!exam || f.exam === exam) &&
      (!lang || f.language === lang) &&
      (!domain || f.domain === domain),
  );
  const objectives = [
    ...new Map(inScope.map((f) => [f.objective, f.objectiveTitle])),
  ];
  const objective = objectives.some(([o]) => o === s.objective)
    ? s.objective!
    : "";
  const filters: BankFilters = { exam, lang, domain, objective, q: query };
  const scoped = await scopedQuestions(filters);
  const tally = new Map<string, number>();
  for (const r of scoped) {
    const o = location(r.path).objective;
    tally.set(o, (tally.get(o) || 0) + 1);
  }
  const all = byObjective(scoped, objective);
  const initial = await toItems(all.slice(0, PAGE_SIZE));
  const link = (changes: Record<string, string>) =>
    "/questions?" +
    new URLSearchParams({
      exam,
      lang,
      domain,
      objective,
      q: query,
      ...changes,
    });
  const scopes: [string, string, string, [string, string][]][] = [
    [
      "exam",
      "Exam",
      exam,
      [...new Map(folders.map((x) => [x.exam, examTitle(x.exam)]))],
    ],
    [
      "lang",
      "Language",
      lang,
      [
        ...new Map(
          folders.map((x) => [
            x.language,
            x.language === "en" ? "English" : x.language,
          ]),
        ),
      ],
    ],
    [
      "domain",
      "Domain",
      domain,
      [...new Map(folders.map((x) => [x.domain, x.domainTitle]))],
    ],
  ];
  const folder = inScope.find((o) => o.objective === objective)?.folder;
  const filtered = Boolean(query || objective);
  return (
    <>
      <Crumb>{exam ? examTitle(exam) : "All exams"}</Crumb>
      <div className="hero">
        <div>
          {exam ? (
            <>
              <p className="eyebrow">Question bank</p>
              <h1>{examTitle(exam)}</h1>
            </>
          ) : (
            <h1>Question bank</h1>
          )}
          <p className="summary">
            Browse practice questions, discuss answers, and suggest
            improvements.
          </p>
        </div>
        <Link
          className="btn btn-primary"
          href={
            "/editor" + (folder ? "?folder=" + encodeURIComponent(folder) : "")
          }
        >
          <span aria-hidden="true">＋ </span>Propose a question
        </Link>
      </div>
      <div className="bank-grid">
        <aside className="filter-panel bank-filters" aria-label="Filters">
          <form method="get" className="filter-form">
            <div className="filter-group">
              <label className="form-label" htmlFor="bank-q">
                Search
              </label>
              <div className="search-field">
                <input
                  id="bank-q"
                  name="q"
                  className="form-control"
                  type="search"
                  defaultValue={query}
                  placeholder="Question wording…"
                />
              </div>
            </div>
            {scopes.map(([name, label, value, options]) =>
              options.length > 1 || !options.some(([v]) => v === value) ? (
                <div className="filter-group" key={name}>
                  <label className="form-label" htmlFor={"bank-" + name}>
                    {label}
                  </label>
                  <AutoSelect
                    id={"bank-" + name}
                    name={name}
                    label={label}
                    value={value}
                    options={options}
                  />
                </div>
              ) : (
                <input key={name} type="hidden" name={name} value={value} />
              ),
            )}
            <input type="hidden" name="objective" value={objective} />
            <button className="btn btn-primary w-100">Search</button>
          </form>
          {objectives.length > 0 && (
            <nav className="objective-nav" aria-label="Filter by objective">
              <h2 className="form-label">Objective</h2>
              <ul>
                {[
                  ["", "All objectives"] as [string, string],
                  ...objectives,
                ].map(([key, title]) => (
                  <li key={key}>
                    <Link
                      href={link({ objective: key })}
                      className={key === objective ? "active" : ""}
                      aria-current={key === objective ? "true" : undefined}
                    >
                      <span>{title}</span>
                      <span className="n">
                        {key ? tally.get(key) || 0 : scoped.length}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          {filtered && (
            <Link
              className="clear-filters"
              href={link({ q: "", objective: "" })}
            >
              Clear search and objective
            </Link>
          )}
        </aside>
        <section className="bank-results" aria-labelledby="bank-count">
          <div className="result-head">
            <h2 id="bank-count">
              {all.length} question{all.length !== 1 ? "s" : ""}
            </h2>
          </div>
          <QuestionList
            key={JSON.stringify(filters)}
            filters={filters}
            initial={initial}
            total={all.length}
          />
        </section>
      </div>
    </>
  );
}
