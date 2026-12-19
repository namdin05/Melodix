import { Mic, Music2, QrCode, Trophy } from "lucide-react";
import { Outlet } from "react-router-dom";

export function AuthLayout() {
  return <main className="grid min-h-screen lg:grid-cols-2">
    <section className="hidden border-r border-border bg-surface p-12 lg:flex lg:flex-col lg:justify-between">
      <Brand />
      <div className="max-w-xl">
        <h1 className="text-5xl font-bold leading-[1.12]">
          <span className="bg-[linear-gradient(var(--color-highlight),var(--color-highlight))] bg-[length:100%_58%] bg-[position:0_88%] bg-no-repeat">Pick a song, grab</span>{" "}
          <span className="text-ink/35">the mic, and sing with your friends.</span>
        </h1>
        <p className="mt-6 text-lg leading-8 text-muted">Melodix plays the karaoke video, scrolls the lyrics in time and keeps the queue for the whole room.</p>
        <ul className="mt-10 space-y-4 text-sm">
          <Feature icon={QrCode} text="Guests join a room by scanning a QR code, no account needed." />
          <Feature icon={Mic} text="Sing with synced lyrics on any screen." />
          <Feature icon={Trophy} text="Get a score from your microphone and keep your recordings." />
        </ul>
      </div>
      <p className="text-sm text-muted">Works on the TV, the laptop and your phone.</p>
    </section>
    <section className="flex items-center justify-center px-5 py-10"><div className="w-full max-w-md"><div className="mb-8 lg:hidden"><Brand /></div><Outlet /></div></section>
  </main>;
}

function Brand() {
  return <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-highlight text-ink"><Music2 className="size-6" /></span><div><p className="font-display text-lg font-bold">Melodix</p><p className="text-xs text-muted">Karaoke</p></div></div>;
}

function Feature({ icon: Icon, text }: { icon: typeof Mic; text: string }) {
  return <li className="flex items-start gap-3"><Icon className="mt-0.5 size-5 shrink-0 text-primary" /><span className="text-ink-soft">{text}</span></li>;
}
