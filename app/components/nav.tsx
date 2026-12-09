"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
export function MainNav({
  reviewer,
  pending,
}: {
  reviewer: boolean;
  pending: number;
}) {
  const path = usePathname();
  return (
    <nav className="mainnav" aria-label="Main navigation">
      {[
        ["/", "Exams"],
        ["/proposals", "Proposals"],
        ...(reviewer ? [["/review-queue", "Review queue"]] : []),
        ["/leaderboard", "Leaderboard"],
      ].map(([href, label]) => {
        const current =
          href === "/"
            ? path === "/" ||
              path.startsWith("/questions") ||
              path.startsWith("/editor")
            : path === href || path.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            className={current ? "active" : ""}
            aria-current={current ? "page" : undefined}
          >
            {label}
            {href === "/review-queue" && pending > 0 && (
              <span
                className="n"
                aria-hidden="true"
                title={pending + " awaiting review"}
              >
                {pending}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
