import { useQuery } from "@tanstack/react-query";
import { BookOpen, Clock3, Headphones, Library, Star, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/app/auth-provider";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { songApi, songKeys } from "@/features/songs/api";
import type { LibrarySong, SearchFilters } from "@/features/songs/types";

const recentFilters: SearchFilters = { sort: "recently_added", page: 1, limit: 4 };
const sungFilters: SearchFilters = { sort: "recently_sung", page: 1, limit: 4 };
const mostFilters: SearchFilters = { sort: "most_sung", page: 1, limit: 4 };
const favoriteFilters: SearchFilters = { favorite: true, sort: "favorites_first", page: 1, limit: 4 };

export function DashboardPage() {
  const { profile } = useAuth();
  const recent = useQuery({ queryKey: songKeys.library(recentFilters), queryFn: () => songApi.library(recentFilters) });
  const sung = useQuery({ queryKey: songKeys.library(sungFilters), queryFn: () => songApi.library(sungFilters) });
  const most = useQuery({ queryKey: songKeys.library(mostFilters), queryFn: () => songApi.library(mostFilters) });
  const favorites = useQuery({ queryKey: songKeys.library(favoriteFilters), queryFn: () => songApi.library(favoriteFilters) });
  const loading = recent.isLoading || sung.isLoading || most.isLoading || favorites.isLoading;
  const failed = recent.isError || sung.isError || most.isError || favorites.isError;
  const empty = !loading && recent.data?.meta.total === 0;
  return <><PageHeader eyebrow="Personal dashboard" title={`Hello, ${profile?.displayName?.split(" ")[0] || "singer"}`} description="Your karaoke shortlist at a glance." action={<Button asChild><Link to="/quick-pick"><Headphones className="size-4" />Open Quick Pick</Link></Button>} />{failed ? <ErrorState message="Unable to load your dashboard." retry={() => { void recent.refetch(); void sung.refetch(); void most.refetch(); void favorites.refetch(); }} /> : loading ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-28" />)}</div> : empty ? <EmptyState title="Build your first setlist" description="Your library is empty. Browse the catalog and add songs you know or want to practice." action={<Button asChild><Link to="/songs"><BookOpen className="size-4" />Discover Songs</Link></Button>} /> : <><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat icon={Library} label="Songs" value={recent.data?.meta.total ?? 0} /><Stat icon={Star} label="Favorites" value={favorites.data?.meta.total ?? 0} /><Stat icon={Trophy} label="Most sung" value={most.data?.data[0]?.timesSung ?? 0} suffix="times" /><Stat icon={Clock3} label="Recently sung" value={sung.data?.data[0]?.title ?? "Not yet"} /></div><div className="mt-8 grid gap-6 xl:grid-cols-2"><DashboardList title="Recently Added" songs={recent.data?.data ?? []} /><DashboardList title="Recently Sung" songs={sung.data?.data.filter((song) => song.lastSungAt) ?? []} /><DashboardList title="Most Sung" songs={most.data?.data ?? []} /><DashboardList title="Favorites" songs={favorites.data?.data ?? []} /></div></>}</>;
}

function Stat({ icon: Icon, label, value, suffix }: { icon: typeof Library; label: string; value: string | number; suffix?: string }) { return <Card><CardContent className="flex items-center gap-4 pt-5"><span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary"><Icon className="size-5" /></span><div><p className="text-xs font-medium uppercase tracking-wider text-muted">{label}</p><p className="mt-1 max-w-40 truncate text-xl font-bold">{value} {suffix && <span className="text-sm font-normal text-muted">{suffix}</span>}</p></div></CardContent></Card>; }
function DashboardList({ title, songs }: { title: string; songs: LibrarySong[] }) { return <Card><CardContent className="pt-5"><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">{title}</h2><Button asChild variant="ghost" size="sm"><Link to="/library">View all</Link></Button></div>{songs.length === 0 ? <p className="py-6 text-center text-sm text-muted">No songs yet.</p> : <div className="divide-y divide-border">{songs.map((song) => <Link key={song.userSongId} to={`/songs/${song.id}`} className="focus-ring flex items-center justify-between gap-3 rounded py-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{song.title}</p><p className="truncate text-xs text-muted">{song.artist}</p></div><span className="shrink-0 text-xs text-muted">{song.timesSung} sung</span></Link>)}</div>}</CardContent></Card>; }
