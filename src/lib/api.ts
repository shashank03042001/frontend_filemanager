// Calls our own Next.js route handlers (which talk to Supabase server-side).
const API_BASE = "/api";

export interface Folder {
  id: string;
  name: string;
  isProtected: boolean;
  linkCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Link {
  id: string;
  folderId: string;
  title: string;
  url: string;
  createdAt: string;
  updatedAt: string;
}

const FOLDER_PASSWORD_HEADER = "x-folder-password";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  path: string,
  options?: RequestInit,
  password?: string | null
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (password) headers[FOLDER_PASSWORD_HEADER] = password;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.error || `Request failed (${res.status})`, res.status, body.code);
  }
  return res.json();
}

export const api = {
  // Folders
  listFolders: () => request<Folder[]>("/folders"),
  createFolder: (name: string, password?: string) =>
    request<Folder>("/folders", {
      method: "POST",
      body: JSON.stringify({ name, password: password || undefined }),
    }),
  updateFolder: (id: string, name: string) =>
    request<Folder>(`/folders/${id}`, { method: "PUT", body: JSON.stringify({ name }) }),
  deleteFolder: (id: string) =>
    request<{ ok: true }>(`/folders/${id}`, { method: "DELETE" }),
  unlockFolder: (id: string, password: string) =>
    request<{ ok: true }>(`/folders/${id}/unlock`, {
      method: "POST",
      body: JSON.stringify({ password }),
    }),

  // Links (password passed through as a header when the folder is protected)
  listLinks: (folderId: string, password?: string | null) =>
    request<Link[]>(`/folders/${folderId}/links`, undefined, password),
  createLink: (folderId: string, title: string, url: string, password?: string | null) =>
    request<Link>(`/folders/${folderId}/links`, {
      method: "POST",
      body: JSON.stringify({ title, url }),
    }, password),
  updateLink: (
    id: string,
    data: { title?: string; url?: string },
    password?: string | null
  ) => request<Link>(`/links/${id}`, { method: "PUT", body: JSON.stringify(data) }, password),
  deleteLink: (id: string, password?: string | null) =>
    request<{ ok: true }>(`/links/${id}`, { method: "DELETE" }, password),
};
