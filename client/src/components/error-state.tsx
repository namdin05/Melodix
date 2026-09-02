import { AlertTriangle } from "lucide-react";
import { Button } from "./ui/button";

export function ErrorState({ message = "Something went wrong.", retry }: { message?: string; retry?(): void }) {
  return <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6 text-center"><AlertTriangle className="mx-auto size-6 text-red-400" /><p className="mt-3 text-sm text-red-200">{message}</p>{retry && <Button variant="outline" size="sm" className="mt-4" onClick={retry}>Try again</Button>}</div>;
}
