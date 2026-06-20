import { NextRequest, NextResponse } from "next/server";
import { supabase, FolderRow } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const mapFolder = (f: FolderRow) => ({
  id: f.id,
  name: f.name,
  createdAt: f.created_at,
  updatedAt: f.updated_at,
});

// PUT /api/folders/:id — rename folder
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "Folder name is required" }, { status: 400 });

  const { data, error } = await supabase
    .from("folders")
    .update({ name })
    .eq("id", id)
    .select("id, name, created_at, updated_at")
    .single();

  if (error) {
    const status = error.code === "PGRST116" ? 404 : 500;
    return NextResponse.json(
      { error: status === 404 ? "Folder not found" : error.message },
      { status }
    );
  }
  return NextResponse.json(mapFolder(data as FolderRow));
}

// DELETE /api/folders/:id — delete folder (links cascade via FK)
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { error } = await supabase.from("folders").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
