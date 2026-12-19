import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("focus-ring h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-white placeholder:text-slate-500 disabled:opacity-50", className)} {...props} />;
}
