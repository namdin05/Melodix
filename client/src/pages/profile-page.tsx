import { ShieldCheck, UserRound } from "lucide-react";
import { useAuth } from "@/app/auth-provider";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { initials } from "@/lib/utils";

export function ProfilePage() {
  const { profile } = useAuth();
  if (!profile) return null;
  return <><PageHeader eyebrow="Account" title="Profile" description="Your trusted application profile is loaded through the Express API." /><Card className="max-w-2xl"><CardContent className="flex flex-col gap-6 pt-6 sm:flex-row sm:items-center"><span className="grid size-20 place-items-center rounded-3xl bg-primary/15 text-2xl font-bold text-blue-300">{initials(profile.displayName, profile.email)}</span><div><div className="flex items-center gap-2"><h2 className="text-xl font-semibold">{profile.displayName || "Karaoke singer"}</h2>{profile.role === "admin" && <Badge className="border-blue-500/30 bg-blue-500/10 text-blue-300"><ShieldCheck className="mr-1 size-3" />Admin</Badge>}</div><p className="mt-1 text-muted">{profile.email}</p><p className="mt-4 flex items-center gap-2 text-sm text-muted"><UserRound className="size-4" />Account ID: <code className="rounded bg-white/5 px-2 py-1 text-xs">{profile.id}</code></p></div></CardContent></Card></>;
}
