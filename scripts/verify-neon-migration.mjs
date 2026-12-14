// Row-by-row check that the Neon copy matches the Supabase backup exactly.
//   node scripts/verify-neon-migration.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";

const env = readFileSync(".env.local", "utf8");
const sql = neon(env.match(/^DATABASE_URL=(.*)$/m)[1].trim());
const newest = (p) => join("backups", readdirSync("backups").filter(f => f.startsWith(p)).sort().at(-1));
const srcFolders = JSON.parse(readFileSync(newest("folders-"), "utf8"));
const srcLinks = JSON.parse(readFileSync(newest("links-"), "utf8"));

const dbFolders = await sql`select * from folders`;
const dbLinks = await sql`select * from links`;

const byId = (a) => Object.fromEntries(a.map(r => [r.id, r]));
const F = byId(dbFolders), L = byId(dbLinks);

let hashOk = 0, hashBad = [], fieldBad = [];
for (const s of srcFolders) {
  const d = F[s.id];
  if (!d) { fieldBad.push(`folder missing: ${s.name}`); continue; }
  if (s.name !== d.name) fieldBad.push(`name differs: ${s.name}`);
  if ((s.password_hash ?? null) !== (d.password_hash ?? null)) hashBad.push(s.name);
  else if (s.password_hash) hashOk++;
  if (new Date(s.created_at).getTime() !== new Date(d.created_at).getTime())
    fieldBad.push(`created_at differs: ${s.name}`);
}
for (const s of srcLinks) {
  const d = L[s.id];
  if (!d) { fieldBad.push(`link missing: ${s.title}`); continue; }
  if (s.title !== d.title || s.url !== d.url) fieldBad.push(`link differs: ${s.title}`);
  if (s.folder_id !== d.folder_id) fieldBad.push(`link reparented: ${s.title}`);
}

console.log(`folders  source ${srcFolders.length}  ->  neon ${dbFolders.length}`);
console.log(`links    source ${srcLinks.length}  ->  neon ${dbLinks.length}`);
console.log(`bcrypt hashes byte-identical: ${hashOk}/${srcFolders.filter(f=>f.password_hash).length}` +
            (hashBad.length ? `  MISMATCH: ${hashBad.join(", ")}` : ""));
console.log(fieldBad.length ? `FIELD DIFFS:\n  ${fieldBad.join("\n  ")}` : "every name, url, folder_id and created_at matches exactly");
