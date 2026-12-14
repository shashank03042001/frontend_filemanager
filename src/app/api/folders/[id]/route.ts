import { NextRequest, NextResponse } from "next/server";
import { sql, FolderRow, isUuid, iso } from "@/lib/db";

export const dynamic = "force-dynamic";

const mapFolder = (f: FolderRow) => ({
  id: f.id,
  name: f.name,
  createdAt: iso(f.created_at),
  updatedAt: iso(f.updated_at),
});

const notFound = () =>
  NextResponse.json({ error: "Folder not found" }, { status: 404 });

// PUT /api/folders/:id — rename folder
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();

  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "Folder name is required" }, { status: 400 });

  try {
    const rows = (await sql`
      update folders set name = ${name}
       where id = ${id}
       returning id, name, created_at, updated_at
    `) as FolderRow[];

    if (!rows[0]) return notFound();
    return NextResponse.json(mapFolder(rows[0]));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// DELETE /api/folders/:id — delete folder (links cascade via FK)
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();

  try {
    await sql`delete from folders where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
