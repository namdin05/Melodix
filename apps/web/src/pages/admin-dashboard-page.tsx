import { useQuery } from "@tanstack/react-query";
import { Music2, Plus, Tags } from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState } from "@/components/error-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { songApi, songKeys } from "@/features/songs/api";

export function AdminDashboardPage() {
  const query = useQuery({ queryKey: songKeys.adminDashboard, queryFn: songApi.adminDashboard });
  const result = query.data;
  return <><PageHeader eyebrow="Catalog administration" title="Admin Dashboard" description="Manage the shared catalog used by every karaoke library." action={<Button asChild><Link to="/admin/songs/new"><Plus className="size-4" />Create song</Link></Button>} />{query.isLoading ? <div className="grid gap-4 sm:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-28" />)}</div> : query.isError || !result ? <ErrorState retry={() => void query.refetch()} /> : <><div className="grid gap-4 sm:grid-cols-2"><AdminStat icon={Music2} label="Total Songs" value={result.data.totalSongs} /><AdminStat icon={Tags} label="Total Tags" value={result.data.totalTags} /></div><Card className="mt-7"><CardContent className="pt-5"><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Recently Added Songs</h2><Button asChild variant="ghost" size="sm"><Link to="/admin/songs">Manage</Link></Button></div><div className="divide-y divide-border">{result.data.recentlyAdded.map((song) => <div key={song.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{song.title}</p><p className="truncate text-xs text-muted">{song.artist}</p></div><Button asChild variant="outline" size="sm"><Link to={`/admin/songs/${song.id}/edit`}>Edit</Link></Button></div>)}</div></CardContent></Card></>}</>;
}
function AdminStat({ icon: Icon, label, value }: { icon: typeof Music2; label: string; value: number }) { return <Card><CardContent className="flex items-center gap-4 pt-5"><span className="grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary"><Icon className="size-6" /></span><div><p className="text-sm text-muted">{label}</p><p className="text-3xl font-bold">{value}</p></div></CardContent></Card>; }
