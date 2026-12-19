import { DEMO_ROOM_CODE, DEMO_USERS } from "@melodix/shared/mock";
import { LoaderCircle, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { mockBackend } from "@/lib/mock-backend";
import { initials } from "@/lib/utils";

const PEOPLE = [
  { user: DEMO_USERS.admin, about: "Admin. Hosts the birthday room and manages songs and tags." },
  { user: DEMO_USERS.lan, about: "Has four songs saved and is singing in the birthday room now." },
  { user: DEMO_USERS.thao, about: "Nothing saved yet, so you see what a new singer sees." }
];

/** Mock mode only: sign in as one of the seeded people instead of typing an email. */
export function DemoAccounts() {
  const navigate = useNavigate();
  const location = useLocation();
  const [pending, setPending] = useState<string | null>(null);

  const signInAs = async (userId: string) => {
    setPending(userId);
    try {
      await mockBackend().auth.signInAs(userId);
      navigate((location.state as { from?: string } | null)?.from || "/", { replace: true });
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Unable to sign in");
    } finally {
      setPending(null);
    }
  };
  const reset = () => {
    mockBackend().reset();
    toast.success("Demo data reset");
  };

  return <section aria-labelledby="demo-accounts-title" className="mt-6 rounded-2xl border border-dashed border-ink/20 p-5">
    <h2 id="demo-accounts-title" className="text-lg font-bold">Sign in with a demo account</h2>
    <p className="mt-1 text-sm text-muted">No database is connected yet. Songs, rooms and recordings are saved in this browser only.</p>
    <ul className="mt-4 space-y-2">
      {PEOPLE.map(({ user, about }) => <li key={user.id}>
        <button type="button" disabled={pending !== null} onClick={() => void signInAs(user.id)}
          className="focus-ring flex w-full items-center gap-3 rounded-xl border border-border bg-surface p-3 text-left transition-colors hover:border-primary/40 hover:bg-primary-soft/50 disabled:cursor-wait">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft font-bold text-primary">{initials(user.displayName, user.email)}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{user.displayName}</span>
            <span className="block text-sm text-muted">{about}</span>
          </span>
          {pending === user.id && <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-label="Signing in" />}
        </button>
      </li>)}
    </ul>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
      <Link to={`/join/${DEMO_ROOM_CODE}`} className="focus-ring rounded-md font-semibold text-primary hover:underline">Join the birthday room as a guest</Link>
      <button type="button" onClick={reset} className="focus-ring inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-muted transition-colors hover:text-ink">
        <RotateCcw className="size-4" />Reset demo data
      </button>
    </div>
  </section>;
}
