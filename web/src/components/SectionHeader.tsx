import type { ReactNode } from "react"
import { Reveal } from "@/components/Reveal"
import { cn } from "@/lib/utils"

/** Editorial section header: "01 / The problem" index, title left, lede right. */
export function SectionHeader({
  index,
  label,
  title,
  children,
  tone = "light",
  className,
}: {
  index: string
  label: string
  title: ReactNode
  children?: ReactNode
  tone?: "light" | "ink"
  className?: string
}) {
  const ink = tone === "ink"
  return (
    <Reveal className={cn("grid gap-6 lg:grid-cols-12 lg:items-end lg:gap-10 print:break-inside-avoid", className)}>
      <div className="lg:col-span-7">
        <p className={cn("eyebrow flex items-center gap-3", ink ? "text-ink-muted" : "text-muted-foreground")}>
          <span className={ink ? "text-leaf-bright" : "text-primary"}>{index}</span>
          <span aria-hidden="true" className="h-px w-8 bg-current opacity-40" />
          {label}
        </p>
        <h2 className={cn("mt-5 text-[clamp(2.1rem,4.2vw,3.4rem)]", ink && "text-on-ink")}>{title}</h2>
      </div>
      {children && (
        <p className={cn("text-lg lg:col-span-5 lg:pb-1", ink ? "text-ink-muted" : "text-muted-foreground")}>{children}</p>
      )}
    </Reveal>
  )
}
