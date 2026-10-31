import type { ComponentPropsWithoutRef } from "react"
import { cn } from "@/lib/utils"

type Variant = "primary" | "yolk" | "outline" | "outline-ink"

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-5 py-2.5 text-[0.95rem] font-semibold whitespace-nowrap transition-colors duration-200"

const variants: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
  yolk: "bg-yolk text-ink hover:bg-yolk-hover",
  outline: "border border-foreground/15 text-foreground hover:bg-surface",
  "outline-ink": "border border-white/20 text-on-ink hover:bg-white/[0.06]",
}

export function ButtonLink({ variant = "primary", className, ...props }: ComponentPropsWithoutRef<"a"> & { variant?: Variant }) {
  return <a className={cn(base, variants[variant], className)} {...props} />
}

export function buttonClasses(variant: Variant = "primary", className?: string) {
  return cn(base, variants[variant], className)
}
