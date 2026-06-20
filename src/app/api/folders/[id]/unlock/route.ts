import { NextRequest, NextResponse } from "next/server";
import { checkFolderAccess } from "@/lib/folder-access";

export const dynamic = "force-dynamic";

// POST /api/folders/:id/unlock — verify a folder password
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password : "";

  const access = await checkFolderAccess(id, password);
  if (!access.ok) return access.response;
  return NextResponse.json({ ok: true });
}
