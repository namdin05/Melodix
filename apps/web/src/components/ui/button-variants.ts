import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "focus-ring inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:pointer-events-none disabled:opacity-50",
  { variants: {
    variant: {
      default: "bg-primary text-white hover:bg-primary-hover",
      secondary: "border border-border bg-surface text-ink hover:border-ink/30 hover:bg-surface-raised",
      ghost: "text-ink-soft hover:bg-ink/5 hover:text-ink",
      danger: "bg-danger text-white hover:bg-danger-hover",
      outline: "border border-border bg-transparent text-ink-soft hover:border-ink/30 hover:bg-surface"
    },
    size: { default: "h-10", sm: "h-9 min-h-9 px-3", lg: "h-12 px-6 text-base", icon: "size-10 min-h-10 p-0" }
  }, defaultVariants: { variant: "default", size: "default" } }
);
