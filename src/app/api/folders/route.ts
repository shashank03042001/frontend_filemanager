import { NextRequest, NextResponse } from "next/server";
import { supabase, FolderRow } from "@/lib/supabase";
import { hashPassword } from "@/lib/folder-access";

export const dynamic = "force-dynamic";

type FolderWithCount = FolderRow & { links: { count: number }[] };

const mapFolder = (f: FolderWithCount) => ({
  id: f.id,
  name: f.name,
  isProtected: !!f.password_hash,
  linkCount: f.links?.[0]?.count ?? 0,
  createdAt: f.created_at,
  updatedAt: f.updated_at,
});

// GET /api/folders — list folders with link counts
export async function GET() {
  const { data, error } = await supabase
    .from("folders")
    .select("id, name, password_hash, created_at, updated_at, links(count)")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json((data as FolderWithCount[]).map(mapFolder));
}

// POST /api/folders — create folder (optionally password protected)
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!name) return NextResponse.json({ error: "Folder name is required" }, { status: 400 });

  const password_hash = password ? await hashPassword(password) : null;

  const { data, error } = await supabase
    .from("folders")
    .insert({ name, password_hash })
    .select("id, name, password_hash, created_at, updated_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(mapFolder({ ...(data as FolderRow), links: [] }), { status: 201 });
}
