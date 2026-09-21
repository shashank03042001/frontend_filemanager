"use client";

import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { api, ApiError, Folder, Link } from "@/lib/api";
import { Button } from "@/components/ui/button";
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
  Plus,
  MoreHorizontal,
  Pencil,
  Trash2,
  ArrowUpRight,
  Copy,
  Inbox,
  MousePointerClick,
  ChevronLeft,
  Lock,
  LockOpen,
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

  const copyLink = async (link: Link) => {
    try {
      await navigator.clipboard.writeText(link.url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy to clipboard");
    }
  };

  const totalLinks = folders.reduce((n, f) => n + f.linkCount, 0);

  return (
    <div className="app-canvas relative flex h-dvh flex-col overflow-hidden text-foreground">
      {/* Header */}
      <header className="relative z-10 shrink-0 border-b border-border/70 bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-[color-mix(in_oklch,var(--primary),black_18%)] text-primary-foreground shadow-[0_6px_16px_-6px_color-mix(in_oklch,var(--primary),transparent_35%)] ring-1 ring-black/5">
              <FolderOpen className="size-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-semibold leading-none tracking-tight">
                Folders &amp; Links
              </h1>
              <p className="mt-1.5 truncate text-xs text-muted-foreground">
                {loadingFolders
                  ? "Loading your collection…"
                  : `${folders.length} ${folders.length === 1 ? "folder" : "folders"} · ${totalLinks} ${
                      totalLinks === 1 ? "link" : "links"
                    }`}
              </p>
            </div>
          </div>
          <Button
            size="lg"
            onClick={() => setFolderDialog({ open: true })}
            className="shrink-0 gap-1.5 rounded-xl"
          >
            <FolderPlus className="size-4" />
            <span className="hidden sm:inline">New folder</span>
          </Button>
        </div>
      </header>

      <main className="relative z-10 mx-auto grid min-h-0 w-full max-w-6xl flex-1 gap-4 px-4 py-4 sm:gap-5 sm:px-6 sm:py-5 md:grid-cols-[288px_1fr]">
        {/* Folders sidebar */}
        <aside
          className={`min-h-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card/80 shadow-[0_1px_2px_rgba(16,40,44,0.04),0_12px_32px_-20px_rgba(16,40,44,0.35)] backdrop-blur-sm md:flex ${
            mobileShowLinks ? "hidden" : "flex"
          }`}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-border/70 px-4 py-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Folders
            </h2>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
              {folders.length}
            </span>
          </div>

          <div className="scroll-y min-h-0 flex-1 p-2">
            {loadingFolders ? (
              <div className="space-y-1.5 p-1">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-xl" />
                ))}
              </div>
            ) : folders.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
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
                  const isUnlocked = Boolean(unlocked[folder.id]);
                  return (
                    <li key={folder.id}>
                      <div
                        className={`group relative flex items-center gap-1 rounded-xl pr-1 transition-colors ${
                          active
                            ? "bg-accent/80 ring-1 ring-primary/15"
                            : "hover:bg-accent/45"
                        }`}
                      >
                        {/* Accent rail marks the open folder at a glance. */}
                        <span
                          aria-hidden
                          className={`absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary transition-opacity ${
                            active ? "opacity-100" : "opacity-0"
                          }`}
                        />
                        <button
                          onClick={() => openFolder(folder)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                          {active ? (
                            <FolderOpen className="size-4 shrink-0 text-primary" />
                          ) : (
                            <FolderIcon className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground/70" />
                          )}
                          <span
                            className={`truncate text-sm ${
                              active
                                ? "font-semibold text-foreground"
                                : "text-foreground/90"
                            }`}
                            title={folder.name}
                          >
                            {folder.name}
                          </span>
                          {folder.isProtected &&
                            (isUnlocked ? (
                              <LockOpen
                                className="size-3 shrink-0 text-primary"
                                aria-label="Unlocked"
                              />
                            ) : (
                              <Lock
                                className="size-3 shrink-0 text-muted-foreground"
                                aria-label="Password protected"
                              />
                            ))}
                          <span
                            className={`ml-auto shrink-0 text-[11px] font-medium tabular-nums ${
                              active ? "text-primary" : "text-muted-foreground/70"
                            }`}
                          >
                            {folder.linkCount}
                          </span>
                        </button>

                        <RowActions
                          label={`Actions for ${folder.name}`}
                          onEdit={() => setFolderDialog({ open: true, editing: folder })}
                          editLabel="Rename"
                          onDelete={() => setConfirm({ open: true, kind: "folder", folder })}
                        />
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
          className={`min-h-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card/80 shadow-[0_1px_2px_rgba(16,40,44,0.04),0_12px_32px_-20px_rgba(16,40,44,0.35)] backdrop-blur-sm md:flex ${
            mobileShowLinks ? "flex" : "hidden"
          }`}
        >
          <div className="flex min-h-[64px] shrink-0 items-center justify-between gap-3 border-b border-border/70 px-4 py-3 sm:px-5">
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
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                    <FolderOpen className="size-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-base font-semibold leading-tight">
                      {selectedFolder.name}
                    </h2>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      {selectedFolder.linkCount}{" "}
                      {selectedFolder.linkCount === 1 ? "link" : "links"}
                      {selectedFolder.isProtected && (
                        <span className="inline-flex items-center gap-1 text-primary">
                          <LockOpen className="size-3" />
                          unlocked
                        </span>
                      )}
                    </p>
                  </div>
                </>
              ) : (
                <h2 className="text-sm font-medium text-muted-foreground">
                  No folder selected
                </h2>
              )}
            </div>
            {selectedFolder && (
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  size="lg"
                  onClick={() => setLinkDialog({ open: true })}
                  className="gap-1.5 rounded-xl"
                >
                  <Plus className="size-4" />
                  <span className="hidden sm:inline">Add link</span>
                </Button>
                <RowActions
                  label={`Actions for ${selectedFolder.name}`}
                  onEdit={() => setFolderDialog({ open: true, editing: selectedFolder })}
                  editLabel="Rename folder"
                  onDelete={() =>
                    setConfirm({ open: true, kind: "folder", folder: selectedFolder })
                  }
                  deleteLabel="Delete folder"
                  size="lg"
                />
              </div>
            )}
          </div>

          <div className="scroll-y min-h-0 flex-1">
            {!selectedFolder ? (
              <EmptyState
                icon={<MousePointerClick className="size-6 text-muted-foreground" />}
                title="Pick a folder"
                description="Select a folder on the left to view and manage its links."
              />
            ) : loadingLinks ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-xl" />
                ))}
              </div>
            ) : links.length === 0 ? (
              <EmptyState
                icon={<Inbox className="size-6 text-muted-foreground" />}
                title="No links yet"
                description="Add your first link to this folder."
                action={
                  <Button
                    size="lg"
                    variant="outline"
                    className="rounded-xl"
                    onClick={() => setLinkDialog({ open: true })}
                  >
                    <Plus className="size-4" />
                    Add link
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-border/60">
                {links.map((link) => (
                  <li
                    key={link.id}
                    className="group relative flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-accent/35 sm:px-4 sm:py-3"
                  >
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                      <Monogram title={link.title} />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1 truncate text-sm font-medium text-foreground">
                          <span className="truncate">{link.title}</span>
                          <ArrowUpRight className="size-3.5 shrink-0 -translate-x-1 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                        </p>
                        <p className="truncate font-mono text-[11px] text-muted-foreground">
                          {hostOf(link.url)}
                        </p>
                      </div>
                    </a>

                    <RowActions
                      label={`Actions for ${link.title}`}
                      onEdit={() => setLinkDialog({ open: true, editing: link })}
                      onDelete={() => setConfirm({ open: true, kind: "link", link })}
                      onCopy={() => copyLink(link)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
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

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * Edit / delete (and optionally copy) for a row. Deliberately always visible —
 * hover-only affordances are invisible on touch and easy to miss on desktop.
 */
function RowActions({
  label,
  onEdit,
  onDelete,
  onCopy,
  editLabel = "Edit",
  deleteLabel = "Delete",
  size = "sm",
}: {
  label: string;
  onEdit: () => void;
  onDelete: () => void;
  onCopy?: () => void;
  editLabel?: string;
  deleteLabel?: string;
  size?: "sm" | "lg";
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={size === "lg" ? "icon" : "icon-sm"}
          className="shrink-0 rounded-lg text-muted-foreground/70 hover:text-foreground data-[state=open]:bg-muted data-[state=open]:text-foreground"
          aria-label={label}
        >
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onClick={onEdit}>
          <Pencil className="size-4" />
          {editLabel}
        </DropdownMenuItem>
        {onCopy && (
          <DropdownMenuItem onClick={onCopy}>
            <Copy className="size-4" />
            Copy URL
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2 className="size-4" />
          {deleteLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Letter tile keyed off the link title, not the host — a folder of 20 Instagram
 * saves would otherwise be 20 identical blue circles.
 */
function Monogram({ title }: { title: string }) {
  const letter = (title.match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase();
  let hash = 0;
  for (let i = 0; i < title.length; i++) hash = (hash * 31 + title.charCodeAt(i)) % 360;
  return (
    <span
      aria-hidden
      className="flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-semibold ring-1 ring-black/5 transition-transform group-hover:scale-[1.04]"
      style={{
        backgroundColor: `oklch(0.93 0.05 ${hash})`,
        color: `oklch(0.42 0.1 ${hash})`,
      }}
    >
      {letter}
    </span>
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
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted">
        {icon}
      </div>
      <div className="space-y-1">
        <p className="font-display text-base font-semibold text-foreground">{title}</p>
        <p className="mx-auto max-w-xs text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}
