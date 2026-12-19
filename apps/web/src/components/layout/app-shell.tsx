import {
  BookOpen, Gauge, Headphones, LayoutDashboard, Library, LogOut, Mic2, Music2, PartyPopper, Tags, UserRound
} from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/app/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn, initials } from "@/lib/utils";

const userNav = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/rooms", label: "Rooms", icon: PartyPopper },
  { to: "/songs", label: "Discover", icon: BookOpen },
  { to: "/library", label: "My Library", icon: Library },
  { to: "/performances", label: "Performances", icon: Mic2 },
  { to: "/quick-pick", label: "Quick Pick", icon: Headphones },
  { to: "/profile", label: "Profile", icon: UserRound }
];
const adminNav = [
  { to: "/admin", label: "Admin", icon: Gauge, end: true },
  { to: "/admin/songs", label: "Songs", icon: Music2 },
  { to: "/admin/tags", label: "Tags", icon: Tags }
];

export function AppShell() {
  const { profile, logout } = useAuth();
  const navigate = useNavigate();
  const items = profile?.role === "admin" ? [...adminNav, ...userNav.slice(1)] : userNav;
  const mobileItems = profile?.role === "admin" ? adminNav : [userNav[1]!, userNav[2]!, userNav[3]!, userNav[5]!];
  const doLogout = async () => { await logout(); navigate("/login", { replace: true }); };

  return <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[250px] border-r border-border bg-[#080b11]/95 p-5 backdrop-blur lg:flex lg:flex-col">
      <Logo />
      <nav className="mt-10 flex flex-1 flex-col gap-1" aria-label="Primary navigation">
        {items.map((item) => <NavItem key={item.to} {...item} />)}
      </nav>
      <UserMenu profile={profile!} onLogout={doLogout} compact />
    </aside>
    <div className="min-w-0 lg:col-start-2">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur-xl lg:px-8">
        <div className="lg:hidden"><Logo compact /></div>
        <div className="hidden text-sm text-muted sm:block lg:ml-auto">Pick a song, grab the mic.</div>
        <UserMenu profile={profile!} onLogout={doLogout} />
      </header>
      <main className="mx-auto w-full max-w-[1440px] px-4 py-6 pb-28 sm:px-6 lg:px-8 lg:py-8 lg:pb-10"><Outlet /></main>
    </div>
    <nav className="fixed inset-x-3 bottom-3 z-40 grid grid-cols-4 rounded-2xl border border-border bg-[#0b0f16]/95 p-1.5 shadow-2xl backdrop-blur-xl lg:hidden" aria-label="Mobile navigation">
      {mobileItems.slice(0, 4).map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => cn("focus-ring flex min-h-13 flex-col items-center justify-center gap-1 rounded-xl text-[11px] text-muted", isActive && "bg-primary/15 text-blue-300")}><item.icon className="size-5" /><span>{item.label}</span></NavLink>)}
    </nav>
  </div>;
}

function Logo({ compact = false }: { compact?: boolean }) {
  return <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary text-white shadow-[0_8px_30px_rgb(36_120_255/0.3)]"><Music2 className="size-5" /></span>{!compact && <div><p className="font-bold tracking-tight">Melodix</p><p className="text-xs text-muted">Karaoke</p></div>}</div>;
}

function NavItem({ to, label, icon: Icon, end }: { to: string; label: string; icon: typeof Music2; end?: boolean }) {
  return <NavLink to={to} end={end} className={({ isActive }) => cn("focus-ring flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted transition hover:bg-white/5 hover:text-white", isActive && "bg-primary/12 text-blue-300")}><Icon className="size-5" /><span>{label}</span></NavLink>;
}

function UserMenu({ profile, onLogout, compact = false }: { profile: NonNullable<ReturnType<typeof useAuth>["profile"]>; onLogout(): void; compact?: boolean }) {
  return <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" className={cn("h-auto justify-start p-2", compact && "w-full")}><span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-bold text-blue-300">{initials(profile.displayName, profile.email)}</span>{!compact && <span className="hidden text-left sm:block"><span className="block max-w-36 truncate text-sm">{profile.displayName || profile.email}</span></span>}{compact && <span className="min-w-0 text-left"><span className="block truncate">{profile.displayName || profile.email}</span><span className="block text-xs font-normal text-muted">{profile.email}</span></span>}</Button></DropdownMenuTrigger><DropdownMenuContent align={compact ? "start" : "end"}><div className="px-3 py-2"><p className="truncate text-sm font-medium">{profile.displayName || "Karaoke singer"}</p>{profile.role === "admin" && <Badge className="mt-1 border-blue-500/30 bg-blue-500/10 text-blue-300">Admin</Badge>}</div><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => location.assign("/profile")}><UserRound className="size-4" />Profile</DropdownMenuItem><DropdownMenuItem className="text-red-300" onSelect={onLogout}><LogOut className="size-4" />Logout</DropdownMenuItem></DropdownMenuContent></DropdownMenu>;
}
