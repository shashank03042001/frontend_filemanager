import { NextRequest, NextResponse } from "next/server";
import { sql, LinkRow, iso } from "@/lib/db";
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

// GET /api/folders/:id/links — list links (gated if folder is protected)
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const access = await checkFolderAccess(id, passwordOf(req));
  if (!access.ok) return access.response;

  try {
    const rows = (await sql`
      select id, folder_id, title, url, created_at, updated_at
        from links
       where folder_id = ${id}
       order by created_at desc
    `) as LinkRow[];

    return NextResponse.json(rows.map(mapLink));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST /api/folders/:id/links — add link (gated if folder is protected)
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const access = await checkFolderAccess(id, passwordOf(req));
  if (!access.ok) return access.response;

  const body = await req.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const url = typeof body.url === "string" ? body.url.trim() : "";
  if (!title) return NextResponse.json({ error: "Title is required" }, { status: 400 });
  if (!url) return NextResponse.json({ error: "URL is required" }, { status: 400 });

  try {
    const rows = (await sql`
      insert into links (folder_id, title, url)
      values (${id}, ${title}, ${url})
      returning id, folder_id, title, url, created_at, updated_at
    `) as LinkRow[];

    return NextResponse.json(mapLink(rows[0]), { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
