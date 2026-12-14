import { NextRequest, NextResponse } from "next/server";
import { sql, LinkRow, isUuid, iso } from "@/lib/db";
import { checkFolderAccess, FOLDER_PASSWORD_HEADER } from "@/lib/folder-access";

export const dynamic = "force-dynamic";

const mapLink = (l: LinkRow) => ({
  id: l.id,
  folderId: l.folder_id,
  title: l.title,
  url: l.url,
  createdAt: iso(l.created_at),
  updatedAt: iso(l.updated_at),
});

const passwordOf = (req: NextRequest) => req.headers.get(FOLDER_PASSWORD_HEADER);

const linkNotFound = () =>
  NextResponse.json({ error: "Link not found" }, { status: 404 });

// Resolve the link's folder and enforce its password gate.
async function gate(linkId: string, password: string | null) {
  if (!isUuid(linkId)) return { ok: false as const, response: linkNotFound() };

  const rows = (await sql`
    select folder_id from links where id = ${linkId}
  `) as { folder_id: string }[];

  if (!rows[0]) return { ok: false as const, response: linkNotFound() };

  const access = await checkFolderAccess(rows[0].folder_id, password);
  if (!access.ok) return { ok: false as const, response: access.response };
  return { ok: true as const };
}

// PUT /api/links/:id — update a link
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const allowed = await gate(id, passwordOf(req));
  if (!allowed.ok) return allowed.response;

  const body = await req.json().catch(() => ({}));
  let title: string | null = null;
  let url: string | null = null;

  if (body.title !== undefined) {
    title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) return NextResponse.json({ error: "Title cannot be empty" }, { status: 400 });
  }
  if (body.url !== undefined) {
    url = typeof body.url === "string" ? body.url.trim() : "";
    if (!url) return NextResponse.json({ error: "URL cannot be empty" }, { status: 400 });
  }

  try {
    // coalesce leaves a column untouched when its value wasn't sent.
    const rows = (await sql`
      update links
         set title = coalesce(${title}, title),
             url   = coalesce(${url}, url)
       where id = ${id}
       returning id, folder_id, title, url, created_at, updated_at
    `) as LinkRow[];

    if (!rows[0]) return linkNotFound();
    return NextResponse.json(mapLink(rows[0]));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// DELETE /api/links/:id — delete a link
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const allowed = await gate(id, passwordOf(req));
  if (!allowed.ok) return allowed.response;

  try {
    await sql`delete from links where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
