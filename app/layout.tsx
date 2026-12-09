import "bootstrap/dist/css/bootstrap.min.css";
import "./style.css";
import Link from "next/link";
import { cookies } from "next/headers";
import { member } from "@/lib/session";
import { countPendingReviews } from "@/lib/data/proposals";
import { MainNav } from "./components/nav";
import { LogoMark } from "./components/logo-mark";
import { DevBanner } from "./components/dev-banner";
import { BrandIntroSeen } from "./components/brand-intro";
export const dynamic = "force-dynamic";
export const metadata = {
  title: {
    default: "Question Workshop",
    template: "%s · Question Workshop",
  },
  description:
    "Browse, discuss, and improve Open Certification Training questions.",
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const u = await member();
  const pending = u?.reviewer ? await countPendingReviews(u.id) : 0;
  // First visit: show the full project name before it collapses to "OCT".
  const intro = !(await cookies()).has("brand_seen");
  return (
    <html lang="en">
      <body>
        <a href="#main" className="visually-hidden-focusable skip">
          Skip to content
        </a>
        <DevBanner />
        <header className="site-header">
          <div className="wrap header-inner">
            <Link href="/" className={intro ? "brand brand-intro" : "brand"}>
              <LogoMark />
              <span className="brand-parent">
                <span className="brand-full">
                  <span>Open Certification Training</span>
                </span>
                <span className="brand-short" aria-hidden="true">
                  <span>OCT</span>
                </span>
                <span className="brand-sep" aria-hidden="true" />
              </span>
              <span className="brand-name">Workshop</span>
            </Link>
            {intro && <BrandIntroSeen />}
            <MainNav reviewer={u?.reviewer ?? false} pending={pending} />
            <Link className="account" href={u ? "/settings" : "/sign-in"}>
              {u && (
                <span className="avatar" aria-hidden="true">
                  {u.name.trim().charAt(0).toUpperCase() || "?"}
                </span>
              )}
              {u ? u.name : "Sign in"}
            </Link>
          </div>
        </header>
        <main className="wrap" id="main">
          {children}
        </main>
        <footer className="wrap footer">
          <span>
            <a href="https://github.com/Open-Certification-Training">
              Open Certification Training
            </a>{" "}
            · Question Workshop
          </span>
          <span>
            Content licensed under{" "}
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              rel="license noopener noreferrer"
            >
              Creative Commons Attribution 4.0 (CC BY 4.0)
            </a>
          </span>
        </footer>
      </body>
    </html>
  );
}
