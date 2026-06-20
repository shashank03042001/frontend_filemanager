"use client";

import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { api, ApiError, Folder, Link } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FolderDialog } from "@/components/folder-dialog";
import { LinkDialog, LinkFormValues } from "@/components/link-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { UnlockDialog } from "@/components/unlock-dialog";
import {
  Folder as FolderIcon,
  FolderOpen,
  FolderPlus,
  Link2,
  Plus,
  MoreHorizontal,
  Pencil,
  Trash2,
  ExternalLink,
  Inbox,
  MousePointerClick,
  ChevronLeft,
  Lock,
} from "lucide-react";

export default function Home() {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [links, setLinks] = useState<Link[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(true);
  const [loadingLinks, setLoadingLinks] = useState(false);
  // On mobile we show one pane at a time: folder list -> links detail.
  const [mobileShowLinks, setMobileShowLinks] = useState(false);

  // Dialog state
  const [folderDialog, setFolderDialog] = useState<{ open: boolean; editing?: Folder }>({
    open: false,
  });
  const [linkDialog, setLinkDialog] = useState<{ open: boolean; editing?: Link }>({
    open: false,
  });
  const [confirm, setConfirm] = useState<
    | { open: true; kind: "folder"; folder: Folder }
    | { open: true; kind: "link"; link: Link }
    | { open: false }
  >({ open: false });
  const [unlockDialog, setUnlockDialog] = useState<{ open: boolean; folder?: Folder }>({
    open: false,
  });
  // Passwords for protected folders unlocked this session (folderId -> password).
  // Kept in memory only, so a refresh re-locks them.
  const [unlocked, setUnlocked] = useState<Record<string, string>>({});

  const selectedFolder = folders.find((f) => f.id === selectedId) ?? null;
  const passwordFor = (folderId: string | null) =>
    folderId ? unlocked[folderId] : undefined;

  const loadFolders = useCallback(async () => {
    try {
      const data = await api.listFolders();
      setFolders(data);
      // Auto-select the first folder, but never a protected one (would 401).
      const first = data[0];
      setSelectedId((cur) => cur ?? (first && !first.isProtected ? first.id : null));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoadingFolders(false);
    }
  }, []);

  const loadLinks = useCallback(async (folderId: string, password?: string) => {
    setLoadingLinks(true);
    try {
      setLinks(await api.listLinks(folderId, password));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoadingLinks(false);
    }
  }, []);

  useEffect(() => {
    loadFolders();
  }, [loadFolders]);

  useEffect(() => {
    if (selectedId) loadLinks(selectedId, unlocked[selectedId]);
    else setLinks([]);
    // `unlocked` is intentionally read for the selected folder's password.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, loadLinks]);

  const bumpCount = (folderId: string, delta: number) =>
    setFolders((f) =>
      f.map((x) => (x.id === folderId ? { ...x, linkCount: x.linkCount + delta } : x))
    );

  // Open a folder, prompting for a password first if it's protected & locked.
  const openFolder = (folder: Folder) => {
    if (folder.isProtected && !unlocked[folder.id]) {
      setUnlockDialog({ open: true, folder });
      return;
    }
    setSelectedId(folder.id);
    setMobileShowLinks(true);
  };

  const handleUnlock = async (folder: Folder, password: string) => {
    try {
      await api.unlockFolder(folder.id, password);
      setUnlocked((u) => ({ ...u, [folder.id]: password }));
      setSelectedId(folder.id);
      setMobileShowLinks(true);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return false;
      toast.error((e as Error).message);
      return false;
    }
  };

  // ---- Folder handlers ----
  const submitFolder = async (name: string, password?: string) => {
    if (folderDialog.editing) {
      const updated = await api.updateFolder(folderDialog.editing.id, name);
      setFolders((f) =>
        f.map((x) => (x.id === updated.id ? { ...x, name: updated.name } : x))
      );
      toast.success("Folder renamed");
    } else {
      const folder = await api.createFolder(name, password);
      setFolders((f) => [folder, ...f]);
      // We know the password we just set, so the folder opens without re-prompting.
      if (password) setUnlocked((u) => ({ ...u, [folder.id]: password }));
      setSelectedId(folder.id);
      toast.success(password ? "Protected folder created" : "Folder created");
    }
  };

  const deleteFolder = async (folder: Folder) => {
    await api.deleteFolder(folder.id);
    setFolders((f) => f.filter((x) => x.id !== folder.id));
    if (selectedId === folder.id) {
      setSelectedId(null);
      setMobileShowLinks(false);
    }
    toast.success(`Deleted "${folder.name}"`);
  };

  // ---- Link handlers ----
  const submitLink = async (values: LinkFormValues) => {
    const pwd = passwordFor(selectedId);
    if (linkDialog.editing) {
      const updated = await api.updateLink(linkDialog.editing.id, values, pwd);
      setLinks((l) => l.map((x) => (x.id === updated.id ? updated : x)));
      toast.success("Link updated");
    } else if (selectedId) {
      const link = await api.createLink(selectedId, values.title, values.url, pwd);
      setLinks((l) => [link, ...l]);
      bumpCount(selectedId, 1);
      toast.success("Link added");
    }
  };

  const deleteLink = async (link: Link) => {
    await api.deleteLink(link.id, passwordFor(selectedId));
    setLinks((l) => l.filter((x) => x.id !== link.id));
    if (selectedId) bumpCount(selectedId, -1);
    toast.success("Link deleted");
  };

  const hostOf = (url: string) => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return url;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <FolderOpen className="size-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold leading-none tracking-tight">
                Folders &amp; Links
              </h1>
              <p className="mt-1 text-xs text-muted-foreground">
                Organize your links, neatly.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            onClick={() => setFolderDialog({ open: true })}
            className="gap-1.5"
          >
            <FolderPlus className="size-4" />
            <span className="hidden sm:inline">New folder</span>
          </Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-5 px-4 py-6 sm:px-6 md:grid-cols-[300px_1fr]">
        {/* Folders sidebar */}
        <aside
          className={`rounded-2xl border bg-card shadow-sm md:block ${
            mobileShowLinks ? "hidden" : "block"
          }`}
        >
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Folders
            </h2>
            <span className="text-xs text-muted-foreground">{folders.length}</span>
          </div>

          <div className="p-2">
            {loadingFolders ? (
              <div className="space-y-1.5 p-1">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-lg" />
                ))}
              </div>
            ) : folders.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
                <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                  <FolderPlus className="size-5 text-muted-foreground" />
                </div>
                <p className="text-sm text-muted-foreground">No folders yet.</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setFolderDialog({ open: true })}
                >
                  Create your first folder
                </Button>
              </div>
            ) : (
              <ul className="space-y-0.5">
                {folders.map((folder) => {
                  const active = selectedId === folder.id;
                  return (
                    <li key={folder.id}>
                      <div
                        className={`group flex items-center gap-1 rounded-lg pr-1 transition-colors ${
                          active ? "bg-accent" : "hover:bg-accent/60"
                        }`}
                      >
                        <button
                          onClick={() => openFolder(folder)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left"
                        >
                          {active ? (
                            <FolderOpen className="size-4 shrink-0 text-primary" />
                          ) : (
                            <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
                          )}
                          <span
                            className={`truncate text-sm ${
                              active ? "font-semibold text-foreground" : "text-foreground/90"
                            }`}
                            title={folder.name}
                          >
                            {folder.name}
                          </span>
                          {folder.isProtected && (
                            <Lock
                              className={`size-3 shrink-0 ${
                                unlocked[folder.id] ? "text-primary" : "text-muted-foreground"
                              }`}
                              aria-label={unlocked[folder.id] ? "Unlocked" : "Password protected"}
                            />
                          )}
                          <Badge
                            variant="secondary"
                            className="ml-auto shrink-0 rounded-full px-1.5 text-[11px] font-medium tabular-nums"
                          >
                            {folder.linkCount}
                          </Badge>
                        </button>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 shrink-0 text-muted-foreground opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
                              aria-label={`Actions for ${folder.name}`}
                            >
                              <MoreHorizontal className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuItem
                              onClick={() => setFolderDialog({ open: true, editing: folder })}
                            >
                              <Pencil className="size-4" />
                              Rename
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => setConfirm({ open: true, kind: "folder", folder })}
                            >
                              <Trash2 className="size-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Links panel */}
        <section
          className={`rounded-2xl border bg-card shadow-sm md:block ${
            mobileShowLinks ? "block" : "hidden"
          }`}
        >
          <div className="flex min-h-[60px] items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="-ml-1 size-8 shrink-0 md:hidden"
                onClick={() => setMobileShowLinks(false)}
                aria-label="Back to folders"
              >
                <ChevronLeft className="size-5" />
              </Button>
              {selectedFolder ? (
                <>
                  <FolderOpen className="size-5 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold leading-tight">
                      {selectedFolder.name}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {selectedFolder.linkCount}{" "}
                      {selectedFolder.linkCount === 1 ? "link" : "links"}
                    </p>
                  </div>
                </>
              ) : (
                <h2 className="text-sm font-medium text-muted-foreground">No folder selected</h2>
              )}
            </div>
            {selectedFolder && (
              <Button
                size="sm"
                onClick={() => setLinkDialog({ open: true })}
                className="shrink-0 gap-1.5"
              >
                <Plus className="size-4" />
                <span className="hidden sm:inline">Add link</span>
              </Button>
            )}
          </div>

          {!selectedFolder ? (
            <EmptyState
              icon={<MousePointerClick className="size-6 text-muted-foreground" />}
              title="Pick a folder"
              description="Select a folder on the left to view and manage its links."
            />
          ) : loadingLinks ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : links.length === 0 ? (
            <EmptyState
              icon={<Inbox className="size-6 text-muted-foreground" />}
              title="No links yet"
              description="Add your first link to this folder."
              action={
                <Button size="sm" variant="outline" onClick={() => setLinkDialog({ open: true })}>
                  <Plus className="size-4" />
                  Add link
                </Button>
              }
            />
          ) : (
            <ul className="divide-y">
              {links.map((link) => (
                <li
                  key={link.id}
                  className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40"
                >
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-muted-foreground transition-colors group-hover:border-primary/30 group-hover:text-primary">
                      <Link2 className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate text-sm font-medium text-foreground">
                        {link.title}
                        <ExternalLink className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{hostOf(link.url)}</p>
                    </div>
                  </a>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 shrink-0 text-muted-foreground opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
                        aria-label={`Actions for ${link.title}`}
                      >
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      <DropdownMenuItem
                        onClick={() => setLinkDialog({ open: true, editing: link })}
                      >
                        <Pencil className="size-4" />
                        Edit
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => setConfirm({ open: true, kind: "link", link })}
                      >
                        <Trash2 className="size-4" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      {/* Dialogs */}
      <FolderDialog
        open={folderDialog.open}
        onOpenChange={(open) => setFolderDialog((s) => ({ ...s, open }))}
        initialName={folderDialog.editing?.name}
        onSubmit={submitFolder}
      />
      <LinkDialog
        open={linkDialog.open}
        onOpenChange={(open) => setLinkDialog((s) => ({ ...s, open }))}
        initialValues={
          linkDialog.editing
            ? { title: linkDialog.editing.title, url: linkDialog.editing.url }
            : undefined
        }
        onSubmit={submitLink}
      />
      <ConfirmDialog
        open={confirm.open}
        onOpenChange={(open) => !open && setConfirm({ open: false })}
        title={confirm.open && confirm.kind === "folder" ? "Delete folder?" : "Delete link?"}
        description={
          confirm.open && confirm.kind === "folder"
            ? `"${confirm.folder.name}" and all of its links will be permanently removed.`
            : "This link will be permanently removed."
        }
        onConfirm={async () => {
          if (!confirm.open) return;
          if (confirm.kind === "folder") await deleteFolder(confirm.folder);
          else await deleteLink(confirm.link);
        }}
      />
      <UnlockDialog
        open={unlockDialog.open}
        onOpenChange={(open) => setUnlockDialog((s) => ({ ...s, open }))}
        folderName={unlockDialog.folder?.name ?? ""}
        onUnlock={async (password) =>
          unlockDialog.folder ? handleUnlock(unlockDialog.folder, password) : false
        }
      />
    </div>
  );
}

function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-20 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted">{icon}</div>
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="mx-auto max-w-xs text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}
