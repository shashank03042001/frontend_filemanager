import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { supabase } from "./supabase";

export const FOLDER_PASSWORD_HEADER = "x-folder-password";

type AccessResult =
  | { ok: true; passwordHash: string | null }
  | { ok: false; response: NextResponse };

/**
 * Checks whether a request may access a folder.
 * - Folder missing            -> 404
 * - Folder not protected       -> allowed
 * - Protected + correct pwd     -> allowed
 * - Protected + missing/wrong   -> 401
 */
export async function checkFolderAccess(
  folderId: string,
  password: string | null
): Promise<AccessResult> {
  const { data, error } = await supabase
    .from("folders")
    .select("password_hash")
    .eq("id", folderId)
    .single();

  if (error || !data) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Folder not found" }, { status: 404 }),
    };
  }

  const hash = data.password_hash as string | null;
  if (!hash) return { ok: true, passwordHash: null };

  const valid = !!password && (await bcrypt.compare(password, hash));
  if (!valid) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Password required", code: "FOLDER_LOCKED" },
        { status: 401 }
      ),
    };
  }
  return { ok: true, passwordHash: hash };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}
