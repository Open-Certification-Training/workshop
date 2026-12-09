"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadQuestions } from "./actions";
import type { BankFilters, BankItem } from "./data";

function BankRow({ item }: { item: BankItem }) {
  const signals = item.comments > 0 || item.edits > 0;
  return (
    <Link className="bank-row" href={"/questions/" + item.id}>
      <div>
        <div className="row-meta">
          <span className="objective">Objective {item.objective}</span>
          <span>{item.objectiveTitle}</span>
          {item.select > 1 && <span>Select {item.select}</span>}
          {item.trueFalse && <span>True / false</span>}
        </div>
        <span className="row-title">{item.text}</span>
        {signals && (
          <div className="row-meta row-signals">
            {item.comments > 0 && (
              <span>
                {item.comments} comment{item.comments === 1 ? "" : "s"}
              </span>
            )}
            {item.edits > 0 && (
              <span className="status attention">
                {item.edits === 1
                  ? "Edit in review"
                  : item.edits + " edits in review"}
              </span>
            )}
          </div>
        )}
      </div>
      <span className="arrow" aria-hidden="true">
        ›
      </span>
    </Link>
  );
}

export function QuestionList({
  filters,
  initial,
  total: initialTotal,
}: {
  filters: BankFilters;
  initial: BankItem[];
  total: number;
}) {
  const [items, setItems] = useState(initial);
  const [total, setTotal] = useState(initialTotal);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const busy = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const more = items.length < total;

  const loadMore = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setState("loading");
    try {
      const page = await loadQuestions(filters, items.length);
      setItems((prev) => {
        const seen = new Set(prev.map((i) => i.id));
        return [...prev, ...page.items.filter((i) => !seen.has(i.id))];
      });
      setTotal(page.total);
      setState("idle");
    } catch {
      setState("error");
    } finally {
      busy.current = false;
    }
  }, [filters, items.length]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more || state === "error") return;
    const io = new IntersectionObserver(
      (entries) => entries[0]?.isIntersecting && loadMore(),
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [more, state, loadMore]);

  return (
    <>
      <div className="list-panel">
        {items.map((item) => (
          <BankRow key={item.id} item={item} />
        ))}
        {!items.length && (
          <div className="empty">
            <h3>No matching questions</h3>
            <p className="muted">
              Try another search or{" "}
              <Link
                href={
                  "/questions?" +
                  new URLSearchParams({
                    exam: filters.exam,
                    lang: filters.lang,
                    domain: filters.domain,
                  })
                }
              >
                clear the search and objective
              </Link>
              .
            </p>
          </div>
        )}
      </div>
      <div className="list-foot" ref={sentinel} aria-live="polite">
        {items.length > 0 && (
          <span className="muted small-note">
            Showing {items.length} of {total}
          </span>
        )}
        {state === "loading" && (
          <span className="loading-dots" role="status">
            Loading more questions…
          </span>
        )}
        {state === "error" && (
          <>
            <span className="choice-error">Couldn’t load more questions.</span>
            <button
              type="button"
              className="btn btn-light btn-sm"
              onClick={() => {
                setState("idle");
                loadMore();
              }}
            >
              Try again
            </button>
          </>
        )}
        {more && state === "idle" && (
          <button
            type="button"
            className="link-button"
            onClick={() => loadMore()}
          >
            Load more
          </button>
        )}
      </div>
    </>
  );
}
