import { headers } from "next/headers";
import { getAuth, isMaintainer, localDemo } from "./auth";
import { hasReviewerGrant } from "./data/reviewers";
import {
  ensureDemoCertification,
  hasCertification,
} from "./data/certifications";
/** The local pilot's quick sign-in accounts. */
const demoEmails = ["contributor@example.test", "maintainer@example.test"];
export async function member() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return null;
  const maintainer = isMaintainer(session.user.email);
  if (localDemo && demoEmails.includes(session.user.email))
    await ensureDemoCertification(session.user.id);
  return {
    ...session.user,
    maintainer,
    reviewer: maintainer || (await hasReviewerGrant(session.user.id)),
    /** Has submitted a certification proof that was not rejected. */
    certified: maintainer || (await hasCertification(session.user.id)),
  };
}
