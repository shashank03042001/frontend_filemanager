"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Lock } from "lucide-react";

interface FolderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pass a folder name to edit; undefined for create mode */
  initialName?: string;
  onSubmit: (name: string, password?: string) => Promise<void>;
}

export function FolderDialog({
  open,
  onOpenChange,
  initialName,
  onSubmit,
}: FolderDialogProps) {
  const isEdit = initialName !== undefined;
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [protect, setProtect] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialName ?? "");
      setPassword("");
      setProtect(false);
    }
  }, [open, initialName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (!isEdit && protect && !password.trim()) return;
    setSaving(true);
    try {
      await onSubmit(name.trim(), !isEdit && protect ? password : undefined);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{isEdit ? "Rename folder" : "New folder"}</DialogTitle>
            <DialogDescription>
              {isEdit
                ? "Give this folder a clearer name."
                : "Create a folder to group related links."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="folder-name">Folder name</Label>
              <Input
                id="folder-name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Reading list"
              />
            </div>

            {!isEdit && (
              <div className="rounded-lg border bg-muted/30 p-3">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={protect}
                    onChange={(e) => setProtect(e.target.checked)}
                    className="mt-0.5 size-4 accent-primary"
                  />
                  <span className="grid gap-0.5">
                    <span className="flex items-center gap-1.5 text-sm font-medium">
                      <Lock className="size-3.5" />
                      Password protect
                    </span>
                    <span className="text-xs text-muted-foreground">
                      A password will be required to open this folder.
                    </span>
                  </span>
                </label>

                {protect && (
                  <div className="mt-3 grid gap-2">
                    <Label htmlFor="folder-password" className="sr-only">
                      Password
                    </Label>
                    <Input
                      id="folder-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter a password"
                      autoComplete="new-password"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving || !name.trim() || (!isEdit && protect && !password.trim())}
            >
              {saving && <Loader2 className="size-4 animate-spin" />}
              {isEdit ? "Save changes" : "Create folder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
