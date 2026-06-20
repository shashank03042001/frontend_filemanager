import { NextRequest, NextResponse } from "next/server";
import { supabase, LinkRow } from "@/lib/supabase";
import { checkFolderAccess, FOLDER_PASSWORD_HEADER } from "@/lib/folder-access";

export const dynamic = "force-dynamic";

const mapLink = (l: LinkRow) => ({
  id: l.id,
  folderId: l.folder_id,
  title: l.title,
  url: l.url,
  createdAt: l.created_at,
  updatedAt: l.updated_at,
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

  const { data, error } = await supabase
    .from("links")
    .select("id, folder_id, title, url, created_at, updated_at")
    .eq("folder_id", id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json((data as LinkRow[]).map(mapLink));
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

  const { data, error } = await supabase
    .from("links")
    .insert({ folder_id: id, title, url })
    .select("id, folder_id, title, url, created_at, updated_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(mapLink(data as LinkRow), { status: 201 });
}
