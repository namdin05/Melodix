import { AlertTriangle } from "lucide-react";
import { Button } from "./ui/button";

export function ErrorState({ message = "Something went wrong.", retry }: { message?: string; retry?(): void }) {
  return <div className="rounded-2xl border border-danger/25 bg-danger-soft p-6 text-center"><AlertTriangle className="mx-auto size-6 text-danger" /><p className="mt-3 text-sm text-danger">{message}</p>{retry && <Button variant="outline" size="sm" className="mt-4" onClick={retry}>Try again</Button>}</div>;
}
