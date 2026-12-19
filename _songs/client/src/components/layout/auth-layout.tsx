import { Headphones, Music2, Search, Sparkles } from "lucide-react";
import { Outlet } from "react-router-dom";

export function AuthLayout() {
  return <main className="grid min-h-screen lg:grid-cols-2">
    <section className="hidden border-r border-border bg-[#080b11] p-12 lg:flex lg:flex-col lg:justify-between">
      <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-primary"><Music2 className="size-6" /></span><div><p className="font-bold">My Karaoke Library</p><p className="text-xs text-muted">Your songs. Ready when you are.</p></div></div>
      <div className="max-w-xl"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">Built for karaoke nights</p><h1 className="mt-4 text-5xl font-bold leading-tight tracking-tight">Never forget the song you wanted to sing.</h1><p className="mt-5 text-lg leading-8 text-muted">Build a personal shortlist, find Vietnamese songs without typing accents, and mark every performance in a few taps.</p><div className="mt-10 grid gap-4 sm:grid-cols-3"><Feature icon={Search} text="Fast fuzzy search" /><Feature icon={Headphones} text="Quick Pick mode" /><Feature icon={Sparkles} text="Personal notes" /></div></div>
      <p className="text-sm text-muted">Dark-first. Mobile-ready. Yours.</p>
    </section>
    <section className="flex items-center justify-center px-5 py-10"><div className="w-full max-w-md"><div className="mb-8 flex items-center gap-3 lg:hidden"><span className="grid size-10 place-items-center rounded-xl bg-primary"><Music2 className="size-5" /></span><strong>My Karaoke Library</strong></div><Outlet /></div></section>
  </main>;
}

function Feature({ icon: Icon, text }: { icon: typeof Search; text: string }) { return <div className="rounded-2xl border border-border bg-white/3 p-4"><Icon className="size-5 text-blue-400" /><p className="mt-3 text-sm font-medium">{text}</p></div>; }
