import { member } from "@/lib/session";
import { getCertificationFile } from "@/lib/data/certifications";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A PDF certificate, for its owner and maintainers only. */
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const u = await member();
  if (!u) return new Response("Sign in to view this file.", { status: 401 });
  const file = uuid.test(id) ? await getCertificationFile(id) : null;
  if (!file || (file.user_id !== u.id && !u.maintainer))
    return new Response("Not found.", { status: 404 });
  return new Response(new Uint8Array(file.file), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${file.file_name}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      // Viewed in the browser's PDF viewer with no access to the site.
      "content-security-policy": "sandbox",
    },
  });
}
