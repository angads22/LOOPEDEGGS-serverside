import { cn } from "@/lib/utils"

export function Logo({ className, tone = "light" }: { className?: string; tone?: "light" | "ink" }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-lg font-semibold tracking-tight", tone === "ink" ? "text-on-ink" : "text-foreground", className)}>
      <svg width="20" height="20" viewBox="0 0 22 22" fill="none" aria-hidden="true">
        <circle cx="11" cy="11" r="9" className={tone === "ink" ? "stroke-leaf-bright" : "stroke-leaf"} strokeWidth="2.2" strokeDasharray="4 2" />
      </svg>
      LifeLoop
    </span>
  )
}
