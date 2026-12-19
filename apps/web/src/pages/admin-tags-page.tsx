import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit3, Plus, Tags, Trash2 } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { PageHeader } from "@/components/page-header";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { songApi, songKeys } from "@/features/songs/api";
import type { Tag } from "@/features/songs/types";

export function AdminTagsPage() {
  const client = useQueryClient(); const query = useQuery({ queryKey: songKeys.tags, queryFn: songApi.tags }); const [editing, setEditing] = useState<Tag | "new" | null>(null); const [deleting, setDeleting] = useState<Tag | null>(null);
  const result = query.data;
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: songKeys.tags }), client.invalidateQueries({ queryKey: songKeys.all }), client.invalidateQueries({ queryKey: songKeys.adminDashboard })]);
  const save = useMutation({ mutationFn: ({ tag, name }: { tag: Tag | "new"; name: string }) => tag === "new" ? songApi.createTag(name) : songApi.updateTag(tag.id, name), onSuccess: async () => { setEditing(null); toast.success("Tag saved"); await refresh(); }, onError: (e) => toast.error(e.message) });
  const remove = useMutation({ mutationFn: songApi.deleteTag, onSuccess: async () => { setDeleting(null); toast.success("Tag deleted"); await refresh(); }, onError: (e) => toast.error(e.message) });
  return <><PageHeader eyebrow="Catalog taxonomy" title="Manage Tags" description="Tags improve discovery and power Quick Pick filters." action={<Button onClick={() => setEditing("new")}><Plus className="size-4" />Create tag</Button>} />{query.isLoading ? <div className="h-44 animate-pulse rounded-2xl bg-white/5" /> : query.isError || !result ? <ErrorState retry={() => void query.refetch()} /> : result.data.length === 0 ? <EmptyState title="No tags yet" description="Create the first tag for the song catalog." /> : <Card><CardContent className="divide-y divide-border pt-5">{result.data.map((tag) => <div key={tag.id} className="flex items-center gap-3 py-3"><span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-blue-300"><Tags className="size-4" /></span><span className="flex-1 font-medium">{tag.name}</span><Button variant="ghost" size="icon" onClick={() => setEditing(tag)} aria-label={`Edit ${tag.name}`}><Edit3 className="size-4" /></Button><Button variant="ghost" size="icon" className="text-red-300" onClick={() => setDeleting(tag)} aria-label={`Delete ${tag.name}`}><Trash2 className="size-4" /></Button></div>)}</CardContent></Card>}<TagDialog tag={editing} saving={save.isPending} onClose={() => setEditing(null)} onSave={(name) => editing && save.mutate({ tag: editing, name })} /><AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete “{deleting?.name}”?</AlertDialogTitle><AlertDialogDescription>This removes the tag from every song. Songs themselves are not deleted.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction disabled={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>Delete tag</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}

function TagDialog({ tag, saving, onClose, onSave }: { tag: Tag | "new" | null; saving: boolean; onClose(): void; onSave(name: string): void }) { const [name, setName] = useState(""); useEffect(() => setName(tag && tag !== "new" ? tag.name : ""), [tag]); const submit = (e: FormEvent) => { e.preventDefault(); if (name.trim()) onSave(name.trim()); }; return <Dialog open={Boolean(tag)} onOpenChange={(open) => !open && onClose()}><DialogContent><DialogHeader><DialogTitle>{tag === "new" ? "Create tag" : "Edit tag"}</DialogTitle><DialogDescription>Names are accent-insensitive for matching and uniqueness.</DialogDescription></DialogHeader><form onSubmit={submit} className="mt-5"><Label htmlFor="tag-name">Tag name</Label><Input id="tag-name" className="mt-2" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoFocus /><DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button disabled={saving || !name.trim()}>Save</Button></DialogFooter></form></DialogContent></Dialog>; }
