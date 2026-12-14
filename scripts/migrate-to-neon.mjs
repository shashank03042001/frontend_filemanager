// One-time import of the Supabase JSON backup into Neon.
//
//   node scripts/migrate-to-neon.mjs            # import newest backup
//   node scripts/migrate-to-neon.mjs --dry-run  # report only, write nothing
//
// Safe to re-run: rows are matched on their original id and skipped if present.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";

const dryRun = process.argv.includes("--dry-run");

const newest = (prefix) => {
  const files = readdirSync("backups").filter((f) => f.startsWith(prefix)).sort();
  if (!files.length) throw new Error(`No ${prefix}*.json in backups/`);
  return join("backups", files.at(-1));
};

const foldersFile = newest("folders-");
const linksFile = newest("links-");
const folders = JSON.parse(readFileSync(foldersFile, "utf8"));
const links = JSON.parse(readFileSync(linksFile, "utf8"));

console.log(`source: ${foldersFile} (${folders.length} folders)`);
console.log(`source: ${linksFile} (${links.length} links)`);
if (dryRun) {
  console.log("\n--dry-run: nothing written.");
  process.exit(0);
}

// Read DATABASE_URL from the environment, falling back to .env.local.
let url = process.env.DATABASE_URL;
if (!url) {
  const env = readFileSync(".env.local", "utf8");
  url = env.match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "");
}
if (!url) {
  console.error("DATABASE_URL not set (env or .env.local). Aborting.");
  process.exit(1);
}

const sql = neon(url);

let f = 0;
for (const r of folders) {
  const res = await sql`
    insert into folders (id, name, password_hash, created_at, updated_at)
    values (${r.id}, ${r.name}, ${r.password_hash}, ${r.created_at}, ${r.updated_at})
    on conflict (id) do nothing
    returning id`;
  f += res.length;
}

let l = 0;
for (const r of links) {
  const res = await sql`
    insert into links (id, folder_id, title, url, created_at, updated_at)
    values (${r.id}, ${r.folder_id}, ${r.title}, ${r.url}, ${r.created_at}, ${r.updated_at})
    on conflict (id) do nothing
    returning id`;
  l += res.length;
}

const [counts] = await sql`
  select (select count(*)::int from folders) as folders,
         (select count(*)::int from links)   as links`;

console.log(`\ninserted: ${f} folders, ${l} links (skipped existing)`);
console.log(`now in Neon: ${counts.folders} folders, ${counts.links} links`);
