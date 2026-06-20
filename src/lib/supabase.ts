import { createClient } from "@supabase/supabase-js";

// Server-only Supabase client using the service_role key.
// Never import this from a Client Component — it must stay server-side.
const url = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  throw new Error(
    "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables. " +
      "Add them to .env.local (see .env.local.example)."
  );
}

export const supabase = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export interface FolderRow {
  id: string;
  name: string;
  password_hash: string | null;
  created_at: string;
  updated_at: string;
}

export interface LinkRow {
  id: string;
  folder_id: string;
  title: string;
  url: string;
  created_at: string;
  updated_at: string;
}
