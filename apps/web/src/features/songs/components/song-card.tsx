import { Check, Edit3, MoreHorizontal, Music2, Plus, Star, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatDate } from "@/lib/utils";
import type { LibrarySong, Song } from "../types";

interface Props {
  song: Song | LibrarySong;
  library?: boolean;
  admin?: boolean;
  busy?: boolean;
  onAdd?(): void;
  onRemove?(): void;
  onMarkSung?(): void;
  onFavorite?(): void;
  onEditPersonal?(): void;
  onDelete?(): void;
}

export function SongCard({ song, library, admin, busy, onAdd, onRemove, onMarkSung, onFavorite, onEditPersonal, onDelete }: Props) {
  const personal = library ? song as LibrarySong : null;
  return <Card className="group flex h-full flex-col p-5 transition hover:-translate-y-0.5 hover:border-slate-600">
    <div className="flex items-start gap-3">
      <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-blue-300"><Music2 className="size-5" /></span>
      <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><Link to={`/songs/${song.id}`} className="focus-ring truncate rounded font-semibold hover:text-blue-300">{song.title}</Link>{personal?.favorite && <Star className="size-4 shrink-0 fill-blue-400 text-blue-400" aria-label="Favorite" />}</div><p className="mt-1 truncate text-sm text-muted">{song.artist}</p></div>
      {(admin || library) && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${song.title}`}><MoreHorizontal className="size-5" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem asChild><Link to={`/songs/${song.id}`}>View</Link></DropdownMenuItem>{admin && <DropdownMenuItem asChild><Link to={`/admin/songs/${song.id}/edit`}><Edit3 className="size-4" />Edit</Link></DropdownMenuItem>}{library && <DropdownMenuItem onSelect={onEditPersonal}><Edit3 className="size-4" />Personal info</DropdownMenuItem>}<DropdownMenuItem className="text-red-300" onSelect={admin ? onDelete : onRemove}><Trash2 className="size-4" />{admin ? "Delete" : "Remove"}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
    </div>
    <p className="mt-4 text-xs text-muted">{[song.genre, song.language, song.difficulty && song.difficulty[0]!.toUpperCase() + song.difficulty.slice(1), personal?.preferredKey || song.defaultKey].filter(Boolean).join(" · ") || "No metadata"}</p>
    {song.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{song.tags.slice(0, 4).map((tag) => <Badge key={tag.id}>{tag.name}</Badge>)}</div>}
    {personal && <div className="mt-4 border-t border-border pt-4 text-xs text-muted"><p>Sung <strong className="text-slate-300">{personal.timesSung}</strong> times</p><p className="mt-1">Last sung: {formatDate(personal.lastSungAt)}</p>{personal.personalNote && <p className="mt-2 line-clamp-2 italic text-slate-400">“{personal.personalNote}”</p>}</div>}
    <div className="mt-auto flex gap-2 pt-5">{!library && !admin && <Button className="w-full" variant={song.inLibrary ? "secondary" : "default"} disabled={busy || song.inLibrary} onClick={onAdd}>{song.inLibrary ? <><Check className="size-4" />In Library</> : <><Plus className="size-4" />Add to Library</>}</Button>}{personal && <><Button className="flex-1" disabled={busy} onClick={onMarkSung}>Mark as Sung</Button><Button variant={personal.favorite ? "secondary" : "outline"} size="icon" disabled={busy} onClick={onFavorite} aria-label="Toggle favorite"><Star className={personal.favorite ? "size-4 fill-blue-400 text-blue-400" : "size-4"} /></Button></>}{admin && <Button asChild variant="secondary" className="w-full"><Link to={`/admin/songs/${song.id}/edit`}>Edit song</Link></Button>}</div>
  </Card>;
}
