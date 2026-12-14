import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { sql, isUuid } from "./db";

export const FOLDER_PASSWORD_HEADER = "x-folder-password";

type AccessResult =
  | { ok: true; passwordHash: string | null }
  | { ok: false; response: NextResponse };

const notFound = (): AccessResult => ({
  ok: false,
  response: NextResponse.json({ error: "Folder not found" }, { status: 404 }),
});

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
  if (!isUuid(folderId)) return notFound();

  const rows = (await sql`
    select password_hash from folders where id = ${folderId}
  `) as { password_hash: string | null }[];

  const row = rows[0];
  if (!row) return notFound();

  const hash = row.password_hash;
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
