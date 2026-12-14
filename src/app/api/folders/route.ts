import { NextRequest, NextResponse } from "next/server";
import { sql, FolderRow, iso } from "@/lib/db";
import { hashPassword } from "@/lib/folder-access";

export const dynamic = "force-dynamic";

type FolderWithCount = FolderRow & { link_count: number };

const mapFolder = (f: FolderWithCount) => ({
  id: f.id,
  name: f.name,
  isProtected: !!f.password_hash,
  linkCount: Number(f.link_count ?? 0),
  createdAt: iso(f.created_at),
  updatedAt: iso(f.updated_at),
});

// GET /api/folders — list folders with link counts
export async function GET() {
  try {
    const rows = (await sql`
      select f.id,
             f.name,
             f.password_hash,
             f.created_at,
             f.updated_at,
             count(l.id)::int as link_count
        from folders f
        left join links l on l.folder_id = f.id
       group by f.id
       order by f.created_at desc
    `) as FolderWithCount[];

    return NextResponse.json(rows.map(mapFolder));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST /api/folders — create folder (optionally password protected)
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!name) return NextResponse.json({ error: "Folder name is required" }, { status: 400 });

  const passwordHash = password ? await hashPassword(password) : null;

  try {
    const rows = (await sql`
      insert into folders (name, password_hash)
      values (${name}, ${passwordHash})
      returning id, name, password_hash, created_at, updated_at
    `) as FolderRow[];

    return NextResponse.json(mapFolder({ ...rows[0], link_count: 0 }), { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
