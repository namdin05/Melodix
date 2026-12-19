import { Music } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "./ui/card";

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <Card className="grid min-h-64 place-items-center border-dashed p-8 text-center"><div><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary"><Music className="size-6" /></span><h3 className="mt-4 font-semibold">{title}</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">{description}</p>{action && <div className="mt-5">{action}</div>}</div></Card>;
}
