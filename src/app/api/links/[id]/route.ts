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

// Resolve the link's folder and enforce its password gate.
async function gate(linkId: string, password: string | null) {
  const { data, error } = await supabase
    .from("links")
    .select("folder_id")
    .eq("id", linkId)
    .single();
  if (error || !data) {
    return { ok: false as const, response: NextResponse.json({ error: "Link not found" }, { status: 404 }) };
  }
  const access = await checkFolderAccess(data.folder_id as string, password);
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
  const update: { title?: string; url?: string } = {};

  if (body.title !== undefined) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) return NextResponse.json({ error: "Title cannot be empty" }, { status: 400 });
    update.title = title;
  }
  if (body.url !== undefined) {
    const url = typeof body.url === "string" ? body.url.trim() : "";
    if (!url) return NextResponse.json({ error: "URL cannot be empty" }, { status: 400 });
    update.url = url;
  }

  const { data, error } = await supabase
    .from("links")
    .update(update)
    .eq("id", id)
    .select("id, folder_id, title, url, created_at, updated_at")
    .single();

  if (error) {
    const status = error.code === "PGRST116" ? 404 : 500;
    return NextResponse.json(
      { error: status === 404 ? "Link not found" : error.message },
      { status }
    );
  }
  return NextResponse.json(mapLink(data as LinkRow));
}

// DELETE /api/links/:id — delete a link
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const allowed = await gate(id, passwordOf(req));
  if (!allowed.ok) return allowed.response;

  const { error } = await supabase.from("links").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
